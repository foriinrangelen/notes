/* ============================================================================
 *  파일 보관함 — 데이터 · 올리기 엔진 (/api/files)
 * ============================================================================
 *  창(화면)은 React로 옮겼다: src/notes-ui/CloudDialog.tsx. 이 파일에는 창을 닫아도 계속 돌아야 하는 것만 남았다.
 *    cloud            목록 · 사용량 · 한도 · 올리기 대기열 (데이터의 주인)
 *    subscribeCloud   바뀌면 알려 달라고 등록 (React 창이 쓴다). getCloudRev()는 바뀔 때마다 1씩 오르는 번호
 *    openCloud()      창 열기 → openReactModal('cloud')
 *    loadCloud()      서버에서 목록 · 사용량 · 한도 불러오기
 *    queueCloud(list) 고른 파일을 대기열에 넣고 하나씩 차례로 올린다 (XHR로 진행률)
 *    cancelUpload(key) / deleteCloudFile(id) / resetCloud()(로그아웃: 올리기 중단 · 비우기)
 *  왼쪽 아래 버튼(#cloudBtn)은 서버 설정에 files가 켜져 있을 때만 보인다 (account/account.js).
 * ========================================================================== */
import { $ } from '../core/base.js';
import { uid } from '../data/storage.js';
import { api } from '../data/api.js';
import { toast } from '../share/share-view.js';
import { modalOpen, openReactModal } from '../ui/modal.js';

/* 아무 파일이나 올려 두고, 같은 계정으로 로그인한 다른 기기에서 내려받는 임시 클라우드 (KV, src/routes/files.ts)
   올리기: 하나씩 차례로 올리고 진행률을 보여 준다. 창을 닫아도 계속 올린다 */
export const fmtBytes = (b) => (b < 1024 ? `${b}B` : b < 1048576 ? `${(b / 1024).toFixed(b < 10240 ? 1 : 0)}KB`
  : b < 1073741824 ? `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)}MB` : `${(b / 1073741824).toFixed(1)}GB`);
export const cloud = { files: null, used: 0, limits: { file: 25 * 1048576, total: 700 * 1048576, count: 500 }, queue: [], busy: false, error: '' };

// 바뀌면 React 창에 알린다 (번호를 올리고 구독자를 부른다)
let rev = 0;
const subs = new Set();
function changed() { rev++; subs.forEach((fn) => fn()); }
export function subscribeCloud(fn) { subs.add(fn); return () => { subs.delete(fn); }; }
export function getCloudRev() { return rev; }

// 파일 보관함 창 열기 (열 때마다 목록을 새로 불러온다)
export function openCloud() {
  openReactModal('cloud');
  loadCloud();
}
// 서버에서 파일 목록 · 사용량 · 한도를 불러온다
export async function loadCloud() {
  try {
    const r = await api('GET', '/api/files');
    cloud.files = r.files; cloud.used = r.used; cloud.limits = r.limits; cloud.error = '';
  } catch (e) {
    cloud.error = e.message || '파일 목록을 불러오지 못했습니다.';
  }
  changed();
}
// 고른 파일을 차례로 올린다 (한도보다 큰 파일은 알리고 뺀다)
export function queueCloud(list) {
  const L = cloud.limits;
  for (const file of list) {
    if (file.size > L.file) { toast(`"${file.name}"은(는) ${fmtBytes(L.file)}보다 커서 올릴 수 없습니다.`); continue; }
    cloud.queue.push({ key: uid(), file, pct: 0, started: false, xhr: null });
  }
  changed();
  pumpCloud();
}
// 올리기 대기열에서 다음 파일 하나를 올린다 (한 번에 하나씩)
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
    const pct = Math.round((e.loaded / e.total) * 100);
    if (pct !== u.pct) { u.pct = pct; changed(); }
  };
  const done = (msg) => {
    cloud.queue = cloud.queue.filter((x) => x !== u);
    cloud.busy = false;
    if (msg) toast(msg);
    changed();
    pumpCloud();
  };
  xhr.onload = () => {
    let r = null;
    try { r = JSON.parse(xhr.responseText); } catch (e) {}
    if (xhr.status === 200 && r && r.file) {
      if (cloud.files) { cloud.files = [r.file, ...cloud.files]; cloud.used += r.file.size; }
      done(modalOpen('cloud') ? '' : `"${r.file.name}"을(를) 파일 보관함에 올렸습니다.`); // 창이 닫혀 있을 때만 알림
    } else done((r && r.error) || `"${u.file.name}"을(를) 올리지 못했습니다 (${xhr.status}).`);
  };
  xhr.onerror = () => done('서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.');
  xhr.onabort = () => done('');
  xhr.send(u.file);
}
// 올리기 취소 (올리는 중이면 멈추고, 기다리는 중이면 대기열에서 뺀다)
export function cancelUpload(key) {
  const u = cloud.queue.find((x) => x.key === key);
  if (!u) return;
  if (u.xhr) u.xhr.abort(); else { cloud.queue = cloud.queue.filter((x) => x !== u); changed(); }
}
// 서버에서 파일 지우기. 실패하면 알림
export async function deleteCloudFile(id) {
  try {
    await api('DELETE', '/api/files/' + encodeURIComponent(id));
    const f = (cloud.files || []).find((x) => x.id === id);
    if (f) { cloud.files = cloud.files.filter((x) => x !== f); cloud.used -= f.size; }
  } catch (e) { toast(e.message); }
  changed();
}
// 로그아웃: 올리던 것을 멈추고 목록을 비운다
export function resetCloud() {
  cloud.queue.splice(0).forEach((u) => u.xhr && u.xhr.abort());
  cloud.files = null; cloud.used = 0; cloud.error = '';
  changed();
}

$('#cloudBtn').addEventListener('click', openCloud);
// 올리는 중에 창을 닫거나 새로 고치려 하면 한 번 묻는다
window.addEventListener('beforeunload', (e) => { if (cloud.queue.length) { e.preventDefault(); e.returnValue = ''; } });
