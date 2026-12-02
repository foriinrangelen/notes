/**
 * ============================================================================
 *  서버 진입점 (Cloudflare Workers + Hono)
 * ============================================================================
 *
 *  브라우저의 모든 요청은 Cloudflare Worker 하나로 들어온다.
 *
 *    요청 주소              누가 처리하나
 *    ─────────────────────  ────────────────────────────────────────────────
 *    /, /index.html 등      Cloudflare가 knowledge-notes/ 폴더의 파일을 바로 내보냄
 *                           (이 코드는 실행되지 않음 → 무료·빠름)
 *    /api/auth/*            Better Auth (가입·로그인·로그아웃·세션·비밀번호 변경)
 *    /api/data              내 메모·그룹 불러오기          ┐ 로그인해야 쓸 수 있음
 *    /api/sync              바뀐 메모 저장                ┘
 *
 *  처리 순서(미들웨어)
 *    1) /api/* 공통    : 요청마다 Better Auth 인스턴스를 만들어 둔다 + 응답 캐시 금지
 *    2) /api/auth/*   : 다른 사이트에서 온 요청이면 막고, 나머지는 Better Auth에 넘긴다
 *    3) /api/sync     : 같은 사이트 + 전용 헤더 확인(CSRF 방지) → 로그인 확인 → 저장
 *    4) /api/data     : 로그인 확인 → 불러오기
 *
 *  관련 파일
 *    src/auth/index.ts      Better Auth 설정
 *    src/routes/notes.ts    메모 API (/api/data, /api/sync)
 *    src/db/schema.ts       DB 테이블 정의
 * ============================================================================
 */
import { Hono, type Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { createAuth } from './auth';
import { notes } from './routes/notes';
import type { AppEnv } from './types';

// Hono 앱. <AppEnv>로 env(바인딩)와 요청별 값(c.get/c.set)의 타입을 알려 준다
const app = new Hono<AppEnv>();

/* ---------------------------------------------------------------------------
 * 1) /api/* 공통 처리
 * ------------------------------------------------------------------------- */
app.use('/api/*', async (c, next) => {
  // Workers는 D1 같은 바인딩을 요청 안에서만 쓸 수 있어서, Better Auth도 요청마다 만든다.
  // 현재 접속 주소(origin)를 넘겨서 쿠키·출처 확인의 기준으로 삼는다.
  c.set('auth', createAuth(c.env, new URL(c.req.url).origin));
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
 * 프로필 이미지 검사 (POST /api/auth/update-user 의 image)
 *  Better Auth는 image 값을 검사하지 않고 그대로 저장한다.
 *  화면은 이미지를 256×256으로 줄여 data URL(문자열)로 보내므로,
 *  "이미지 data URL이거나 비우기(null)"만 받고 크기도 제한한다.
 *  (별도 저장소(R2) 없이 user.image 칸에 바로 저장하는 방식)
 * ------------------------------------------------------------------------- */
const MAX_AVATAR_CHARS = 300_000; // 약 220KB. 256×256 JPEG는 보통 20~40KB
const AVATAR_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
app.post('/api/auth/update-user', async (c, next) => {
  let body: { image?: unknown } = {};
  try { body = await c.req.raw.clone().json(); } catch { /* 형식 오류는 Better Auth가 처리 */ }
  if (body && 'image' in body && body.image !== null && body.image !== '') {
    const img = body.image;
    if (typeof img !== 'string' || img.length > MAX_AVATAR_CHARS || !AVATAR_RE.test(img)) {
      return c.json({ error: '프로필 이미지는 PNG·JPG·WEBP 형식이고 220KB 이하여야 합니다.' }, 400);
    }
  }
  await next();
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
 * 3), 4) 메모 API 연결
 * ------------------------------------------------------------------------- */
app.use('/api/data', requireUser);             // 불러오기: 로그인만 확인
app.use('/api/sync', sameOrigin, requireUser); // 저장: 출처·헤더 확인 → 로그인 확인
app.route('/api', notes);                      // 실제 처리는 src/routes/notes.ts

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

// Cloudflare Workers는 export default 된 객체의 fetch()를 요청마다 호출한다 (Hono 앱이 fetch를 가지고 있음)
export default app;
