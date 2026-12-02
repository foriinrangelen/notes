/**
 * ============================================================================
 *  파일 보관함 (Cloudflare Workers KV) — 아무 파일이나 올려 두고 다른 기기에서 내려받는 임시 클라우드
 * ============================================================================
 *
 *  모두 로그인 필요, 쓰기(POST·DELETE)는 출처·전용 헤더도 확인 (src/index.ts의 미들웨어)
 *
 *  GET    /api/files       내 파일 목록 + 사용량
 *         응답: { files: [{ id, name, size, createdAt }], used, count, limits: { file, total, count } }
 *  POST   /api/files       파일 올리기. 파일 내용을 그대로 본문(body)에 담고,
 *                          이름은 X-File-Name 헤더에 encodeURIComponent로 넣는다 (한글 이름 때문)
 *         응답: { file: { id, name, size, createdAt } }
 *  GET    /api/files/:id   내려받기 (첨부 파일로 저장됨)
 *  DELETE /api/files/:id   삭제
 *
 *  실제 파일은 KV의 file/<userId>/<id>, DB(cloud_file)에는 이름·크기만 둔다.
 *  본문 이미지·프로필 이미지와 같은 KV를 쓴다 (KV 무료: 저장 1GB, 쓰기·삭제 하루 1,000번, 값 하나 25MB).
 * ============================================================================
 */
import { and, count, desc, eq, sum } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import * as schema from '../db/schema';
import { cloudFile } from '../db/schema';
import type { AppEnv } from '../types';
import { randomToken } from './notes';

const MAX_FILE_BYTES = 25 * 1024 * 1024;     // 파일 하나 최대 25MB (KV 값 하나의 한도)
const MAX_USER_BYTES = 700 * 1024 * 1024;    // 사용자 한 명 최대 700MB (KV 무료 저장 1GB를 이미지와 나눠 쓴다)
const MAX_USER_FILES = 500;                  // 사용자 한 명 최대 500개
const FILE_ID_RE = /^[A-Za-z0-9_-]{20,40}$/;

const LIMITS = { file: MAX_FILE_BYTES, total: MAX_USER_BYTES, count: MAX_USER_FILES };
const key = (userId: string, id: string) => `file/${userId}/${id}`;

/** 파일 이름 정리: 경로 구분자·제어 문자를 빼고 200자까지. 맥에서 온 한글(NFD)은 NFC로 합친다 */
function cleanName(raw: string | undefined) {
  let n = '';
  try { n = decodeURIComponent(raw || ''); } catch { n = ''; }
  n = n.normalize('NFC').replace(/[\u0000-\u001f\u007f/\\]/g, '_').trim().slice(0, 200);
  return n || 'file';
}

/** 내려받을 때 원래 이름으로 저장되게 한다. 한글 이름은 filename*(UTF-8)로, 옛 브라우저용으로 ASCII 이름도 함께 */
function disposition(name: string) {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const utf8 = encodeURIComponent(name).replace(/['()*]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

const db = (env: Env) => drizzle(env.DB, { schema });
const noStore = { error: '파일 저장소(KV)가 설정되지 않았습니다.' };

export const files = new Hono<AppEnv>();

/* GET /api/files */
files.get('/files', async (c) => {
  if (!c.env.BLOBS) return c.json(noStore, 503);
  const userId = c.get('user').id;
  const rows = await db(c.env)
    .select({ id: cloudFile.id, name: cloudFile.name, size: cloudFile.size, createdAt: cloudFile.createdAt })
    .from(cloudFile).where(eq(cloudFile.userId, userId)).orderBy(desc(cloudFile.createdAt));
  const used = rows.reduce((a, r) => a + r.size, 0);
  return c.json({ files: rows, used, count: rows.length, limits: LIMITS });
});

/* POST /api/files */
files.post('/files', async (c) => {
  if (!c.env.BLOBS) return c.json(noStore, 503);
  const userId = c.get('user').id;
  const len = Number(c.req.header('Content-Length') || NaN);
  if (!Number.isFinite(len) || len < 0) return c.json({ error: '파일 크기를 알 수 없습니다.' }, 411);
  if (len > MAX_FILE_BYTES) return c.json({ error: '파일 하나는 25MB까지 올릴 수 있습니다.' }, 413);

  const d = db(c.env);
  const [usage] = await d.select({ n: count(), bytes: sum(cloudFile.size) }).from(cloudFile).where(eq(cloudFile.userId, userId));
  if (usage.n >= MAX_USER_FILES) return c.json({ error: `파일은 ${MAX_USER_FILES}개까지 둘 수 있습니다. 쓰지 않는 파일을 지워 주세요.` }, 413);
  if (Number(usage.bytes || 0) + len > MAX_USER_BYTES) return c.json({ error: '보관함 공간(700MB)이 모자랍니다. 쓰지 않는 파일을 지워 주세요.' }, 413);

  const id = randomToken(18); // 24자
  const name = cleanName(c.req.header('X-File-Name'));
  const buf = await c.req.arrayBuffer(); // 25MB까지라 메모리에 받아도 된다 (Workers 메모리 128MB)
  if (buf.byteLength !== len) return c.json({ error: '파일을 다 받지 못했습니다. 다시 올려 주세요.' }, 400);
  await c.env.BLOBS.put(key(userId, id), buf, { metadata: { userId } });
  const file = { id, name, size: len, createdAt: Date.now() };
  await d.insert(cloudFile).values({ ...file, userId });
  return c.json({ file });
});

/* GET /api/files/:id — 내 파일만. 항상 "첨부 파일"로 내려보내서 브라우저가 열어 실행하지 않게 한다 */
files.get('/files/:id', async (c) => {
  const id = c.req.param('id');
  if (!c.env.BLOBS || !FILE_ID_RE.test(id)) return c.json({ error: '파일이 없습니다.' }, 404);
  const userId = c.get('user').id;
  const [row] = await db(c.env).select().from(cloudFile).where(and(eq(cloudFile.userId, userId), eq(cloudFile.id, id)));
  if (!row) return c.json({ error: '파일이 없습니다.' }, 404);
  const body = await c.env.BLOBS.get(key(userId, id), 'stream');
  if (!body) return c.json({ error: '파일이 없습니다.' }, 404);
  return new Response(body, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(row.size),
      'Content-Disposition': disposition(row.name),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
});

/* DELETE /api/files/:id */
files.delete('/files/:id', async (c) => {
  const id = c.req.param('id');
  if (!c.env.BLOBS || !FILE_ID_RE.test(id)) return c.json({ error: '파일이 없습니다.' }, 404);
  const userId = c.get('user').id;
  const d = db(c.env);
  const [row] = await d.select({ id: cloudFile.id }).from(cloudFile).where(and(eq(cloudFile.userId, userId), eq(cloudFile.id, id)));
  if (!row) return c.json({ error: '파일이 없습니다.' }, 404);
  await c.env.BLOBS.delete(key(userId, id));
  await d.delete(cloudFile).where(and(eq(cloudFile.userId, userId), eq(cloudFile.id, id)));
  return c.json({ ok: true });
});
