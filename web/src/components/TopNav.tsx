/* ============================================================================
 *  위쪽 navbar: 로고 · NOTES
 *  로고 = web/public/logo.jpg (사용자가 준 얼굴 사진을 160px 정사각형으로 자른 것, 36px 사각으로 표시. 2026-12-04)
 * ============================================================================
 *  - NavLink는 지금 주소와 같은 링크에 aria-current="page"를 붙인다 → CSS가 주황 밑줄로 표시 (styles/nav.css)
 *  - 링크를 눌러도 새로 고침 없이 주소만 바뀐다 (React Router)
 *  - 로그인 화면에서는 CSS(body.locked .topnav)로 숨긴다
 * ========================================================================== */
import { Link, NavLink } from 'react-router';

/** navbar에 보이는 페이지 링크. 새 페이지를 만들면 여기에 추가한다 */
const LINKS = [
  { to: '/', label: 'NOTES', end: true }, // end: '/'로 시작하는 모든 주소가 아니라 정확히 '/'일 때만 칠한다
];

export default function TopNav() {
  return (
    <header className="topnav">
      <Link className="topnav-brand" to="/" aria-label="Notes 처음으로" title="Notes">
        <img className="topnav-logo" src="/logo.jpg" alt="" width={36} height={36} />
      </Link>
      <nav className="topnav-links" aria-label="페이지">
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end}>
            {l.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
