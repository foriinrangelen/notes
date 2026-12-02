/**
 * ============================================================================
 *  메모 API  (src/index.ts에서 로그인 확인을 마친 뒤에만 실행된다)
 * ============================================================================
 *
 *  GET  /api/data
 *    내 메모·그룹 전체를 돌려준다.
 *    응답: { notes: Note[], groups: Group[] }  (목록에 보이는 순서대로 정렬됨)
 *
 *  POST /api/sync
 *    화면은 "마지막으로 서버에 보낸 상태"와 비교해서 바뀐 것만 보낸다.
 *    요청: {
 *      upserts: Note[],         새로 만들었거나 고친 메모 (있으면 덮어쓰고 없으면 추가)
 *      deletes: string[],       지운 메모 id
 *      order:   string[] | null 목록 순서가 바뀌었으면 전체 id 순서 (안 바뀌었으면 null)
 *      groups:  Group[] | null  그룹이 바뀌었으면 전체 그룹 목록 (안 바뀌었으면 null)
 *    }
 *    모든 변경은 D1 batch로 한 번에 실행된다. 하나라도 실패하면 전부 취소(트랜잭션).
 *
 *  메모 형태 (화면과 같음)
 *    Note  = { id, title, html, layout('blank'|'doc'), pinned, groupId, createdAt, updatedAt }
 *    Group = { id, name, collapsed }
 *    createdAt/updatedAt은 ms 단위 숫자(Date.now()).
 *
 *  보안
 *    - 모든 쿼리에 "user_id = 로그인한 사람"을 넣어서, 다른 사람의 메모는 읽지도 고치지도 못한다.
 *    - 크기·개수 제한을 넘거나 형식이 이상하면 400/413으로 거절한다.
 * ============================================================================
 */
import { and, asc, count, desc, eq } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import * as schema from '../db/schema';
import { note, noteGroup } from '../db/schema';
import type { AppEnv } from '../types';

/* ---------- 제한값 ---------- */
const MAX_NOTE_BYTES = 1_900_000;  // 메모 하나의 본문 최대 크기. D1 한 행 최대(2MB) 안쪽으로
const MAX_BODY_BYTES = 25_000_000; // 한 번에 보낼 수 있는 요청 크기
const MAX_NOTES = 5000;            // 사용자 한 명의 메모 최대 개수
const MAX_GROUPS = 200;            // 사용자 한 명의 그룹 최대 개수
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/; // note·그룹 id 형식 (화면이 만드는 id와 같은 규칙)

/* ---------- 쪽 설정 ---------- */
const MARGINS = ['normal', 'narrow', 'tight'] as const; // A4 여백: 보통 / 좁게 / 아주 좁게
type Margin = (typeof MARGINS)[number];
/** 줄 간격: 1.0 ~ 2.0 사이로 맞추고 소수 둘째 자리까지. 숫자가 아니면 기본값 1.7 */
const clampLineHeight = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.min(2, Math.max(1, n)) * 100) / 100 : 1.7;
};

/** 문자열의 실제 바이트 크기 (한글은 한 글자에 3바이트) */
const byteLen = (s: string) => new TextEncoder().encode(s).length;
/** 화면에 그대로 보여 줄 오류. src/index.ts의 onError가 { error: message }로 바꿔 보낸다 */
const fail = (status: 400 | 413, message: string) => new HTTPException(status, { message });

/** 화면에서 오는 값은 믿을 수 없으므로 전부 선택 항목으로 받고 아래에서 검사·정리한다 */
type NoteInput = {
  id: string; title?: string; html?: string; layout?: string; pinned?: boolean;
  groupId?: string | null; createdAt?: number; updatedAt?: number;
  margin?: string; lineHeight?: number;
};
type GroupInput = { id: string; name?: string; collapsed?: boolean };

export const notes = new Hono<AppEnv>();

/* ===========================================================================
 * GET /api/data — 내 메모·그룹 전체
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
      groupId: n.groupId, createdAt: n.createdAt, updatedAt: n.updatedAt,
      margin: n.margin, lineHeight: n.lineHeight,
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

  const db = drizzle(c.env.DB, { schema });
  const ops: BatchItem<'sqlite'>[] = []; // 마지막에 한꺼번에 실행할 쿼리 목록

  // 2) 추가·수정할 메모: 같은 (user_id, id)가 있으면 덮어쓰고, 없으면 새로 넣는다 (upsert)
  for (const n of upserts) {
    if (!n || !ID_RE.test(String(n.id))) throw fail(400, 'note 형식이 올바르지 않습니다.');
    const title = String(n.title ?? '').slice(0, 300);
    const html = String(n.html ?? '');
    if (byteLen(html) > MAX_NOTE_BYTES) throw fail(413, `"${title || '제목 없음'}" note가 너무 큽니다 (최대 약 1.9MB). 이미지를 줄여 주세요.`);
    const now = Date.now();
    // 덮어쓸 때 바뀌는 값들 (createdAt·sort는 덮어쓰지 않음)
    const values = {
      title,
      html, // HTML은 화면에서 표시할 때 다시 정리(sanitize)한다. 다른 사람에게는 보이지 않는다
      layout: n.layout === 'doc' ? 'doc' as const : 'blank' as const,
      pinned: !!n.pinned,
      groupId: n.groupId && ID_RE.test(String(n.groupId)) ? String(n.groupId) : null,
      margin: MARGINS.includes(n.margin as Margin) ? (n.margin as Margin) : ('normal' as const),
      lineHeight: clampLineHeight(n.lineHeight),
      updatedAt: Number(n.updatedAt) || now,
    };
    ops.push(db.insert(note)
      .values({ userId, id: String(n.id), createdAt: Number(n.createdAt) || now, ...values })
      .onConflictDoUpdate({ target: [note.userId, note.id], set: values }));
  }

  // 3) 지운 메모 (내 메모 중에서만)
  for (const id of deletes) {
    if (ID_RE.test(String(id))) ops.push(db.delete(note).where(and(eq(note.userId, userId), eq(note.id, String(id)))));
  }

  // 4) 목록 순서: 배열 순서대로 sort 칸에 0, 1, 2 ... 를 적는다
  order?.forEach((id, i) => {
    if (ID_RE.test(String(id))) ops.push(db.update(note).set({ sort: i }).where(and(eq(note.userId, userId), eq(note.id, String(id)))));
  });

  // 5) 그룹: 개수가 적어서 내 그룹을 모두 지우고 받은 목록으로 다시 채운다
  if (groups) {
    ops.push(db.delete(noteGroup).where(eq(noteGroup.userId, userId)));
    groups.forEach((g, i) => {
      if (g && ID_RE.test(String(g.id))) {
        ops.push(db.insert(noteGroup).values({ userId, id: String(g.id), name: String(g.name ?? '그룹').slice(0, 30), collapsed: !!g.collapsed, sort: i }));
      }
    });
  }
  if (!ops.length) return c.json({ ok: true }); // 바뀐 게 없음

  // 6) 개수 제한 확인 (지금 개수 + 추가 - 삭제가 한도를 넘는지 대략 확인)
  const [{ total }] = await db.select({ total: count() }).from(note).where(eq(note.userId, userId));
  if (total + upserts.length > MAX_NOTES + deletes.length) throw fail(413, 'notes는 5000개까지 저장할 수 있습니다.');

  // 7) 한 번에 실행. 중간에 실패하면 모두 취소된다
  await db.batch(ops as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  return c.json({ ok: true, savedAt: Date.now() });
});
