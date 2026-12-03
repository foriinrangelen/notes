import { $, HIGHLIGHTS, TEXT_COLORS, state } from '../core/base.js';
import { afterEdit, exec, placeCaret, selClosest } from './edit-layout.js';
import { histFlush, histGo } from './history.js';
import { insertLink, sizeStep } from './font-size.js';

/* ---------- 표 편집 ----------
   행·열 추가(위/아래/왼쪽/오른쪽)·삭제, 열 너비 같게.
   열 너비는 <colgroup><col style="width:N%">로 저장한다 (칸 경계를 끌어서 조절 → setupColResize) */
const colsOf = (table) => { const cg = table.querySelector(':scope > colgroup'); return cg ? [...cg.children] : null; };
// 열을 넣거나 뺄 때 colgroup도 맞춘다. 넣을 때는 옆 열의 너비를 반으로 나눠 준다
function colgroupInsert(table, at, src) {
  const cols = colsOf(table);
  if (!cols) return;
  const ref = cols[src] || cols[cols.length - 1];
  const w = parseFloat(ref.style.width) || 100 / (cols.length + 1);
  ref.style.width = (w / 2).toFixed(1) + '%';
  const c = document.createElement('col'); c.style.width = (w / 2).toFixed(1) + '%';
  if (at >= cols.length) table.querySelector(':scope > colgroup').appendChild(c); else cols[at].before(c);
}
function colgroupRemove(table, idx) {
  const cols = colsOf(table);
  if (!cols || !cols[idx]) return;
  const w = parseFloat(cols[idx].style.width) || 0;
  const nb = cols[idx + 1] || cols[idx - 1];
  if (nb) nb.style.width = ((parseFloat(nb.style.width) || 0) + w).toFixed(1) + '%';
  cols[idx].remove();
}
/* 머리글 행(첫 행) · 머리글 열(첫 열): 그 칸들을 th로 바꾼다. 둘 다 켜면 왼쪽 위 칸은 둘에 함께 속한다 */
export function hdrState(table) {
  const rows = [...table.rows];
  const hr = !!rows[0] && rows[0].cells.length > 0 && [...rows[0].cells].every((c) => c.tagName === 'TH');
  const hc = rows.length > 1 && rows.every((r) => r.cells[0] && r.cells[0].tagName === 'TH');
  return { hr, hc };
}
function setCellTag(cell, tag) {
  if (cell.tagName === tag.toUpperCase()) return;
  const n = document.createElement(tag);
  for (const a of cell.attributes) n.setAttribute(a.name, a.value);
  while (cell.firstChild) n.appendChild(cell.firstChild);
  cell.replaceWith(n);
}
function applyHeaders(table, hr, hc) {
  [...table.rows].forEach((row, i) => [...row.cells].forEach((c, k) => setCellTag(c, (hr && i === 0) || (hc && k === 0) ? 'th' : 'td')));
}
function tableOp(op) {
  const cell = selClosest('td,th');
  if (!cell) return;
  histFlush();
  const tr = cell.parentElement, table = cell.closest('table'), idx = cell.cellIndex;
  const hs = hdrState(table), ri = tr.rowIndex;
  // 칸을 th ↔ td로 바꾸면 커서가 칸 밖으로 밀려나므로, 작업 뒤 원래 글자 자리(없으면 같은 칸)로 되돌린다
  const s0 = getSelection(), keep = s0.rangeCount ? [s0.anchorNode, s0.anchorOffset] : null;
  const restoreCaret = (ci) => {
    if (!table.isConnected) return;
    const s = getSelection();
    if (s.rangeCount && s.anchorNode.nodeType === 3 && table.contains(s.anchorNode)) return;
    if (keep && keep[0].nodeType === 3 && keep[0].isConnected && table.contains(keep[0])) {
      const r = document.createRange(); r.setStart(keep[0], Math.min(keep[1], keep[0].length)); r.collapse(true);
      s.removeAllRanges(); s.addRange(r); return;
    }
    const c = table.rows[Math.min(ri, table.rows.length - 1)];
    const cell = c && c.cells[Math.min(ci, c.cells.length - 1)];
    if (cell) placeCaret(cell, false);
  };
  if (op === 'hdrRow' || op === 'hdrCol') {
    applyHeaders(table, op === 'hdrRow' ? !hs.hr : hs.hr, op === 'hdrCol' ? !hs.hc : hs.hc);
    restoreCaret(idx);
    afterEdit();
    return;
  }
  const newRow = () => {
    const row = document.createElement('tr');
    for (let i = 0; i < tr.cells.length; i++) { const td = document.createElement('td'); td.innerHTML = '<br>'; row.appendChild(td); }
    return row;
  };
  const addCol = (at) => {
    for (const row of table.rows) {
      const ref = row.cells[Math.min(at, row.cells.length - 1)];
      const c = document.createElement(ref && ref.tagName === 'TH' ? 'th' : 'td');
      c.innerHTML = '<br>';
      if (!ref) row.appendChild(c); else if (at >= row.cells.length) ref.after(c); else ref.before(c);
    }
    colgroupInsert(table, at, idx);
  };
  if (op === 'rowAdd') tr.after(newRow());
  else if (op === 'rowAbove') tr.before(newRow());
  else if (op === 'colAdd') addCol(idx + 1);
  else if (op === 'colLeft') addCol(idx);
  else if (op === 'rowDel') { if (table.rows.length <= 1) table.remove(); else tr.remove(); }
  else if (op === 'colDel') {
    if (tr.cells.length <= 1) table.remove();
    else { [...table.rows].forEach((row) => row.cells[idx] && row.cells[idx].remove()); colgroupRemove(table, idx); }
  } else if (op === 'colEven') { const cg = table.querySelector(':scope > colgroup'); if (cg) cg.remove(); }
  else if (op === 'tableDel') table.remove();
  if (table.isConnected && (hs.hr || hs.hc)) { // 행 · 열을 넣고 지워도 머리글 행 · 열은 그대로
    applyHeaders(table, hs.hr, hs.hc);
    if (!/^(rowDel|colDel)$/.test(op)) restoreCaret(op === 'colLeft' ? idx + 1 : idx);
  }
  afterEdit();
}

/* 표 열 너비 조절: 칸의 오른쪽 경계(±4px)에 마우스를 올리면 커서가 바뀌고, 끌면 그 열과 오른쪽 열의 너비를 나눠 가진다.
   칸 합치기(colspan)가 있는 표는 열 위치가 어긋나서 지원하지 않는다. */
function colEdgeAt(e) {
  const cell = e.target.closest && e.target.closest('#edBody td, #edBody th');
  if (!cell) return null;
  const table = cell.closest('table');
  if (table.querySelector('[colspan]')) return null;
  const r = cell.getBoundingClientRect();
  const row = cell.parentElement;
  let i = cell.cellIndex;
  if (Math.abs(e.clientX - r.left) <= 4 && i > 0) i -= 1;           // 왼쪽 경계 = 왼쪽 칸의 오른쪽 경계
  else if (Math.abs(e.clientX - r.right) > 4) return null;
  if (i >= row.cells.length - 1) return null;                         // 맨 오른쪽 경계는 표 너비라 조절하지 않는다
  return { table, i };
}
function ensureColgroup(table) {
  let cg = table.querySelector(':scope > colgroup');
  const first = table.rows[0];
  if (cg && cg.children.length === first.cells.length) return [...cg.children];
  if (cg) cg.remove();
  const tw = table.getBoundingClientRect().width;
  cg = document.createElement('colgroup');
  [...first.cells].forEach((c) => { const col = document.createElement('col'); col.style.width = (c.getBoundingClientRect().width / tw * 100).toFixed(1) + '%'; cg.appendChild(col); });
  table.prepend(cg);
  return [...cg.children];
}
document.addEventListener('pointermove', (e) => {
  const b = $('#edBody');
  if (!b || !state.editing || document.body.classList.contains('col-resizing')) return;
  b.classList.toggle('col-hover', !!colEdgeAt(e));
});
document.addEventListener('pointerdown', (e) => {
  if (!state.editing || e.button !== 0) return;
  const hit = colEdgeAt(e);
  if (!hit) return;
  e.preventDefault();
  const cols = ensureColgroup(hit.table);
  const a = cols[hit.i], bcol = cols[hit.i + 1];
  const wa = parseFloat(a.style.width), wb = parseFloat(bcol.style.width);
  const tw = hit.table.getBoundingClientRect().width, x0 = e.clientX;
  document.body.classList.add('col-resizing');
  const move = (ev) => {
    const d = (ev.clientX - x0) / tw * 100;
    const na = Math.min(wa + wb - 3, Math.max(3, wa + d));
    a.style.width = na.toFixed(1) + '%';
    bcol.style.width = (wa + wb - na).toFixed(1) + '%';
  };
  const up = () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.body.classList.remove('col-resizing');
    afterEdit();
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
}, true);

function openPop(kind, btn) {
  const pop = $('#pop');
  if (!pop.hidden && pop.dataset.kind === kind) { pop.hidden = true; return; }
  const colors = kind === 'color' ? TEXT_COLORS : HIGHLIGHTS;
  pop.innerHTML = colors.map((c, i) => `<button class="sw${c === 'transparent' ? ' none' : ''}" data-color="${c}" style="background:${c}"
      title="${kind === 'color' ? (i === 0 ? '기본색' : c) : (c === 'transparent' ? '형광펜 없음' : c)}"></button>`).join('');
  pop.dataset.kind = kind;
  const r = btn.getBoundingClientRect();
  pop.hidden = false;
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.top = (r.bottom + 6) + 'px';
}

export function onFmt(cmd, btn) {
  $('#pop').hidden = true;
  switch (cmd) {
    case 'color': case 'highlight': openPop(cmd, btn); break;
    case 'undo': histGo(-1); break;
    case 'redo': histGo(1); break;
    case 'sizeUp': sizeStep(1); break;
    case 'sizeDown': sizeStep(-1); break;
    case 'link': insertLink(); break;
    case 'image': $('#imgFile').click(); break;
    case 'table': {
      const row = (tag) => '<tr>' + `<${tag}><br></${tag}>`.repeat(3) + '</tr>';
      exec('insertHTML', '<table><tbody>' + row('th') + row('td') + row('td') + '</tbody></table><p><br></p>');
      break;
    }
    case 'hr': exec('insertHorizontalRule'); break;
    case 'pagebreak': exec('insertHTML', '<div class="pb"></div><p><br></p>'); break;
    case 'rowAdd': case 'rowAbove': case 'colAdd': case 'colLeft': case 'rowDel': case 'colDel': case 'colEven': case 'tableDel':
    case 'hdrRow': case 'hdrCol': tableOp(cmd); break;
    default: exec(cmd);
  }
}
