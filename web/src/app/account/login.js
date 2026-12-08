/* ============================================================================
 *  로그인 · 가입 · 비밀번호 찾기/재설정 · 로그아웃
 * ============================================================================
 *  showAuth(mode)     로그인 화면 (mode: login | signup | forgot | reset). body.locked로 앱을 가린다
 *                     화면(입력 칸 · 확인 · 오류 · 화면 바꾸기)은 React: src/notes-ui/AuthScreen.tsx
 *  signIn() / requestPasswordReset() / resetPassword()  그 화면이 부르는 서버 요청
 *  loadAccount(user)  로그인 뒤: 서버 notes 불러오기 + 오프라인 저장본 합치기 + 화면 열기
 *  enterApp()         로그인 화면을 닫고 앱을 그린다
 *  flushSync()        아직 못 보낸 변경을 지금 보낸다 (로그아웃 전)
 *  sessionExpired()   서버가 401을 주면 → 다시 로그인 화면
 *  logout()           편집 · 동기화를 정리하고 로그아웃
 *
 *  로그인 화면에서는 위쪽 navbar도 숨긴다 (CSS: body.locked .topnav).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { clearLocalData, fixGroupRefs, readLocalData, sanitizeGroup, sanitizeNote } from '../data/storage.js';
import { api, toUser } from '../data/api.js';
import { doSync, markSynced, persist, sync } from '../data/sync.js';
import { clearDraft, offerDraft } from '../notes/draft-save.js';
import { clearLocalCopy, mergeOffline, saveLocalSoon } from '../data/offline.js';
import { closeAcctMenu } from './account.js';
import { render } from '../view/render.js';
import { expandGroupOf } from '../list/groups.js';
import { closeCtx } from '../list/menus.js';
import { leaveEdit } from '../notes/actions.js';
import { purgeExpiredTrash } from '../notes/trash.js';
import { ask, toast } from '../share/share-view.js';
import { closeModal } from '../ui/modal.js';
import { resetCloud } from '../cloud/cloud-files.js';
import { setAuthSlot, setMainSlot } from '../ui/react-slots.js';

/* ---------- 로그인 (서버) ----------
   비밀번호 확인과 로그인 상태는 서버가 맡는다. 로그인 상태는 화면 코드가 읽을 수 없는 쿠키(HttpOnly)로 유지된다.
   자동 로그인: 켜면 30일(쓰는 동안 계속 연장), 끄면 브라우저를 닫을 때 로그아웃. */
const LAST_USER_KEY = 'knotes.lastUser';
let reauthUserId = null; // 로그인이 만료된 계정 (같은 계정으로 다시 로그인하면 화면 그대로 저장만 이어서). resetToken → core/store.js
let authRev = 0;

// 로그인 화면 보여 주기. mode: login | signup | forgot(재설정 메일 요청) | reset(메일 링크로 와서 새 비밀번호 정하기)
// message: 빨간 오류 글, ok: 초록 안내 글. 화면은 React: src/notes-ui/AuthScreen.tsx (알림판 auth 자리)
export function showAuth(mode = 'login', message = '', ok = '') {
  document.body.classList.add('locked');
  closeAcctMenu(); closeCtx(); closeModal(); $('#pop').hidden = true;
  setAuthSlot({ mode, message, ok, rev: ++authRev });
}
// 이 기기에서 마지막으로 로그인한 아이디 (로그인 칸에 미리 넣는다)
export function lastUsername() {
  try { return localStorage.getItem(LAST_USER_KEY) || ''; } catch (e) { return ''; }
}
// 로그인 화면을 닫고 notes 화면을 그린다
export function enterApp() {
  document.body.classList.remove('locked');
  setAuthSlot(null);
  render();
}
// 동기화 상태를 처음으로 (계정이 바뀔 때)
export function resetSync() {
  clearTimeout(sync.timer); clearTimeout(sync.retry);
  Object.assign(sync, { notes: new Map(), order: '[]', groups: '[]', timer: null, busy: false, again: false, error: null, retry: null, snapshot: new Set(), offline: false, hold: new Set(), force: new Map() });
}
// 서버에서 내 note를 받아 화면을 연다. 시작하면 마지막으로 편집한 note를 보여준다
export async function loadAccount(user) {
  S.currentUser = user;
  try { localStorage.setItem(LAST_USER_KEY, user.username); } catch (e) {}
  const data = await api('GET', '/api/data');
  const all = (data.notes || []).map(sanitizeNote).filter(Boolean);
  S.notes = all.filter((n) => !n.deletedAt);
  S.trash = all.filter((n) => n.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt);
  S.groups = (data.groups || []).map(sanitizeGroup).filter(Boolean);
  fixGroupRefs();
  Object.assign(state, { editing: false, isNew: false, edit: null, md: null, q: '', trashSel: null });
  $('#search').value = '';
  resetSync();
  markSynced();
  const merged = await mergeOffline(user.id);   // 오프라인에서 고친 것이 남아 있으면 합친다
  const purged = purgeExpiredTrash();           // 30일 지난 휴지통 (서버도 매일 정리하지만 화면에서도 바로 뺀다)
  const last = [...S.notes].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (last) { state.view = 'note'; state.selectedId = last.id; expandGroupOf(last); }
  else { state.view = 'empty'; state.selectedId = null; }
  enterApp();
  if (merged || purged) persist(); else saveLocalSoon();
  if (merged) toast('오프라인에서 고친 내용을 계정에 저장합니다.');
  await offerDraft(); // 저장 안 한 편집이 남아 있으면 되살릴지 (notes/draft-save.js)
  await offerLocalImport();
}
// 계정이 생기기 전에 이 브라우저에만 저장해 둔 note가 있으면 계정으로 옮길지 묻는다
async function offerLocalImport() {
  const local = readLocalData();
  try { localStorage.removeItem('knotes.auth'); localStorage.removeItem('knotes.session'); } catch (e) {} // 예전 잠금 화면용 기록
  if (!local.notes.length) return;
  const ok = await ask({
    message: `이 브라우저에만 저장돼 있던 notes ${local.notes.length}개가 있습니다.\n지금 계정으로 옮길까요?\n옮기면 다른 기기에서도 보이고, 이 브라우저의 예전 저장본은 지워집니다.`,
    ok: '계정으로 옮기기',
  });
  if (!ok) { toast('나중에 다시 로그인하면 또 물어봅니다.'); return; }
  const ids = new Set(S.notes.map((n) => n.id)), gids = new Set(S.groups.map((g) => g.id));
  local.groups.forEach((g) => { if (!gids.has(g.id)) S.groups.push(g); });
  let added = 0;
  local.notes.forEach((n) => { if (!ids.has(n.id)) { S.notes.push(n); added++; } });
  fixGroupRefs();
  render();
  try {
    await flushSync();
    clearLocalData();
    toast(`notes ${added}개를 계정으로 옮겼습니다.`);
  } catch (e) {
    toast('계정으로 옮기지 못했습니다. ' + (e.message || ''));
  }
}
// 대기 중인 저장을 바로 보내고 끝날 때까지 기다린다
export async function flushSync() {
  clearTimeout(sync.timer); sync.timer = null;
  while (sync.busy) await new Promise((r) => setTimeout(r, 50));
  await doSync();
  if (sync.error) throw new Error(sync.error);
}
// 저장하다가 로그인이 끝나 있으면: 화면의 note는 그대로 두고 다시 로그인하게 한다
export function sessionExpired() {
  if (!S.currentUser) return;
  reauthUserId = S.currentUser.id;
  showAuth('login', '로그인이 만료되었습니다. 다시 로그인하면 저장을 이어서 합니다.');
}
// 편집 · 동기화를 정리하고 로그아웃 → 로그인 화면
export async function logout() {
  if (!(await leaveEdit())) return;
  try { await flushSync(); } catch (e) {
    const ok = await ask({ message: '아직 서버에 저장하지 못한 변경이 있습니다.\n그래도 로그아웃할까요? 저장되지 않은 내용은 사라집니다.', ok: '로그아웃', danger: true });
    if (!ok) return;
  }
  try { await api('POST', '/api/auth/sign-out', {}); } catch (e) {}
  await clearLocalCopy(S.currentUser && S.currentUser.id); // 이 기기에 저장해 둔 notes도 지운다
  clearDraft();
  S.currentUser = null; reauthUserId = null;
  S.notes = []; S.trash = []; S.groups = [];
  resetCloud(); // 파일 보관함 올리기 중단
  closeModal();
  resetSync();
  Object.assign(state, { view: 'empty', selectedId: null, editing: false, isNew: false, edit: null, md: null, q: '' });
  $('#noteList').innerHTML = ''; $('#main').innerHTML = ''; setMainSlot(null);
  showAuth('login');
}

/* ---------- 로그인 화면(React)이 부르는 서버 요청 ----------
   입력 확인 · 오류 표시는 화면이 하고, 서버와 계정 데이터는 여기서 다룬다. 실패하면 오류를 던진다 */
// 로그인 · 가입 (Better Auth: 가입은 이메일 가입 + username, 로그인은 username) → 성공하면 notes를 불러와 앱 화면으로
export async function signIn({ signup, username, password, email, rememberMe }) {
  const r = signup
    ? await api('POST', '/api/auth/sign-up/email', { email, password, name: username, username, rememberMe })
    : await api('POST', '/api/auth/sign-in/username', { username, password, rememberMe });
  const user = toUser(r.user);
  if (reauthUserId && user.id === reauthUserId) { // 만료 후 같은 계정으로 다시 로그인: 화면 그대로 저장만 이어서
    S.currentUser = user; reauthUserId = null;
    enterApp();
    doSync();
    return;
  }
  reauthUserId = null;
  await loadAccount(user);
}
// 비밀번호 찾기: 재설정 메일 요청 (가입 여부와 상관없이 같은 응답 — 화면도 같은 안내를 보인다)
export async function requestPasswordReset(login) {
  await api('POST', '/api/password-reset', { login });
}
// 메일의 링크로 와서 새 비밀번호 정하기 → 성공하면 로그인 화면에 안내
export async function resetPassword(password) {
  await api('POST', '/api/auth/reset-password', { newPassword: password, token: S.resetToken });
  S.resetToken = null;
  showAuth('login', '', '비밀번호를 바꿨습니다. 새 비밀번호로 로그인하세요.');
}
// 재설정 화면을 떠날 때 (로그인으로 돌아가기) 메일 링크의 토큰을 버린다
export function clearResetToken() { S.resetToken = null; }
