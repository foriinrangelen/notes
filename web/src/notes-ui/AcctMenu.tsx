/* ============================================================================
 *  계정 메뉴 (예전 account/account.js openAcctMenu의 메뉴 부분을 React로 옮김)
 * ============================================================================
 *  왼쪽 아래 계정 버튼 바로 위에 뜬다: 프로필 이미지 · 이름 머리 + 이름 변경 · 프로필 이미지 · 비밀번호 변경 ·
 *  백업 받기/복원 · 테마 · 사용법 · 로그아웃.
 *  항목을 누르면 기존 코드 onAcct(act)가 실행한다 (계정 데이터를 바꾸는 일이라 기존 코드에 둠).
 *  열기/닫기는 기존 코드가 맡는다: 계정 버튼 → openAcctMenu() → 알림판 menu 자리 { kind: 'acct' }.
 *  바깥 클릭 · Esc · 창 열기 · 다른 페이지로 가기 → closeAcctMenu().
 *  모양은 기존 .menu / .menu-head / .menu-item. .react-menu는 "메뉴 안 클릭"을 알아보는 표시(core/events.js).
 * ========================================================================== */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { S, onAcct, type AcctAct, type MenuSlot } from './legacy';

export default function AcctMenu({ slot }: { slot: Extract<MenuSlot, { kind: 'acct' }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // 메뉴 크기를 잰 뒤 위치를 정한다: 버튼 위, 화면 밖으로 나가지 않게
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    setPos({
      left: Math.max(8, Math.min(slot.left, innerWidth - m.offsetWidth - 8)),
      top: Math.max(8, slot.bottom - m.offsetHeight),
    });
  }, [slot]);

  const u = S.currentUser;
  if (!u) return null;
  const name = u.displayName || u.username;
  const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const item = (act: AcctAct, icon: ReactNode, text: string, small?: string) => (
    <button type="button" className="menu-item" role="menuitem" onClick={() => onAcct(act)}>
      {icon}{text}{small && <small>{small}</small>}
    </button>
  );

  return (
    <div ref={ref} className="menu react-menu" role="menu"
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: 'hidden' }}>
      <div className="menu-head">
        <span className="avatar">{u.image ? <img src={u.image} alt="" /> : name.trim().charAt(0).toUpperCase() || '?'}</span>
        <span className="acct-text">
          <span className="acct-name">{name}</span>
          <span className="acct-sub">@{u.username} · notes는 계정에 저장됩니다</span>
        </span>
      </div>
      {item('rename', <Icon d={<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>} />, '이름 변경')}
      {item('avatar', <Icon d={<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="12" cy="12" r="3.5" /><path d="M8 5l1.5-2h5L16 5" /></>} />,
        '프로필 이미지', u.image ? '변경 · 삭제' : undefined)}
      {item('password', <Icon d={<><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M17 6l3 3M15 8l2 2" /></>} />, '비밀번호 변경')}
      <div className="menu-sep" />
      {item('export', <Icon d={<><path d="M12 4v11M7 10l5 5 5-5" /><path d="M5 20h14" /></>} />, '백업 파일 받기', '내보내기')}
      {item('import', <Icon d={<><path d="M12 20V9M7 14l5-5 5 5" /><path d="M5 4h14" /></>} />, '백업에서 복원', '가져오기')}
      <div className="menu-sep" />
      {item('theme', <Icon d={<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />} />, dark ? '밝은 테마로' : '어두운 테마로')}
      {item('help', <Icon d={<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" /><path d="M12 17h.01" /></>} />, '사용법')}
      <div className="menu-sep" />
      {item('logout', <Icon d={<><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></>} />, '로그아웃')}
      <div className="menu-note">같은 아이디로 로그인하면 어느 기기에서든 같은 notes가 보입니다.</div>
    </div>
  );
}

/** 메뉴 아이콘 (ui/icons.js svg()와 같은 모양) */
function Icon({ d }: { d: ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
  );
}
