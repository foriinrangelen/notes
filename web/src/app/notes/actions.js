/* ============================================================================
 *  note 고르기 · 새로 만들기 · 편집 시작/끝/저장/취소
 * ============================================================================
 *  select(id)    note 보기
 *  newNote()     새 note (빈 문서로 바로 편집)
 *  startEdit()   편집 시작: 보던 장 맨 앞에 커서 (캐러셀은 S.carIdx, 아래로 보기는 화면 위쪽 1/3의 장)
 *  saveEdit()    저장 → 버전 기록 · 서버 동기화
 *  cancelEdit()  취소 (바뀐 게 있으면 버릴지 묻는다)
 *  leaveEdit()   다른 곳으로 가기 전에 부른다: 바뀐 게 있으면 묻고, 떠나도 되면 true
 *  endEdit()     편집 상태를 끝내고 마지막으로 보던 장을 기억한다 (돌아오면 그 장)
 *  dirty()       저장 안 한 변경이 있는지
 *  openDraft(rec) 임시 저장본(draft-save.js)을 그 note의 편집 화면으로 연다 (note가 없으면 새 note로)
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { canon, isEmptyHtml } from '../lib/sanitize.js';
import { uid } from '../data/storage.js';
import { persist } from '../data/sync.js';
import { updateStatus } from '../account/account.js';
import { current } from '../core/helpers.js';
import { DEFAULT_LH } from '../page/page-settings.js';
import { fit } from '../page/paginate.js';
import { render, renderSidebar } from '../view/render.js';
import { expandGroupOf } from '../list/groups.js';
import { pageView } from '../view/page-view.js';
import { carGo } from '../view/carousel.js';
import { renderMain } from '../view/screens.js';
import { draft, editorOpen, pageMeta, sameMeta } from '../editor/editor.js';
import { focusEditor } from '../page/page-setup-dialog.js';
import { hist } from '../editor/history.js';
import { ask, toast } from '../share/share-view.js';
import { rangeAt } from '../core/events.js';
import { clearDraft } from './draft-save.js';
import { jumpToHit } from '../view/search-hits.js';

/* ---------- Actions ---------- */
export function dirty() {
  if (!state.editing) return false;
  const n = current();
  if (!n || !editorOpen()) return false;
  const d = draft();
  return d.title !== n.title || canon(d.html) !== n.html || d.margin !== n.margin || d.lineHeight !== n.lineHeight || !sameMeta(d, pageMeta(n));
}
// 편집 중이면 버릴지 확인한다. 계속 진행해도 되면 true.
export async function leaveEdit() {
  if (!state.editing) return true;
  if (dirty() && !(await ask({ message: '저장하지 않은 변경 내용이 있습니다. 버릴까요?', ok: '버리기', danger: true }))) return false;
  if (state.isNew) { S.notes = S.notes.filter((n) => n.id !== state.selectedId); state.selectedId = null; }
  endEdit();
  return true;
}
// 편집 상태 끝내기 + 돌아갈 장 기억 (저장 · 취소 뒤 공통)
export function endEdit() {
  if (pageView === 'down' && editorOpen() && current()) S.downReturn = { id: current().id, page: editPageNow() };
  else if (editorOpen() && !$('#editWrap.side')) S.carIdx = editPageNow(); // 한 장으로 편집 → 캐러셀 보기: 편집하며 보던 장으로
  Object.assign(state, { editing: false, isNew: false, edit: null });
  clearDraft(); // 저장했거나 버렸으니 임시 저장본도 지운다
  clearTimeout(hist.timer); hist.timer = 0; hist.stack = []; hist.i = -1;
  $('#pop').hidden = true;
}
// 편집 상태 시작 (편집 중인 값을 state.edit에 복사)
function beginEdit(n) {
  Object.assign(state, { editing: true, edit: { title: n.title, html: n.html, margin: n.margin, lineHeight: n.lineHeight, ...pageMeta(n) } });
}

// note 보기 (편집 중이면 먼저 떠나도 되는지 묻는다)
export async function select(id) {
  if (state.view === 'note' && id === state.selectedId && !state.editing) { document.body.classList.add('show-detail'); fit(); if (state.q) jumpToHit(); return; } // 검색 중이면 찾은 곳으로
  if (!(await leaveEdit())) return;
  state.view = 'note';
  state.selectedId = id;
  expandGroupOf(current()); // 접힌 그룹 안의 note면 펼쳐서 보이게
  document.body.classList.add('show-detail');
  render();
}

// 사용법 등 다른 화면으로 이동
export async function goView(view) {
  if (!(await leaveEdit())) return;
  state.view = view;
  state.selectedId = null;
  document.body.classList.add('show-detail');
  render();
  const sc = $('#main .help');
  if (sc) sc.scrollTop = 0;
}

// 새 빈 문서. groupId를 주면 그 그룹의 맨 위에 만든다. 저장하지 않고 취소하면 만들어지지 않는다.
export async function newNote(groupId = null) {
  if (!(await leaveEdit())) return;
  const now = Date.now();
  const n = { id: uid(), title: '', html: '', layout: 'blank', pinned: false, groupId, margin: 'normal', lineHeight: DEFAULT_LH, header: '', footer: null, pageNum: 'total', createdAt: now, updatedAt: now, deletedAt: null }; // 새 문서는 빈 A4
  S.notes.unshift(n); // 해당 구역의 맨 위
  expandGroupOf(n);
  state.view = 'note';
  state.selectedId = n.id;
  state.isNew = true;
  beginEdit(n);
  document.body.classList.add('show-detail');
  render();
  if ($('#edTitle')) $('#edTitle').focus(); else focusEditor();
}

// 임시 저장본 되살리기: 그 note를 고르고 임시 저장본 내용으로 편집 화면을 연다.
// note가 없으면(한 번도 저장 안 한 새 note · 완전히 지운 note) 새 note로 만든다 — 저장하지 않고 취소하면 사라진다
export async function openDraft(rec) {
  if (!(await leaveEdit())) return;
  let n = S.notes.find((x) => x.id === rec.noteId);
  state.isNew = false;
  if (!n) {
    const now = Date.now(), gid = rec.groupId && S.groups.some((g) => g.id === rec.groupId) ? rec.groupId : null;
    const id = S.trash.some((t) => t.id === rec.noteId) ? uid() : rec.noteId; // 휴지통에 있는 note면 겹치지 않게 새 id
    n = { id, title: '', html: '', layout: rec.layout === 'doc' ? 'doc' : 'blank', pinned: false, groupId: gid, margin: rec.margin || 'normal', lineHeight: rec.lineHeight || DEFAULT_LH, header: '', footer: null, pageNum: 'total', createdAt: now, updatedAt: now, deletedAt: null };
    S.notes.unshift(n);
    state.isNew = true;
  }
  expandGroupOf(n);
  state.view = 'note';
  state.selectedId = n.id;
  Object.assign(state, { editing: true, edit: { title: rec.title || '', html: rec.html || '', margin: rec.margin || n.margin, lineHeight: rec.lineHeight || n.lineHeight, ...pageMeta(rec) } });
  document.body.classList.add('show-detail');
  render();
  focusEditor();
  toast('임시 저장본을 되살렸습니다. 저장을 눌러야 계정에 반영됩니다.');
}

// 지금 note 편집 시작 (보던 장에서)
export function startEdit() {
  const page = pageView === 'side' && $('#sheets.side') ? S.carIdx : downPageNow(); // 캐러셀 · 아래로 보기에서 보던 장에서 편집을 시작한다
  if (pageView === 'down') S.carIdx = page; // 아래로 보기 → 캐러셀 편집: 그 장을 가운데에 펼쳐야 커서를 둘 수 있다 (화면 밖 장은 커서 자리를 못 찾음)
  beginEdit(current());
  renderMain();
  if (!(page > 0 && focusEditorAt(page))) focusEditor();
}
/* 아래로 보기: 지금 보던 장을 기억했다가 편집을 시작 · 끝낼 때 그 장으로 (캐러셀은 carIdx를 쓴다) */
// downReturn: core/store.js의 S.downReturn 로 옮김 // { id, page } 편집을 끝내고 아래로 보기로 돌아올 때 보여 줄 장
// 아래로 보기 화면에서 주로 보이는 장 (화면 위쪽 1/3 지점에 걸친 장)
function downPageNow() {
  const sheets = [...document.querySelectorAll('#sheets:not(.side) > .sheet')];
  if (!sheets.length) return 0;
  const desk = sheets[0].closest('.desk'), y = desk.getBoundingClientRect().top + desk.clientHeight / 3;
  const i = sheets.findIndex((sh) => sh.getBoundingClientRect().bottom > y);
  return i < 0 ? sheets.length - 1 : i;
}
// 편집 중 지금 장: 캐러셀 편집은 가운데 장, 한 장으로 편집은 커서(없으면 화면 위쪽 1/3)보다 위에 있는 점선 수
function editPageNow() {
  if ($('#editWrap.side')) return S.carIdx;
  const b = $('#edBody'), marks = [...document.querySelectorAll('#markers > .pmark')];
  if (!b || !marks.length) return 0;
  const sel = getSelection(), desk = b.closest('.desk'), dr = desk.getBoundingClientRect();
  let y = null;
  if (sel.rangeCount && b.contains(sel.focusNode)) { // 커서가 화면에 보이면 커서가 있는 장, 스크롤해서 커서가 안 보이면 보고 있는 장
    const n = sel.focusNode, rc = sel.getRangeAt(0).getClientRects()[0] || (n.nodeType === 1 ? n : n.parentElement).getBoundingClientRect();
    if (rc.bottom > dr.top && rc.top < dr.bottom) y = rc.top;
  }
  if (y === null) { // 맨 아래까지 내렸으면 마지막 장 (마지막 장은 짧아서 화면 위쪽까지 올라오지 않는다)
    if (desk.scrollTop + desk.clientHeight >= desk.scrollHeight - 4) return marks.length;
    y = dr.top + desk.clientHeight / 3;
  }
  return marks.filter((m) => m.getBoundingClientRect().top <= y).length;
}
// 캐러셀 편집: 그 장(용지) 안에서 (x, y)와 가장 가까운 줄의 커서 자리 (화면 좌표)
export function caretInSheet(sheet, x, y) {
  const b = $('#edBody'), pr = sheet.getBoundingClientRect();
  let best = null, bestD = Infinity;
  for (const el of b.children) {
    if (el.classList.contains('pb')) continue;
    for (const rc of el.getClientRects()) {
      if (rc.right < pr.left || rc.left > pr.right || !rc.height) continue;
      const dx = Math.max(rc.left - x, 0, x - rc.right), dy = Math.max(rc.top - y, 0, y - rc.bottom);
      if (dx + dy * 4 < bestD) { bestD = dx + dy * 4; best = rc; }
    }
  }
  if (!best) return null;
  const r = rangeAt(Math.min(Math.max(x, best.left + 1), best.right - 1), Math.min(Math.max(y, best.top + 2), best.bottom - 2));
  return r && b.contains(r.startContainer) ? r : null;
}
// page번째 장(0부터)의 맨 앞에 커서를 두고 그 장을 보여 준다. 캐러셀 편집 · 한 장으로 편집 둘 다
function focusEditorAt(page) {
  const b = $('#edBody');
  if (!b) return false;
  let r = null;
  if ($('#editWrap.side')) {
    const sheet = $('#edSheets').children[page];
    if (!sheet) return false;
    const pr = sheet.getBoundingClientRect();
    r = caretInSheet(sheet, pr.left, pr.top);
  } else { // 한 장으로: 그 장이 시작되는 점선 바로 아래 블록
    const mark = $('#markers').children[page - 1];
    if (!mark) return false;
    const y = mark.getBoundingClientRect().top;
    let el = [...b.children].find((x) => !x.classList.contains('pb') && x.getBoundingClientRect().bottom > y + 2);
    if (!el) return false;
    // 목록 · 표가 장을 넘어 이어지면 그 장의 첫 항목 · 첫 행의 첫 칸으로
    const rows = /^(UL|OL)$/.test(el.tagName) ? [...el.children] : el.tagName === 'TABLE' ? [...el.rows] : [];
    const row = rows.find((x) => x.getBoundingClientRect().top >= y - 2);
    if (row) el = row.tagName === 'TR' ? row.cells[0] || row : row;
    r = document.createRange(); r.selectNodeContents(el); r.collapse(true);
    const desk = b.closest('.desk');
    desk.scrollTop += y - desk.getBoundingClientRect().top - 40;
  }
  if (!r) return false;
  b.focus({ preventScroll: true });
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  if ($('#editWrap.side')) carGo(page, false);
  return true;
}

// stay: true(Ctrl+S)면 저장만 하고 편집을 계속한다. 저장 버튼은 저장 후 보기 화면으로 돌아간다.
export function saveEdit(stay = false) {
  const n = current();
  if (!n || !state.editing) return;
  const d = draft();
  if (!d.title && isEmptyHtml(d.html)) {
    toast(n.layout === 'blank' ? '내용을 입력하세요.' : '제목이나 내용을 입력하세요.');
    if (!stay) { if ($('#edTitle')) $('#edTitle').focus(); else focusEditor(); }
    return;
  }
  Object.assign(n, { title: d.title, html: canon(d.html), margin: d.margin, lineHeight: d.lineHeight, ...pageMeta(d), updatedAt: Date.now() });
  if (stay) {
    state.isNew = false; // 한 번 저장했으니 취소해도 문서는 남는다
    state.edit = { ...state.edit, title: d.title, html: d.html };
    clearDraft();
    persist();
    renderSidebar();
    updateStatus();
    toast('저장했습니다.');
    return;
  }
  endEdit();
  persist(); render();
  toast('저장했습니다.');
}

// 편집 취소
export async function cancelEdit() { if (await leaveEdit()) render(); }
