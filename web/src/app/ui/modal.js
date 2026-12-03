import { $ } from '../core/base.js';
import { closeAcctMenu } from '../account/account.js';
import { closeCtx } from '../list/menus.js';
import { hideImgSel } from '../editor/image-resize.js';

/* ---------- 공용 창 (modal) ----------
   openModal({ title, body, foot, width, onClick, onClose, kind })
   창 안의 버튼 클릭은 onClick(누른 요소, 이벤트)로 넘긴다. Esc·바깥 클릭·닫기 버튼으로 닫힌다. */
let modalState = null; // { onClick, onClose, kind }
export function openModal({ title, body = '', foot = '', width = 440, onClick = null, onClose = null, kind = '' }) {
  closeModal();
  const m = $('#modal');
  m.querySelector('.modal').style.setProperty('--mw', width + 'px');
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = body;
  setModalFoot(foot);
  m.hidden = false;
  modalState = { onClick, onClose, kind };
  closeAcctMenu(); closeCtx(); hideImgSel(); $('#pop').hidden = true;
  return $('#modalBody');
}
export function setModalFoot(html) { $('#modalFoot').innerHTML = html; $('#modalFoot').hidden = !html; }
export function closeModal() {
  const m = $('#modal');
  if (m.hidden) return;
  m.hidden = true;
  $('#modalBody').innerHTML = '';
  const st = modalState; modalState = null;
  if (st && st.onClose) st.onClose();
}
export function modalOpen(kind) { return !$('#modal').hidden && (!kind || (modalState && modalState.kind === kind)); }
$('#modal').addEventListener('click', (e) => {
  if (e.target.id === 'modal' || e.target.closest('[data-modal-close]')) { closeModal(); return; }
  if (modalState && modalState.onClick) modalState.onClick(e.target, e);
});
