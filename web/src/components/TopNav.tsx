/* ============================================================================
 *  위쪽 navbar: 로고 · NOTES · 중고거래(+N)
 *  로고 = web/public/logo.jpg (사용자가 준 얼굴 사진을 160px 정사각형으로 자른 것, 36px 사각으로 표시. 2026-12-04)
 * ============================================================================
 *  - NavLink는 지금 주소와 같은 링크에 aria-current="page"를 붙인다 → CSS가 주황 밑줄로 표시 (styles/nav.css)
 *  - 링크를 눌러도 새로 고침 없이 주소만 바뀐다 (React Router)
 *  - 로그인 화면에서는 CSS(body.locked .topnav)로 숨긴다
 *  - 중고거래 옆 배지 "+N": 모든 키워드에서 마지막으로 본 뒤 새로 모인 글 수 (pages/market/queries.ts).
 *    1분마다 다시 불러오므로 notes 화면에 있어도 늘어난다. 로그인 전에는 부르지 않는다.
 *  - 중고거래는 지금 멈춤 (features.ts MARKET_ON = false): 링크를 숨기고 배지도 부르지 않는다.
 * ========================================================================== */
import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { useMarketNewCount } from '../pages/market/queries';
import { MARKET_ON } from '../features';

/** navbar에 보이는 페이지 링크. 새 페이지를 만들면 여기에 추가한다 */
const LINKS = [
  { to: '/', label: 'NOTES', end: true }, // end: '/'로 시작하는 모든 주소가 아니라 정확히 '/'일 때만 칠한다
  { to: '/market', label: '중고거래', end: false },
].filter((l) => MARKET_ON || l.to !== '/market'); // 중고거래 멈춤 중이면 링크 숨김

export default function TopNav() {
  const loggedIn = !useBodyLocked();
  const marketNew = useMarketNewCount(loggedIn && MARKET_ON); // 멈춤 중이면 불러오지 않는다
  const badges: Record<string, number> = { '/market': marketNew };

  return (
    <header className="topnav">
      <Link className="topnav-brand" to="/" aria-label="Notes 처음으로" title="Notes">
        <img className="topnav-logo" src="/logo.jpg" alt="" width={36} height={36} />
      </Link>
      <nav className="topnav-links" aria-label="페이지">
        {LINKS.map((l) => {
          const n = badges[l.to] ?? 0;
          return (
            <NavLink key={l.to} to={l.to} end={l.end}>
              {l.label}
              {n > 0 && <span className="topnav-badge" aria-label={`새 글 ${n}개`}>+{n > 99 ? '99' : n}</span>}
            </NavLink>
          );
        })}
      </nav>
    </header>
  );
}

/** 로그인 화면이 떠 있는지 (기존 notes 코드가 body에 locked 클래스를 붙이고 뗀다) */
function useBodyLocked() {
  const [locked, setLocked] = useState(() => document.body.classList.contains('locked'));
  useEffect(() => {
    const ob = new MutationObserver(() => setLocked(document.body.classList.contains('locked')));
    ob.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => ob.disconnect();
  }, []);
  return locked;
}
