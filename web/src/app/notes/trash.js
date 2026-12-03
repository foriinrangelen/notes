import { S } from '../core/store.js';
import { $, DAY_MS, TRASH_DAYS, mobile, state } from '../core/base.js';
import { ICON } from '../ui/icons.js';
import { persist } from '../data/sync.js';
import { updateAccount } from '../account/account.js';
import { docHtml, esc, footLabel, noteName, rel } from '../core/helpers.js';
import { fit, paginate, renderSheets } from '../page/paginate.js';
import { render, renderSidebar, visible } from '../view/render.js';
import { backBtn } from '../view/carousel.js';
import { endEdit } from './actions.js';
import { ask, toast } from '../share/share-view.js';

/* ---------- 휴지통 ----------
   삭제하면 바로 지우지 않고 휴지통으로 옮긴다(deletedAt에 시각 기록). 30일 안에는 되살릴 수 있고,
   30일이 지나면 서버의 정리 작업(매일)과 화면(로그인할 때)이 완전히 지운다. */
export function removeNote(id = state.selectedId) {
  const n = S.notes.find((x) => x.id === id);
  if (!n) return;
  const isCurrent = n.id === state.selectedId;
  const list = visible(), idx = list.indexOf(n);
  const pos = S.notes.indexOf(n);
  S.notes.splice(pos, 1);
  n.deletedAt = Date.now();
  S.trash.unshift(n);
  if (isCurrent) {
    if (state.editing) endEdit();
    const next = list[idx + 1] || list[idx - 1];
    state.selectedId = next && !mobile() ? next.id : null;
    if (!state.selectedId) state.view = 'empty';
    document.body.classList.remove('show-detail');
    persist(); render();
  } else {
    persist(); renderSidebar();
  }
  toast('휴지통으로 옮겼습니다.', { label: '되돌리기', act: () => restoreNote(n.id, pos) });
}
// 휴지통에서 꺼내기. pos를 주면(방금 지운 것 되돌리기) 원래 자리로, 아니면 목록 맨 위로
export function restoreNote(id, pos = null) {
  const n = S.trash.find((x) => x.id === id);
  if (!n) return;
  S.trash = S.trash.filter((x) => x !== n);
  n.deletedAt = null;
  if (n.groupId && !S.groups.some((g) => g.id === n.groupId)) n.groupId = null; // 그사이 그룹이 지워졌으면 그룹 없음으로
  if (pos !== null && pos <= S.notes.length) S.notes.splice(pos, 0, n);
  else if (n.pinned) S.notes.unshift(n);
  else { const first = S.notes.findIndex((x) => !x.pinned); S.notes.splice(first < 0 ? S.notes.length : first, 0, n); }
  if (state.trashSel === id) state.trashSel = null;
  persist();
  if (state.view === 'trash') render(); else renderSidebar();
  toast(`"${noteName(n)}" note를 되살렸습니다.`);
}
export async function purgeNote(id) {
  const n = S.trash.find((x) => x.id === id);
  if (!n || !(await ask({ message: `"${noteName(n)}" note를 완전히 삭제할까요?\n버전 기록과 공유 링크도 함께 지워지고, 되돌릴 수 없습니다.`, ok: '완전히 삭제', danger: true }))) return;
  S.trash = S.trash.filter((x) => x !== n);
  if (state.trashSel === id) state.trashSel = null;
  persist(); render();
  toast('완전히 삭제했습니다.');
}
export async function emptyTrash() {
  if (!S.trash.length) return;
  if (!(await ask({ message: `휴지통의 notes ${S.trash.length}개를 모두 완전히 삭제할까요?\n되돌릴 수 없습니다.`, ok: '휴지통 비우기', danger: true }))) return;
  S.trash = [];
  state.trashSel = null;
  persist(); render();
  toast('휴지통을 비웠습니다.');
}
// 30일 지난 것은 완전히 지운다 (서버의 매일 정리 작업과 같은 기준)
export function purgeExpiredTrash() {
  const cut = Date.now() - TRASH_DAYS * DAY_MS;
  const before = S.trash.length;
  S.trash = S.trash.filter((n) => n.deletedAt > cut);
  return before - S.trash.length;
}
const daysLeft = (n) => Math.max(0, Math.ceil((n.deletedAt + TRASH_DAYS * DAY_MS - Date.now()) / DAY_MS));

export function renderTrash() {
  const sel = S.trash.find((n) => n.id === state.trashSel) || null;
  $('#main').innerHTML = `
      <div class="toolbar">${backBtn}<span class="tb-title">휴지통</span>
        <span class="info">${S.trash.length ? `notes ${S.trash.length}개` : ''}</span>
        <div class="spacer"></div>
        ${sel ? `<button class="btn" data-trash-restore="${esc(sel.id)}">${ICON.restore}<span class="btn-label">되살리기</span></button>
          <button class="btn danger" data-trash-purge="${esc(sel.id)}">완전히 삭제</button>` : ''}
        ${S.trash.length ? '<button class="btn danger" data-act="emptyTrash">휴지통 비우기</button>' : ''}
      </div>
      <div class="trash">
        <div class="trash-list">
          <div class="trash-note">지운 notes는 ${TRASH_DAYS}일 동안 여기에 보관된 뒤 완전히 삭제됩니다. 눌러서 내용을 확인하고 되살릴 수 있습니다.</div>
          ${S.trash.map((n) => `
            <div class="trash-item${sel === n ? ' active' : ''}" data-trash-sel="${esc(n.id)}" role="button" tabindex="0">
              <span class="tt"><b>${esc(noteName(n))}</b><span>${rel(n.deletedAt)} 삭제 · ${daysLeft(n)}일 뒤 완전히 삭제</span></span>
              <button class="icon-btn" data-trash-restore="${esc(n.id)}" title="되살리기" aria-label="되살리기">${ICON.restore}</button>
            </div>`).join('') || '<div class="list-empty">휴지통이 비어 있습니다.</div>'}
        </div>
        <div class="desk">${sel ? '<div class="sheets" id="sheets"></div>' : '<div class="empty blank-state" style="height:100%;display:grid;place-items:center"><p>휴지통 목록에서 note를 고르면 내용을 볼 수 있습니다.</p></div>'}</div>
      </div>`;
  if (sel) {
    const blank = sel.layout === 'blank';
    renderSheets($('#sheets'), paginate(docHtml(sel), blank, sel).pages, footLabel(sel), blank, sel);
    fit();
  }
  updateAccount();
}
