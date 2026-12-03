import { S } from '../core/store.js';
import { state } from '../core/base.js';
import { api } from './api.js';
import { saveLocalSoon } from './offline.js';
import { updateAccount, updateStatus } from '../account/account.js';
import { toast } from '../share/share-view.js';
import { sessionExpired } from '../account/login.js';

/* 저장 = 서버로 동기화. 마지막으로 서버에 보낸 상태와 비교해서 바뀐 것만 보낸다 */
// snapshot: 다음 저장 때 "덮어쓰기 전 내용을 반드시 버전 기록에 남겨 달라"고 서버에 알릴 note id (버전 되돌리기)
// offline: 마지막 저장 실패가 인터넷 연결 문제였는지 (화면에 "오프라인"으로 표시)
export const sync = { notes: new Map(), order: '[]', groups: '[]', timer: null, busy: false, again: false, error: null, retry: null, snapshot: new Set(), offline: false };
export function noteKey(n) { return JSON.stringify([n.title, n.html, n.layout, n.pinned, n.groupId, n.createdAt, n.updatedAt, n.margin, n.lineHeight, n.header, n.footer, n.pageNum, n.deletedAt]); }
// 서버에 저장할 notes = 목록의 notes(아직 한 번도 저장 안 한 새 문서는 빼고) + 휴지통
const syncable = () => [...S.notes.filter((n) => !(state.isNew && n.id === state.selectedId)), ...S.trash];
const NOTE_FIELDS = ['id', 'title', 'html', 'layout', 'pinned', 'groupId', 'createdAt', 'updatedAt', 'deletedAt', 'margin', 'lineHeight', 'header', 'footer', 'pageNum'];
const pick = (n, keys) => Object.fromEntries(keys.map((k) => [k, n[k]]));
export function markSynced() { // 지금 화면 상태를 "서버와 같음"으로 기록
  sync.notes = new Map(syncable().map((n) => [n.id, noteKey(n)]));
  sync.order = JSON.stringify(syncable().map((n) => n.id));
  sync.groups = JSON.stringify(S.groups);
}
const hasPending = () => !!(sync.busy || sync.timer || sync.error);
export function persist() {
  clearTimeout(sync.timer);
  sync.timer = setTimeout(() => { sync.timer = null; doSync(); }, 300);
  updateAccount();
  updateStatus();
  saveLocalSoon();
}
export async function doSync() {
  if (!S.currentUser) return;
  if (sync.busy) { sync.again = true; return; }
  clearTimeout(sync.retry);
  const list = syncable();
  const ids = new Set(list.map((n) => n.id));
  const upserts = list.filter((n) => sync.notes.get(n.id) !== noteKey(n));
  const deletes = [...sync.notes.keys()].filter((id) => !ids.has(id));
  const order = JSON.stringify(list.map((n) => n.id));
  const groupsJson = JSON.stringify(S.groups);
  const snaps = new Set(sync.snapshot);
  const payload = {
    upserts: upserts.map((n) => ({ ...pick(n, NOTE_FIELDS), ...(snaps.has(n.id) ? { snapshot: true } : {}) })),
    deletes,
    order: order !== sync.order ? JSON.parse(order) : null,
    groups: groupsJson !== sync.groups ? S.groups : null,
  };
  if (!upserts.length && !deletes.length && !payload.order && !payload.groups) { sync.error = null; updateStatus(); return; }
  sync.busy = true; updateStatus();
  try {
    await api('POST', '/api/sync', payload);
    upserts.forEach((n) => sync.notes.set(n.id, noteKey(n)));
    deletes.forEach((id) => sync.notes.delete(id));
    snaps.forEach((id) => sync.snapshot.delete(id));
    sync.order = order; sync.groups = groupsJson;
    sync.error = null; sync.offline = false;
  } catch (e) {
    sync.error = e.message || '저장하지 못했습니다.';
    sync.offline = !!e.offline;
    if (e.status === 401) { sync.busy = false; sessionExpired(); return; }
    if (e.status === 413 || e.status === 400) toast(sync.error);
    else sync.retry = setTimeout(doSync, e.offline ? 15000 : 5000); // 연결 문제는 잠시 뒤 다시 시도 (연결되면 바로: online 이벤트)
  } finally {
    sync.busy = false;
    updateStatus();
    saveLocalSoon(); // 이 기기에도 저장 (오프라인 대비)
  }
  if (sync.again) { sync.again = false; doSync(); }
}
