import { $ } from '../core/base.js';
import { svg } from '../ui/icons.js';
import { uid } from '../data/storage.js';
import { api } from '../data/api.js';
import { esc, rel } from '../core/helpers.js';
import { toast } from '../share/share-view.js';
import { modalOpen, openModal, setModalFoot } from '../ui/modal.js';
import { ICON_UPLOAD } from '../account/avatar.js';

/* ---------- 파일 보관함 ----------
   아무 파일이나 올려 두고, 같은 계정으로 로그인한 다른 기기에서 내려받는 임시 클라우드 (KV, src/routes/files.ts)
   올리기: 끌어다 놓기 · 눌러서 고르기(여러 개). 하나씩 차례로 올리고 진행률을 보여 준다. 창을 닫아도 계속 올린다
   삭제: 한 번 누르면 "정말 삭제"로 바뀌고, 3초 안에 한 번 더 누르면 지운다 */
const fmtBytes = (b) => (b < 1024 ? `${b}B` : b < 1048576 ? `${(b / 1024).toFixed(b < 10240 ? 1 : 0)}KB`
  : b < 1073741824 ? `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)}MB` : `${(b / 1073741824).toFixed(1)}GB`);
const ICON_FILE = svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>');
export const cloud = { files: null, used: 0, limits: { file: 25 * 1048576, total: 700 * 1048576, count: 500 }, queue: [], busy: false, armed: null, armTimer: 0, error: '' };

function openCloud() {
  openModal({ title: '파일 보관함', width: 560, kind: 'cloud', onClick: onCloudClick });
  $('#modalBody').innerHTML = `
      <div class="drop-zone cloud-drop" id="cloudDrop" role="button" tabindex="0" data-cl="pick">
        ${ICON_UPLOAD}
        <strong>파일을 여기로 끌어다 놓으세요</strong>
        <span>또는 눌러서 고르기 · 여러 개 한 번에 · 파일 하나 ${fmtBytes(cloud.limits.file)}까지</span>
      </div>
      <div class="cloud-usage" id="cloudUsage"></div>
      <div class="cloud-list" id="cloudList"></div>`;
  setModalFoot('<span class="hint">같은 계정으로 로그인한 다른 기기에서 내려받을 수 있습니다.</span><button class="btn" data-modal-close>닫기</button>');
  renderCloud();
  loadCloud();
}
async function loadCloud() {
  try {
    const r = await api('GET', '/api/files');
    cloud.files = r.files; cloud.used = r.used; cloud.limits = r.limits; cloud.error = '';
  } catch (e) {
    cloud.error = e.message || '파일 목록을 불러오지 못했습니다.';
  }
  renderCloud();
}
function renderCloud() {
  if (!modalOpen('cloud')) return;
  const L = cloud.limits, files = cloud.files || [];
  const pct = Math.min(100, (cloud.used / L.total) * 100);
  $('#cloudUsage').innerHTML = cloud.files ? `<span>${fmtBytes(cloud.used)} / ${fmtBytes(L.total)} 사용 · 파일 ${files.length}개</span><span class="bar"><i style="width:${pct.toFixed(1)}%"></i></span>` : '';
  const up = cloud.queue.map((u) => `
      <div class="cloud-item" data-up="${u.key}">${ICON_FILE}
        <div class="ct"><b>${esc(u.file.name)}</b><span>${u.started ? '올리는 중' : '기다리는 중'} · ${fmtBytes(u.file.size)}</span><div class="prog"><i style="width:${u.pct || 0}%"></i></div></div>
        <button class="btn small" data-cl="cancel" data-key="${u.key}">취소</button>
      </div>`).join('');
  const rows = files.map((f) => `
      <div class="cloud-item">${ICON_FILE}
        <div class="ct"><b title="${esc(f.name)}">${esc(f.name)}</b><span>${fmtBytes(f.size)} · ${rel(f.createdAt)}</span></div>
        <a class="btn small" href="/api/files/${encodeURIComponent(f.id)}" download title="이 기기에 내려받기">내려받기</a>
        <button class="btn small danger" data-cl="del" data-id="${esc(f.id)}">${cloud.armed === f.id ? '정말 삭제' : '삭제'}</button>
      </div>`).join('');
  const empty = cloud.error ? esc(cloud.error) : !cloud.files ? '불러오는 중…' : '올린 파일이 없습니다.<br>여기에 올려 두면 다른 기기에서 같은 계정으로 로그인해 내려받을 수 있습니다.';
  $('#cloudList').innerHTML = up + rows || `<div class="cloud-empty">${empty}</div>`;
}
// 고른 파일을 차례로 올린다 (한 번에 하나)
function queueCloud(list) {
  const L = cloud.limits;
  for (const file of list) {
    if (file.size > L.file) { toast(`"${file.name}"은(는) ${fmtBytes(L.file)}보다 커서 올릴 수 없습니다.`); continue; }
    cloud.queue.push({ key: uid(), file, pct: 0, started: false, xhr: null });
  }
  renderCloud();
  pumpCloud();
}
function pumpCloud() {
  if (cloud.busy) return;
  const u = cloud.queue[0];
  if (!u) return;
  cloud.busy = true; u.started = true;
  const xhr = new XMLHttpRequest(); // fetch는 올리기 진행률을 알 수 없어서 XHR을 쓴다
  u.xhr = xhr;
  xhr.open('POST', '/api/files');
  xhr.setRequestHeader('X-Requested-With', 'knotes');
  xhr.setRequestHeader('X-File-Name', encodeURIComponent(u.file.name));
  xhr.upload.onprogress = (e) => {
    if (!e.lengthComputable) return;
    u.pct = Math.round((e.loaded / e.total) * 100);
    const bar = modalOpen('cloud') && document.querySelector(`[data-up="${u.key}"] .prog i`);
    if (bar) bar.style.width = u.pct + '%';
  };
  const done = (msg) => {
    cloud.queue = cloud.queue.filter((x) => x !== u);
    cloud.busy = false;
    if (msg) toast(msg);
    renderCloud();
    pumpCloud();
  };
  xhr.onload = () => {
    let r = null;
    try { r = JSON.parse(xhr.responseText); } catch (e) {}
    if (xhr.status === 200 && r && r.file) {
      if (cloud.files) { cloud.files.unshift(r.file); cloud.used += r.file.size; }
      done(modalOpen('cloud') ? '' : `"${r.file.name}"을(를) 파일 보관함에 올렸습니다.`);
    } else done((r && r.error) || `"${u.file.name}"을(를) 올리지 못했습니다 (${xhr.status}).`);
  };
  xhr.onerror = () => done('서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.');
  xhr.onabort = () => done('');
  xhr.send(u.file);
}
async function onCloudClick(t) {
  const el = t.closest('[data-cl]');
  if (!el) return;
  const act = el.dataset.cl;
  if (act === 'pick') $('#cloudFile').click();
  else if (act === 'cancel') {
    const u = cloud.queue.find((x) => x.key === el.dataset.key);
    if (!u) return;
    if (u.xhr) u.xhr.abort(); else { cloud.queue = cloud.queue.filter((x) => x !== u); renderCloud(); }
  } else if (act === 'del') {
    const id = el.dataset.id;
    clearTimeout(cloud.armTimer);
    // 첫 번째 누름: 그 버튼만 "정말 삭제"로 바꾼다 (목록을 다시 그리지 않아서 두 번째 누름이 빗나가지 않게)
    const label = (fid, text) => { const b = document.querySelector(`[data-cl="del"][data-id="${CSS.escape(fid)}"]`); if (b) b.textContent = text; };
    if (cloud.armed !== id) {
      if (cloud.armed) label(cloud.armed, '삭제');
      cloud.armed = id; label(id, '정말 삭제');
      cloud.armTimer = setTimeout(() => { if (cloud.armed === id) { cloud.armed = null; label(id, '삭제'); } }, 3000);
      return;
    }
    cloud.armed = null;
    el.disabled = true;
    try {
      await api('DELETE', '/api/files/' + encodeURIComponent(id));
      const f = (cloud.files || []).find((x) => x.id === id);
      if (f) { cloud.files = cloud.files.filter((x) => x !== f); cloud.used -= f.size; }
    } catch (e) { toast(e.message); }
    renderCloud();
  }
}
$('#cloudBtn').addEventListener('click', openCloud);
$('#cloudFile').addEventListener('change', (e) => { const l = [...e.target.files]; e.target.value = ''; queueCloud(l); });
$('#modal').addEventListener('dragover', (e) => {
  if (!modalOpen('cloud') || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();
  $('#cloudDrop').classList.add('over');
});
$('#modal').addEventListener('dragleave', (e) => { const z = $('#cloudDrop'); if (z && modalOpen('cloud') && !$('#modal').contains(e.relatedTarget)) z.classList.remove('over'); });
$('#modal').addEventListener('drop', (e) => {
  if (!modalOpen('cloud')) return;
  e.preventDefault();
  $('#cloudDrop').classList.remove('over');
  queueCloud([...e.dataTransfer.files]);
});
document.addEventListener('keydown', (e) => { // 올리기 칸에서 Enter/Space = 파일 고르기
  if (modalOpen('cloud') && e.target.id === 'cloudDrop' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#cloudFile').click(); }
});
// 올리는 중에 창을 닫거나 새로 고치려 하면 한 번 묻는다
window.addEventListener('beforeunload', (e) => { if (cloud.queue.length) { e.preventDefault(); e.returnValue = ''; } });
