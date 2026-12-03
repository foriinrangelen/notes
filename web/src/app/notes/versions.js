import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { sanitizeNote } from '../data/storage.js';
import { api } from '../data/api.js';
import { persist, sync } from '../data/sync.js';
import { current, docHtml, esc, footLabel } from '../core/helpers.js';
import { paginate, renderSheets, waitImages } from '../page/paginate.js';
import { render } from '../view/render.js';
import { fitInto } from './print.js';
import { ask, toast } from '../share/share-view.js';
import { closeModal, modalOpen, openModal } from '../ui/modal.js';
import { flushSync } from '../account/login.js';

/* ---------- 버전 기록 ----------
   저장할 때 서버가 덮어쓰기 전 내용을 남겨 둔다 (10분에 한 번, note마다 최근 20개).
   예전 버전을 골라 A4로 미리 보고 되돌릴 수 있다. 되돌리기 직전 내용도 기록에 남으므로 되돌린 것을 다시 되돌릴 수 있다. */
export async function openHistory() {
  const n = current();
  if (!n || state.editing) return;
  const id = n.id;
  let versions = [], sel = 'now', seq = 0;
  openModal({
    title: '버전 기록', width: 1060, kind: 'history',
    body: `<div class="hist">
        <div class="hist-list" id="histList"><div class="hist-empty">불러오는 중…</div></div>
        <div class="hist-view"><div class="sheets" id="histSheets"></div></div></div>`,
    foot: '<span class="hint" id="histHint">저장할 때 10분에 한 번씩 예전 내용이 남습니다 (최근 20개).</span><button class="btn" data-modal-close>닫기</button><button class="btn primary" data-hist="restore" disabled>이 버전으로 되돌리기</button>',
    onClick: (t) => {
      const item = t.closest('[data-hv]');
      if (item) { select(item.dataset.hv); return; }
      if (t.closest('[data-hist="restore"]')) restore();
    },
  });
  const show = (note) => {
    const sheets = $('#histSheets');
    if (!sheets) return;
    const blank = note.layout === 'blank';
    const html = docHtml(note);
    const r = paginate(html, blank, note);
    renderSheets(sheets, r.pages, footLabel(note), blank, note);
    fitInto(sheets);
    if (r.pending) waitImages(html, () => { if (modalOpen('history') && sel === (note.vid || 'now')) show(note); });
  };
  const listHtml = () => {
    const cur = S.notes.find((x) => x.id === id) || n;
    const item = (key, head, sub) => `<button class="hist-item${sel === key ? ' active' : ''}" data-hv="${key}">${head}<span>${sub}</span></button>`;
    return item('now', '<b>현재</b>', esc(new Date(cur.updatedAt).toLocaleString('ko-KR')))
      + versions.map((v) => item(String(v.id), `<b>${esc(new Date(v.savedAt).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</b>`,
        esc([v.title, v.preview].filter(Boolean).join(' — ') || '빈 문서')))
        .join('')
      + (versions.length ? '' : '<div class="hist-empty">아직 남은 기록이 없습니다.<br>내용을 고쳐 저장하면 이전 내용이 여기에 남습니다.</div>');
  };
  async function select(key) {
    sel = key;
    const my = ++seq;
    $('#histList').innerHTML = listHtml();
    const btn = $('#modalFoot [data-hist="restore"]');
    btn.disabled = true;
    const cur = S.notes.find((x) => x.id === id);
    if (!cur) { closeModal(); return; }
    if (key === 'now') { show(cur); return; }
    try {
      const v = await api('GET', `/api/notes/${encodeURIComponent(id)}/versions/${encodeURIComponent(key)}`);
      if (my !== seq || !modalOpen('history')) return;
      const note = sanitizeNote({ ...cur, title: v.title, html: v.html, margin: v.margin, lineHeight: v.lineHeight, updatedAt: v.savedAt });
      note.vid = key;
      show(note);
      btn.disabled = false;
    } catch (e) { toast(e.message || '기록을 불러오지 못했습니다.'); }
  }
  async function restore() {
    const cur = S.notes.find((x) => x.id === id);
    if (!cur || sel === 'now') return;
    if (!(await ask({ message: '이 버전으로 되돌릴까요?\n지금 내용은 버전 기록에 남아서 다시 되돌릴 수 있습니다.', ok: '되돌리기' }))) return;
    try {
      await flushSync(); // 지금 내용이 먼저 서버에 있어야 기록으로 남는다
      const v = await api('GET', `/api/notes/${encodeURIComponent(id)}/versions/${encodeURIComponent(sel)}`);
      const clean = sanitizeNote({ ...cur, title: v.title, html: v.html, margin: v.margin, lineHeight: v.lineHeight });
      Object.assign(cur, { title: clean.title, html: clean.html, margin: clean.margin, lineHeight: clean.lineHeight, updatedAt: Date.now() });
      sync.snapshot.add(id); // 덮어쓰기 전 내용을 꼭 기록에 남기라고 서버에 알린다
      persist();
      closeModal();
      render();
      toast('예전 버전으로 되돌렸습니다.');
    } catch (e) { toast(e.message || '되돌리지 못했습니다.'); }
  }
  select('now');
  try {
    try { await flushSync(); } catch (e) {}
    const r = await api('GET', `/api/notes/${encodeURIComponent(id)}/versions`);
    if (!modalOpen('history')) return;
    versions = r.versions || [];
    $('#histList').innerHTML = listHtml();
  } catch (e) {
    if (!modalOpen('history')) return;
    versions = [];
    $('#histList').innerHTML = listHtml().replace(/<div class="hist-empty">[\s\S]*$/, '') + `<div class="hist-empty">${esc(e.offline ? '오프라인이라 기록을 불러올 수 없습니다.' : e.message || '기록을 불러오지 못했습니다.')}</div>`;
  }
}
