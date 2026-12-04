/* ============================================================================
 *  화면 이벤트 연결 (목록 · 편집 화면 · 캐러셀)
 * ============================================================================
 *  불러오는 순간 index.html의 요소들에 이벤트를 건다. 내보내는 함수는 rangeAt() 하나뿐.
 *  - 왼쪽 목록: 새 note, 검색, 누르기 · 오른쪽 클릭 메뉴 · 키보드 · 끌어서 순서 바꾸기
 *  - 왼쪽 목록 너비 조절 (#sideResizer)
 *  - 오른쪽 화면(#main): 버튼 클릭(data-act), 고르기 바꾸기, 입력 · 붙여넣기 · 이미지 끌어 놓기
 *  - 캐러셀: 트랙패드 가로 밀기 · 터치 밀기로 한 장씩 넘기기
 *  - 캐러셀 편집: 글자 없는 용지 빈 곳을 누르면 가장 가까운 줄로 커서
 *
 *  #main 안은 화면을 바꿀 때마다 innerHTML로 다시 그리므로, 버튼마다 이벤트를 걸지 않고
 *  #main 하나에 걸어서 data-act 값으로 나눈다 (이벤트 위임).
 * ========================================================================== */
import { $, SIDE_KEY, main, state } from './base.js';
import { sanitizeHtml } from '../lib/sanitize.js';
import { acctMenuOpen, closeAcctMenu, openAcctMenu } from '../account/account.js';
import { current, esc } from './helpers.js';
import { fit } from '../page/paginate.js';
import { render, renderSidebar } from '../view/render.js';
import { newGroup, toggleGroup } from '../list/groups.js';
import { closeCtx, ctxItems, ctxOpen, groupMenu, moreMenu, noteMenu, togglePin } from '../list/menus.js';
import { dragEnd, dragMove, dragStart, suppressClick } from '../list/drag-order.js';
import { setPageView } from '../view/page-view.js';
import { carDesk, carGo, carStep } from '../view/carousel.js';
import { changePageSetting } from '../editor/editor.js';
import { openPageSetup, setupEditorDom } from '../page/page-setup-dialog.js';
import { afterEdit, schedulePreview } from '../editor/edit-layout.js';
import { histFlush, histGo, histLater, histPush } from '../editor/history.js';
import { autoHeading } from '../editor/quick-input.js';
import { applyFontSize } from '../editor/font-size.js';
import { insertImageFile } from '../editor/insert-image.js';
import { onFmt } from '../editor/table.js';
import { cancelEdit, caretInSheet, goView, leaveEdit, newNote, saveEdit, select, startEdit } from '../notes/actions.js';
import { removeNote } from '../notes/trash.js';
import { savePdf } from '../notes/print.js';
import { openHistory } from '../notes/versions.js';
import { openShare } from '../share/share-link.js';

/* ---------- Events ---------- */
$('#newBtn').addEventListener('click', () => newNote());
$('#search').addEventListener('input', (e) => { state.q = e.target.value.trim(); renderSidebar(); });
const noteList = $('#noteList');
noteList.addEventListener('click', (e) => {
  if (suppressClick) return; // 드래그를 끝낸 직후의 클릭은 무시
  const pin = e.target.closest('[data-pin]');
  if (pin) { e.stopPropagation(); togglePin(pin.dataset.pin); return; }
  const more = e.target.closest('[data-gmenu]');
  if (more) { const r = more.getBoundingClientRect(); groupMenu(more.dataset.gmenu, r.left, r.bottom + 4); return; }
  const head = e.target.closest('[data-ghead]');
  if (head) { toggleGroup(head.dataset.ghead); return; }
  const c = e.target.closest('.note-item[data-id]');
  if (c) select(c.dataset.id);
});
// 오른쪽 클릭: note → 고정·그룹 이동·삭제, 그룹 → 이름 변경·삭제 등
noteList.addEventListener('contextmenu', (e) => {
  const head = e.target.closest('[data-ghead]');
  const c = e.target.closest('.note-item[data-id]');
  if (!head && !c) return;
  e.preventDefault();
  if (head) groupMenu(head.dataset.ghead, e.clientX, e.clientY);
  else noteMenu(c.dataset.id, e.clientX, e.clientY);
});
$('#ctxMenu').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ctx]');
  if (!b) return;
  const it = ctxItems[+b.dataset.ctx];
  closeCtx();
  if (it && it.act) it.act();
});
$('#newGroupBtn').addEventListener('click', () => newGroup());
$('#trashBtn').addEventListener('click', () => { state.trashSel = null; goView('trash'); });
noteList.addEventListener('keydown', (e) => {
  const head = e.target.closest('[data-ghead]');
  if (head && e.target === head && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); toggleGroup(head.dataset.ghead); return; }
  const c = e.target.closest('.note-item[data-id]');
  if (c && e.target === c && e.key === 'Delete') { e.preventDefault(); removeNote(c.dataset.id); return; } // Delete: 휴지통으로
  if (c && e.target === c && e.key === ' ') { e.preventDefault(); select(c.dataset.id); }
  if (c && e.target === c && e.key === 'Enter') { // Enter: 열고 바로 편집
    e.preventDefault(); e.stopPropagation();
    select(c.dataset.id).then(() => { if (state.view === 'note' && !state.editing && current()) startEdit(); });
  }
});
noteList.addEventListener('pointerdown', dragStart);
document.addEventListener('pointermove', dragMove, { passive: false });
document.addEventListener('pointerup', dragEnd);
document.addEventListener('pointercancel', dragEnd);
$('#acctBtn').addEventListener('click', openAcctMenu);
document.addEventListener('mousedown', (e) => {
  if (acctMenuOpen() && !e.target.closest('.react-menu, #acctBtn')) closeAcctMenu(); // 계정 버튼은 다시 누르면 openAcctMenu가 닫는다
  if (ctxOpen() && !e.target.closest('#ctxMenu, .react-menu, .more-btn')) closeCtx(); // ⋯ 버튼은 다시 누르면 moreMenu가 닫는다
});
noteList.addEventListener('scroll', closeCtx);

/* 왼쪽 목록 너비 조절 (끌기, 두 번 누르면 기본값) */
const SIDE_MIN = 200, SIDE_MAX = 520, SIDE_DEFAULT = 256;
const setSideWidth = (w) => { document.querySelector('.app').style.setProperty('--side-w', Math.round(w) + 'px'); };
try { const w = +localStorage.getItem(SIDE_KEY); if (w >= SIDE_MIN && w <= SIDE_MAX) setSideWidth(w); } catch (e) {}
let resizing = null;
$('#sideResizer').addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  resizing = { left: document.querySelector('.sidebar').getBoundingClientRect().left };
  document.body.classList.add('is-resizing');
});
document.addEventListener('pointermove', (e) => {
  if (!resizing) return;
  setSideWidth(Math.min(SIDE_MAX, Math.max(SIDE_MIN, e.clientX - resizing.left)));
  fit();
});
document.addEventListener('pointerup', () => {
  if (!resizing) return;
  resizing = null;
  document.body.classList.remove('is-resizing');
  try { localStorage.setItem(SIDE_KEY, String(Math.round(document.querySelector('.sidebar').getBoundingClientRect().width))); } catch (e) {}
  fit();
});
$('#sideResizer').addEventListener('dblclick', () => {
  setSideWidth(SIDE_DEFAULT);
  try { localStorage.removeItem(SIDE_KEY); } catch (e) {}
  fit();
});

// 도구 버튼을 눌러도 본문 선택 영역이 풀리지 않도록
main.addEventListener('mousedown', (e) => { if (e.target.closest('.tb, .car-nav button')) e.preventDefault(); });
// 캐러셀: 트랙패드 가로 밀기 → 한 장씩 (한 번 밀 때 한 장)
let wheelAcc = 0, wheelLock = 0;
main.addEventListener('wheel', (e) => {
  const desk = carDesk();
  if (e.ctrlKey || !desk || !desk.contains(e.target) || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // Ctrl+휠은 확대/축소 (page/zoom.js)
  e.preventDefault();
  if (Date.now() < wheelLock) return;
  wheelAcc += e.deltaX;
  if (Math.abs(wheelAcc) > 50) { carStep(wheelAcc > 0 ? 1 : -1); wheelAcc = 0; wheelLock = Date.now() + 500; }
}, { passive: false });
// 캐러셀: 터치 화면에서 옆으로 밀기
let swipe = null;
main.addEventListener('pointerdown', (e) => { const desk = carDesk(); swipe = e.pointerType === 'touch' && desk && desk.contains(e.target) ? { x: e.clientX, y: e.clientY } : null; });
main.addEventListener('pointercancel', () => { swipe = null; });
main.addEventListener('pointerup', (e) => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) carStep(dx < 0 ? 1 : -1);
});
// 좌우 보기 편집: 글자가 없는 용지 빈 곳을 누르면 그 장에서 누른 곳과 가장 가까운 줄로 커서를 옮긴다
main.addEventListener('mousedown', (e) => {
  const b = $('#edBody');
  if (e.button !== 0 || !b || !e.target.closest('#editWrap.side') || b.contains(e.target) || e.target.closest('#edTitle')) return;
  const sheet = [...document.querySelectorAll('#edSheets > .sheet')].find((sh) => { const r = sh.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right; });
  if (!sheet) return;
  const r = caretInSheet(sheet, e.clientX, e.clientY);
  if (!r) return;
  e.preventDefault();
  b.focus({ preventScroll: true });
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
});
main.addEventListener('click', (e) => {
  const li = e.target.closest('#edBody ul.checklist > li');
  if (li && e.target === li && e.clientX < li.getBoundingClientRect().left) {
    histFlush();
    if (li.getAttribute('data-checked') === 'true') li.removeAttribute('data-checked'); else li.setAttribute('data-checked', 'true');
    schedulePreview(); histPush();
    return;
  }
  const f = e.target.closest('[data-fmt]');
  if (f) return onFmt(f.dataset.fmt, f);
  const go = e.target.closest('[data-goto]');
  if (go) { const h = document.getElementById(go.dataset.goto); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const car = e.target.closest('[data-car]');
  if (car) { const v = car.dataset.car; if (v === 'prev') carStep(-1); else if (v === 'next') carStep(1); else carGo(+v, true, !state.editing); return; }
  const side = e.target.closest('#sheets.side > .sheet:not(.cur)'); // 흐리게 보이는 옆 장을 누르면 그 장으로
  if (side) { carGo([...side.parentElement.children].indexOf(side), true, true); return; }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  ({
    new: () => newNote(),
    edit: startEdit,
    save: saveEdit,
    cancel: cancelEdit,
    delete: () => removeNote(),
    print: () => window.print(),
    pdf: savePdf,
    history: openHistory,
    share: openShare,
    more: () => moreMenu(a),
    page: openPageSetup,
    pageView: () => setPageView(a.closest('.view-seg').dataset.kind, a.dataset.v),
    back: async () => { if (await leaveEdit()) { document.body.classList.remove('show-detail'); render(); } },
  })[a.dataset.act]?.();
});
main.addEventListener('change', (e) => {
  if (e.target.id === 'sizeSel') applyFontSize(parseFloat(e.target.value));
  if (e.target.id === 'marginSel' || e.target.id === 'lhSel') changePageSetting(e.target.id === 'marginSel' ? { margin: e.target.value } : { lineHeight: parseFloat(e.target.value) });
});
main.addEventListener('input', (e) => {
  if (e.target.closest && e.target.closest('#edBody, #edTitle')) {
    if (e.target.id === 'edBody') autoHeading(e);
    setupEditorDom(); schedulePreview();
    if (e.target.id === 'edBody') { if (e.inputType === 'insertParagraph') histPush(); else histLater(); }
  }
});
main.addEventListener('beforeinput', (e) => {
  if (e.target.id === 'edBody' && /^history(Undo|Redo)$/.test(e.inputType)) { e.preventDefault(); histGo(e.inputType === 'historyUndo' ? -1 : 1); }
});
main.addEventListener('paste', (e) => {
  const body = $('#edBody'), title = $('#edTitle');
  if (title && title.contains(e.target)) {
    if (title.contentEditable === 'true') { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); }
    return;
  }
  if (!body || !body.contains(e.target)) return;
  const cd = e.clipboardData;
  e.preventDefault();
  const files = [...cd.files].filter((f) => f.type.startsWith('image/'));
  if (files.length) { files.forEach(insertImageFile); return; }
  const html = cd.getData('text/html'), text = cd.getData('text/plain');
  histFlush();
  if (html) document.execCommand('insertHTML', false, sanitizeHtml(html, false));
  else if (/\n/.test(text)) document.execCommand('insertHTML', false, text.replace(/\r/g, '').split('\n').map((l) => `<p>${esc(l) || '<br>'}</p>`).join(''));
  else document.execCommand('insertText', false, text);
  afterEdit();
});
// 화면 좌표의 글자 위치 (Chrome·Safari / Firefox)
export function rangeAt(x, y) {
  if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
  const p = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
  if (!p) return null;
  const r = document.createRange(); r.setStart(p.offsetNode, p.offset); r.collapse(true);
  return r;
}
// 본문 안의 이미지를 끌어 옮길 때: 브라우저가 이미지를 "파일"로도 넘겨줘서 복사본이 생기던 문제를 막고 직접 옮긴다
