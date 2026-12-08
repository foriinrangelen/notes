/**
 * ============================================================================
 *  본문 이미지 (Cloudflare Workers KV)
 * ============================================================================
 *
 *  POST /api/images   (로그인 필요)  이미지 파일을 그대로 본문(body)에 담아 보낸다
 *        Content-Type: image/png | image/jpeg | image/gif | image/webp, 5MB 이하
 *        응답: { id, url: "/img/<id>" }  → 화면은 본문에 <img src="/img/<id>">만 넣는다
 *  GET  /img/:id      (로그인 불필요)  이미지 파일
 *        id는 추측할 수 없는 24자 무작위 문자열이라, 주소를 아는 사람만 볼 수 있다.
 *        (공유 링크로 연 사람, 출력·PDF에서도 보여야 해서 로그인을 요구하지 않는다)
 *
 *  예전처럼 이미지를 본문 안에 data: 주소로 넣으면 note 하나 1.9MB 제한에 금방 닿고 저장할 때마다 다시 보내야 한다.
 *  KV에 따로 두면 note에는 주소만 남아서 가볍다. 키는 img/<id>, 형식은 KV 메타데이터에 둔다.
 *  (KV 무료: 저장 1GB를 파일 보관함·프로필 이미지와 나눠 씀, 쓰기 하루 1,000번, 읽기 하루 10만 번.
 *   한 번 받은 이미지는 브라우저·서비스 워커가 1년 동안 다시 쓰므로 읽기는 거의 늘지 않는다)
 *  어떤 note에도 쓰이지 않는 이미지는 매일 정리 작업이 지운다 → src/jobs/cleanup.ts
 * ============================================================================
 */
import { and, count, eq, sum } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import * as schema from '../db/schema';
import { image } from '../db/schema';
import type { AppEnv } from '../types';
import { randomToken } from './notes';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;     // 파일 하나 최대 5MB (화면이 보통 1600px로 줄여서 보낸다)
const MAX_USER_BYTES = 200 * 1024 * 1024;    // 사용자 한 명 최대 200MB (KV 무료 저장 1GB를 나눠 쓴다)
const MAX_USER_IMAGES = 5000;                // 사용자 한 명 최대 5000개
const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;
export const IMAGE_ID_RE = /^[A-Za-z0-9_-]{20,40}$/;

/** 파일 앞부분(매직 넘버)으로 진짜 이미지인지 확인한다. Content-Type만 믿으면 다른 파일을 이미지라고 속여 올릴 수 있다 */
export function sniff(b: Uint8Array): (typeof TYPES)[number] | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return null;
}

/* POST /api/images — 로그인·출처 확인은 src/index.ts의 미들웨어가 먼저 한다 */
export const images = new Hono<AppEnv>();
images.post('/images', async (c) => {
  if (!c.env.BLOBS) return c.json({ error: '이미지 저장소(KV)가 설정되지 않았습니다.' }, 503);
  const userId = c.get('user').id;
  if (Number(c.req.header('Content-Length') || 0) > MAX_IMAGE_BYTES) return c.json({ error: '이미지는 5MB까지 올릴 수 있습니다.' }, 413);
  const buf = new Uint8Array(await c.req.arrayBuffer());
  if (buf.byteLength > MAX_IMAGE_BYTES) return c.json({ error: '이미지는 5MB까지 올릴 수 있습니다.' }, 413);
  const type = sniff(buf);
  if (!type) return c.json({ error: 'PNG, JPG, GIF, WEBP 이미지만 올릴 수 있습니다.' }, 400);

  const db = drizzle(c.env.DB, { schema });
  const [usage] = await db.select({ n: count(), bytes: sum(image.size) }).from(image).where(eq(image.userId, userId));
  if (usage.n >= MAX_USER_IMAGES || Number(usage.bytes || 0) + buf.byteLength > MAX_USER_BYTES) {
    return c.json({ error: '이미지 저장 공간(200MB)을 다 썼습니다. 쓰지 않는 이미지가 든 notes를 정리해 주세요.' }, 413);
  }

  const id = randomToken(18); // 24자
  await c.env.BLOBS.put(`img/${id}`, buf, { metadata: { type, userId } });
  await db.insert(image).values({ id, userId, contentType: type, size: buf.byteLength, createdAt: Date.now() });
  return c.json({ id, url: `/img/${id}` });
});

/* 한 번 올린 이미지는 바뀌지 않으므로(바꾸면 새 id) 브라우저가 1년 동안 캐시해도 된다.
   ETag는 id 그대로라서, 브라우저가 이미 가진 이미지면 KV를 읽지 않고 304로 답한다 */
export async function serveBlob(env: Env, key: string, id: string, req: Request): Promise<Response> {
  if (!IMAGE_ID_RE.test(id) || !env.BLOBS) return new Response('Not found', { status: 404 });
  const etag = `"${id}"`;
  const headers = new Headers({
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',          // 이미지가 아닌 것으로 해석하지 않게
    'Content-Security-Policy': "default-src 'none'; sandbox",
    ETag: etag,
  });
  if (req.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
  const { value, metadata } = await env.BLOBS.getWithMetadata<{ type?: string }>(key + id, 'stream');
  if (!value) return new Response('Not found', { status: 404 });
  headers.set('Content-Type', metadata?.type || 'application/octet-stream');
  return new Response(value, { headers });
}
/* GET /img/:id */
export const serveImage = (env: Env, id: string, req: Request) => serveBlob(env, 'img/', id, req);

/** 정리 작업용: 이미지 행과 KV의 파일을 함께 지운다 */
export async function deleteImage(env: Env, userId: string, id: string) {
  await env.BLOBS.delete(`img/${id}`);
  await drizzle(env.DB, { schema }).delete(image).where(and(eq(image.userId, userId), eq(image.id, id)));
}
