/* ============================================================================
 *  왼쪽 목록의 그룹
 * ============================================================================
 *  newGroup / renameGroup / deleteGroup  만들기 · 이름 바꾸기 · 지우기(안의 notes는 그룹 없음으로)
 *  moveGroup(id, ±1)  위 / 아래로
 *  toggleGroup(id)    접기 / 펼치기
 *  moveNoteToGroup    note를 그룹으로 옮기기
 *  바꾼 뒤에는 persist()로 서버에 저장하고 render…()로 다시 그린다.
 * ========================================================================== */
import { S } from '../core/store.js';
import { state } from '../core/base.js';
import { uid } from '../data/storage.js';
import { persist } from '../data/sync.js';
import { renderSidebar } from '../view/render.js';
import { ask, toast } from '../share/share-view.js';

/* ---------- 그룹 ---------- */
export async function newGroup() {
  const name = await ask({ message: '새 그룹 이름을 입력하세요', input: true, value: '새 그룹', maxLength: 30 });
  if (name === null) return null;
  const g = { id: uid(), name: name.trim() || '새 그룹', collapsed: false };
  S.groups.push(g);
  persist(); renderSidebar();
  return g.id;
}
// 그룹 이름 바꾸기
export async function renameGroup(id) {
  const g = S.groups.find((x) => x.id === id);
  if (!g) return;
  const name = await ask({ message: '그룹 이름을 바꿉니다', input: true, value: g.name, maxLength: 30 });
  if (name === null) return;
  g.name = name.trim() || g.name;
  persist(); renderSidebar();
}
// 그룹 지우기 (안의 notes는 그룹 없음으로 옮긴다)
export async function deleteGroup(id) {
  const g = S.groups.find((x) => x.id === id);
  if (!g) return;
  const count = S.notes.filter((n) => n.groupId === id).length;
  const ok = await ask({ message: `"${g.name}" 그룹을 삭제할까요?${count ? `\n안의 notes ${count}개는 지워지지 않고 그룹 없는 notes로 옮겨집니다.` : ''}`, ok: '그룹 삭제', danger: true });
  if (!ok) return;
  [...S.notes, ...S.trash].forEach((n) => { if (n.groupId === id) n.groupId = null; });
  S.groups = S.groups.filter((x) => x.id !== id);
  persist(); renderSidebar();
  toast('그룹을 삭제했습니다.');
}
// 그룹을 위(-1) / 아래(+1)로
export function moveGroup(id, dir) {
  const i = S.groups.findIndex((x) => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= S.groups.length) return;
  [S.groups[i], S.groups[j]] = [S.groups[j], S.groups[i]];
  persist(); renderSidebar();
}
// 그룹 접기 / 펼치기 (검색 중에는 안 함)
export function toggleGroup(id) {
  const g = S.groups.find((x) => x.id === id);
  if (!g || state.q) return;
  g.collapsed = !g.collapsed;
  persist(); renderSidebar();
}
// note가 든 그룹이 접혀 있으면 펼친다
export function expandGroupOf(n) {
  const g = n && n.groupId && S.groups.find((x) => x.id === n.groupId);
  if (g && g.collapsed) { g.collapsed = false; persist(); }
}
// note를 그룹으로 옮긴다 (null = 그룹 없음). 그 그룹의 맨 아래로 간다
export function moveNoteToGroup(id, gid) {
  const n = S.notes.find((x) => x.id === id);
  if (!n) return;
  S.notes.splice(S.notes.indexOf(n), 1);
  n.groupId = gid; n.pinned = false;
  let last = -1;
  S.notes.forEach((x, k) => { if (!x.pinned && (x.groupId || null) === gid) last = k; });
  S.notes.splice(last < 0 ? S.notes.length : last + 1, 0, n);
  expandGroupOf(n);
  persist(); renderSidebar();
  const g = S.groups.find((x) => x.id === gid);
  toast(g ? `"${g.name}" 그룹으로 옮겼습니다.` : '그룹 밖으로 옮겼습니다.');
}
