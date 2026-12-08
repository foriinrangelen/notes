/* ============================================================================
 *  note · 그룹 데이터 정리 (불러온 값 검사)
 * ============================================================================
 *  sanitizeNote / sanitizeGroup  서버 · 백업 파일 · 예전 저장본에서 온 값을 안전한 모양으로 맞춘다
 *                                (모르는 값은 기본값으로, 본문 HTML은 lib/sanitize.js로 정리)
 *  uid()                         새 id
 *  readLocalData / clearLocalData  계정이 생기기 전 이 브라우저에만 저장했던 notes (한 번 옮기고 지움)
 *  fixGroupRefs()                없는 그룹을 가리키는 note → 그룹 없음
 *  PAGE_NUMS / oneLine()         쪽 번호 모양 목록 · 한 줄 글자로 줄이기
 * ========================================================================== */
import { S } from '../core/store.js';
import { GROUPS_KEY, KEY, ORDER_KEY } from '../core/base.js';
import { canon, sanitizeHtml } from '../lib/sanitize.js';
import { mdToHtml } from '../lib/markdown.js';
import { DEFAULT_LH } from '../page/page-settings.js';

/* ---------- Storage ---------- */
export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
export const PAGE_NUMS = ['total', 'plain', 'dash', 'none']; // 쪽 번호: "1 / 3", "1", "- 1 -", 없음
// 줄바꿈 · 연속 공백을 한 칸으로, 100자까지
export function oneLine(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 100); }

// 불러온 note 값 검사: 모르는 값은 기본값, 본문은 HTML 정리. 이상하면 null
export function sanitizeNote(x) {
  if (!x || typeof x !== 'object') return null;
  const now = Date.now();
  const html = typeof x.html === 'string' ? sanitizeHtml(x.html) : (x.body ? sanitizeHtml(mdToHtml(String(x.body))) : '');
  const n = {
    id: String(x.id || uid()),
    title: String(x.title || ''),
    html: canon(html),
    layout: x.layout === 'blank' ? 'blank' : 'doc', // blank: 제목·날짜 머리 없이 빈 A4
    pinned: !!x.pinned,
    groupId: x.groupId ? String(x.groupId) : null,
    margin: ['normal', 'narrow', 'tight'].includes(x.margin) ? x.margin : 'normal', // A4 여백
    lineHeight: Math.min(3, Math.max(1, Number(x.lineHeight) || DEFAULT_LH)),               // 줄 간격
    header: oneLine(x.header),                                                        // 머리글 ('' = 없음)
    footer: x.footer === null || x.footer === undefined ? null : oneLine(x.footer),   // 바닥글 (null = 자동: 문서 제목, '' = 없음)
    pageNum: PAGE_NUMS.includes(x.pageNum) ? x.pageNum : 'total',                     // 쪽 번호 모양
    createdAt: Number(x.createdAt) || now,
    updatedAt: Number(x.updatedAt) || Number(x.createdAt) || now,
    deletedAt: Number(x.deletedAt) > 0 ? Number(x.deletedAt) : null,                  // 휴지통에 넣은 시각
  };
  return n.title || n.html ? n : null;
}
// 불러온 그룹 값 검사
export function sanitizeGroup(g) { return (g && g.id ? { id: String(g.id), name: String(g.name || '그룹').slice(0, 30), collapsed: !!g.collapsed } : null); }
// 서버 계정이 생기기 전, 이 브라우저에만 저장해 두었던 note·그룹 (계정으로 옮길 때 한 번 읽는다)
export function readLocalData() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const list = Array.isArray(raw) ? raw.map(sanitizeNote).filter(Boolean) : [];
    if (!localStorage.getItem(ORDER_KEY)) list.sort((a, b) => b.updatedAt - a.updatedAt);
    const g = JSON.parse(localStorage.getItem(GROUPS_KEY) || '[]');
    return { notes: list, groups: Array.isArray(g) ? g.map(sanitizeGroup).filter(Boolean) : [] };
  } catch (e) { return { notes: [], groups: [] }; }
}
// 예전 이 브라우저 저장본 지우기
export function clearLocalData() {
  try { [KEY, GROUPS_KEY, ORDER_KEY, 'knotes.auth', 'knotes.session', 'knotes.profile'].forEach((k) => localStorage.removeItem(k)); } catch (e) {}
}
// 없는 그룹을 가리키는 note는 그룹 없음으로
export function fixGroupRefs() {
  const ids = new Set(S.groups.map((g) => g.id));
  [...S.notes, ...S.trash].forEach((n) => { if (n.groupId && !ids.has(n.groupId)) n.groupId = null; });
}
