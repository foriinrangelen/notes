/* ============================================================================
 *  왼쪽 아래 계정 버튼과 계정 메뉴
 * ============================================================================
 *  updateAccount()  계정 버튼(프로필 이미지 · 이름) · 휴지통 버튼 · 저장 상태 표시 갱신
 *  openAcctMenu()   메뉴 열기/닫기. 메뉴 화면(프로필 이미지, 이름 바꾸기, 비밀번호 바꾸기, 테마, 사용법,
 *                   내보내기/가져오기, 로그아웃)은 React: src/notes-ui/AcctMenu.tsx
 *  onAcct(act)      메뉴 항목 실행 (계정 데이터를 바꾸는 일이라 여기 둔다)
 *  updateStatus()   "저장됨 / 저장 중 / 오프라인" 표시
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { api } from '../data/api.js';
import { sync } from '../data/sync.js';
import { current, rel } from '../core/helpers.js';
import { getMenuSlot, setMenuSlot } from '../ui/react-slots.js';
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
// 계정 버튼(프로필 이미지 · 이름) · 휴지통 버튼 · 저장 상태를 지금 값으로 다시 그린다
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
// 계정 메뉴 열기 (이미 열려 있으면 닫기). 메뉴는 React: src/notes-ui/AcctMenu.tsx (알림판 menu 자리)
export function openAcctMenu() {
  if (acctMenuOpen()) { closeAcctMenu(); return; }
  const btn = $('#acctBtn'), r = btn.getBoundingClientRect();
  setMenuSlot({ kind: 'acct', left: r.left, bottom: r.top - 6 }); // 버튼 바로 위, 왼쪽 끝 맞춤
  btn.setAttribute('aria-expanded', 'true');
}
// 계정 메뉴가 열려 있는지
export function acctMenuOpen() { return getMenuSlot()?.kind === 'acct'; }
// 계정 메뉴 닫기
export function closeAcctMenu() { if (acctMenuOpen()) setMenuSlot(null); $('#acctBtn').setAttribute('aria-expanded', 'false'); }
// 계정 메뉴 항목 실행 (act: rename, avatar, password, export, import, theme, help, logout)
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
  else if (n && sync.hold && sync.hold.has(n.id)) { cls = 'warn'; txt = '저장 대기 · 충돌 확인'; tip = '다른 기기에서 먼저 고친 note입니다. 창에서 어떻게 저장할지 골라 주세요.'; }
  else if (sync.busy || sync.timer) { cls = 'warn'; txt = '저장 중…'; tip = '서버에 저장하고 있습니다.'; }
  else if (n) { txt = state.editing ? '변경 없음' : '저장됨 · ' + rel(n.updatedAt); tip = '계정에 저장되어 있습니다. 마지막 저장: ' + new Date(n.updatedAt).toLocaleString('ko-KR'); }
  el.className = 'status' + (cls ? ' ' + cls : '');
  el.innerHTML = `<span class="st-txt">${txt}</span>`;
  el.title = tip;
}
