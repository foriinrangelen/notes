/**
 * ============================================================================
 *  서버 진입점 (Cloudflare Workers + Hono)
 * ============================================================================
 *
 *  브라우저의 모든 요청은 Cloudflare Worker 하나로 들어온다.
 *
 *    요청 주소              누가 처리하나
 *    ─────────────────────  ────────────────────────────────────────────────
 *    /, /assets/* 등        Cloudflare가 빌드한 화면 파일(dist/client, 원본은 web/)을 바로 내보냄
 *                           (이 코드는 실행되지 않음 → 무료·빠름)
 *    /api/auth/*            Better Auth (가입·로그인·로그아웃·세션·비밀번호 변경·재설정)
 *    /api/config            화면이 켤 기능 (비밀번호 찾기, 이미지 저장소)       ┐ 로그인 없이
 *    /api/password-reset    비밀번호 재설정 메일 요청                          │
 *    /api/public/share/:t   공유 링크로 연 note (읽기 전용)                    │
 *    /img/:id               KV에 올린 본문 이미지                              │
 *    /av/:id                KV에 올린 프로필 이미지                            │
 *    /s/:token              공유 링크 화면 (index.html을 그대로 내보냄)         ┘
 *    /market                화면 안의 다른 페이지 (index.html을 그대로 내보냄)
 *    /api/data              내 notes·그룹 불러오기                             ┐ 로그인해야 쓸 수 있음
 *    /api/sync              바뀐 notes 저장                                   │
 *    /api/notes/:id/...     버전 기록, 공유 링크 관리                          │
 *    /api/images            본문 이미지 올리기                                │
 *    /api/files             파일 보관함 (올리기·목록·내려받기·삭제)            ┘
 *
 *  처리 순서(미들웨어)
 *    1) /api/* 공통    : 요청마다 Better Auth 인스턴스를 만들어 둔다 + 응답 캐시 금지
 *    2) /api/auth/*   : 다른 사이트에서 온 요청이면 막고, 나머지는 Better Auth에 넘긴다
 *    3) 쓰기 요청      : 같은 사이트 + 전용 헤더 확인(CSRF 방지) → 로그인 확인 → 처리
 *    4) /api/data     : 로그인 확인 → 불러오기
 *  그리고 매일 한 번 정리 작업(scheduled)이 돈다 → src/jobs/cleanup.ts
 *
 *  관련 파일
 *    src/auth/index.ts      Better Auth 설정
 *    src/routes/notes.ts    notes API (불러오기·저장·버전 기록·공유 링크)
 *    src/routes/images.ts   본문 이미지 (KV)
 *    src/routes/files.ts    파일 보관함 (KV)
 *    src/routes/public.ts   로그인 없이 쓰는 API
 *    src/jobs/cleanup.ts    매일 정리 작업
 *    src/db/schema.ts       DB 테이블 정의
 * ============================================================================
 */
import { Hono, type Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { createAuth } from './auth';
import { cleanup } from './jobs/cleanup';
import { files } from './routes/files';
import { images, serveBlob, serveImage, sniff } from './routes/images';
import { randomToken } from './routes/notes';
import { notes } from './routes/notes';
import { publicApi } from './routes/public';
import type { AppEnv } from './types';

// Hono 앱. <AppEnv>로 env(바인딩)와 요청별 값(c.get/c.set)의 타입을 알려 준다
const app = new Hono<AppEnv>();

/* ---------------------------------------------------------------------------
 * 1) /api/* 공통 처리
 * ------------------------------------------------------------------------- */
app.use('/api/*', async (c, next) => {
  // Workers는 D1 같은 바인딩을 요청 안에서만 쓸 수 있어서, Better Auth도 요청마다 만든다.
  // 현재 접속 주소(origin)를 넘겨서 쿠키·출처 확인의 기준으로 삼는다.
  // 메일처럼 응답 뒤에 마저 할 일은 waitUntil로 맡긴다
  c.set('auth', createAuth(c.env, new URL(c.req.url).origin, (p) => c.executionCtx.waitUntil(p)));
  await next();
  // 로그인 정보·메모가 담긴 응답이므로 브라우저나 중간 서버가 저장(캐시)하지 않게 한다
  c.header('Cache-Control', 'no-store');
});

/* ---------------------------------------------------------------------------
 * 출처 확인 도우미
 *  - 브라우저는 POST 요청에 항상 Origin 헤더(어느 사이트에서 보냈는지)를 붙인다.
 *  - Origin이 우리 주소와 다르면 "다른 사이트가 사용자 몰래 보낸 요청"으로 보고 막는다.
 *  - Origin이 아예 없으면(curl 같은 도구) 브라우저 공격이 아니므로 통과시킨다.
 * ------------------------------------------------------------------------- */
const foreignOrigin = (c: Context<AppEnv>) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD') return false; // 읽기 요청은 확인 안 함
  const origin = c.req.header('Origin');
  return !!origin && origin !== new URL(c.req.url).origin;
};

/* ---------------------------------------------------------------------------
 * 2) /api/auth/*  →  Better Auth
 *  Better Auth는 쿠키가 없는 요청(로그인·가입)에는 출처를 확인하지 않아서
 *  여기서 한 번 더 막는다. (테스트로 확인한 동작)
 * ------------------------------------------------------------------------- */
app.use('/api/auth/*', async (c, next) => {
  if (foreignOrigin(c)) return c.json({ error: '잘못된 요청입니다.' }, 403);
  await next();
});

/* ---------------------------------------------------------------------------
 * 프로필 이미지 (POST /api/auth/update-user 의 image)
 *  화면은 이미지를 256×256으로 줄여 data URL(문자열)로 보낸다.
 *  여기서 형식·크기를 검사한 뒤 KV("av/<id>")에 저장하고, Better Auth에는 주소 "/av/<id>"만 넘긴다.
 *  → user 테이블과 세션 응답이 가볍다. 바꾸거나 지우면 예전 이미지는 KV에서 지운다.
 *  Better Auth는 image 값을 검사하지 않으므로, data URL과 비우기(null) 말고는 받지 않는다 (아무 주소나 넣지 못하게).
 *  KV가 없으면 예전처럼 data URL을 user.image 칸에 그대로 저장한다.
 * ------------------------------------------------------------------------- */
const MAX_AVATAR_CHARS = 300_000; // 약 220KB. 256×256 JPEG는 보통 20~40KB
const AVATAR_RE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+=*)$/;
const avatarIdOf = (img: string | null | undefined) => /^\/av\/([A-Za-z0-9_-]{20,40})$/.exec(img || '')?.[1] || null;
app.post('/api/auth/update-user', async (c) => {
  const auth = c.get('auth');
  let body: Record<string, unknown> | null = null;
  try { body = await c.req.raw.clone().json(); } catch { /* 형식 오류는 Better Auth가 처리 */ }
  if (!body || typeof body !== 'object' || !('image' in body)) return auth.handler(c.req.raw); // 이름 바꾸기 등
  const img = body.image;
  const m = typeof img === 'string' && img.length <= MAX_AVATAR_CHARS ? AVATAR_RE.exec(img) : null;
  if (img !== null && img !== '' && !m) return c.json({ error: '프로필 이미지는 PNG·JPG·WEBP 형식이고 220KB 이하여야 합니다.' }, 400);
  if (!c.env.BLOBS) return auth.handler(c.req.raw);

  const s = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ error: '로그인이 필요합니다.' }, 401);
  const oldId = avatarIdOf(s.user.image);
  let newId: string | null = null;
  if (m) {
    const bytes = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
    const type = sniff(bytes);
    if (!type || type === 'image/gif') return c.json({ error: '프로필 이미지는 PNG·JPG·WEBP 형식이어야 합니다.' }, 400);
    newId = randomToken(18);
    await c.env.BLOBS.put(`av/${newId}`, bytes, { metadata: { type, userId: s.user.id } });
  }
  body.image = newId ? `/av/${newId}` : null;
  const headers = new Headers(c.req.raw.headers);
  headers.delete('content-length');
  const res = await auth.handler(new Request(c.req.raw.url, { method: 'POST', headers, body: JSON.stringify(body) }));
  if (res.ok) {
    if (oldId && oldId !== newId) c.executionCtx.waitUntil(c.env.BLOBS.delete(`av/${oldId}`));
    // 화면이 새 주소를 알 수 있게 응답에 image를 붙인다
    let data: Record<string, unknown> = {};
    try { data = await res.clone().json(); } catch { /* 본문 없음 */ }
    const out = new Response(JSON.stringify({ ...data, image: body.image }), res);
    out.headers.set('Content-Type', 'application/json');
    out.headers.delete('content-length');
    return out;
  }
  if (newId) c.executionCtx.waitUntil(c.env.BLOBS.delete(`av/${newId}`));
  return res;
});

// 가입·로그인·로그아웃·세션 조회 등 /api/auth/ 아래 주소는 전부 Better Auth가 알아서 처리
app.on(['GET', 'POST'], '/api/auth/*', (c) => c.get('auth').handler(c.req.raw));

/* ---------------------------------------------------------------------------
 * 쓰기 요청 보호 (CSRF 방지)
 *  같은 사이트에서 왔는지 + 우리 화면만 붙이는 헤더(X-Requested-With: knotes)가 있는지 본다.
 *  다른 사이트는 이 헤더를 붙여서 우리 서버로 요청을 보낼 수 없다(브라우저가 막음).
 * ------------------------------------------------------------------------- */
const sameOrigin = createMiddleware<AppEnv>(async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    if (foreignOrigin(c) || c.req.header('X-Requested-With') !== 'knotes') {
      return c.json({ error: '잘못된 요청입니다.' }, 403);
    }
  }
  await next();
});

/* ---------------------------------------------------------------------------
 * 로그인 확인
 *  쿠키의 세션을 Better Auth로 확인하고, 로그인한 사용자를 c.set('user')에 넣어 둔다.
 *  뒤에서 실행되는 메모 API는 c.get('user').id 로 "누구의 메모인지"를 안다.
 * ------------------------------------------------------------------------- */
const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const result = await c.get('auth').api.getSession({ headers: c.req.raw.headers });
  if (!result) return c.json({ error: '로그인이 필요합니다.' }, 401);
  c.set('user', result.user);
  c.set('session', result.session);
  await next();
});

/* ---------------------------------------------------------------------------
 * 로그인 없이 쓰는 API (설정, 비밀번호 재설정 요청, 공유 링크)
 *  비밀번호 재설정 요청은 POST라 다른 사이트에서 몰래 보내지 못하게 출처·헤더를 확인한다
 * ------------------------------------------------------------------------- */
app.use('/api/password-reset', sameOrigin);
app.route('/api', publicApi);

/* ---------------------------------------------------------------------------
 * 3), 4) notes API 연결
 * ------------------------------------------------------------------------- */
app.use('/api/data', requireUser);                // 불러오기: 로그인만 확인
app.use('/api/sync', sameOrigin, requireUser);    // 저장: 출처·헤더 확인 → 로그인 확인
app.use('/api/notes/*', sameOrigin, requireUser); // 버전 기록·공유 링크
app.use('/api/images', sameOrigin, requireUser);  // 이미지 올리기
app.use('/api/files', sameOrigin, requireUser);   // 파일 보관함 목록·올리기
app.use('/api/files/*', sameOrigin, requireUser); //             내려받기·삭제
app.route('/api', notes);                         // 실제 처리는 src/routes/notes.ts
app.route('/api', images);                        //              src/routes/images.ts
app.route('/api', files);                         //              src/routes/files.ts

/* ---------------------------------------------------------------------------
 * 본문 이미지 파일 (로그인 불필요, 추측할 수 없는 주소) → src/routes/images.ts
 * ------------------------------------------------------------------------- */
app.get('/img/:id', (c) => serveImage(c.env, c.req.param('id'), c.req.raw));
app.get('/av/:id', (c) => serveBlob(c.env, 'av/', c.req.param('id'), c.req.raw)); // 프로필 이미지

/* ---------------------------------------------------------------------------
 * 공유 링크 화면: /s/<token> 으로 들어오면 index.html을 내보내고,
 * 화면 코드가 주소를 보고 읽기 전용 화면을 그린다. 검색엔진에는 올리지 않는다.
 *  (Worker가 만든 응답에는 _headers 파일의 보안 헤더가 붙지 않아서 여기서 같은 값을 붙인다)
 * ------------------------------------------------------------------------- */
const PAGE_SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer', // 공유 링크 주소(토큰)가 다른 사이트로 새지 않게
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Robots-Tag': 'noindex',
};
app.get('/s/:token', async (c) => {
  const page = await c.env.ASSETS.fetch(new Request(new URL('/', c.req.url)));
  const res = new Response(page.body, page);
  for (const [k, v] of Object.entries(PAGE_SECURITY_HEADERS)) res.headers.set(k, v);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});

/* ---------------------------------------------------------------------------
 * 화면 안의 다른 페이지 (위쪽 navbar): 주소만 다르고 같은 index.html을 내보낸다.
 *  화면 코드(web/src/router.js)가 주소를 보고 그 페이지를 보여 준다. 새 페이지는 양쪽에 함께 추가한다
 * ------------------------------------------------------------------------- */
const PAGES = ['/market'];
for (const p of PAGES) app.get(p, (c) => c.env.ASSETS.fetch(new Request(new URL('/', c.req.url), c.req.raw)));

/* ---------------------------------------------------------------------------
 * 그 밖의 주소
 *  - /api/ 아래인데 없는 주소 → 404 JSON
 *  - 그 외 → 화면 파일로 넘긴다 (정적 파일은 보통 Cloudflare가 먼저 처리하므로 드물게만 옴)
 * ------------------------------------------------------------------------- */
app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: '없는 주소입니다.' }, 404) : c.env.ASSETS.fetch(c.req.raw)));

/* ---------------------------------------------------------------------------
 * 오류 처리
 *  - HTTPException(우리가 일부러 던진 오류: 400, 413 등) → 그 메시지를 그대로 화면에 전달
 *  - 그 밖의 예상 못 한 오류 → 로그에 남기고(npx wrangler tail로 확인) 일반 안내만 보냄
 * ------------------------------------------------------------------------- */
app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: '서버 오류가 발생했습니다. 잠시 뒤 다시 시도하세요.' }, 500);
});

/* ---------------------------------------------------------------------------
 * 내보내기
 *  - fetch     : 요청마다 호출 (Hono 앱)
 *  - scheduled : wrangler.jsonc의 triggers.crons 시각마다 호출 (정리 작업)
 * ------------------------------------------------------------------------- */
export default {
  fetch: app.fetch,
  scheduled: (_event, env, ctx) => { ctx.waitUntil(cleanup(env)); },
} satisfies ExportedHandler<Env>;
