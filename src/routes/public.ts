/**
 * ============================================================================
 *  로그인 없이 쓰는 API
 * ============================================================================
 *
 *  GET  /api/config                  화면이 켤 기능을 알려 준다 { passwordReset, images }
 *  POST /api/password-reset          비밀번호 재설정 메일 요청 { login: 아이디 또는 이메일 }
 *                                    가입 여부와 상관없이 항상 같은 응답을 준다 (가입 여부를 알아낼 수 없게)
 *  GET  /api/public/share/:token     공유 링크로 연 note (읽기 전용). 링크를 끊었거나 휴지통이면 404
 * ============================================================================
 */
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import * as schema from '../db/schema';
import { note, share, user } from '../db/schema';
import { canSendMail } from '../mail';
import type { AppEnv } from '../types';

const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;

export const publicApi = new Hono<AppEnv>();

/* GET /api/config */
publicApi.get('/config', (c) => c.json({
  passwordReset: canSendMail(c.env, new URL(c.req.url).origin), // 메일을 보낼 수 있을 때만 "비밀번호를 잊으셨나요?"를 보여 준다
  images: !!c.env.BLOBS,                                         // 이미지를 KV에 올릴 수 있는지 (없으면 본문에 넣는다)
  files: !!c.env.BLOBS,                                          // 파일 보관함을 쓸 수 있는지 (KV가 있어야 함)
}));

/* POST /api/password-reset
 *  로그인은 아이디로 하므로 아이디로도 요청할 수 있게 한다. 아이디면 이메일을 찾아서 Better Auth에 넘긴다.
 *  Better Auth의 /request-password-reset 주소로 요청을 다시 보내서, 그쪽의 IP별 시도 제한(1시간 5번)이 그대로 적용되게 한다. */
publicApi.post('/password-reset', async (c) => {
  let body: { login?: unknown } = {};
  try { body = await c.req.json(); } catch { /* 빈 요청 */ }
  const login = String(body.login ?? '').trim().slice(0, 254);
  const ok = c.json({ ok: true });
  if (!login) return ok;

  let email = login;
  if (!login.includes('@')) { // 아이디로 요청: 소문자로 저장되어 있으므로 소문자로 찾는다
    const db = drizzle(c.env.DB, { schema });
    const [u] = await db.select({ email: user.email }).from(user).where(eq(user.username, login.toLowerCase())).limit(1);
    if (!u) return ok; // 없는 아이디여도 같은 응답
    email = u.email;
  }

  const origin = new URL(c.req.url).origin;
  const headers = new Headers(c.req.raw.headers); // cf-connecting-ip(시도 제한 기준)와 쿠키를 그대로 넘긴다
  headers.set('Content-Type', 'application/json');
  headers.set('Origin', origin);
  headers.delete('Content-Length');
  const res = await c.get('auth').handler(new Request(`${origin}/api/auth/request-password-reset`, {
    method: 'POST', headers, body: JSON.stringify({ email, redirectTo: `${origin}/?reset=1` }),
  }));
  if (res.status === 429) return c.json({ error: '요청이 너무 많습니다. 잠시 뒤 다시 시도하세요.' }, 429);
  return ok;
});

/* GET /api/public/share/:token */
publicApi.get('/public/share/:token', async (c) => {
  const token = c.req.param('token');
  if (!TOKEN_RE.test(token)) return c.json({ error: '없는 링크입니다.' }, 404);
  const db = drizzle(c.env.DB, { schema });
  const [row] = await db.select({
    title: note.title, html: note.html, layout: note.layout, margin: note.margin, lineHeight: note.lineHeight,
    header: note.header, footer: note.footer, pageNum: note.pageNum, updatedAt: note.updatedAt,
  }).from(share)
    .innerJoin(note, and(eq(note.userId, share.userId), eq(note.id, share.noteId)))
    .where(and(eq(share.token, token), isNull(note.deletedAt)))
    .limit(1);
  c.header('X-Robots-Tag', 'noindex'); // 검색엔진에 올라가지 않게
  if (!row) return c.json({ error: '링크가 끊겼거나 없는 note입니다.' }, 404);
  return c.json({ note: row });
});
