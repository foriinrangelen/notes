/* ============================================================================
 *  오른쪽 클릭 메뉴 (#ctxMenu)
 * ============================================================================
 *  noteMenu(id, x, y)   note: 맨 위에 고정, 그룹으로 이동, 새 그룹 만들어 옮기기, 삭제
 *  groupMenu(id, x, y)  그룹: 이 그룹에 새 note, 이름 변경, 위/아래로 이동, 그룹 삭제
 *  ctxItems             지금 메뉴 항목 (core/events.js가 누른 항목의 act를 실행)
 *  moreMenu(btn)        좁은 화면 보기 막대의 ⋯: 기록 · 공유 · PDF · 삭제 (막대에 다 안 들어가서 메뉴로, styles/responsive.css)
 *                       메뉴는 React: src/notes-ui/MoreMenu.tsx (알림판 menu 자리)
 *  closeCtx() / ctxOpen()  오른쪽 클릭 메뉴 · ⋯ 메뉴를 함께 닫기 / 둘 중 하나라도 열려 있는지
 *  togglePin(id)        고정 / 고정 풀기
 * ========================================================================== */
import { S } from '../core/store.js';
import { $ } from '../core/base.js';
import { ICON } from '../ui/icons.js';
import { persist } from '../data/sync.js';
import { esc } from '../core/helpers.js';
import { renderSidebar } from '../view/render.js';
import { deleteGroup, moveGroup, moveNoteToGroup, newGroup, renameGroup } from './groups.js';
import { newNote } from '../notes/actions.js';
import { removeNote } from '../notes/trash.js';
import { getMenuSlot, setMenuSlot } from '../ui/react-slots.js';

/* ---------- 오른쪽 클릭 · 더보기 메뉴 ---------- */
export let ctxItems = [];
// 메뉴를 (x, y)에 연다. 화면 밖으로 나가면 안쪽으로 당긴다
function openCtx(items, x, y) {
  const m = $('#ctxMenu');
  ctxItems = items;
  m.innerHTML = items.map((it, i) => it.sep ? '<div class="menu-sep"></div>'
    : it.label ? `<div class="menu-note">${esc(it.label)}</div>`
    : `<button class="menu-item${it.danger ? ' danger' : ''}" data-ctx="${i}" role="menuitem">${it.icon || ''}<span>${esc(it.text)}</span>${it.checked ? '<small>✓</small>' : ''}</button>`).join('');
  m.hidden = false;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
}
// 메뉴 닫기 (React ⋯ 메뉴도)
export function closeCtx() { $('#ctxMenu').hidden = true; ctxItems = []; if (getMenuSlot()?.kind === 'more') setMenuSlot(null); }
// 오른쪽 클릭 메뉴나 ⋯ 메뉴가 열려 있는지
export function ctxOpen() { return !$('#ctxMenu').hidden || getMenuSlot()?.kind === 'more'; }
// note 오른쪽 클릭 메뉴
export function noteMenu(id, x, y) {
  const n = S.notes.find((v) => v.id === id);
  if (!n) return;
  openCtx([
    { text: n.pinned ? '고정 해제' : '맨 위에 고정', icon: ICON.pin, act: () => togglePin(id) },
    { sep: true },
    { label: '그룹으로 이동' },
    ...S.groups.map((g) => ({ text: g.name, icon: ICON.folder, checked: !n.pinned && n.groupId === g.id, act: () => moveNoteToGroup(id, g.id) })),
    { text: '그룹 없음', icon: ICON.note, checked: !n.pinned && !n.groupId, act: () => moveNoteToGroup(id, null) },
    { text: '새 그룹 만들어 옮기기…', icon: ICON.folderPlus, act: async () => { const gid = await newGroup(); if (gid) moveNoteToGroup(id, gid); } },
    { sep: true },
    { text: '삭제', danger: true, icon: ICON.trash, act: () => removeNote(id) },
  ], x, y);
}
// 그룹 오른쪽 클릭 메뉴
export function groupMenu(id, x, y) {
  const i = S.groups.findIndex((g) => g.id === id);
  if (i < 0) return;
  openCtx([
    { text: '이 그룹에 새 note', icon: ICON.plus, act: () => newNote(id) },
    { text: '이름 변경', icon: ICON.edit, act: () => renameGroup(id) },
    ...(i > 0 ? [{ text: '위로 이동', icon: ICON.up, act: () => moveGroup(id, -1) }] : []),
    ...(i < S.groups.length - 1 ? [{ text: '아래로 이동', icon: ICON.down, act: () => moveGroup(id, 1) }] : []),
    { sep: true },
    { text: '그룹 삭제', danger: true, icon: ICON.trash, act: () => deleteGroup(id) },
  ], x, y);
}

// 좁은 화면(오른쪽 화면 860px 이하) 보기 막대의 ⋯ 메뉴. 버튼 바로 아래, 오른쪽 끝을 맞춰 연다. 이미 열려 있으면 닫는다
export function moreMenu(btn) {
  if (ctxOpen()) { closeCtx(); return; }
  const r = btn.getBoundingClientRect();
  setMenuSlot({ kind: 'more', right: r.right, top: r.bottom + 4 });
}

// 고정/해제: 고정하면 고정 목록의 맨 아래로, 해제하면 일반 목록의 맨 위로 옮긴다
export function togglePin(id) {
  const n = S.notes.find((x) => x.id === id);
  if (!n) return;
  S.notes.splice(S.notes.indexOf(n), 1);
  n.pinned = !n.pinned;
  if (n.pinned) { const last = S.notes.map((x) => x.pinned).lastIndexOf(true); S.notes.splice(last + 1, 0, n); }
  else { const first = S.notes.findIndex((x) => !x.pinned); S.notes.splice(first < 0 ? S.notes.length : first, 0, n); }
  persist(); renderSidebar();
}
