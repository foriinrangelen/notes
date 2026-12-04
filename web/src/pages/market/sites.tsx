/* ============================================================================
 *  중고거래 사이트 목록 + 로고
 * ============================================================================
 *  화면에서 "어느 사이트 글인지" 한눈에 보이도록 사이트마다 로고와 색을 정한다.
 *
 *  로고: 각 사이트 공식 주소의 아이콘을 받아 web/public/logos/ 에 넣었다 (2026-12-04, 사용자 허락).
 *    daangn.png  ← https://www.daangn.com/_remix/favicon-ptbCteuu.png        (100×100)
 *    joongna.png ← https://web.joongna.com/assets/images/joongna_icon.png     (114×114)
 *    bunjang.ico ← https://static.bunjang.co.kr/web/ui/favicon.ico            (48×48)
 *  상표는 각 회사 것이다. 출처 표시용으로만 쓰고, 공개 서비스로 키울 때는 각 회사의 사용 기준을 확인한다.
 *
 *  사이트를 추가할 때: SiteId에 이름 추가 → SITES에 한 줄 + public/logos/ 에 로고 → 서버 수집기에서 그 id 사용
 * ========================================================================== */
export type SiteId = 'daangn' | 'joonggonara' | 'bunjang';

export interface Site {
  id: SiteId;
  /** 화면에 보이는 이름 */
  name: string;
  /** 강조 색 (사이트 이름 글자 · 썸네일 바탕) */
  color: string;
  /** 로고 파일 (web/public 기준 주소) */
  logo: string;
  /** 이 사이트의 글 주소로 인정하는 도메인 (원문 링크 확인용) */
  domains: string[];
  /** 키워드 검색 결과 주소 (예시 데이터의 원문 링크 대신 씀) */
  search: (q: string) => string;
}

export const SITES: Site[] = [
  {
    id: 'daangn', name: '당근', color: '#ff6f0f', logo: '/logos/daangn.png', domains: ['daangn.com'],
    search: (q) => `https://www.daangn.com/kr/search/buy-sell/?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'joonggonara', name: '중고나라', color: '#0cb44f', logo: '/logos/joongna.png', domains: ['joongna.com'],
    search: (q) => `https://web.joongna.com/search/${encodeURIComponent(q)}`,
  },
  {
    id: 'bunjang', name: '번개장터', color: '#e8202a', logo: '/logos/bunjang.ico', domains: ['bunjang.co.kr'],
    search: (q) => `https://m.bunjang.co.kr/search/products?q=${encodeURIComponent(q)}`,
  },
];

export const SITE_BY_ID = Object.fromEntries(SITES.map((s) => [s.id, s])) as Record<SiteId, Site>;

/** 원문 링크로 열어도 되는 주소인지: https + 그 사이트 도메인일 때만 그 주소, 아니면 null.
 *  (모은 데이터에 javascript: 같은 엉뚱한 주소가 섞여도 누르는 순간 실행되지 않게) */
export function safeUrl(site: Site, url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    return u.protocol === 'https:' && site.domains.some((d) => host === d || host.endsWith('.' + d)) ? u.href : null;
  } catch {
    return null;
  }
}

/** 사이트 로고. 옆에 사이트 이름 글자가 함께 보이면 alt를 비워 화면 읽기 프로그램이 두 번 읽지 않게 한다 */
export function SiteLogo({ site, size = 20, labelled = false }: { site: Site; size?: number; labelled?: boolean }) {
  return <img className="site-logo" src={site.logo} width={size} height={size} alt={labelled ? site.name : ''} draggable={false} />;
}
