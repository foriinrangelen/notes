/* ============================================================================
 *  공유 화면 · 내보내기/가져오기 · 확인 창 · 알림
 * ============================================================================
 *  이름과 달리 여러 공용 기능이 모여 있다:
 *    openSharePage(token)  /s/<토큰>으로 열었을 때의 읽기 전용 화면 (navbar 없음)
 *    exportNotes / importNotes  JSON 백업 파일 내보내기 · 가져오기 (이미지도 파일 안에 넣는다)
 *    ask({ message, input })    확인/입력 창. await ask(...) → true/false 또는 입력값(취소 null)
 *    toast(msg, action)         아래쪽 짧은 알림 (되돌리기 버튼을 넣을 수 있다)
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { ICON } from '../ui/icons.js';
import { fixGroupRefs, sanitizeGroup, sanitizeNote } from '../data/storage.js';
import { api } from '../data/api.js';
import { persist } from '../data/sync.js';
import { docHtml, esc, fmtDate, footLabel, noteName } from '../core/helpers.js';
import { fit, paginate, renderSheets, waitImages } from '../page/paginate.js';
import { render } from '../view/render.js';
import { readDataUrl } from '../editor/insert-image.js';
import { leaveEdit } from '../notes/actions.js';
import { savePdf } from '../notes/print.js';

/* ---------- 공유 링크로 연 화면 (/s/<token>) ----------
   로그인하지 않은 사람도 보는 읽기 전용 화면. 같은 index.html을 쓰고 앱 화면 대신 이것만 보여 준다. */
export async function openSharePage(token) {
  document.body.classList.add('share-mode');
  document.body.classList.remove('locked'); // 출력(beforeprint)이 잠금 화면으로 보지 않게
  const page = $('#sharePage');
  page.hidden = false;
  page.innerHTML = '<div class="share-msg">불러오는 중…</div>';
  let n;
  try {
    const r = await api('GET', '/api/public/share/' + encodeURIComponent(token));
    n = sanitizeNote({ id: 'shared', ...r.note });
  } catch (e) {
    page.innerHTML = `<div class="share-msg"><p><b>${e.status === 404 ? '열 수 없는 링크입니다.' : '불러오지 못했습니다.'}</b></p><p>${esc(e.status === 404 ? '링크가 끊겼거나, note가 삭제되었습니다.' : e.message || '')}</p></div>`;
    return;
  }
  S.shareNote = n;
  document.title = noteName(n) + ' — Notes';
  page.innerHTML = `
      <div class="toolbar"><span class="tb-title">${esc(noteName(n))}</span>
        <span class="info">읽기 전용 · ${esc(fmtDate(n.updatedAt))}</span>
        <div class="spacer"></div>
        <button class="btn" data-share-act="pdf">PDF</button>
        <button class="btn primary" data-share-act="print" aria-label="출력">${ICON.print}<span class="btn-label">출력</span></button></div>
      <div class="workspace"><div class="desk"><div class="sheets" id="shareSheets"></div></div></div>`;
  const draw = (retry) => {
    const blank = n.layout === 'blank';
    const html = docHtml(n);
    const r = paginate(html, blank, n);
    renderSheets($('#shareSheets'), r.pages, footLabel(n), blank, n);
    fit();
    if (r.pending && !retry) waitImages(html, () => draw(true));
  };
  draw();
  page.addEventListener('click', (e) => {
    const b = e.target.closest('[data-share-act]');
    if (!b) return;
    if (b.dataset.shareAct === 'pdf') savePdf(); else window.print();
  });
}

// 백업 파일 하나로 완전하도록, 이미지 저장소(/img/...)의 이미지는 파일 안에 data: 주소로 넣는다
const IMG_URL_RE = /\/img\/[A-Za-z0-9_-]{20,40}/g;
// /img/... 이미지를 data URL로 바꿔 넣는다 (백업 파일 하나로 완전하도록)
async function embedImages(list) {
  const urls = new Set();
  list.forEach((n) => (n.html.match(IMG_URL_RE) || []).forEach((u) => urls.add(u)));
  if (!urls.size) return list;
  toast(`이미지 ${urls.size}개를 백업 파일에 넣는 중…`);
  const map = new Map();
  await Promise.all([...urls].map(async (u) => {
    try { const r = await fetch(u); if (r.ok) map.set(u, await readDataUrl(await r.blob())); } catch (e) {}
  }));
  return list.map((n) => ({ ...n, html: n.html.replace(IMG_URL_RE, (u) => map.get(u) || u) }));
}
// notes를 JSON 백업 파일로 내려받기
export async function exportNotes() {
  const list = await embedImages(S.notes.filter((n) => !(state.isNew && n.id === state.selectedId)));
  const blob = new Blob([JSON.stringify({ app: 'knotes', version: 2, groups: S.groups, notes: list }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date();
  a.href = URL.createObjectURL(blob);
  a.download = `notes-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`notes ${S.notes.length}개를 내보냈습니다.`);
}

// JSON 백업 파일 가져오기 (같은 id의 note는 덮어씀, 그룹도 함께)
export function importNotes(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    let data;
    try { data = JSON.parse(reader.result); } catch (e) { toast('JSON 파일을 읽을 수 없습니다.'); return; }
    // 예전 백업은 note 배열, 지금 백업은 { groups, notes }
    const rawNotes = Array.isArray(data) ? data : data && Array.isArray(data.notes) ? data.notes : null;
    if (!rawNotes) { toast('올바른 notes 백업 파일이 아닙니다.'); return; }
    const incomingGroups = data && Array.isArray(data.groups) ? data.groups.map(sanitizeGroup).filter(Boolean) : [];
    const incoming = rawNotes.map(sanitizeNote).filter(Boolean);
    if (!incoming.length) { toast('가져올 note가 없습니다.'); return; }
    const ids = new Set(S.notes.map((n) => n.id));
    const overlap = incoming.filter((n) => ids.has(n.id)).length;
    if (!(await ask({ message: `notes ${incoming.length}개를 가져옵니다.${overlap ? `\n같은 ID의 note ${overlap}개는 덮어씁니다.` : ''}\n계속할까요?`, ok: '가져오기' }))) return;
    if (!(await leaveEdit())) return;
    const map = new Map(S.notes.map((n) => [n.id, n]));
    incoming.forEach((n) => map.set(n.id, n));
    S.notes = [...map.values()];
    const gmap = new Map(S.groups.map((g) => [g.id, g]));
    incomingGroups.forEach((g) => gmap.set(g.id, g));
    S.groups = [...gmap.values()];
    fixGroupRefs();
    persist(); render();
    toast(`notes ${incoming.length}개를 가져왔습니다.`);
  };
  reader.readAsText(file);
}

// 확인/입력 창. input이면 입력값(취소 시 null), 아니면 true/false로 끝난다
let dlgResolve = null;
// 확인/입력 창 열기. await 하면 확인 true · 취소 false (input이면 입력값 · 취소 null)
export function ask({ message, input = false, value = '', ok = '확인', cancel = '취소', danger = false, maxLength = 500, type = 'text' }) {
  if (dlgResolve) dlgResolve(input ? null : false);
  const wrap = $('#dlg'), inp = $('#dlgInput'), okBtn = wrap.querySelector('[data-dlg="ok"]');
  $('#dlgMsg').textContent = message;
  inp.hidden = !input;
  inp.type = type;
  inp.value = value;
  inp.maxLength = maxLength;
  okBtn.textContent = ok;
  wrap.querySelector('[data-dlg="cancel"]').textContent = cancel; // 취소 버튼 글자 (기본 "취소")
  okBtn.classList.toggle('danger-btn', danger);
  const prevFocus = document.activeElement;
  wrap.hidden = false;
  (input ? inp : okBtn).focus();
  if (input) inp.select();
  return new Promise((resolve) => {
    dlgResolve = (v) => { dlgResolve = null; wrap.hidden = true; if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true }); resolve(v); };
    wrap.dataset.input = input ? '1' : '';
  });
}
// 확인/입력 창 닫기 (okPressed: 확인을 눌렀는지)
export function closeDlg(okPressed) {
  if (!dlgResolve) return;
  const input = $('#dlg').dataset.input === '1';
  dlgResolve(okPressed ? (input ? $('#dlgInput').value : true) : (input ? null : false));
}

// action: { label, act } 을 주면 토스트 안에 버튼(예: 되돌리기)을 넣고 조금 더 오래 보여 준다
export function toast(msg, action = null) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('has-action', !!action);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = action.label;
    b.addEventListener('click', () => { t.classList.remove('show', 'has-action'); action.act(); });
    t.appendChild(b);
  }
  t.classList.add('show');
  clearTimeout(S.toastTimer);
  S.toastTimer = setTimeout(() => t.classList.remove('show', 'has-action'), action ? 6000 : 2600);
}
