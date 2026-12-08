/* ============================================================================
 *  서버 동기화: 바뀐 note만 골라 /api/sync로 보낸다
 * ============================================================================
 *  persist()      무언가 바꾼 뒤 부른다 → 0.3초 뒤 doSync() (여러 번 불러도 한 번만 보냄)
 *                 + 이 기기의 오프라인 저장본도 갱신 (data/offline.js)
 *  doSync()       마지막으로 서버와 맞춘 상태(sync.notes)와 비교해 바뀐 것 · 지운 것만 보낸다
 *                 실패하면 잠시 뒤 다시 시도, 로그인이 풀렸으면 로그인 화면으로
 *  markSynced()   지금 상태를 "서버와 같음"으로 기록
 *  noteKey(n)     바뀌었는지 비교하려고 note를 글자 하나로 만든 것
 *
 *  아직 한 번도 저장 안 한 새 note(편집 중)는 보내지 않는다.
 *  충돌 확인: note마다 base(마지막으로 서버와 맞춘 updatedAt = sync.notes에 적어 둔 noteKey의 7번째 값)를 같이 보낸다.
 *  다른 기기가 그 사이 저장했으면 서버가 덮어쓰지 않고 conflicts로 돌려준다 → notes/conflict.js가 묻는다.
 *  묻는 동안은 sync.hold의 note를 보내지 않고, 고른 뒤에는 sync.force의 서버 updatedAt을 base로 보낸다.
 * ========================================================================== */
import { S } from '../core/store.js';
import { state } from '../core/base.js';
import { api } from './api.js';
import { saveLocalSoon } from './offline.js';
import { updateAccount, updateStatus } from '../account/account.js';
import { toast } from '../share/share-view.js';
import { sessionExpired } from '../account/login.js';
import { onConflicts } from '../notes/conflict.js';

/* 저장 = 서버로 동기화. 마지막으로 서버에 보낸 상태와 비교해서 바뀐 것만 보낸다 */
// snapshot: 다음 저장 때 "덮어쓰기 전 내용을 반드시 버전 기록에 남겨 달라"고 서버에 알릴 note id (버전 되돌리기)
// offline: 마지막 저장 실패가 인터넷 연결 문제였는지 (화면에 "오프라인"으로 표시)
// hold: 충돌을 묻는 중이라 보내지 않는 note id, force: 충돌을 고른 뒤 base로 보낼 서버 updatedAt (id → 값)
export const sync = { notes: new Map(), order: '[]', groups: '[]', timer: null, busy: false, again: false, error: null, retry: null, snapshot: new Set(), offline: false, hold: new Set(), force: new Map() };
// note → 비교용 글자 (바뀌었는지 보려고)
export function noteKey(n) { return JSON.stringify([n.title, n.html, n.layout, n.pinned, n.groupId, n.createdAt, n.updatedAt, n.margin, n.lineHeight, n.header, n.footer, n.pageNum, n.deletedAt]); }
// 서버에 저장할 notes = 목록의 notes(아직 한 번도 저장 안 한 새 문서는 빼고) + 휴지통
const syncable = () => [...S.notes.filter((n) => !(state.isNew && n.id === state.selectedId)), ...S.trash];
const NOTE_FIELDS = ['id', 'title', 'html', 'layout', 'pinned', 'groupId', 'createdAt', 'updatedAt', 'deletedAt', 'margin', 'lineHeight', 'header', 'footer', 'pageNum'];
const pick = (n, keys) => Object.fromEntries(keys.map((k) => [k, n[k]]));
// 충돌 확인용: 이 기기가 마지막으로 서버와 맞춘 그 note의 updatedAt (새 note면 undefined → 서버가 확인하지 않음)
function baseOf(id) {
  if (sync.force.has(id)) return sync.force.get(id);
  const k = sync.notes.get(id);
  if (!k) return undefined;
  try { const v = JSON.parse(k)[6]; return typeof v === 'number' ? v : undefined; } catch (e) { return undefined; }
}
export function markSynced() { // 지금 화면 상태를 "서버와 같음"으로 기록
  sync.notes = new Map(syncable().map((n) => [n.id, noteKey(n)]));
  sync.order = JSON.stringify(syncable().map((n) => n.id));
  sync.groups = JSON.stringify(S.groups);
}
const hasPending = () => !!(sync.busy || sync.timer || sync.error);
// 바뀐 뒤 부른다: 0.3초 뒤 서버에 보내기 + 계정 표시 갱신 + 오프라인 저장
export function persist() {
  clearTimeout(sync.timer);
  sync.timer = setTimeout(() => { sync.timer = null; doSync(); }, 300);
  updateAccount();
  updateStatus();
  saveLocalSoon();
}
// 보낼 변경이 없을 때 연결 확인: 서버에 닿으면 오류 표시를 지우고, 안 닿으면 그대로 두고 잠시 뒤 다시 시도
async function recheck() {
  sync.busy = true;
  try {
    const me = await api('GET', '/api/auth/get-session'); // 가벼운 요청. 로그인이 풀렸으면 null
    if (!me || !me.user) { sync.busy = false; sessionExpired(); return; }
    sync.error = null; sync.offline = false;
  } catch (e) {
    sync.error = e.message || sync.error;
    sync.offline = !!e.offline;
    sync.retry = setTimeout(doSync, e.offline ? 15000 : 5000);
  } finally {
    sync.busy = false;
    updateStatus();
  }
}
// 서버와 다른 것만 골라 /api/sync 로 보낸다
export async function doSync() {
  if (!S.currentUser) return;
  if (sync.busy) { sync.again = true; return; }
  clearTimeout(sync.retry);
  const list = syncable();
  const ids = new Set(list.map((n) => n.id));
  const upserts = list.filter((n) => !sync.hold.has(n.id) && sync.notes.get(n.id) !== noteKey(n));
  const deletes = [...sync.notes.keys()].filter((id) => !ids.has(id));
  const order = JSON.stringify(list.map((n) => n.id));
  const groupsJson = JSON.stringify(S.groups);
  const snaps = new Set(sync.snapshot);
  const payload = {
    upserts: upserts.map((n) => ({ ...pick(n, NOTE_FIELDS), base: baseOf(n.id), ...(snaps.has(n.id) ? { snapshot: true } : {}) })),
    deletes,
    order: order !== sync.order ? JSON.parse(order) : null,
    groups: groupsJson !== sync.groups ? S.groups : null,
  };
  if (!upserts.length && !deletes.length && !payload.order && !payload.groups) {
    // 보낼 게 없어도 "오프라인 · 저장 실패" 표시는 서버에 닿는지 확인한 뒤에만 지운다
    // (예전에는 바로 지워서, 오프라인으로 연 지 15초 뒤 다시 시도할 때 연결이 없는데도 "저장됨"으로 바뀌었다)
    if (sync.error) await recheck(); else updateStatus();
    if (sync.again) { sync.again = false; doSync(); }
    return;
  }
  sync.busy = true; updateStatus();
  try {
    const res = await api('POST', '/api/sync', payload);
    const conflicts = res && Array.isArray(res.conflicts) ? res.conflicts : [];
    const cids = new Set(conflicts.map((c) => c.id));
    upserts.forEach((n) => { if (!cids.has(n.id)) { sync.notes.set(n.id, noteKey(n)); sync.force.delete(n.id); } });
    deletes.forEach((id) => sync.notes.delete(id));
    snaps.forEach((id) => { if (!cids.has(id)) sync.snapshot.delete(id); });
    if (conflicts.length) { cids.forEach((id) => sync.hold.add(id)); updateStatus(); onConflicts(conflicts); } // 다른 기기가 먼저 저장함 → 묻기 (notes/conflict.js)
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
