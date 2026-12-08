/* ============================================================================
 *  오프라인 저장본 (IndexedDB)
 * ============================================================================
 *  인터넷이 없어도 notes를 보고 편집할 수 있게, 계정별로 이 기기에 저장해 둔다.
 *    DB 이름 knotes / 저장소 kv / 키 "u:<사용자 id>"
 *  saveLocalSoon()  바뀔 때마다 0.5초 뒤 저장
 *  bootOffline()    서버에 연결이 안 될 때, 마지막 사용자의 저장본으로 앱을 연다
 *  mergeOffline()   다시 연결되면 오프라인 중 바꾼 것을 서버 데이터와 합친다
 *  clearLocalCopy() 로그아웃할 때 지운다
 *  화면 파일(HTML · JS · CSS) 캐시는 여기가 아니라 서비스 워커(public/sw.js)가 맡는다.
 * ========================================================================== */
import { offerDraft } from '../notes/draft-save.js';
import { S } from '../core/store.js';
import { state } from '../core/base.js';
import { fixGroupRefs, sanitizeGroup, sanitizeNote } from './storage.js';
import { doSync, noteKey, sync } from './sync.js';
import { toast } from '../share/share-view.js';
import { enterApp, resetSync, showAuth } from '../account/login.js';

/* ---------- 이 기기에 저장 (오프라인 편집) ----------
   로그인한 사람의 notes를 이 브라우저(IndexedDB)에도 저장해 둔다.
   - 인터넷이 끊겨도 계속 쓰고 저장할 수 있다 → 연결되면 바뀐 것만 계정에 저장한다
   - 인터넷 없이 앱을 열면 이 저장본으로 연다 (화면 파일은 sw.js가 캐시해 둔다)
   - 오프라인에서 고친 뒤 창을 닫았다면, 다음에 온라인으로 열 때 서버 내용과 합친다 (더 나중에 고친 쪽이 이긴다)
   - 로그아웃하면 지운다 */
const LAST_USER_ID_KEY = 'knotes.lastUserId';
let idbPromise = null;
// IndexedDB 열기 (한 번만 열고 다시 씀)
function idb() {
  if (!idbPromise) idbPromise = new Promise((res, rej) => {
    if (!window.indexedDB) { rej(new Error('IndexedDB 없음')); return; }
    const r = indexedDB.open('knotes', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return idbPromise;
}
// kv 저장소에서 읽기/쓰기 하나 실행
async function idbRun(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction('kv', mode);
    const req = fn(tx.objectStore('kv'));
    tx.oncomplete = () => res(req && req.result);
    tx.onerror = tx.onabort = () => rej(tx.error);
  });
}
const idbGet = (k) => idbRun('readonly', (s) => s.get(k)).catch(() => null);
const idbSet = (k, v) => idbRun('readwrite', (s) => s.put(v, k)).catch(() => {});
const idbDel = (k) => idbRun('readwrite', (s) => s.delete(k)).catch(() => {});

let localTimer = null;
// 0.5초 뒤 이 기기에 저장 (여러 번 불러도 한 번만)
export function saveLocalSoon() {
  if (!S.currentUser) return;
  clearTimeout(localTimer);
  localTimer = setTimeout(saveLocal, 500);
}
// 지금 notes · 휴지통 · 그룹을 이 기기에 저장
function saveLocal() {
  clearTimeout(localTimer); localTimer = null;
  if (!S.currentUser) return;
  const snap = {
    v: 1, savedAt: Date.now(), user: S.currentUser,
    notes: S.notes.filter((n) => !(state.isNew && n.id === state.selectedId)), trash: S.trash, groups: S.groups,
    synced: { notes: [...sync.notes], order: sync.order, groups: sync.groups }, // 마지막으로 서버와 같았던 상태
  };
  try { localStorage.setItem(LAST_USER_ID_KEY, S.currentUser.id); } catch (e) {}
  return idbSet('u:' + S.currentUser.id, snap);
}
// 이 기기의 저장본 지우기 (로그아웃)
export async function clearLocalCopy(userId) {
  clearTimeout(localTimer); localTimer = null;
  if (userId) await idbDel('u:' + userId);
  try { localStorage.removeItem(LAST_USER_ID_KEY); } catch (e) {}
  try { if (window.caches) await caches.delete('knotes-img'); } catch (e) {} // 본문 이미지 캐시
}
const readSnap = (n) => (Array.isArray(n) ? n.map(sanitizeNote).filter(Boolean) : []);

// 서버에 연결할 수 없을 때: 이 기기의 저장본으로 연다
export async function bootOffline(message) {
  let id = null;
  try { id = localStorage.getItem(LAST_USER_ID_KEY); } catch (e) {}
  const snap = id && (await idbGet('u:' + id));
  if (!snap || !snap.user) { showAuth('login', message); return; }
  S.currentUser = snap.user;
  S.notes = readSnap(snap.notes);
  S.trash = readSnap(snap.trash).sort((a, b) => b.deletedAt - a.deletedAt);
  S.groups = (snap.groups || []).map(sanitizeGroup).filter(Boolean);
  fixGroupRefs();
  resetSync();
  const s = snap.synced || {};
  sync.notes = new Map(Array.isArray(s.notes) ? s.notes : []);
  sync.order = typeof s.order === 'string' ? s.order : '[]';
  sync.groups = typeof s.groups === 'string' ? s.groups : '[]';
  sync.error = '오프라인'; sync.offline = true;
  const last = [...S.notes].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  Object.assign(state, { view: last ? 'note' : 'empty', selectedId: last ? last.id : null, editing: false, isNew: false, edit: null, md: null, q: '' });
  enterApp();
  toast('오프라인입니다. 이 기기에 저장된 notes로 열었습니다. 연결되면 자동으로 저장합니다.');
  sync.retry = setTimeout(doSync, 15000);
  offerDraft(); // 저장 안 한 편집이 남아 있으면 되살릴지 (notes/draft-save.js)
}

// 온라인으로 열었는데 이 기기에 아직 계정에 저장 못 한 변경이 남아 있으면 합친다. 합친 게 있으면 true
export async function mergeOffline(userId) {
  const snap = await idbGet('u:' + userId);
  if (!snap || !snap.synced) return false;
  const synced = new Map(Array.isArray(snap.synced.notes) ? snap.synced.notes : []);
  const local = [...readSnap(snap.notes), ...readSnap(snap.trash)];
  const server = new Map([...S.notes, ...S.trash].map((n) => [n.id, n]));
  let changed = 0;
  const put = (n) => {
    S.notes = S.notes.filter((x) => x.id !== n.id); S.trash = S.trash.filter((x) => x.id !== n.id);
    if (n.deletedAt) S.trash.unshift(n); else S.notes.unshift(n);
    changed++;
  };
  for (const n of local) {
    if (synced.get(n.id) === noteKey(n)) continue;              // 이 기기에서 안 바뀜
    const s = server.get(n.id);
    if (!s) { if (!synced.has(n.id)) put(n); continue; }        // 새로 만든 것만 추가 (서버에서 지운 것은 그대로 둔다)
    let baseAt; try { baseAt = JSON.parse(synced.get(n.id))[6]; } catch (e) { baseAt = undefined; }
    if (typeof baseAt === 'number' && s.updatedAt !== baseAt && (s.title !== n.title || s.html !== n.html)) { // 양쪽 다 고침: 서버가 충돌로 돌려주게 해서 묻는다 (notes/conflict.js)
      put(n); sync.force.set(n.id, baseAt); continue;
    }
    if (n.updatedAt >= s.updatedAt || (n.deletedAt || 0) > (s.deletedAt || 0)) put(n);
  }
  const localIds = new Set(local.map((n) => n.id));
  for (const [id, key] of synced) {                              // 이 기기에서 완전히 지운 것: 서버에서 그 뒤로 안 바뀌었으면 지운다
    const s = server.get(id);
    if (!localIds.has(id) && s && noteKey(s) === key) { S.notes = S.notes.filter((x) => x !== s); S.trash = S.trash.filter((x) => x !== s); changed++; }
  }
  if (typeof snap.synced.groups === 'string' && JSON.stringify(snap.groups || []) !== snap.synced.groups) {
    const local = (snap.groups || []).map(sanitizeGroup).filter(Boolean);
    const ids = new Set(local.map((g) => g.id));
    S.groups = [...local, ...S.groups.filter((g) => !ids.has(g.id))];
    changed++;
  }
  if (changed) { S.trash.sort((a, b) => b.deletedAt - a.deletedAt); fixGroupRefs(); }
  return changed > 0;
}
window.addEventListener('online', () => { if (S.currentUser && (sync.error || sync.offline)) doSync(); });
window.addEventListener('pagehide', () => { if (S.currentUser) saveLocal(); });
