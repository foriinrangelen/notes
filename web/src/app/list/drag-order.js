/* ============================================================================
 *  왼쪽 목록에서 끌어서 순서 바꾸기 · 그룹으로 옮기기
 * ============================================================================
 *  dragStart → dragMove → dragEnd (pointer 이벤트, core/events.js가 연결)
 *  마우스는 줄 어디든, 터치는 손잡이(.drag-handle)를 잡아야 끈다.
 *  5px 이상 움직여야 끌기로 본다. 끌기가 끝난 직후의 click은 무시한다(suppressClick).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $ } from '../core/base.js';
import { persist } from '../data/sync.js';
import { renderSidebar } from '../view/render.js';
import { moveNoteToGroup } from './groups.js';

/* 드래그로 순서 바꾸기 (마우스는 줄 어디서나, 터치는 손잡이에서 시작) */
export let drag = null, suppressClick = false;
// note 줄을 누름: 끌기 준비 (아직 움직이지 않음)
export function dragStart(e) {
  const row = e.target.closest('.note-item[data-id]');
  if (!row || e.button !== 0 || e.target.closest('.pin-btn')) return;
  if (e.pointerType !== 'mouse' && !e.target.closest('.drag-handle')) return;
  drag = { row, id: row.dataset.id, startY: e.clientY, started: false };
}
// 움직임: 5px 넘으면 끌기 시작, 놓을 자리 표시 · 목록 끝에서 자동 스크롤
export function dragMove(e) {
  if (!drag) return;
  if (!drag.started) {
    if (Math.abs(e.clientY - drag.startY) < 5) return;
    const r = drag.row.getBoundingClientRect();
    drag.started = true;
    drag.offset = drag.startY - r.top;
    drag.ph = document.createElement('div');
    drag.ph.className = 'drop-ph';
    drag.ph.style.height = r.height + 'px';
    drag.row.after(drag.ph);
    Object.assign(drag.row.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
    drag.row.classList.add('dragging');
    document.body.classList.add('is-dragging');
  }
  e.preventDefault();
  const list = $('#noteList'), lr = list.getBoundingClientRect(), y = e.clientY;
  drag.row.style.top = (y - drag.offset) + 'px';
  if (y < lr.top + 28) list.scrollTop -= 8; else if (y > lr.bottom - 28) list.scrollTop += 8;
  // 놓을 수 있는 자리(각 구역의 줄 사이, 접힌 그룹 머리) 중 포인터에서 가장 가까운 곳을 고른다
  const slots = [];
  list.querySelectorAll('.sec-items').forEach((c) => {
    const rows = [...c.querySelectorAll(':scope > .note-item[data-id]:not(.dragging)')];
    if (!rows.length) {
      const head = c.previousElementSibling;
      slots.push({ c, before: null, y: (head || c).getBoundingClientRect().bottom + 8 });
      return;
    }
    rows.forEach((rw) => slots.push({ c, before: rw, y: rw.getBoundingClientRect().top }));
    slots.push({ c, before: null, y: rows[rows.length - 1].getBoundingClientRect().bottom });
  });
  list.querySelectorAll('.group:not(.open) > .group-head').forEach((h) => {
    const r = h.getBoundingClientRect();
    slots.push({ head: h, y: r.top + r.height / 2 });
  });
  let best = null;
  for (const s of slots) if (!best || Math.abs(s.y - y) < Math.abs(best.y - y)) best = s;
  list.querySelectorAll('.drop-into').forEach((x) => x.classList.remove('drop-into'));
  drag.into = null;
  if (!best) return;
  if (best.head) { best.head.classList.add('drop-into'); drag.ph.remove(); drag.into = best.head.dataset.ghead; }
  else if (drag.ph.parentElement !== best.c || drag.ph.nextElementSibling !== best.before) best.c.insertBefore(drag.ph, best.before);
}
// 놓음: 순서 · 그룹을 바꾸고 저장
export function dragEnd() {
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.started) return;
  const list = $('#noteList');
  const container = d.ph.parentElement;
  const sib = (dir) => { let el = d.ph[dir]; while (el && !(el.matches('.note-item[data-id]') && !el.classList.contains('dragging'))) el = el[dir]; return el && S.notes.find((x) => x.id === el.dataset.id); };
  const prev = container ? sib('previousElementSibling') : null, next = container ? sib('nextElementSibling') : null;
  const n = S.notes.find((x) => x.id === d.id);
  d.ph.remove();
  list.querySelectorAll('.drop-into').forEach((x) => x.classList.remove('drop-into'));
  d.row.classList.remove('dragging');
  d.row.removeAttribute('style');
  document.body.classList.remove('is-dragging');
  suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
  if (!n) return;
  if (d.into) { moveNoteToGroup(n.id, d.into); return; } // 접힌 그룹 위에 놓으면 그 그룹으로
  if (!container) return;
  const t = container.dataset.target || 'none';
  const pinned = t === 'pinned';
  const gid = t.startsWith('g:') ? t.slice(2) : t === 'none' ? null : n.groupId; // 고정 구역은 원래 그룹을 기억해 둔다
  S.notes.splice(S.notes.indexOf(n), 1);
  n.pinned = pinned;
  n.groupId = gid;
  if (prev) S.notes.splice(S.notes.indexOf(prev) + 1, 0, n);
  else if (next) S.notes.splice(S.notes.indexOf(next), 0, n);
  else if (pinned) S.notes.unshift(n);
  else S.notes.push(n);
  persist(); renderSidebar();
}
