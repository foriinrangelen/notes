/* ============================================================================
 *  중고거래 데이터 불러오기 (TanStack Query 훅) — 페이지와 navbar가 함께 쓴다
 * ============================================================================
 *  useKeywords()      키워드 목록 (+ 키워드별 새 글 수). 1분마다 다시 불러온다
 *  useMarketNewCount() 모든 키워드의 새 글 수 합 → navbar "중고거래 +N" 배지
 *  같은 queryKey를 쓰므로 페이지와 navbar가 따로 불러도 요청은 한 번만 간다 (캐시 공유).
 * ========================================================================== */
import { useQuery } from '@tanstack/react-query';
import { listKeywords } from './api';

/** 화면을 다시 불러오는 간격 (워커의 수집 주기와 별개) */
export const REFRESH_MS = 60_000;
export const KEYWORDS_KEY = ['market', 'keywords'] as const;
export const feedKey = (keywordId: string) => ['market', 'feed', keywordId] as const;

export function useKeywords(enabled = true) {
  return useQuery({ queryKey: KEYWORDS_KEY, queryFn: listKeywords, refetchInterval: REFRESH_MS, enabled });
}

/** 새 글 수 합. 아직 못 불러왔거나 오류면 0 */
export function useMarketNewCount(enabled = true) {
  const { data } = useKeywords(enabled);
  return (data ?? []).reduce((sum, k) => sum + k.newCount, 0);
}
