/**
 * ============================================================================
 *  notes API  (src/index.ts에서 로그인 확인을 마친 뒤에만 실행된다)
 * ============================================================================
 *
 *  GET  /api/data
 *    내 note·그룹 전체를 돌려준다 (휴지통에 있는 note 포함. deletedAt으로 구분).
 *    응답: { notes: Note[], groups: Group[] }  (목록에 보이는 순서대로 정렬됨)
 *
 *  POST /api/sync
 *    화면은 "마지막으로 서버에 보낸 상태"와 비교해서 바뀐 것만 보낸다.
 *    요청: {
 *      upserts: Note[],         새로 만들었거나 고친 note (있으면 덮어쓰고 없으면 추가)
 *                               휴지통에 넣기/꺼내기도 deletedAt만 바꾼 upsert로 온다
 *      deletes: string[],       완전히 지운 note id (휴지통 비우기·영구 삭제)
 *      order:   string[] | null 목록 순서가 바뀌었으면 전체 id 순서 (안 바뀌었으면 null)
 *      groups:  Group[] | null  그룹이 바뀌었으면 전체 그룹 목록 (안 바뀌었으면 null)
 *    }
 *    모든 변경은 D1 batch로 한 번에 실행된다. 하나라도 실패하면 전부 취소(트랜잭션).
 *    충돌 확인: upsert에 base(이 기기가 마지막으로 서버와 맞춘 그 note의 updatedAt)가 있으면, 서버 note의 updatedAt이
 *      그 값과 다르고(= 다른 기기가 그 사이에 저장함) 제목·본문도 다를 때 덮어쓰지 않고 응답의 conflicts에 서버 내용을 돌려준다.
 *      화면이 사용자에게 묻고(둘 다 남기기 / 내 것으로 덮어쓰기) base를 서버 값으로 바꿔 다시 보낸다 (2026-12-08).
 *    응답: { ok: true, savedAt?, conflicts: ConflictNote[] }  ConflictNote = 서버에 있는 그 note의 내용
 *    덮어쓰기 전의 내용은 버전 기록(note_version)에 남긴다 (10분에 한 번, note당 최근 20개).
 *
 *  GET  /api/notes/:id/versions        버전 목록 [{ id, title, savedAt, size }] (최근 것부터)
 *  GET  /api/notes/:id/versions/:vid   버전 하나의 내용 { title, html, margin, lineHeight, savedAt }
 *
 *  GET    /api/notes/:id/share         공유 링크 상태 { token | null }
 *  POST   /api/notes/:id/share         공유 링크 만들기 (이미 있으면 그대로) { token }
 *  DELETE /api/notes/:id/share         공유 링크 끊기
 *
 *  note 형태 (화면과 같음)
 *    Note  = { id, title, html, layout('blank'|'doc'), pinned, groupId, createdAt, updatedAt, deletedAt,
 *              margin, lineHeight, header, footer, pageNum }
 *    Group = { id, name, collapsed }
 *    시각은 모두 ms 단위 숫자(Date.now()).
 *
 *  보안
 *    - 모든 쿼리에 "user_id = 로그인한 사람"을 넣어서, 다른 사람의 note는 읽지도 고치지도 못한다.
 *    - 크기·개수 제한을 넘거나 형식이 이상하면 400/413으로 거절한다.
 * ============================================================================
 */
import { and, asc, count, desc, eq, inArray, max, notInArray } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import * as schema from '../db/schema';
import { note, noteGroup, noteVersion, share } from '../db/schema';
import type { AppEnv } from '../types';

/* ---------- 제한값 ---------- */
const MAX_NOTE_BYTES = 1_900_000;  // note 하나의 본문 최대 크기. D1 한 행 최대(2MB) 안쪽으로
const MAX_BODY_BYTES = 25_000_000; // 한 번에 보낼 수 있는 요청 크기
const MAX_NOTES = 5000;            // 사용자 한 명의 note 최대 개수 (휴지통 포함)
const MAX_GROUPS = 200;            // 사용자 한 명의 그룹 최대 개수
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/; // note·그룹 id 형식 (화면이 만드는 id와 같은 규칙)

/* ---------- 버전 기록 ---------- */
const VERSION_GAP_MS = 10 * 60 * 1000; // 같은 note는 10분에 한 번만 기록 (되돌리기 직전은 예외)
const MAX_VERSIONS = 20;               // note 하나당 남기는 기록 수
const MAX_VERSION_BYTES = 1_000_000;   // 이보다 큰 본문(이미지를 본문에 넣은 예전 note 등)은 기록하지 않는다

/* ---------- 쪽 설정 ---------- */
const MARGINS = ['normal', 'narrow', 'tight'] as const; // A4 여백: 보통 / 좁게 / 아주 좁게
type Margin = (typeof MARGINS)[number];
const PAGE_NUMS = ['total', 'plain', 'dash', 'none'] as const; // 쪽 번호: "1 / 3", "1", "- 1 -", 없음
type PageNum = (typeof PAGE_NUMS)[number];
/** 줄 간격: 1.0 ~ 3.0 사이로 맞추고 소수 둘째 자리까지. 숫자가 아니면 기본값 1.3 (화면 page-settings.js DEFAULT_LH와 같게) */
const clampLineHeight = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.min(3, Math.max(1, n)) * 100) / 100 : 1.3;
};
/** 머리글·바닥글 글자: 한 줄, 100자까지 */
const oneLine = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);

/** 문자열의 실제 바이트 크기 (한글은 한 글자에 3바이트) */
const byteLen = (s: string) => new TextEncoder().encode(s).length;
/** 화면에 그대로 보여 줄 오류. src/index.ts의 onError가 { error: message }로 바꿔 보낸다 */
const fail = (status: 400 | 404 | 413, message: string) => new HTTPException(status, { message });
/** D1은 쿼리 하나에 넣을 수 있는 값이 100개까지라 id 목록을 나눠서 묻는다 */
const chunks = <T,>(arr: T[], size = 50) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

/** 화면에서 오는 값은 믿을 수 없으므로 전부 선택 항목으로 받고 아래에서 검사·정리한다 */
type NoteInput = {
  id: string; title?: string; html?: string; layout?: string; pinned?: boolean;
  groupId?: string | null; createdAt?: number; updatedAt?: number; deletedAt?: number | null;
  margin?: string; lineHeight?: number; header?: string; footer?: string | null; pageNum?: string;
  snapshot?: boolean; // true면 10분 간격과 상관없이 덮어쓰기 전 내용을 기록 (버전 되돌리기)
  base?: number;      // 이 기기가 알고 있는 서버의 updatedAt (충돌 확인용, 없으면 확인하지 않음 = 새 note)
};
type GroupInput = { id: string; name?: string; collapsed?: boolean };
type DB = DrizzleD1Database<typeof schema>;

/** note를 완전히 지울 때 함께 지울 것들 (note, 버전 기록, 공유 링크) */
export const purgeNoteOps = (db: DB, userId: string, id: string): BatchItem<'sqlite'>[] => [
  db.delete(note).where(and(eq(note.userId, userId), eq(note.id, id))),
  db.delete(noteVersion).where(and(eq(noteVersion.userId, userId), eq(noteVersion.noteId, id))),
  db.delete(share).where(and(eq(share.userId, userId), eq(share.noteId, id))),
];

/** 추측할 수 없는 무작위 문자열 (공유 링크 토큰, 이미지 id) */
export function randomToken(bytes = 24) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const notes = new Hono<AppEnv>();

/* ===========================================================================
 * GET /api/data — 내 note·그룹 전체
 * ========================================================================= */
notes.get('/data', async (c) => {
  const userId = c.get('user').id; // requireUser 미들웨어가 넣어 둔 로그인 사용자
  const db = drizzle(c.env.DB, { schema });

  // 두 쿼리를 한 번의 왕복으로 실행
  const [rows, groups] = await db.batch([
    db.select().from(note).where(eq(note.userId, userId)).orderBy(asc(note.sort), desc(note.updatedAt)),
    db.select().from(noteGroup).where(eq(noteGroup.userId, userId)).orderBy(asc(noteGroup.sort)),
  ]);

  // DB 칼럼(user_id, sort 등) 중 화면에 필요한 것만 골라서 보낸다
  return c.json({
    notes: rows.map((n) => ({
      id: n.id, title: n.title, html: n.html, layout: n.layout, pinned: n.pinned,
      groupId: n.groupId, createdAt: n.createdAt, updatedAt: n.updatedAt, deletedAt: n.deletedAt,
      margin: n.margin, lineHeight: n.lineHeight, header: n.header, footer: n.footer, pageNum: n.pageNum,
    })),
    groups: groups.map((g) => ({ id: g.id, name: g.name, collapsed: g.collapsed })),
  });
});

/* ===========================================================================
 * POST /api/sync — 바뀐 것만 저장
 * ========================================================================= */
notes.post('/sync', async (c) => {
  const userId = c.get('user').id;

  // 1) 요청 읽기 (너무 크면 읽기 전에 거절)
  const len = Number(c.req.header('Content-Length') || 0);
  if (len > MAX_BODY_BYTES) throw fail(413, '요청이 너무 큽니다.');
  let body: { upserts?: unknown; deletes?: unknown; order?: unknown; groups?: unknown };
  try { body = await c.req.json(); } catch { throw fail(400, '요청 형식이 올바르지 않습니다.'); }

  const upserts = (Array.isArray(body.upserts) ? body.upserts : []) as NoteInput[];
  const deletes = (Array.isArray(body.deletes) ? body.deletes : []) as string[];
  const order = Array.isArray(body.order) ? (body.order as string[]) : null;
  const groups = Array.isArray(body.groups) ? (body.groups as GroupInput[]) : null;
  if (upserts.length > MAX_NOTES || deletes.length > MAX_NOTES || (order && order.length > MAX_NOTES)) throw fail(413, '한 번에 저장할 notes가 너무 많습니다.');
  if (groups && groups.length > MAX_GROUPS) throw fail(413, '그룹은 200개까지 만들 수 있습니다.');
  for (const n of upserts) if (!n || !ID_RE.test(String(n.id))) throw fail(400, 'note 형식이 올바르지 않습니다.');

  const db = drizzle(c.env.DB, { schema });
  const ops: BatchItem<'sqlite'>[] = []; // 마지막에 한꺼번에 실행할 쿼리 목록
  const now = Date.now();

  // 2) 버전 기록 준비: 덮어쓸 note의 지금 내용과 마지막 기록 시각을 미리 읽는다
  const ids = upserts.map((n) => String(n.id));
  type Existing = { id: string; title: string; html: string; layout: 'doc' | 'blank'; margin: Margin; lineHeight: number; header: string; footer: string | null; pageNum: PageNum; updatedAt: number };
  const existing = new Map<string, Existing>();
  const lastVersionAt = new Map<string, number>();
  for (const part of chunks(ids)) {
    const [rows, vers] = await db.batch([
      db.select({ id: note.id, title: note.title, html: note.html, layout: note.layout, margin: note.margin, lineHeight: note.lineHeight, header: note.header, footer: note.footer, pageNum: note.pageNum, updatedAt: note.updatedAt })
        .from(note).where(and(eq(note.userId, userId), inArray(note.id, part))),
      db.select({ noteId: noteVersion.noteId, last: max(noteVersion.createdAt) })
        .from(noteVersion).where(and(eq(noteVersion.userId, userId), inArray(noteVersion.noteId, part))).groupBy(noteVersion.noteId),
    ]);
    rows.forEach((r) => existing.set(r.id, r as Existing));
    vers.forEach((v) => lastVersionAt.set(v.noteId, Number(v.last) || 0));
  }

  // 3) 추가·수정할 note: 같은 (user_id, id)가 있으면 덮어쓰고, 없으면 새로 넣는다 (upsert)
  const conflicts: Existing[] = [];
  for (const n of upserts) {
    const id = String(n.id);
    const title = String(n.title ?? '').slice(0, 300);
    const html = String(n.html ?? '');
    const old = existing.get(id);
    // 충돌: 이 기기가 마지막으로 본 뒤 다른 기기가 저장했고 내용도 다르면 덮어쓰지 않는다
    if (old && typeof n.base === 'number' && old.updatedAt !== n.base && (old.title !== title || old.html !== html)) { conflicts.push(old); continue; }
    if (byteLen(html) > MAX_NOTE_BYTES) throw fail(413, `"${title || '제목 없음'}" note가 너무 큽니다 (최대 약 1.9MB). 이미지를 줄여 주세요.`);
    // 덮어쓸 때 바뀌는 값들 (createdAt·sort는 덮어쓰지 않음)
    const values = {
      title,
      html, // HTML은 화면에서 표시할 때 다시 정리(sanitize)한다
      layout: n.layout === 'doc' ? 'doc' as const : 'blank' as const,
      pinned: !!n.pinned,
      groupId: n.groupId && ID_RE.test(String(n.groupId)) ? String(n.groupId) : null,
      margin: MARGINS.includes(n.margin as Margin) ? (n.margin as Margin) : ('normal' as const),
      lineHeight: clampLineHeight(n.lineHeight),
      header: oneLine(n.header),
      footer: n.footer === null || n.footer === undefined ? null : oneLine(n.footer), // null = 자동(문서 제목)
      pageNum: PAGE_NUMS.includes(n.pageNum as PageNum) ? (n.pageNum as PageNum) : ('total' as const),
      updatedAt: Number(n.updatedAt) || now,
      deletedAt: Number(n.deletedAt) > 0 ? Number(n.deletedAt) : null, // 휴지통에 넣은 시각
    };

    // 내용(제목·본문)이 바뀌면 덮어쓰기 전 내용을 버전 기록에 남긴다
    const changed = old && (old.title !== title || old.html !== html) && (old.title || old.html);
    const due = n.snapshot === true || (lastVersionAt.get(id) || 0) < now - VERSION_GAP_MS;
    if (old && changed && due && byteLen(old.html) <= MAX_VERSION_BYTES) {
      ops.push(db.insert(noteVersion).values({
        userId, noteId: id, title: old.title, html: old.html, margin: old.margin, lineHeight: old.lineHeight,
        savedAt: old.updatedAt, createdAt: now,
      }));
      // 최근 MAX_VERSIONS개만 남긴다
      const keep = db.select({ id: noteVersion.id }).from(noteVersion)
        .where(and(eq(noteVersion.userId, userId), eq(noteVersion.noteId, id))).orderBy(desc(noteVersion.id)).limit(MAX_VERSIONS);
      ops.push(db.delete(noteVersion).where(and(eq(noteVersion.userId, userId), eq(noteVersion.noteId, id), notInArray(noteVersion.id, keep))));
    }

    ops.push(db.insert(note)
      .values({ userId, id, createdAt: Number(n.createdAt) || now, ...values })
      .onConflictDoUpdate({ target: [note.userId, note.id], set: values }));
  }

  // 4) 완전히 지운 note (내 note 중에서만). 버전 기록·공유 링크도 함께 지운다
  for (const id of deletes) {
    if (ID_RE.test(String(id))) ops.push(...purgeNoteOps(db, userId, String(id)));
  }

  // 5) 목록 순서: 배열 순서대로 sort 칸에 0, 1, 2 ... 를 적는다
  order?.forEach((id, i) => {
    if (ID_RE.test(String(id))) ops.push(db.update(note).set({ sort: i }).where(and(eq(note.userId, userId), eq(note.id, String(id)))));
  });

  // 6) 그룹: 개수가 적어서 내 그룹을 모두 지우고 받은 목록으로 다시 채운다
  if (groups) {
    ops.push(db.delete(noteGroup).where(eq(noteGroup.userId, userId)));
    groups.forEach((g, i) => {
      if (g && ID_RE.test(String(g.id))) {
        ops.push(db.insert(noteGroup).values({ userId, id: String(g.id), name: String(g.name ?? '그룹').slice(0, 30), collapsed: !!g.collapsed, sort: i }));
      }
    });
  }
  if (!ops.length) return c.json({ ok: true, conflicts }); // 바뀐 게 없음

  // 7) 개수 제한 확인 (지금 개수 + 새로 추가 - 삭제가 한도를 넘는지)
  const added = ids.filter((id) => !existing.has(id)).length;
  if (added) {
    const [{ total }] = await db.select({ total: count() }).from(note).where(eq(note.userId, userId));
    if (total + added > MAX_NOTES + deletes.length) throw fail(413, 'notes는 휴지통을 포함해 5000개까지 저장할 수 있습니다.');
  }

  // 8) 한 번에 실행. 중간에 실패하면 모두 취소된다
  await db.batch(ops as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  return c.json({ ok: true, savedAt: Date.now(), conflicts });
});

/* ===========================================================================
 * 버전 기록
 * ========================================================================= */
notes.get('/notes/:id/versions', async (c) => {
  const userId = c.get('user').id, id = c.req.param('id');
  if (!ID_RE.test(id)) throw fail(400, 'note 형식이 올바르지 않습니다.');
  const db = drizzle(c.env.DB, { schema });
  const rows = await db.select({ id: noteVersion.id, title: noteVersion.title, html: noteVersion.html, savedAt: noteVersion.savedAt })
    .from(noteVersion).where(and(eq(noteVersion.userId, userId), eq(noteVersion.noteId, id))).orderBy(desc(noteVersion.id));
  // 목록에는 본문 대신 크기와 첫 줄만 보낸다
  return c.json({
    versions: rows.map((v) => ({
      id: v.id, title: v.title, savedAt: v.savedAt, size: byteLen(v.html),
      preview: v.html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80),
    })),
  });
});

notes.get('/notes/:id/versions/:vid', async (c) => {
  const userId = c.get('user').id, id = c.req.param('id'), vid = Number(c.req.param('vid'));
  if (!ID_RE.test(id) || !Number.isInteger(vid)) throw fail(400, '요청 형식이 올바르지 않습니다.');
  const db = drizzle(c.env.DB, { schema });
  const [v] = await db.select().from(noteVersion)
    .where(and(eq(noteVersion.userId, userId), eq(noteVersion.noteId, id), eq(noteVersion.id, vid))).limit(1);
  if (!v) throw fail(404, '기록을 찾을 수 없습니다.');
  return c.json({ id: v.id, title: v.title, html: v.html, margin: v.margin, lineHeight: v.lineHeight, savedAt: v.savedAt });
});

/* ===========================================================================
 * 공유 링크 (읽기 전용)
 * ========================================================================= */
notes.get('/notes/:id/share', async (c) => {
  const userId = c.get('user').id, id = c.req.param('id');
  if (!ID_RE.test(id)) throw fail(400, 'note 형식이 올바르지 않습니다.');
  const db = drizzle(c.env.DB, { schema });
  const [s] = await db.select({ token: share.token }).from(share).where(and(eq(share.userId, userId), eq(share.noteId, id))).limit(1);
  return c.json({ token: s ? s.token : null });
});

notes.post('/notes/:id/share', async (c) => {
  const userId = c.get('user').id, id = c.req.param('id');
  if (!ID_RE.test(id)) throw fail(400, 'note 형식이 올바르지 않습니다.');
  const db = drizzle(c.env.DB, { schema });
  const [n] = await db.select({ deletedAt: note.deletedAt }).from(note).where(and(eq(note.userId, userId), eq(note.id, id))).limit(1);
  if (!n || n.deletedAt) throw fail(404, '저장된 note만 공유할 수 있습니다.');
  const [s] = await db.select({ token: share.token }).from(share).where(and(eq(share.userId, userId), eq(share.noteId, id))).limit(1);
  if (s) return c.json({ token: s.token });
  const token = randomToken(24); // 32자
  await db.insert(share).values({ token, userId, noteId: id, createdAt: Date.now() });
  return c.json({ token });
});

notes.delete('/notes/:id/share', async (c) => {
  const userId = c.get('user').id, id = c.req.param('id');
  if (!ID_RE.test(id)) throw fail(400, 'note 형식이 올바르지 않습니다.');
  const db = drizzle(c.env.DB, { schema });
  await db.delete(share).where(and(eq(share.userId, userId), eq(share.noteId, id)));
  return c.json({ ok: true });
});
