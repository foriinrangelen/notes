/* ============================================================================
 *  작은 공용 도우미
 * ============================================================================
 *  current()      지금 고른 note
 *  esc()          HTML에 넣을 글자 이스케이프 (< > & " ')
 *  fmtDate/rel    날짜 표시 ("2026년 12월 4일", "3분 전")
 *  docHtml(n)     보기 · 출력용 HTML (일반 문서는 제목 + 날짜를 앞에 붙인다)
 *  noteName(n)    목록 · 알림에 쓰는 이름 (제목, 없으면 첫 줄)
 *  footLabel(n)   바닥글 "자동"일 때 쓰는 글자 (제목, 빈 문서는 첫 줄)
 * ========================================================================== */
import { S } from './store.js';
import { state } from './base.js';
import { fragment } from '../lib/sanitize.js';

/* ---------- Helpers ---------- */
export function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
// 지금 고른 note (없으면 null)
export function current() { return S.notes.find((n) => n.id === state.selectedId) || null; }
// 날짜 → "2026년 12월 4일"
export function fmtDate(ts) { return new Date(ts).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }); }
// 시각 → "방금 전 / 3분 전 / 2시간 전 …"
export function rel(ts) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return '방금 전';
  if (m < 60) return m + '분 전';
  const h = Math.floor(m / 60);
  if (h < 24) return h + '시간 전';
  const d = Math.floor(h / 24);
  if (d < 7) return d + '일 전';
  return new Date(ts).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}
// 보기 · 출력용 HTML. 일반 문서는 제목 · 날짜를 앞에 붙이고, 빈 문서(blank)는 본문만
export function docHtml(n) {
  if (n.layout === 'blank') return n.html || '';
  return `<h1 class="doc-title">${esc(n.title || '제목 없음')}</h1><div class="doc-meta">${fmtDate(n.updatedAt)}</div>` + (n.html || '');
}
// 본문의 첫 줄 글자 (40자까지)
function firstText(html) {
  for (const el of fragment(html).children) { const t = el.textContent.replace(/\s+/g, ' ').trim(); if (t) return t.slice(0, 40); }
  return '';
}
// 목록·출력 파일 이름에 쓰는 이름. 빈 문서는 제목이 없으니 첫 줄을 쓴다
export function noteName(n) { return n.title || (n.layout === 'blank' ? firstText(n.html) || '빈 문서' : '제목 없음'); }
// 바닥글 '자동'일 때 각 장 아래쪽에 찍히는 제목. 빈 문서는 제목 칸이 없으니 첫 줄(목록에 보이는 이름)을 쓴다
export function footLabel(n) { return n.title || (n.layout === 'blank' ? firstText(n.html) : '제목 없음'); }
