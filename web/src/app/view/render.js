/* ============================================================================
 *  화면 그리기 입구 + 왼쪽 목록
 * ============================================================================
 *  render()         왼쪽 목록 + 오른쪽 화면을 모두 다시 그린다
 *  renderSidebar()  목록: [고정됨] → 그룹들(접기/펼치기) → 그룹 없는 notes. 검색어가 있으면 거른다
 *  visible()        지금 목록에 보이는 notes
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { ICON } from '../ui/icons.js';
import { htmlText } from '../lib/sanitize.js';
import { updateAccount } from '../account/account.js';
import { esc, noteName, rel } from '../core/helpers.js';
import { renderMain } from './screens.js';

/* ---------- Render ---------- */
// 목록 순서 = notes 배열 순서(사용자가 드래그로 정함). 고정된 note가 위에 온다
export function visible() {
  let list = S.notes;
  if (state.q) {
    const q = state.q.toLowerCase();
    list = list.filter((n) => (state.isNew && n.id === state.selectedId) || (n.title + '\n' + htmlText(n.html)).toLowerCase().includes(q));
  }
  return [...list.filter((n) => n.pinned), ...list.filter((n) => !n.pinned)];
}

// 왼쪽 목록 + 오른쪽 화면 모두 다시 그리기
export function render() { renderSidebar(); renderMain(); }

// 목록 구성: [고정됨] → 그룹들(접기/펼치기) → [note](그룹 없음). 각 구역 안의 순서는 notes 배열 순서
export function renderSidebar() {
  updateAccount();
  const list = visible();
  const q = !!state.q;
  const pinned = list.filter((n) => n.pinned);
  const inGroup = (id) => list.filter((n) => !n.pinned && n.groupId === id);
  const ungrouped = list.filter((n) => !n.pinned && !n.groupId);
  const row = (n) => `
      <div class="note-item${state.view === 'note' && n.id === state.selectedId ? ' active' : ''}" data-id="${esc(n.id)}" role="button" tabindex="0" title="${esc(noteName(n))}">
        <span class="drag-handle" aria-hidden="true" title="끌어서 순서 바꾸기">${ICON.grip}</span>
        <span class="t">${esc(noteName(n))}</span>
        <span class="m">${rel(n.updatedAt)}</span>
        <button class="pin-btn${n.pinned ? ' on' : ''}" data-pin="${esc(n.id)}" title="${n.pinned ? '고정 해제' : '맨 위에 고정'}" aria-label="${n.pinned ? '고정 해제' : '고정'}">${n.pinned ? ICON.pinOn : ICON.pin}</button>
      </div>`;
  let html = '';
  if (pinned.length) html += `<div class="sec"><div class="list-label">고정됨</div><div class="sec-items" data-target="pinned">${pinned.map(row).join('')}</div></div>`;
  for (const g of S.groups) {
    const items = inGroup(g.id);
    if (q && !items.length) continue; // 검색 중에는 결과가 있는 그룹만, 펼쳐서 보여준다
    const open = q || !g.collapsed;
    html += `
        <div class="group${open ? ' open' : ''}" data-gid="${esc(g.id)}">
          <div class="group-head" data-ghead="${esc(g.id)}" role="button" tabindex="0" aria-expanded="${open}" title="${esc(g.name)}">
            <span class="chev">${ICON.chev}</span><span class="folder">${ICON.folder}</span>
            <span class="g-name">${esc(g.name)}</span><span class="g-count">${items.length}</span>
            <button class="g-more" data-gmenu="${esc(g.id)}" title="그룹 메뉴" aria-label="그룹 메뉴">${ICON.more}</button>
          </div>
          ${open ? `<div class="sec-items group-items" data-target="g:${esc(g.id)}">${items.map(row).join('') || '<div class="g-empty">note를 끌어다 놓으세요</div>'}</div>` : ''}
        </div>`;
  }
  html += `<div class="sec">${pinned.length || S.groups.length ? '<div class="list-label">Notes</div>' : ''}<div class="sec-items" data-target="none">${ungrouped.map(row).join('')}</div></div>`;
  if (!list.length && (q || !S.groups.length)) html = `<div class="list-empty">${q ? '검색 결과가 없습니다.' : 'note가 없습니다.<br>+ 버튼으로 새 note를 만드세요.'}</div>`;
  $('#noteList').innerHTML = html;
}
