/* ============================================================================
 *  앱 전체 틀: 위쪽 navbar + 주소에 맞는 페이지
 * ============================================================================
 *  주소              페이지
 *  ───────────────  ─────────────────────────────────────────────────────────
 *  /                notes (기존 코드가 그리는 화면을 NotesPage가 감싼다. React로 옮긴 부분은 notes-ui/)
 *  /market          중고거래 모아보기 (MarketPage, 키워드별 자동 수집 피드) — 지금 멈춤(features.ts MARKET_ON), 꺼져 있으면 / 로 보낸다
 *  /s/<토큰>         공유 링크로 연 읽기 전용 화면 (기존 코드가 따로 그린다, navbar 없음)
 *  그 밖             / 로 보낸다
 *
 *  새 페이지를 추가할 때는 세 곳을 함께 고친다
 *    1) 아래 PAGES와 <Routes>
 *    2) components/TopNav.tsx 의 링크
 *    3) 서버 src/index.ts 의 PAGES (그 주소로 바로 들어와도 index.html을 내보내게)
 * ========================================================================== */
import { Activity, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TopNav from './components/TopNav';
import NotesPage from './pages/NotesPage';
import MarketPage from './pages/MarketPage';
import NotesSlots from './notes-ui/NotesSlots';
import { setCurrentPage } from './app/bridge.js';
import { MARKET_ON } from './features';

/** 페이지 이름 (기존 notes 코드에도 document.body.dataset.page 로 알려 준다) */
export type PageName = 'notes' | 'market' | 'share';

/** 주소 → 페이지 이름. 모르는 주소는 null (→ / 로 보낸다) */
function pageOf(pathname: string): PageName | null {
  if (pathname === '/') return 'notes';
  if (MARKET_ON && (pathname === '/market' || pathname === '/market/')) return 'market';
  if (pathname.startsWith('/s/')) return 'share';
  return null;
}

/** 서버 데이터 캐시 (TanStack Query). 새 페이지들이 API를 부를 때 함께 쓴다. notes 화면은 쓰지 않음 */
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10_000 } },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Layout />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

function Layout() {
  const { pathname } = useLocation();
  const page = pageOf(pathname);

  // 주소가 바뀔 때마다 기존 코드에 지금 페이지를 알린다 (notes가 아니면 notes 단축키를 쓰지 않게)
  useEffect(() => {
    if (page) setCurrentPage(page);
  }, [page]);

  return (
    <>
      {/* 공유 링크 화면은 다른 사람에게 보여 주는 화면이라 navbar를 그리지 않는다 */}
      {page !== 'share' && <TopNav />}

      {/* notes는 다른 페이지로 가도 지우지 않고 숨기기만 한다 (Activity hidden).
          편집 중인 내용 · 편집 기록 · 커서가 그대로 남고, 돌아올 때 다시 그릴 필요가 없다 */}
      <Activity mode={page === 'notes' ? 'visible' : 'hidden'}>
        <NotesPage />
      </Activity>
      {/* notes 화면 안에서 React로 옮긴 창 · 화면 (버전 기록 · 공유 링크 · 휴지통). 기존 코드가 열라고 할 때만 그린다 */}
      <NotesSlots />

      <Routes>
        <Route path="/" element={null} /> {/* notes: 위의 Activity가 보여 준다 */}
        {MARKET_ON && <Route path="/market" element={<MarketPage />} />}
        <Route path="/s/:token" element={null} /> {/* 공유 화면: 기존 코드(share/share-view.js)가 그린다 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
