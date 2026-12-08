/* ============================================================================
 *  앱 시작 (index.js가 맨 마지막에 불러온다)
 * ============================================================================
 *  1) 공유 링크(/s/<토큰>)면 읽기 전용 화면만
 *  2) 비밀번호 재설정 메일 링크(/?reset=1&token=...)면 재설정 화면
 *  3) 로그인돼 있으면 notes 불러오기, 아니면 로그인 화면
 *  4) 서버에 연결이 안 되면 이 기기의 오프라인 저장본으로 연다
 *  + 서비스 워커(public/sw.js) 등록: 화면 파일을 캐시해 인터넷 없이도 열리게
 * ========================================================================== */
import { S } from './core/store.js';
import { AUTH_ERRORS, api, toUser } from './data/api.js';
import { bootOffline } from './data/offline.js';
import { metrics } from './page/measure.js';
import { openSharePage, toast } from './share/share-view.js';
import { loadAccount, showAuth } from './account/login.js';

/* ---------- Init ---------- */
metrics();
// 화면 파일을 캐시해 두어 인터넷 없이도 앱이 열리게 한다 (sw.js)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
(async () => {
  // 1) 공유 링크로 열었으면 읽기 전용 화면만 보여 준다
  const shareMatch = location.pathname.match(/^\/s\/([A-Za-z0-9_-]{20,64})\/?$/);
  if (shareMatch) { openSharePage(shareMatch[1]); return; }

  // 2) 비밀번호 재설정 메일의 링크로 왔으면 (/?reset=1&token=... 또는 &error=INVALID_TOKEN)
  const params = new URLSearchParams(location.search);
  let resetError = '';
  if (params.get('reset') === '1') {
    S.resetToken = params.get('token') || null;
    if (!S.resetToken) resetError = AUTH_ERRORS.INVALID_TOKEN;
    history.replaceState(null, '', '/'); // 주소창·방문 기록에 토큰을 남기지 않는다
  }

  const cfg = api('GET', '/api/config').then((c) => { S.config = { ...S.config, ...c }; }).catch(() => {});
  if (S.resetToken) { await cfg; showAuth('reset'); return; }
  try {
    const me = await api('GET', '/api/auth/get-session'); // 로그인돼 있으면 { user, session }, 아니면 null
    await cfg;
    if (me && me.user) { await loadAccount(toUser(me.user)); if (resetError) toast(resetError); return; } // 자동 로그인
    showAuth(resetError ? 'forgot' : 'login', resetError); // 처음 들어와도 로그인 화면 (가입은 아래 링크로)
  } catch (e) {
    if (e.offline) { await bootOffline(e.message); return; } // 인터넷이 없으면 이 기기의 저장본으로 연다
    showAuth('login', e.message || '서버에 연결할 수 없습니다.');
  }
})();
