import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { clearLocalData, fixGroupRefs, readLocalData, sanitizeGroup, sanitizeNote } from '../data/storage.js';
import { api, toUser } from '../data/api.js';
import { doSync, markSynced, persist, sync } from '../data/sync.js';
import { clearLocalCopy, mergeOffline, saveLocalSoon } from '../data/offline.js';
import { closeAcctMenu } from './account.js';
import { render } from '../view/render.js';
import { expandGroupOf } from '../list/groups.js';
import { closeCtx } from '../list/menus.js';
import { leaveEdit } from '../notes/actions.js';
import { purgeExpiredTrash } from '../notes/trash.js';
import { ask, toast } from '../share/share-view.js';
import { closeModal } from '../ui/modal.js';
import { cloud } from '../cloud/cloud-files.js';

/* ---------- 로그인 (서버) ----------
   비밀번호 확인과 로그인 상태는 서버가 맡는다. 로그인 상태는 화면 코드가 읽을 수 없는 쿠키(HttpOnly)로 유지된다.
   자동 로그인: 켜면 30일(쓰는 동안 계속 연장), 끄면 브라우저를 닫을 때 로그아웃. */
const LAST_USER_KEY = 'knotes.lastUser';
// mode: login | signup | forgot(재설정 메일 요청) | reset(메일 링크로 와서 새 비밀번호 정하기)
let authMode = 'login', reauthUserId = null; // resetToken → core/store.js
const AUTH_SUBS = {
  signup: '로그인은 아이디로 합니다. 이메일은 나중에 비밀번호를 찾을 때 쓰입니다.',
  forgot: '가입할 때 쓴 아이디나 이메일을 입력하세요. 비밀번호를 다시 정하는 링크를 이메일로 보내 드립니다. 링크는 1시간 동안 쓸 수 있습니다.',
  reset: '새 비밀번호를 정하세요. 바꾸면 다른 기기의 로그인은 모두 끝납니다.',
};

export function showAuth(mode = 'login', message = '') {
  authMode = mode;
  const signup = mode === 'signup', forgot = mode === 'forgot', reset = mode === 'reset';
  document.body.classList.add('locked');
  closeAcctMenu(); closeCtx(); closeModal(); $('#pop').hidden = true;
  $('#auth').hidden = false;
  $('#authTitle').textContent = { signup: '계정 만들기', forgot: '비밀번호 찾기', reset: '새 비밀번호 정하기' }[mode] || '로그인';
  $('#authSub').textContent = AUTH_SUBS[mode] || '';
  $('#authSub').className = 'auth-sub';
  $('#authSub').hidden = !AUTH_SUBS[mode];
  $('#authUserWrap').hidden = reset;
  $('#authUserLbl').textContent = forgot ? '아이디 또는 이메일' : '아이디';
  $('#authUser').maxLength = forgot ? 254 : 20;
  $('#authPwWrap').hidden = forgot;
  $('#authPwLbl').textContent = reset ? '새 비밀번호' : '비밀번호';
  $('#authPw2Wrap').hidden = !(signup || reset);
  $('#authEmailWrap').hidden = !signup;
  $('#authRememberWrap').hidden = forgot || reset;
  $('#authForgot').hidden = !(mode === 'login' && S.config.passwordReset);
  $('#authPw').autocomplete = signup || reset ? 'new-password' : 'current-password';
  $('#authBtn').textContent = { signup: '가입하고 시작하기', forgot: '재설정 메일 보내기', reset: '비밀번호 바꾸기' }[mode] || '로그인';
  $('#authBtn').hidden = false;
  $('#authSwitch').textContent = signup ? '이미 계정이 있으신가요? 로그인' : forgot || reset ? '로그인으로 돌아가기' : '계정이 없으신가요? 가입하기';
  $('#authErr').textContent = message;
  let last = '';
  try { last = localStorage.getItem(LAST_USER_KEY) || ''; } catch (e) {}
  if (mode === 'login' && last && !$('#authUser').value) $('#authUser').value = last;
  $('#authPw').value = ''; $('#authPw2').value = '';
  (reset ? $('#authPw') : $('#authUser').value && mode === 'login' ? $('#authPw') : $('#authUser')).focus();
}
// 재설정 메일을 보냈다는 안내 (가입 여부와 상관없이 같은 문구 — 가입 여부를 알아낼 수 없게)
function showForgotSent() {
  $('#authSub').textContent = '입력한 정보로 가입된 계정이 있으면 비밀번호 재설정 링크를 이메일로 보냈습니다. 메일이 안 보이면 스팸함도 확인하세요.';
  $('#authSub').className = 'auth-ok';
  $('#authSub').hidden = false;
  $('#authUserWrap').hidden = true;
  $('#authBtn').hidden = true;
  $('#authErr').textContent = '';
  $('#authSwitch').focus();
}
function authError(msg) {
  $('#authErr').textContent = msg;
  const card = $('#authForm');
  card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
}
export function enterApp() {
  document.body.classList.remove('locked');
  $('#auth').hidden = true;
  render();
}
export function resetSync() {
  clearTimeout(sync.timer); clearTimeout(sync.retry);
  Object.assign(sync, { notes: new Map(), order: '[]', groups: '[]', timer: null, busy: false, again: false, error: null, retry: null, snapshot: new Set(), offline: false });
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
export async function logout() {
  if (!(await leaveEdit())) return;
  try { await flushSync(); } catch (e) {
    const ok = await ask({ message: '아직 서버에 저장하지 못한 변경이 있습니다.\n그래도 로그아웃할까요? 저장되지 않은 내용은 사라집니다.', ok: '로그아웃', danger: true });
    if (!ok) return;
  }
  try { await api('POST', '/api/auth/sign-out', {}); } catch (e) {}
  await clearLocalCopy(S.currentUser && S.currentUser.id); // 이 기기에 저장해 둔 notes도 지운다
  S.currentUser = null; reauthUserId = null;
  S.notes = []; S.trash = []; S.groups = [];
  cloud.queue.splice(0).forEach((u) => u.xhr && u.xhr.abort()); cloud.files = null; cloud.used = 0; // 파일 보관함 올리기 중단
  closeModal();
  resetSync();
  Object.assign(state, { view: 'empty', selectedId: null, editing: false, isNew: false, edit: null, md: null, q: '' });
  $('#noteList').innerHTML = ''; $('#main').innerHTML = '';
  showAuth('login');
}

// 비밀번호 찾기: 메일 요청
async function submitForgot() {
  const login = $('#authUser').value.trim();
  if (!login) return authError('아이디 또는 이메일을 입력하세요.');
  $('#authBtn').disabled = true;
  try {
    await api('POST', '/api/password-reset', { login });
    showForgotSent();
  } catch (err) {
    authError(err.message || '요청하지 못했습니다.');
  } finally { $('#authBtn').disabled = false; }
}
// 메일의 링크로 와서 새 비밀번호 정하기
async function submitReset() {
  const password = $('#authPw').value;
  if (password.length < 8) return authError('비밀번호는 8자 이상으로 정하세요.');
  if (password !== $('#authPw2').value) return authError('비밀번호 확인이 일치하지 않습니다.');
  $('#authBtn').disabled = true;
  try {
    await api('POST', '/api/auth/reset-password', { newPassword: password, token: S.resetToken });
    S.resetToken = null;
    showAuth('login');
    $('#authSub').textContent = '비밀번호를 바꿨습니다. 새 비밀번호로 로그인하세요.';
    $('#authSub').className = 'auth-ok';
    $('#authSub').hidden = false;
  } catch (err) {
    authError(err.message || '비밀번호를 바꾸지 못했습니다.');
  } finally { $('#authBtn').disabled = false; }
}

$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (authMode === 'forgot') return submitForgot();
  if (authMode === 'reset') return submitReset();
  const signup = authMode === 'signup';
  const username = $('#authUser').value.trim(), password = $('#authPw').value, rememberMe = $('#authRemember').checked;
  const email = $('#authEmail').value.trim();
  if (!username) return authError('아이디를 입력하세요.');
  if (signup && !/^[\p{L}\p{N}_.-]{2,20}$/u.test(username)) return authError('아이디는 2~20자의 글자·숫자·_ . - 만 쓸 수 있습니다.');
  if (signup && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return authError('이메일을 올바르게 입력하세요.');
  if (!password) return authError('비밀번호를 입력하세요.');
  if (signup && password.length < 8) return authError('비밀번호는 8자 이상으로 정하세요.');
  if (signup && password !== $('#authPw2').value) return authError('비밀번호 확인이 일치하지 않습니다.');
  $('#authBtn').disabled = true;
  try {
    // Better Auth: 가입은 이메일 가입 + username, 로그인은 username
    const r = signup
      ? await api('POST', '/api/auth/sign-up/email', { email, password, name: username, username, rememberMe })
      : await api('POST', '/api/auth/sign-in/username', { username, password, rememberMe });
    const user = toUser(r.user);
    $('#authPw').value = ''; $('#authPw2').value = '';
    if (reauthUserId && user.id === reauthUserId) { // 만료 후 같은 계정으로 다시 로그인: 화면 그대로 저장만 이어서
      S.currentUser = user; reauthUserId = null;
      enterApp();
      doSync();
      return;
    }
    reauthUserId = null;
    await loadAccount(user);
  } catch (err) {
    authError(err.message || '로그인하지 못했습니다.');
  } finally {
    $('#authBtn').disabled = false;
  }
});
$('#authSwitch').addEventListener('click', () => {
  $('#authEmail').value = '';
  if (authMode !== 'forgot') $('#authUser').value = '';
  S.resetToken = null;
  showAuth(authMode === 'login' ? 'signup' : 'login');
});
$('#authForgot').addEventListener('click', () => {
  const u = $('#authUser').value;
  showAuth('forgot');
  $('#authUser').value = u;
  $('#authUser').focus();
});
