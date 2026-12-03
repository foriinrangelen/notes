import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { svg } from '../ui/icons.js';
import { api } from '../data/api.js';
import { sync } from '../data/sync.js';
import { current, esc, rel } from '../core/helpers.js';
import { dirty, goView } from '../notes/actions.js';
import { ask, exportNotes, toast } from '../share/share-view.js';
import { toggleTheme } from '../core/theme.js';
import { openAvatarDialog } from './avatar.js';
import { logout } from './login.js';

/* ---------- 계정 ---------- */
// currentUser: core/store.js의 S.currentUser 로 옮김 // { id, username, displayName }
// 프로필 사진이 있으면 사진, 없으면 이름 첫 글자
function fillAvatar(el) {
  const name = S.currentUser.displayName || S.currentUser.username;
  el.textContent = '';
  if (S.currentUser.image) {
    const img = document.createElement('img');
    img.src = S.currentUser.image;
    img.alt = '';
    el.appendChild(img);
  } else {
    el.textContent = name.trim().charAt(0).toUpperCase() || '?';
  }
}
export function updateAccount() {
  if (!S.currentUser) return;
  const name = S.currentUser.displayName || S.currentUser.username;
  fillAvatar($('#acctAvatar'));
  $('#acctName').textContent = name;
  $('#acctSub').textContent = `@${S.currentUser.username} · notes ${S.notes.filter((n) => !(state.isNew && n.id === state.selectedId)).length}개`;
  const tb = $('#trashBtn');
  if (tb) { tb.querySelector('.cnt').textContent = S.trash.length || ''; tb.classList.toggle('active', state.view === 'trash'); }
  $('#cloudBtn').hidden = !S.config.files; // 서버에 저장소(KV)가 연결돼 있을 때만
}
const menuIcons = () => ({
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>'),
  down: svg('<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>'),
  up: svg('<path d="M12 20V9M7 14l5-5 5 5"/><path d="M5 4h14"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><path d="M12 17h.01"/>'),
  logout: svg('<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>'),
  photo: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3.5"/><path d="M8 5l1.5-2h5L16 5"/>'),
  photoOff: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 4 16 16"/>'),
});
export function openAcctMenu() {
  const m = $('#acctMenu'), btn = $('#acctBtn'), MI = menuIcons();
  if (!m.hidden) { closeAcctMenu(); return; }
  const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  m.innerHTML = `
      <div class="menu-head">
        <span class="avatar" id="menuAvatar"></span>
        <span class="acct-text"><span class="acct-name">${esc(S.currentUser.displayName || S.currentUser.username)}</span>
          <span class="acct-sub">@${esc(S.currentUser.username)} · notes는 계정에 저장됩니다</span></span>
      </div>
      <button class="menu-item" data-acct="rename" role="menuitem">${MI.user}이름 변경</button>
      <button class="menu-item" data-acct="avatar" role="menuitem">${MI.photo}프로필 이미지${S.currentUser.image ? '<small>변경 · 삭제</small>' : ''}</button>
      <button class="menu-item" data-acct="password" role="menuitem">${MI.key}비밀번호 변경</button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-acct="export" role="menuitem">${MI.down}백업 파일 받기<small>내보내기</small></button>
      <button class="menu-item" data-acct="import" role="menuitem">${MI.up}백업에서 복원<small>가져오기</small></button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-acct="theme" role="menuitem">${MI.moon}${dark ? '밝은 테마로' : '어두운 테마로'}</button>
      <button class="menu-item" data-acct="help" role="menuitem">${MI.help}사용법</button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-acct="logout" role="menuitem">${MI.logout}로그아웃</button>
      <div class="menu-note">같은 아이디로 로그인하면 어느 기기에서든 같은 notes가 보입니다.</div>`;
  fillAvatar($("#menuAvatar"));
  m.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  const r = btn.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, r.top - m.offsetHeight - 6) + 'px';
}
export function closeAcctMenu() { $('#acctMenu').hidden = true; $('#acctBtn').setAttribute('aria-expanded', 'false'); }
export async function onAcct(act) {
  closeAcctMenu();
  if (act === 'rename') {
    const name = await ask({ message: '표시할 이름을 입력하세요 (20자 이내)', input: true, value: S.currentUser.displayName || S.currentUser.username, maxLength: 20 });
    if (name === null || !name.trim()) return;
    try {
      await api('POST', '/api/auth/update-user', { name: name.trim().slice(0, 20) });
      S.currentUser = { ...S.currentUser, displayName: name.trim().slice(0, 20) };
      updateAccount();
      toast('이름을 바꿨습니다.');
    } catch (e) { toast(e.message); }
  }
  if (act === 'avatar') openAvatarDialog();
  if (act === 'password') {
    const cur = await ask({ message: '현재 비밀번호를 입력하세요', input: true, type: 'password' });
    if (cur === null) return;
    const next = await ask({ message: '새 비밀번호를 입력하세요 (8자 이상)', input: true, type: 'password' });
    if (next === null) return;
    if (next.length < 8) { toast('새 비밀번호는 8자 이상으로 정하세요.'); return; }
    const again = await ask({ message: '새 비밀번호를 한 번 더 입력하세요', input: true, type: 'password' });
    if (again === null) return;
    if (again !== next) { toast('새 비밀번호가 서로 다릅니다.'); return; }
    try {
      await api('POST', '/api/auth/change-password', { currentPassword: cur, newPassword: next, revokeOtherSessions: true });
      toast('비밀번호를 바꿨습니다. 다른 기기의 로그인은 모두 끊겼습니다.');
    } catch (e) { toast(e.message); }
  }
  if (act === 'export') exportNotes();
  if (act === 'import') $('#importFile').click();
  if (act === 'theme') toggleTheme();
  if (act === 'help') goView('help');
  if (act === 'logout') logout();
}

/* 저장 상태: 상단 도구 막대에 표시 */
export function updateStatus() {
  const el = $('#saveStatus');
  if (!el) return;
  let cls = '', txt = '', tip = '';
  const n = current();
  if (sync.error && sync.offline) { cls = 'warn'; txt = '오프라인 · 기기에 저장됨'; tip = '인터넷에 연결되어 있지 않습니다. 이 기기에 저장해 두었다가 연결되면 자동으로 계정에 저장합니다.'; }
  else if (sync.error) { cls = 'err'; txt = '저장 실패'; tip = sync.error + ' 연결이 돌아오면 자동으로 다시 저장합니다.'; }
  else if (state.editing && state.isNew) { cls = 'warn'; txt = '저장 전'; tip = '아직 저장하지 않은 새 문서입니다 (Ctrl+S).'; }
  else if (state.editing && dirty()) { cls = 'warn'; txt = '변경 사항 있음'; tip = '저장하지 않은 변경이 있습니다 (Ctrl+S).'; }
  else if (sync.busy || sync.timer) { cls = 'warn'; txt = '저장 중…'; tip = '서버에 저장하고 있습니다.'; }
  else if (n) { txt = state.editing ? '변경 없음' : '저장됨 · ' + rel(n.updatedAt); tip = '계정에 저장되어 있습니다. 마지막 저장: ' + new Date(n.updatedAt).toLocaleString('ko-KR'); }
  el.className = 'status' + (cls ? ' ' + cls : '');
  el.innerHTML = `<span class="st-txt">${txt}</span>`;
  el.title = tip;
}
