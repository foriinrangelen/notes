/* ============================================================================
 *  중고거래 피드 API 약속 (화면 ↔ 서버가 주고받는 모양)
 * ============================================================================
 *  서버(Worker)가 Cron으로 키워드마다 당근 · 중고나라 · 번개장터 글을 모아 D1에 넣고,
 *  화면은 아래 주소로 그 결과만 읽어 온다. (서버는 아직 없음 → market/api.ts가 가짜 API로 대신 답한다)
 *
 *  GET    /api/market/keywords               → { keywords: Keyword[] }
 *  POST   /api/market/keywords   { text }    → { keyword: Keyword }
 *  DELETE /api/market/keywords/:id           → { ok: true }
 *  PUT    /api/market/keywords/:id/seen { at } → { ok: true }   여기까지 봤다 (서버는 더 큰 값일 때만 바꾼다)
 *  GET    /api/market/items?keyword=:id      → Feed
 *  PUT    /api/market/items/:id/hidden { hidden } → { ok: true }
 *
 *  시각은 모두 밀리초(Date.now() 모양). 쓰기 요청에는 X-Requested-With: knotes 헤더 (서버 CSRF 확인).
 * ========================================================================== */
import type { SiteId } from './sites';

/** 모을 키워드 하나 */
export interface Keyword {
  id: string;
  text: string;
  createdAt: number;
  /** 이 키워드로 마지막으로 새 글을 모은 시각. 아직 없으면 null */
  lastCollectedAt: number | null;
  /** 사용자가 이 키워드를 마지막으로 본 시각 (서버 저장 → 여러 기기에서 같음). 처음엔 키워드를 만든 시각 */
  seenAt: number;
  /** seenAt 뒤에 모인 글 수 (숨긴 글 제외). 탭의 점 · navbar 배지 "+N"에 쓴다 */
  newCount: number;
}

export type ItemStatus = 'sale' | 'reserved' | 'sold';

/** 썸네일이 없을 때 그릴 물건 종류 아이콘 */
export type ItemKind = 'phone' | 'laptop' | 'tablet' | 'game' | 'bike' | 'camera' | 'etc';

/** 모은 게시물 하나 */
export interface MarketItem {
  id: string;
  keywordId: string;
  site: SiteId;
  title: string;
  /** 원. 0이면 나눔 */
  price: number;
  /** 동네(당근) 또는 지역 · 택배 */
  region: string;
  /** 사이트에 글이 올라온 시각 */
  postedAt: number;
  /** 워커가 이 글을 처음 모은 시각 ("새 글" 판단 기준) */
  collectedAt: number;
  status: ItemStatus;
  /** 게시물 사진 주소 (https). 없으면 null → kind 아이콘 */
  thumb: string | null;
  kind: ItemKind;
  /** 원문 판매글 주소 (https, 그 사이트 도메인). 예: https://www.daangn.com/kr/buy-sell/<글>/ ·
   *  https://web.joongna.com/product/<번호> · https://m.bunjang.co.kr/products/<번호> */
  url: string;
  likes: number;
  /** 사용자가 숨긴 글 (메인 피드에서 빼고 "숨긴 글"에서만 보인다) */
  hidden: boolean;
}

/** 키워드 하나의 피드 */
export interface Feed {
  items: MarketItem[];
  /** 마지막 자동 수집 시각 / 다음 수집 예정 시각 (없으면 null) */
  lastRunAt: number | null;
  nextRunAt: number | null;
}
