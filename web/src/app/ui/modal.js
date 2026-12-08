/* ============================================================================
 *  가운데 창(모달) 열기 · 닫기 — 창은 모두 React (src/notes-ui/)
 * ============================================================================
 *  openReactModal(kind, props)  창 열기. kind: history · share · cloud · avatar · page
 *                               알림판(ui/react-slots.js)의 modal 자리에 적으면 NotesSlots.tsx가 그린다.
 *  closeModal()                 창 닫기 (Esc는 core/global-events.js가 부른다)
 *  modalOpen(kind)              창이 열려 있는지. kind를 주면 그 종류의 창인지까지
 *  한 번에 창은 하나: 새 창을 열면 앞의 창은 닫힌다. 열 때 떠 있던 메뉴 · 이미지 선택 상자 · 색 고르기도 닫는다.
 *  (확인/입력 창은 따로: share/share-view.js의 ask())
 *  예전 HTML 창(index.html #modal, openModal)은 마지막 창까지 React로 옮기면서 지웠다 (2026-12-04).
 * ========================================================================== */
import { $ } from '../core/base.js';
import { closeAcctMenu } from '../account/account.js';
import { closeCtx } from '../list/menus.js';
import { hideImgSel } from '../editor/image-resize.js';
import { getModalSlot, setModalSlot } from './react-slots.js';

// 창을 열 때 떠 있던 메뉴 · 이미지 선택 상자 · 색 고르기를 닫는다
function closeOthers() { closeAcctMenu(); closeCtx(); hideImgSel(); $('#pop').hidden = true; }
// 창 열기 (src/notes-ui/NotesSlots.tsx가 kind에 맞는 컴포넌트를 그린다)
export function openReactModal(kind, props = {}) {
  closeOthers();
  setModalSlot({ kind, props });
}
// 창 닫기
export function closeModal() { if (getModalSlot()) setModalSlot(null); }
// 창이 열려 있는지. kind를 주면 그 종류의 창인지까지
export function modalOpen(kind) {
  const r = getModalSlot();
  return !!r && (!kind || r.kind === kind);
}
