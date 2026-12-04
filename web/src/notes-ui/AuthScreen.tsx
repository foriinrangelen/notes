/* ============================================================================
 *  로그인 화면 (예전 index.html #auth + account/login.js 화면 부분을 React로 옮김)
 * ============================================================================
 *  화면 4가지: 로그인 · 계정 만들기 · 비밀번호 찾기(재설정 메일) · 새 비밀번호 정하기(메일 링크로 왔을 때)
 *  - 입력 확인(아이디 모양 · 이메일 · 8자 이상 · 확인 일치)과 오류 표시(빨간 글 + 상자 흔들기)는 이 화면이 한다
 *  - 서버 요청 · 계정 데이터는 기존 코드(account/login.js): signIn · requestPasswordReset · resetPassword
 *  - 화면 사이 이동(가입하기 ↔ 로그인, 비밀번호 찾기)은 이 화면 안에서. 기존 코드가 showAuth()를 다시 부르면
 *    (로그아웃 · 로그인 만료 · 비밀번호를 바꾼 뒤) rev가 바뀌어 처음부터 다시 그린다 (NotesSlots의 key)
 *  자리: document.body (예전 #auth와 같은 곳). 클래스 이름 · 입력 칸 id는 예전과 같다 (CSS, 비밀번호 관리자).
 * ========================================================================== */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { S, clearResetToken, lastUsername, requestPasswordReset, resetPassword, signIn, type AuthMode, type AuthSlot } from './legacy';

const TITLES: Record<AuthMode, string> = { login: '로그인', signup: '계정 만들기', forgot: '비밀번호 찾기', reset: '새 비밀번호 정하기' };
const BUTTONS: Record<AuthMode, string> = { login: '로그인', signup: '가입하고 시작하기', forgot: '재설정 메일 보내기', reset: '비밀번호 바꾸기' };
const SUBS: Partial<Record<AuthMode, string>> = {
  signup: '로그인은 아이디로 합니다. 이메일은 나중에 비밀번호를 찾을 때 쓰입니다.',
  forgot: '가입할 때 쓴 아이디나 이메일을 입력하세요. 비밀번호를 다시 정하는 링크를 이메일로 보내 드립니다. 링크는 1시간 동안 쓸 수 있습니다.',
  reset: '새 비밀번호를 정하세요. 바꾸면 다른 기기의 로그인은 모두 끝납니다.',
};
// 재설정 메일을 보냈다는 안내 (가입 여부와 상관없이 같은 문구 — 가입 여부를 알아낼 수 없게)
const SENT = '입력한 정보로 가입된 계정이 있으면 비밀번호 재설정 링크를 이메일로 보냈습니다. 메일이 안 보이면 스팸함도 확인하세요.';

export default function AuthScreen({ slot }: { slot: AuthSlot }) {
  const [mode, setMode] = useState<AuthMode>(slot.mode);
  const [err, setErr] = useState(slot.message);
  const [ok, setOk] = useState(slot.ok); // 초록 안내 글 (있으면 설명 글 대신)
  const [sent, setSent] = useState(false); // 재설정 메일을 보냄 → 입력 칸 · 버튼 숨김
  const [user, setUser] = useState(() => (slot.mode === 'login' ? lastUsername() : ''));
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const userInput = useRef<HTMLInputElement>(null);
  const pwInput = useRef<HTMLInputElement>(null);
  const switchBtn = useRef<HTMLButtonElement>(null);
  const signup = mode === 'signup', forgot = mode === 'forgot', reset = mode === 'reset';

  // 화면이 바뀌면 알맞은 칸에 커서: 새 비밀번호 → 비밀번호, 아이디가 채워진 로그인 → 비밀번호, 그 밖 → 아이디
  useEffect(() => {
    (reset || (mode === 'login' && user) ? pwInput : userInput).current?.focus();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sent) switchBtn.current?.focus(); }, [sent]);

  // 다른 화면으로 (비밀번호 칸은 비우고, 오류 · 안내 글은 지운다)
  function go(next: AuthMode, nextUser: string) {
    setMode(next); setErr(''); setOk(''); setSent(false); setPw(''); setPw2('');
    setUser(next === 'login' && !nextUser ? lastUsername() : nextUser);
  }
  // 아래쪽 링크: 로그인 ↔ 가입하기, 찾기 · 재설정 → 로그인으로 돌아가기
  function onSwitch() {
    setEmail('');
    clearResetToken();
    go(mode === 'login' ? 'signup' : 'login', forgot ? user : '');
  }

  // 오류 글을 보이고 상자를 흔든다
  function fail(msg: string) {
    setErr(msg);
    const card = form.current;
    if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
  }
  // 서버 요청 하나 (겹치지 않게 버튼을 끈다)
  async function run(fn: () => Promise<void>, fallback: string) {
    setBusy(true);
    try { await fn(); } catch (e) { fail((e as Error).message || fallback); } finally { setBusy(false); }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (forgot) {
      const login = user.trim();
      if (!login) return fail('아이디 또는 이메일을 입력하세요.');
      return void run(async () => { await requestPasswordReset(login); setErr(''); setOk(SENT); setSent(true); }, '요청하지 못했습니다.');
    }
    if (reset) {
      if (pw.length < 8) return fail('비밀번호는 8자 이상으로 정하세요.');
      if (pw !== pw2) return fail('비밀번호 확인이 일치하지 않습니다.');
      return void run(() => resetPassword(pw), '비밀번호를 바꾸지 못했습니다.'); // 성공하면 기존 코드가 로그인 화면을 새로 띄운다
    }
    const username = user.trim(), mail = email.trim();
    if (!username) return fail('아이디를 입력하세요.');
    if (signup && !/^[\p{L}\p{N}_.-]{2,20}$/u.test(username)) return fail('아이디는 2~20자의 글자·숫자·_ . - 만 쓸 수 있습니다.');
    if (signup && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return fail('이메일을 올바르게 입력하세요.');
    if (!pw) return fail('비밀번호를 입력하세요.');
    if (signup && pw.length < 8) return fail('비밀번호는 8자 이상으로 정하세요.');
    if (signup && pw !== pw2) return fail('비밀번호 확인이 일치하지 않습니다.');
    void run(async () => {
      await signIn({ signup, username, password: pw, email: mail, rememberMe: remember }); // 성공하면 기존 코드가 이 화면을 내린다
    }, '로그인하지 못했습니다.');
  }

  const sub = ok || SUBS[mode];
  return (
    <div className="auth" id="auth">
      <form ref={form} className="auth-card" id="authForm" noValidate onSubmit={onSubmit}>
        <h1>{TITLES[mode]}</h1>
        {sub && <p className={ok ? 'auth-ok' : 'auth-sub'}>{sub}</p>}
        {!reset && !sent && (
          <label className="auth-label">{forgot ? '아이디 또는 이메일' : '아이디'}
            <input ref={userInput} className="field" id="authUser" name="username" autoComplete="username" maxLength={forgot ? 254 : 20}
              autoCapitalize="off" spellCheck={false} value={user} onChange={(e) => setUser(e.target.value)} />
          </label>
        )}
        {signup && (
          <label className="auth-label">이메일
            <input className="field" id="authEmail" name="email" type="email" autoComplete="email" maxLength={254} spellCheck={false}
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {!forgot && (
          <label className="auth-label">{reset ? '새 비밀번호' : '비밀번호'}
            <input ref={pwInput} className="field" id="authPw" name="password" type="password"
              autoComplete={signup || reset ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
          </label>
        )}
        {(signup || reset) && (
          <label className="auth-label">비밀번호 확인
            <input className="field" id="authPw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </label>
        )}
        {!forgot && !reset && (
          <div className="auth-row">
            <label className="auth-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> 자동 로그인</label>
            {mode === 'login' && S.config.passwordReset && (
              <button className="auth-link" type="button" onClick={() => go('forgot', user)}>비밀번호를 잊으셨나요?</button>
            )}
          </div>
        )}
        <p className="auth-err" role="alert">{err}</p>
        {!sent && <button className="btn primary auth-btn" type="submit" disabled={busy}>{BUTTONS[mode]}</button>}
        <button ref={switchBtn} className="auth-link" type="button" onClick={onSwitch}>
          {signup ? '이미 계정이 있으신가요? 로그인' : forgot || reset ? '로그인으로 돌아가기' : '계정이 없으신가요? 가입하기'}
        </button>
      </form>
    </div>
  );
}
