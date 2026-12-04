/* ============================================================================
 *  편집 화면의 쪽 표시 · 커서 · 명령 실행
 * ============================================================================
 *  updatePreview()   본문을 재서 쪽 나눔을 계산하고 화면에 표시한다
 *                      - 캐러셀 편집: layoutSide() → 장 시작 블록에 data-pgbreak, 뒤에 빈 A4 용지
 *                      - 한 장으로 편집: 다음 장 시작 위치에 주황 점선 (#markers)
 *  schedulePreview() 글자를 칠 때마다 부른다 → 잠시 뒤 updatePreview() (블록 수가 바뀌면 바로)
 *  afterEdit()       코드로 본문을 바꾼 뒤 꼭 부른다: 정리 + 쪽 표시 + 막대 상태 + 편집 기록 한 단계
 *  exec(cmd, val)    브라우저 서식 명령(document.execCommand) 실행 + afterEdit
 *  selClosest / placeCaret / restoreRange  커서 근처 요소 찾기 · 커서 놓기 · 막대 누르기 전 선택 되살리기
 *
 *  주의: data-pgbreak는 화면 표시용이라 저장하지 않는다 (sanitizer가 버림).
 *        Enter로 새 문단이 생기면 브라우저가 이 속성까지 복사하므로 바로 다시 계산한다 (CLAUDE.md 12장).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, mobile, state } from '../core/base.js';
import { updateStatus } from '../account/account.js';
import { docHtml, footLabel } from '../core/helpers.js';
import { marginMm } from '../page/page-settings.js';
import { paginate, renderSheets, waitImages } from '../page/paginate.js';
import { carGo, carMark, followCaret } from '../view/carousel.js';
import { draft, editorOpen } from './editor.js';
import { setupEditorDom } from '../page/page-setup-dialog.js';
import { histFlush, histPush } from './history.js';
import { updateToolbarState } from './quick-input.js';

// 편집 중에는 측정 결과로 "다음 장 시작" 위치에 점선을 그린다
export function updatePreview(retry) {
  if (!state.editing || !editorOpen()) return;
  const d = draft();
  const html = docHtml(d), blank = d.layout === 'blank';
  const r = paginate(html, blank, d);
  $('#pageInfo').textContent = `A4 · ${r.pages.length}쪽`;
  updateStatus();
  $('#edBody').querySelectorAll('[data-pgbreak]').forEach((el) => el.removeAttribute('data-pgbreak'));
  if ($('#editWrap').classList.contains('side')) { $('#markers').innerHTML = ''; layoutSide(r, d, blank); }
  else {
    // 한 장으로: 다음 장이 시작되는 곳에 점선. A4 폭이면 잰 위치 그대로, 좁은 화면(용지 폭이 A4가 아니라 글이 다시 흐름)은
    // paginate()가 정한 "그 장의 첫 블록(목록 · 표는 행)" 바로 위에 긋는다
    const MM = S.SHEET_W / 210, paper = $('#editPaper'), kids = $('#edBody').children, off = blank ? 0 : 2;
    const narrow = mobile() && r.count - off === kids.length;
    const topIn = (el) => { let y = 0; while (el && el !== paper) { y += el.offsetTop; el = el.offsetParent; } return el ? y : null; };
    $('#markers').innerHTML = r.pages.slice(1).map((p, i) => {
      let y = marginMm(d) * MM + p.y - 1.6 * MM;
      const el = narrow ? pageStartEl(p.start, kids, off) : null, t = el && topIn(el);
      if (t) { // 앞 블록과의 사이 가운데에
        const prev = el.previousElementSibling, pb = prev && topIn(prev);
        y = pb !== null && pb !== undefined && prev ? Math.max(t - 24, (pb + prev.offsetHeight + t) / 2) : t - 5;
      }
      return `<div class="pmark" style="top:${y.toFixed(1)}px"><span>${i + 2}쪽</span></div>`;
    }).join('');
  }
  if (r.pending && !retry) waitImages(html, () => { if (state.editing) updatePreview(true); });
}
// 좌우 보기 편집: 출력과 같은 쪽 나눔이 되도록 paginate()가 정한 "다음 장 첫 블록(또는 목록 · 표의 행)"에서 단을 나누고,
// 실제로 생긴 단 수만큼 A4 용지(머리글 · 바닥글 · 쪽 번호 포함)를 뒤에 그린다
function layoutSide(r, d, blank) {
  const kids = $('#edBody').children, off = blank ? 0 : 2; // 측정 문서 앞에는 제목 · 날짜 두 블록이 더 있다
  sideKids = blockCount($('#edBody'));
  if (r.count - off === kids.length) { // 블록 수가 다르면(정리 중 합쳐진 블록 등) 표시 없이 브라우저가 나누게 둔다
    r.pages.slice(1).forEach(({ start }) => {
      if (!start || start.sub === -1 || start.k < off) return;
      let el = kids[start.k - off];
      if (!el || el.tagName !== start.tag) return;
      if (start.sub !== undefined) el = el.tagName === 'TABLE' ? el.rows[start.sub] : el.children[start.sub];
      if (el) el.setAttribute('data-pgbreak', '');
    });
  }
  const flow = $('#editPaper > .paper-flow'), gap = parseFloat(getComputedStyle(flow).columnGap) || 0;
  const n = Math.max(r.pages.length, Math.round((flow.scrollWidth + gap) / (flow.clientWidth + gap)) || 1);
  renderSheets($('#edSheets'), Array.from({ length: n }, () => ({ nodes: [] })), footLabel(d), false, d);
  const masks = $('#edMasks');
  if (masks.children.length !== n) masks.innerHTML = '<i></i>'.repeat(n);
  const wrap = $('#editWrap');
  wrap.style.width = `calc(${n} * 210mm + ${n - 1} * var(--gap) + 2 * var(--side-pad, 0px))`;
  if (!wrap.dataset.ready) { wrap.dataset.ready = '1'; carGo(S.carIdx, false); } else { carMark(); if (document.activeElement === $('#edBody')) followCaret(); } // 장이 늘어 커서가 새 장으로 갔으면 따라간다
}
// paginate()의 장 시작 { k, tag, sub } → 편집 본문의 그 요소 (맨 위 블록, 또는 나뉜 목록의 li · 표의 tr). 못 찾으면 null
function pageStartEl(start, kids, off) {
  if (!start || start.sub === -1 || start.k < off) return null;
  let el = kids[start.k - off];
  if (!el || el.tagName !== start.tag) return null;
  if (start.sub !== undefined) el = el.tagName === 'TABLE' ? el.rows[start.sub] : el.children[start.sub];
  return el || null;
}
let sideKids = -1; // 캐러셀 편집에서 장 나눔을 마지막으로 계산했을 때의 블록 수 (목록 항목 · 표 행 포함)
const blockCount = (b) => b.children.length + b.getElementsByTagName('li').length + b.getElementsByTagName('tr').length;
// 쪽 표시를 잠시 뒤 다시 계산하도록 예약
export function schedulePreview() {
  clearTimeout(S.previewTimer);
  // 캐러셀 편집: 블록 수가 바뀌면(Enter · 문단 합치기 · 붙여넣기 · 표 넣기) 바로 다시 계산한다.
  // 브라우저가 Enter로 새 문단을 만들 때 "여기서 새 장" 표시(data-pgbreak)까지 복사해서, 기다리면 새 줄이 다음 장으로 튀었다가 돌아온다
  const b = $('#edBody');
  if (state.editing && b && $('#editWrap.side') && blockCount(b) !== sideKids) { updatePreview(); return; }
  S.previewTimer = setTimeout(() => { if (state.editing) updatePreview(); }, 200);
}
// 커서에서 가장 가까운 sel(선택자) 요소 (편집 본문 안에서만)
export function selClosest(sel) {
  const b = $('#edBody');
  const s = getSelection();
  if (!b || !s.rangeCount) return null;
  let n = s.anchorNode;
  if (n && n.nodeType === 3) n = n.parentNode;
  const el = n && n.closest ? n.closest(sel) : null;
  return el && b.contains(el) ? el : null;
}
// el의 맨 앞(atStart) 또는 맨 뒤에 커서 놓기
export function placeCaret(el, atStart) {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(atStart);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
// 막대 버튼을 누르기 전의 선택 영역 되살리기
export function restoreRange() {
  const b = $('#edBody');
  b.focus({ preventScroll: true });
  if (S.savedRange && b.contains(S.savedRange.startContainer)) {
    const s = getSelection(); s.removeAllRanges(); s.addRange(S.savedRange);
  } else if (!b.contains(getSelection().anchorNode)) {
    placeCaret(b.lastElementChild || b, false);
  }
}
// 코드로 본문을 바꾼 뒤 부른다: 정리 + 쪽 표시 + 막대 상태 + 편집 기록
export function afterEdit() { setupEditorDom(); schedulePreview(); updateToolbarState(); histPush(); }
// 브라우저 서식 명령 실행 (styleWithCSS 켬) + afterEdit
export function exec(cmd, val = null) {
  histFlush();
  restoreRange();
  try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
  document.execCommand(cmd, false, val);
  afterEdit();
}
