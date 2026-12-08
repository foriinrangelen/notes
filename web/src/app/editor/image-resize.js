/* ============================================================================
 *  본문 이미지 선택 · 크기 조절 · 정렬
 * ============================================================================
 *  편집 중 이미지를 누르면 테두리 상자(#imgSel)가 뜬다: 모서리 끌기로 크기(%), 정렬 · 크기 버튼, 삭제.
 *  hideImgSel()  상자 닫기 (화면을 다시 그리거나 다른 페이지로 갈 때)
 *  pop           글자색 · 형광펜 고르기 칸(#pop) 요소
 *  이미지 너비는 style="width: N%"로 저장한다 (용지 폭 기준).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, main, state } from '../core/base.js';
import { imgWidthPct } from '../lib/sanitize.js';
import { sideEdit } from '../view/page-view.js';
import { followCaret } from '../view/carousel.js';
import { afterEdit, exec, schedulePreview } from './edit-layout.js';
import { hist, histLater, selSnap } from './history.js';
import { updateToolbarState } from './quick-input.js';
import { insertImageFile } from './insert-image.js';
import { importNotes } from '../share/share-view.js';
import { rangeAt } from '../core/events.js';

/* ---------- 이미지 크기조절 ----------
   편집 중 이미지를 누르면 테두리와 모서리 손잡이, 크기 막대(25/50/75/100%, 원래 크기, 삭제)가 뜬다.
   손잡이를 끌면 비율을 유지한 채 너비가 바뀌고, 너비는 본문 너비 대비 %(5~100)로 img의 style에 저장된다.
   표시 상자는 확대/축소(zoom)된 용지 밖(body)에 fixed로 띄우고, 화면 좌표(getBoundingClientRect)로 위치를 맞춘다. */
const imgSel = $('#imgSel');
var selImg = null; // var: renderMain이 이 줄보다 먼저 hideImgSel을 불러도 오류가 나지 않게
// 이미지가 놓인 상자(문단·목록·표 칸)의 내용 너비 (CSS px, zoom 전 값)
function imgBoxWidth(img) {
  const box = img.parentElement;
  const cs = getComputedStyle(box);
  return box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
}
// 지금 보이는 너비를 %로 (크기를 정한 적 없으면 실제로 보이는 비율을 계산)
const curImgPct = (img) => imgWidthPct(img) || Math.min(100, Math.round(img.offsetWidth / Math.max(1, imgBoxWidth(img)) * 100));
// 선택 상자를 이미지 위치 · 크기에 맞춘다
function placeImgSel() {
  if (!selImg) return;
  const b = $('#edBody');
  if (!selImg.isConnected || !b || !b.contains(selImg)) { hideImgSel(); return; }
  const r = selImg.getBoundingClientRect();
  Object.assign(imgSel.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  imgSel.classList.toggle('below', r.top < 120); // 화면 위쪽에 붙어 있으면 막대를 아래로
  const pct = curImgPct(selImg), set = imgWidthPct(selImg);
  $('#imgPct').textContent = pct + '%';
  imgSel.querySelectorAll('[data-imgw]').forEach((btn) => btn.classList.toggle('on', btn.dataset.imgw === String(set) || (btn.dataset.imgw === '0' && !set)));
}
// 이미지 선택 상자 보이기
function showImgSel(img) {
  selImg = img;
  imgSel.hidden = false;
  placeImgSel();
  // 브라우저 기본 선택(파란 덧칠)을 없애고 커서를 이미지 바로 뒤에 둔다 → 이어서 치는 글자는 이미지 뒤에 들어간다
  requestAnimationFrame(() => {
    if (selImg !== img) return;
    const r = document.createRange();
    r.setStartAfter(img);
    r.collapse(true);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  });
}
// 이미지 선택 상자 닫기
export function hideImgSel() { selImg = null; document.getElementById('imgSel').hidden = true; }
// 이미지 너비(%) 정하기 (없으면 원래 크기)
function setImgWidth(img, pct) {
  if (pct) img.style.width = pct + '%'; else img.style.removeProperty('width');
  if (!img.getAttribute('style')) img.removeAttribute('style');
}
// 이미지가 바뀐 뒤: 쪽 표시 · 상자 위치 · 편집 기록
function imgChanged() { schedulePreview(); placeImgSel(); histLater(); }

// 편집 중인 이미지를 누르면 선택, 그 밖(사이드바 포함)을 누르면 해제. 크기 상자 안은 그대로 둔다
document.addEventListener('pointerdown', (e) => {
  if (imgSel.contains(e.target)) return;
  const img = state.editing && e.target.closest && e.target.closest('#edBody img');
  if (img) showImgSel(img); else if (selImg) hideImgSel();
});
// 크기 막대 버튼
$('#imgBar').addEventListener('mousedown', (e) => e.preventDefault()); // 편집기 초점·선택을 잃지 않게
$('#imgBar').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-imgw]');
  if (!btn || !selImg) return;
  if (btn.dataset.imgw === 'del') { removeSelImg(); return; }
  setImgWidth(selImg, parseInt(btn.dataset.imgw, 10));
  imgChanged();
});
// 선택한 이미지 지우기 (Ctrl+Z로 되돌릴 수 있게 편집기 명령으로)
function removeSelImg() {
  const img = selImg;
  hideImgSel();
  // 편집기의 삭제 명령으로 지워서 Ctrl+Z로 되돌릴 수 있게 한다
  $('#edBody').focus({ preventScroll: true });
  const r = document.createRange();
  r.selectNode(img);
  const s = getSelection();
  s.removeAllRanges();
  s.addRange(r);
  S.savedRange = r.cloneRange();
  exec('delete');
}
// 모서리 손잡이 끌기: 오른쪽 손잡이는 오른쪽으로, 왼쪽 손잡이는 왼쪽으로 끌면 커진다
imgSel.addEventListener('pointerdown', (e) => {
  const h = e.target.closest('.h');
  if (!h || !selImg) return;
  e.preventDefault();
  const img = selImg, dir = parseInt(h.dataset.dir, 10);
  const startX = e.clientX, startW = img.offsetWidth, boxW = Math.max(1, imgBoxWidth(img));
  const scale = img.getBoundingClientRect().width / Math.max(1, img.offsetWidth) || 1; // 화면 px ÷ CSS px (zoom 보정)
  h.setPointerCapture(e.pointerId);
  document.body.classList.add('img-resizing');
  const move = (ev) => {
    const w = startW + ((ev.clientX - startX) / scale) * dir;
    setImgWidth(img, Math.max(5, Math.min(100, Math.round(w / boxW * 100))));
    placeImgSel();
  };
  const up = () => {
    h.removeEventListener('pointermove', move);
    h.removeEventListener('pointerup', up);
    h.removeEventListener('pointercancel', up);
    document.body.classList.remove('img-resizing');
    imgChanged();
  };
  h.addEventListener('pointermove', move);
  h.addEventListener('pointerup', up);
  h.addEventListener('pointercancel', up);
});
// 스크롤·창 크기·내용이 바뀌면 상자 위치를 다시 맞춘다
document.addEventListener('scroll', () => { if (selImg) requestAnimationFrame(placeImgSel); }, true);
window.addEventListener('resize', () => { if (selImg) requestAnimationFrame(placeImgSel); });
main.addEventListener('input', () => { if (selImg) requestAnimationFrame(placeImgSel); });
// 이미지가 선택된 상태: Delete/Backspace=삭제, Esc=선택 해제, 다른 키를 누르면 선택 해제 후 그대로 입력
document.addEventListener('keydown', (e) => {
  if (!selImg || !state.editing) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); removeSelImg(); return; }
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); hideImgSel(); return; }
  if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) hideImgSel();
}, true);

let dragImg = null;
main.addEventListener('dragstart', (e) => {
  hideImgSel();
  const img = e.target.closest && e.target.closest('#edBody img');
  dragImg = img || null;
  if (img) e.dataTransfer.effectAllowed = 'move';
});
main.addEventListener('dragend', () => { dragImg = null; });
main.addEventListener('dragover', (e) => {
  const b = $('#edBody');
  if (!b || !b.contains(e.target)) return;
  if (dragImg) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; return; }
  if ([...e.dataTransfer.types].includes('Files')) e.preventDefault();
});
main.addEventListener('drop', (e) => {
  const b = $('#edBody');
  if (!b || !b.contains(e.target)) { dragImg = null; return; }
  const r = rangeAt(e.clientX, e.clientY);
  if (dragImg) {
    e.preventDefault();
    const img = dragImg; dragImg = null;
    if (!r || !b.contains(r.startContainer) || img.contains(r.startContainer)) return;
    const oldBlock = img.closest('#edBody > *');
    if (r.startContainer === b) { // 문단 사이에 놓으면 새 문단으로
      const p = document.createElement('p');
      b.insertBefore(p, b.childNodes[r.startOffset] || null);
      p.appendChild(img);
    } else {
      r.insertNode(img);
    }
    // 이미지만 있던 문단이 비면 지운다
    if (oldBlock && oldBlock !== img.closest('#edBody > *') && oldBlock.tagName === 'P' && !oldBlock.textContent.trim() && !oldBlock.querySelector('img,br')) oldBlock.remove();
    const after = document.createRange(); after.setStartAfter(img); after.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(after);
    afterEdit();
    return;
  }
  const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
  if (!files.length) return;
  e.preventDefault();
  if (r && b.contains(r.startContainer)) S.savedRange = r;
  files.forEach(insertImageFile);
});

$('#imgFile').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (f) insertImageFile(f);
  e.target.value = '';
});
export const pop = $('#pop');
pop.addEventListener('mousedown', (e) => e.preventDefault());
pop.addEventListener('click', (e) => {
  const sw = e.target.closest('[data-color]');
  if (!sw) return;
  pop.hidden = true;
  exec(pop.dataset.kind === 'color' ? 'foreColor' : 'hiliteColor', sw.dataset.color);
});
document.addEventListener('mousedown', (e) => {
  if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-fmt="color"],[data-fmt="highlight"]')) pop.hidden = true;
});
document.addEventListener('selectionchange', () => {
  const b = $('#edBody');
  const s = getSelection();
  if (b && s.rangeCount && b.contains(s.anchorNode)) {
    S.savedRange = s.getRangeAt(0).cloneRange(); updateToolbarState();
    if (!hist.timer && !hist.restoring && hist.stack[hist.i]) hist.stack[hist.i].sel = selSnap();
    if (sideEdit()) { clearTimeout(S.followTimer); S.followTimer = setTimeout(followCaret, 30); }
  }
});

$('#importFile').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (f) importNotes(f);
  e.target.value = '';
});
