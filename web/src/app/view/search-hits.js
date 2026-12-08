/* ============================================================================
 *  검색어 강조 (보기 화면의 A4 용지 안)
 * ============================================================================
 *  2026-12-08 사용자 요청: 검색으로 찾은 note를 열면 그 말이 어디 있는지 보이게.
 *    markHits(root, q)   root 안 글자에서 q를 찾아 <mark class="hit">로 감싼다 (대소문자 무시). 찾은 수
 *    clearHits(root)     감싼 것을 푼다
 *    firstHitPage(box)   #sheets에서 처음 찾은 곳이 있는 장 번호 (없으면 -1)
 *    jumpToHit()         처음 찾은 곳이 있는 장으로 (이미 열린 note를 목록에서 다시 누를 때, notes/actions.js select)
 *    refreshHits()       검색 칸을 고칠 때: 지금 보기 화면의 강조만 다시 (장 이동 · 다시 그리기 없음)
 *  보기 화면을 그린 뒤(view/screens.js renderMain) 그려진 용지에만 칠한다 → 저장 · 편집 · 쪽 나눔과 상관없다.
 *  굵게 등으로 글자가 나뉜 곳(예: "가<b>나</b>")에 걸친 검색어는 칠하지 못한다 (검색 자체는 된다).
 * ========================================================================== */
import { $, state } from '../core/base.js';
import { carGo } from './carousel.js';

// root 안의 글자에서 q를 모두 <mark class="hit">로 감싼다. 찾은 수
export function markHits(root, q) {
  const needle = String(q || '').trim().toLowerCase();
  if (!root || !needle) return 0;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (t) => (t.parentElement && t.parentElement.closest('.sheet-head, .sheet-foot, mark.hit') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  for (let t = w.nextNode(); t; t = w.nextNode()) if (t.nodeValue.toLowerCase().includes(needle)) nodes.push(t);
  let count = 0;
  for (const t of nodes) {
    const text = t.nodeValue, low = text.toLowerCase(), frag = document.createDocumentFragment();
    let i = 0, j;
    while ((j = low.indexOf(needle, i)) >= 0) {
      if (j > i) frag.appendChild(document.createTextNode(text.slice(i, j)));
      const m = document.createElement('mark');
      m.className = 'hit';
      m.textContent = text.slice(j, j + needle.length);
      frag.appendChild(m);
      i = j + needle.length; count++;
    }
    if (i < text.length) frag.appendChild(document.createTextNode(text.slice(i)));
    t.replaceWith(frag);
  }
  return count;
}
// 강조 풀기
export function clearHits(root) {
  if (!root) return;
  const parents = new Set();
  root.querySelectorAll('mark.hit').forEach((m) => { parents.add(m.parentNode); m.replaceWith(document.createTextNode(m.textContent)); });
  parents.forEach((p) => p && p.normalize());
}
// 처음 찾은 곳이 있는 장 번호 (0부터, 없으면 -1)
export function firstHitPage(box) {
  const m = box && box.querySelector('mark.hit');
  return m ? [...box.children].indexOf(m.closest('.sheet')) : -1;
}
// 지금 보기 화면에서 처음 찾은 곳이 있는 장으로 간다 (목록에서 이미 열려 있는 note를 다시 눌렀을 때)
export function jumpToHit() {
  const box = $('#sheets'), page = firstHitPage(box);
  if (page < 0 || state.editing) return;
  if (box.classList.contains('side')) carGo(page, true);
  scrollToHit(true);
}
// 처음 찾은 곳이 화면 위쪽 1/4쯤에 오게 세로로 스크롤 (캐러셀은 그 장으로 넘긴 뒤 부른다)
export function scrollToHit(smooth = false) {
  const box = $('#sheets'), m = box && box.querySelector('mark.hit'), desk = box && box.closest('.desk');
  if (!m || !desk) return;
  desk.scrollTo({ top: desk.scrollTop + m.getBoundingClientRect().top - desk.getBoundingClientRect().top - desk.clientHeight / 4, behavior: smooth ? 'smooth' : 'auto' });
}
// 검색 칸을 고칠 때: 보기 화면이면 강조만 다시 칠한다
let timer = 0;
export function refreshHits() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const box = $('#sheets');
    if (!box || state.editing || state.view !== 'note') return;
    clearHits(box);
    markHits(box, state.q);
  }, 150);
}
