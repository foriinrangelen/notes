import { S } from '../core/store.js';
import { $ } from '../core/base.js';
import { setupEditorDom } from '../page/page-setup-dialog.js';
import { placeCaret, schedulePreview } from './edit-layout.js';
import { updateToolbarState } from './quick-input.js';
import { toast } from '../share/share-view.js';
import { hideImgSel } from './image-resize.js';

/* ---------- 편집 기록 (실행 취소 · 다시 실행) ----------
   브라우저 기본 실행 취소는 표 · 내어쓰기 · 이미지 크기 · 머리글처럼 코드가 직접 바꾼 내용을 기록하지 못한다.
   그래서 본문 상태(HTML + 커서 자리)를 직접 쌓아 두고 Ctrl+Z / Ctrl+Y(Ctrl+Shift+Z)와 막대의 되돌리기 버튼으로 오간다.
   글자 입력은 0.6초 쉬거나 2초가 지나거나 Enter를 치면 한 단계, 버튼 · 단축키로 바꾼 서식은 바로 한 단계 (afterEdit) */
export const hist = { stack: [], i: -1, timer: 0, since: 0, restoring: false };
const HIST_MAX = 200, HIST_CHARS = 30e6; // 단계 수 · 글자 수 한도 (넘으면 오래된 것부터 버림)
function nodePath(n) {
  const b = $('#edBody'), path = [];
  while (n && n !== b) { if (!n.parentNode) return null; path.unshift([...n.parentNode.childNodes].indexOf(n)); n = n.parentNode; }
  return n ? path : null;
}
const nodeAt = (path) => path.reduce((n, k) => (n ? n.childNodes[k] : null), $('#edBody'));
export function selSnap() {
  const b = $('#edBody'), s = getSelection();
  if (!b || !s.rangeCount || !b.contains(s.anchorNode) || !b.contains(s.focusNode)) return null;
  const a = nodePath(s.anchorNode), f = nodePath(s.focusNode);
  return a && f ? { a, ao: s.anchorOffset, f, fo: s.focusOffset } : null;
}
export function histReset() {
  clearTimeout(hist.timer); hist.timer = 0;
  const b = $('#edBody');
  hist.stack = b ? [{ html: b.innerHTML, sel: null }] : [];
  hist.i = hist.stack.length - 1;
}
export function histPush() { // 지금 본문을 한 단계로 남긴다 (바뀐 게 없으면 커서 자리만 갱신)
  clearTimeout(hist.timer); hist.timer = 0;
  const b = $('#edBody');
  if (!b || hist.restoring || hist.i < 0) return;
  const html = b.innerHTML, sel = selSnap(), cur = hist.stack[hist.i];
  if (cur.html === html) { if (sel) cur.sel = sel; return; }
  hist.stack.length = hist.i + 1; // 되돌린 뒤 새로 고치면 '다시 실행'할 단계는 버린다
  hist.stack.push({ html, sel });
  let total = hist.stack.reduce((n, e) => n + e.html.length, 0);
  while (hist.stack.length > 2 && (hist.stack.length > HIST_MAX || total > HIST_CHARS)) total -= hist.stack.shift().html.length;
  hist.i = hist.stack.length - 1;
}
export function histFlush() { if (hist.timer) histPush(); } // 입력 중이던 글자를 먼저 한 단계로
export function histLater() {
  if (!hist.timer) hist.since = Date.now();
  clearTimeout(hist.timer);
  hist.timer = Date.now() - hist.since > 2000 ? 0 : setTimeout(histPush, 600);
  if (!hist.timer) histPush();
}
export function histGo(d) {
  const b = $('#edBody');
  if (!b) return;
  histFlush();
  const j = hist.i + d, e = hist.stack[j];
  if (!e) { toast(d < 0 ? '더 되돌릴 내용이 없습니다.' : '다시 실행할 내용이 없습니다.'); return; }
  hist.i = j;
  hist.restoring = true;
  hideImgSel();
  b.innerHTML = e.html;
  setupEditorDom();
  e.html = b.innerHTML;
  b.focus({ preventScroll: true });
  const s = getSelection(), len = (n) => (n.nodeType === 3 ? n.length : n.childNodes.length);
  const a = e.sel && nodeAt(e.sel.a), f = e.sel && nodeAt(e.sel.f);
  try {
    if (a && f) s.setBaseAndExtent(a, Math.min(e.sel.ao, len(a)), f, Math.min(e.sel.fo, len(f)));
    else placeCaret(b.lastElementChild || b, false);
  } catch (err) { placeCaret(b.lastElementChild || b, false); }
  const el = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
  if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  S.savedRange = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
  hist.restoring = false;
  schedulePreview();
  updateToolbarState();
}
