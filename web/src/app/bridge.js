/* ============================================================================
 *  React ↔ 기존 notes 코드 연결 지점
 * ============================================================================
 *  React(src/App.tsx, src/pages/NotesPage.tsx)는 notes 화면 안을 직접 건드리지 않고
 *  이 파일의 함수만 부른다. 연결이 한곳에 모여 있어야 나중에 기존 코드를 React로 옮길 때
 *  무엇을 바꿔야 하는지 바로 보인다.
 *
 *  - 기존 코드는 화면 요소(#main, #noteList …)를 처음 불러올 때 찾아서 기억한다.
 *    그래서 notes 화면(.app)은 지우거나 새로 만들지 않고, 자리만 옮기고 숨기거나 보여 준다.
 *  - 지금 어느 페이지인지는 document.body.dataset.page 로 알린다 ('notes' | 'market' | 'share').
 *    기존 단축키 코드(core/global-events.js)는 'notes'가 아니면 아무것도 하지 않는다.
 * ========================================================================== */
import { hideImgSel, pop } from './editor/image-resize.js';
import { closeCtx } from './list/menus.js';
import { closeAcctMenu } from './account/account.js';
import { closeModal } from './ui/modal.js';
import { closeDlg } from './share/share-view.js';

/** notes 화면 전체 요소 (index.html의 <div class="app">) */
export const notesRoot = /** @type {HTMLElement} */ (document.querySelector('.app'));

/**
 * 지금 페이지를 기존 코드에 알린다. React가 주소가 바뀔 때마다 부른다.
 * @param {'notes' | 'market' | 'share'} page
 */
export function setCurrentPage(page) {
  document.body.dataset.page = page;
}

/**
 * notes 화면을 보여 준다 (notes 페이지로 들어올 때).
 * @param {HTMLElement} host React가 마련한 자리. notes 화면을 이 안으로 옮긴다
 */
export function showNotes(host) {
  if (notesRoot.parentElement !== host) host.appendChild(notesRoot); // 같은 요소를 옮기기만 한다 (기존 코드가 기억한 요소가 그대로 유지됨)
  notesRoot.hidden = false;
  // 숨겨져 있는 동안 창 크기가 바뀌었을 수 있다 → A4 용지 크기 · 캐러셀 위치를 다시 맞추게 한다
  dispatchEvent(new Event('resize'));
}

/** notes 화면을 숨긴다 (다른 페이지로 갈 때). 편집 중인 내용 · 편집 기록 · 커서는 그대로 남는다 */
export function hideNotes() {
  // notes 화면 위에 따로 떠 있던 것(이미지 선택 상자, 글자색 고르기, 오른쪽 클릭 메뉴, 계정 메뉴)은 닫는다
  // 창(버전 기록 · 파일 보관함 등)과 확인 창도 닫는다: 화면 전체를 덮어서, 브라우저 뒤로/앞으로 가기로 다른 페이지에 가면 그 페이지를 가린다
  closeDlg(false);
  closeModal();
  hideImgSel();
  pop.hidden = true;
  closeCtx();
  closeAcctMenu();
  notesRoot.hidden = true;
}
