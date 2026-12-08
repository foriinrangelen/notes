/* ============================================================================
 *  휴지통
 * ============================================================================
 *  removeNote → 휴지통으로 (deletedAt), restoreNote → 되돌리기
 *  purgeNote / emptyTrash → 완전히 삭제 (서버의 버전 기록 · 공유 링크도 함께)
 *  purgeExpiredTrash()    30일(TRASH_DAYS)이 지난 것 지우기 (서버도 매일 정리한다: src/jobs/cleanup.ts)
 *  renderTrash()          휴지통 화면 (React로 옮김: src/notes-ui/TrashView.tsx. 여기서는 자리만 알린다)
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, DAY_MS, TRASH_DAYS, mobile, state } from '../core/base.js';
import { persist } from '../data/sync.js';
import { updateAccount } from '../account/account.js';
import { noteName } from '../core/helpers.js';
import { render, renderSidebar, visible } from '../view/render.js';
import { endEdit } from './actions.js';
import { ask, toast } from '../share/share-view.js';
import { getMainSlot, setMainSlot } from '../ui/react-slots.js';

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
    persist();
    if (state.view === 'trash') render(); else renderSidebar(); // 휴지통 화면을 보는 중이면 목록에 바로 보이게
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
// 휴지통의 note 하나를 완전히 삭제 (묻고 나서)
export async function purgeNote(id) {
  const n = S.trash.find((x) => x.id === id);
  if (!n || !(await ask({ message: `"${noteName(n)}" note를 완전히 삭제할까요?\n버전 기록과 공유 링크도 함께 지워지고, 되돌릴 수 없습니다.`, ok: '완전히 삭제', danger: true }))) return;
  S.trash = S.trash.filter((x) => x !== n);
  if (state.trashSel === id) state.trashSel = null;
  persist(); render();
  toast('완전히 삭제했습니다.');
}
// 휴지통 비우기 (묻고 나서)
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
// 휴지통 화면 그리기. 화면 자체는 React로 옮겼다 → src/notes-ui/TrashView.tsx
// 여기서는 #main 안에 React가 그릴 자리(#trashRoot)를 두고 알림판(ui/react-slots.js)에 적기만 한다.
// 이미 휴지통 화면이면 자리는 그대로 두고 rev만 올려서 다시 그리게 한다 (목록 · 고른 note가 바뀌었을 때)
export function renderTrash() {
  let host = $('#main > #trashRoot');
  if (!host) {
    $('#main').innerHTML = '<div id="trashRoot" class="react-slot"></div>';
    host = $('#trashRoot');
  }
  const cur = getMainSlot();
  setMainSlot({ kind: 'trash', el: host, rev: (cur && cur.el === host ? cur.rev : 0) + 1 });
  updateAccount();
}
