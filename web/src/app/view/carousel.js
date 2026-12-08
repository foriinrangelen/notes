/* ============================================================================
 *  캐러셀 (A4 장을 가로로 넘겨 보기)
 * ============================================================================
 *  carGo(i)     i번째 장을 가운데로 (desk를 가로 스크롤)
 *  carMark()    가운데 장 표시(.cur) · 아래 점 · 화살표 · "A4 · 2 / 4쪽" 갱신
 *  carStep(±1)  한 장 앞 / 뒤 (← →, 화살표, 밀기)
 *  carNav()     양옆 화살표 + 아래 점 HTML
 *  followCaret() 캐러셀 편집: 커서가 있는 장을 가운데로
 *  backBtn      휴대폰에서 목록으로 돌아가는 버튼 HTML
 *  지금 가운데 장 번호는 S.carIdx, 그 장을 보던 note는 S.carNote.
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { ICON, svg } from '../ui/icons.js';

/* ---------- 캐러셀 (좌우 보기) ----------
   carIdx = 가운데에 있는 장. 화살표 버튼 · 점 · ← →(보기 화면) · 트랙패드 가로 밀기 · 화면 밀기(터치)로 옮긴다.
   편집 화면은 커서가 있는 장이 가운데로 온다(followCaret). 옆 장을 누르면 그 장으로 */
// carIdx, carNote, followTimer: core/store.js의 S.… 로 옮김
export function carNav() { return `<div class="car-nav" id="carNav" hidden>
      <button type="button" class="car-arrow prev" data-car="prev" title="앞 장 (←)" aria-label="앞 장">${svg('<path d="M15 18l-6-6 6-6"/>')}</button>
      <button type="button" class="car-arrow next" data-car="next" title="다음 장 (→)" aria-label="다음 장">${svg('<path d="M9 18l6-6-6-6"/>')}</button>
      <div class="car-dots" id="carDots"></div>
    </div>`; }
const carSheets = () => [...document.querySelectorAll('#sheets.side > .sheet, #editWrap.side > #edSheets > .sheet')];
// 캐러셀이 가로로 스크롤되는 바탕 요소 (보기 · 편집 공통)
export function carDesk() { const w = $('#sheets.side') || $('#editWrap.side'); return w ? w.parentElement : null; }
// i번째 장을 가운데로. top = 보기 화면에서 넘길 때 그 장의 맨 위부터
export function carGo(i, smooth = true, top = false) {
  const sheets = carSheets(), desk = carDesk();
  if (!desk || !sheets.length || !desk.getClientRects().length) return false;
  S.carIdx = Math.max(0, Math.min(sheets.length - 1, i));
  const r = sheets[S.carIdx].getBoundingClientRect(), c = desk.getBoundingClientRect().left + desk.clientWidth / 2;
  const opt = { left: desk.scrollLeft + (r.left + r.right) / 2 - c, behavior: smooth ? 'smooth' : 'auto' };
  if (top) opt.top = 0;
  desk.scrollTo(opt);
  carMark();
  return true;
}
// 지금 장 표시: 가운데 장은 진하게, 점 · 화살표 · 위쪽 막대의 "2 / 4쪽"
export function carMark() {
  const sheets = carSheets(), nav = $('#carNav');
  const n = sheets.length;
  if (!n) { if (nav) nav.hidden = true; return; } // 캐러셀이 아닐 때(한 장으로 편집 등)는 보던 장 번호를 그대로 둔다
  S.carIdx = Math.max(0, Math.min(n - 1, S.carIdx));
  sheets.forEach((sh, k) => sh.classList.toggle('cur', k === S.carIdx));
  document.querySelectorAll('#edMasks > i').forEach((m, k) => m.classList.toggle('cur', k === S.carIdx));
  if (!nav) return;
  nav.hidden = n < 2 || !carDesk();
  if (nav.hidden) return;
  const dots = $('#carDots');
  if (dots.children.length !== n) dots.innerHTML = n > 30 ? '' : sheets.map((_, k) => `<button type="button" class="car-dot" data-car="${k}" aria-label="${k + 1}쪽"></button>`).join('');
  dots.hidden = n > 30;
  [...dots.children].forEach((d, k) => d.setAttribute('aria-current', String(k === S.carIdx)));
  nav.querySelector('.prev').disabled = S.carIdx === 0;
  nav.querySelector('.next').disabled = S.carIdx === n - 1;
  if (!state.editing && $('#pageInfo')) $('#pageInfo').textContent = `A4 · ${S.carIdx + 1} / ${n}쪽`;
}
// 한 장 앞(-1) / 뒤(+1)
export function carStep(d) { return carGo(S.carIdx + d, true, !state.editing); }
// 좌우 보기 편집: 커서가 있는 장을 가운데로
export function followCaret() {
  const wrap = $('#editWrap.side'), b = $('#edBody'), sel = getSelection();
  if (!wrap || !b || !sel.rangeCount || !b.contains(sel.focusNode)) return;
  let rc = sel.getRangeAt(0).getClientRects()[0];
  if (!rc) { const n = sel.focusNode, el = n.nodeType === 1 ? n : n.parentElement; rc = el.getBoundingClientRect(); }
  const sheets = carSheets(), desk = carDesk();
  const i = sheets.findIndex((sh) => { const q = sh.getBoundingClientRect(); return rc.left >= q.left - 1 && rc.left <= q.right + 1; });
  if (i < 0) return;
  const q = sheets[i].getBoundingClientRect(), c = desk.getBoundingClientRect().left + desk.clientWidth / 2;
  if (i !== S.carIdx || Math.abs((q.left + q.right) / 2 - c) > 2) carGo(i, true);
}

export const backBtn = `<button class="icon-btn back-btn" data-act="back" aria-label="목록으로">${ICON.back}</button>`;
