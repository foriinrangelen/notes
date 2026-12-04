/* ============================================================================
 *  중고거래 피드 API 부르기 (+ 서버가 생기기 전까지 쓰는 가짜 API)
 * ============================================================================
 *  화면(MarketPage)은 이 파일의 함수만 부른다. 주소 · 모양은 market/types.ts 참고.
 *
 *  USE_MOCK = true  : 서버 없이 이 브라우저 안에서 가짜로 답한다 (지금)
 *                     - 키워드 · 숨긴 글 · 마지막으로 본 시각은 localStorage에 저장 (이 브라우저에서만)
 *                     - 원문 링크는 진짜 글이 없어서 그 사이트의 같은 키워드 검색 결과 주소를 넣는다
 *                     - 1분에 한 번 "새 글이 모였다"고 흉내 내서 자동 새로 고침 · NEW 표시를 시험할 수 있다
 *  USE_MOCK = false : 실제 서버 /api/market/* 를 부른다 (서버 수집기를 만든 뒤 바꾼다)
 * ========================================================================== */
import type { Feed, ItemKind, Keyword, MarketItem } from './types';
import { SITE_BY_ID, type SiteId } from './sites';

export const USE_MOCK = true;

/* ---------- 실제 서버 ---------- */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(method !== 'GET' ? { 'X-Requested-With': 'knotes' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data as T;
}

export async function listKeywords(): Promise<Keyword[]> {
  if (USE_MOCK) return mock.listKeywords();
  return (await call<{ keywords: Keyword[] }>('GET', '/api/market/keywords')).keywords;
}
export async function addKeyword(text: string): Promise<Keyword> {
  if (USE_MOCK) return mock.addKeyword(text);
  return (await call<{ keyword: Keyword }>('POST', '/api/market/keywords', { text })).keyword;
}
export async function removeKeyword(id: string): Promise<void> {
  if (USE_MOCK) return mock.removeKeyword(id);
  await call('DELETE', `/api/market/keywords/${encodeURIComponent(id)}`);
}
export async function getFeed(keywordId: string): Promise<Feed> {
  if (USE_MOCK) return mock.getFeed(keywordId);
  return call<Feed>('GET', `/api/market/items?keyword=${encodeURIComponent(keywordId)}`);
}
export async function setHidden(itemId: string, hidden: boolean): Promise<void> {
  if (USE_MOCK) return mock.setHidden(itemId, hidden);
  await call('PUT', `/api/market/items/${encodeURIComponent(itemId)}/hidden`, { hidden });
}
/** 이 키워드를 at 시각까지 봤다고 서버에 저장 (여러 기기에서 "새 글" 기준이 같아진다) */
export async function markSeen(keywordId: string, at: number): Promise<void> {
  if (USE_MOCK) return mock.markSeen(keywordId, at);
  await call('PUT', `/api/market/keywords/${encodeURIComponent(keywordId)}/seen`, { at });
}

/* ---------- 가짜 API (USE_MOCK) ---------- */
const MOCK_KEY = 'knotes.market.mock';
const MIN = 60_000;

interface MockState {
  keywords: Keyword[];
  items: MarketItem[];
  hidden: string[];
  /** 키워드마다 마지막으로 "새 글을 모은" 시각 */
  lastRun: Record<string, number>;
}

/** 예시 글 재료: [사이트, 제목에 붙일 말, 가격, 지역, 상태, 찜] — 제목은 "키워드 + 말"로 만든다 */
const SEEDS: [SiteId, string, number, string, MarketItem['status'], number][] = [
  ['daangn', '256GB 깨끗해요', 1050000, '역삼동', 'sale', 12],
  ['joonggonara', '[S급] 배터리 98% 풀박스', 980000, '서울 강남구 · 택배 가능', 'sale', 5],
  ['bunjang', '미개봉 새상품', 1090000, '전국 · 택배', 'reserved', 21],
  ['daangn', '기스 조금 있어요 싸게 드려요', 590000, '논현동', 'sale', 3],
  ['bunjang', '박스 있음 직거래 우선', 420000, '경기 성남시 · 직거래', 'sale', 9],
  ['joonggonara', '급처합니다', 1690000, '부산 해운대구 · 택배', 'sold', 30],
  ['daangn', '거의 새것', 0, '개포동', 'sale', 40],
];
const ARRIVALS: [SiteId, string, string][] = [
  ['bunjang', '방금 올린 매물입니다', '서울 송파구 · 직거래'],
  ['daangn', '오늘만 이 가격', '대치동'],
  ['joonggonara', '네고 가능 연락 주세요', '인천 연수구 · 택배'],
];
const KIND_WORDS: [ItemKind, RegExp][] = [
  ['phone', /아이폰|갤럭시|폰/], ['laptop', /맥북|노트북|그램/], ['tablet', /아이패드|탭/],
  ['game', /스위치|플스|게임/], ['bike', /자전거|킥보드/], ['camera', /카메라|소니|캐논|렌즈/],
];
const kindOf = (text: string): ItemKind => KIND_WORDS.find(([, re]) => re.test(text))?.[0] ?? 'etc';
const rid = () => Math.random().toString(36).slice(2, 10);

function makeItems(k: Keyword, now: number): MarketItem[] {
  const minutes = [4, 18, 35, 62, 95, 180, 1500];
  return SEEDS.map(([site, tail, price, region, status, likes], i) => {
    const postedAt = now - minutes[i] * MIN;
    return {
      id: `${k.id}-${i}`, keywordId: k.id, site, title: `${k.text} ${tail}`, price, region,
      postedAt, collectedAt: postedAt + 2 * MIN, status, thumb: null, kind: kindOf(k.text), url: SITE_BY_ID[site].search(k.text), likes, hidden: false,
    };
  });
}

function load(): MockState {
  try {
    const s = JSON.parse(localStorage.getItem(MOCK_KEY) || 'null');
    if (s && Array.isArray(s.keywords)) {
      s.keywords.forEach((k: Keyword) => { k.seenAt ??= Date.now(); }); // 예전 가짜 데이터에는 seenAt이 없었다
      return s;
    }
  } catch { /* 처음이거나 막힘 */ }
  // 처음: 예시 키워드 두 개
  const now = Date.now();
  const state: MockState = { keywords: [], items: [], hidden: [], lastRun: {} };
  for (const text of ['아이폰 15 프로', '맥북']) addTo(state, text, now);
  return state;
}
function save(s: MockState) {
  try { localStorage.setItem(MOCK_KEY, JSON.stringify(s)); } catch { /* 저장 못 해도 화면은 동작 */ }
}
function addTo(s: MockState, text: string, now: number): Keyword {
  const k: Keyword = { id: rid(), text, createdAt: now, lastCollectedAt: null, seenAt: now, newCount: 0 };
  const items = makeItems(k, now);
  k.lastCollectedAt = Math.max(...items.map((i) => i.collectedAt));
  s.keywords.push(k);
  s.items.push(...items);
  s.lastRun[k.id] = now;
  return k;
}
/** 1분이 지났으면 키워드마다 새 글 하나가 "모인" 것처럼 흉내 낸다 */
function tick(s: MockState, now: number) {
  for (const k of s.keywords) {
    if (now - (s.lastRun[k.id] || 0) < MIN) continue;
    const [site, tail, region] = ARRIVALS[Math.floor(Math.random() * ARRIVALS.length)];
    s.items.push({
      id: `${k.id}-${rid()}`, keywordId: k.id, site, title: `${k.text} ${tail}`,
      price: Math.round((300000 + Math.random() * 900000) / 10000) * 10000, region,
      postedAt: now - MIN, collectedAt: now, status: 'sale', thumb: null, kind: kindOf(k.text), url: SITE_BY_ID[site].search(k.text), likes: 0, hidden: false,
    });
    s.lastRun[k.id] = now;
    k.lastCollectedAt = now;
  }
}
const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 250)); // 네트워크 흉내

const mock = {
  async listKeywords() {
    const s = load(); tick(s, Date.now()); save(s);
    const hidden = new Set(s.hidden);
    // newCount = 마지막으로 본 뒤 모인 글 수 (숨긴 글 제외). 실제 서버에서는 SQL COUNT로 센다
    return delay(s.keywords.map((k) => ({
      ...k,
      newCount: s.items.filter((i) => i.keywordId === k.id && i.collectedAt > k.seenAt && !hidden.has(i.id)).length,
    })));
  },
  async addKeyword(text: string) {
    const s = load();
    const t = text.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!t) throw new Error('키워드를 입력하세요.');
    if (s.keywords.some((k) => k.text === t)) throw new Error('이미 있는 키워드입니다.');
    if (s.keywords.length >= 20) throw new Error('키워드는 20개까지 넣을 수 있습니다.');
    const k = addTo(s, t, Date.now()); save(s);
    return delay(k);
  },
  async removeKeyword(id: string) {
    const s = load();
    s.keywords = s.keywords.filter((k) => k.id !== id);
    s.items = s.items.filter((i) => i.keywordId !== id);
    save(s);
    return delay(undefined);
  },
  async getFeed(keywordId: string): Promise<Feed> {
    const s = load(); const now = Date.now(); tick(s, now); save(s);
    const hidden = new Set(s.hidden);
    const items = s.items.filter((i) => i.keywordId === keywordId).map((i) => ({ ...i, hidden: hidden.has(i.id) }));
    const last = s.lastRun[keywordId] ?? null;
    return delay({ items, lastRunAt: last, nextRunAt: last ? last + MIN : null });
  },
  async markSeen(keywordId: string, at: number) {
    const s = load();
    const k = s.keywords.find((x) => x.id === keywordId);
    if (k && at > k.seenAt) { k.seenAt = at; save(s); }
    return delay(undefined);
  },
  async setHidden(itemId: string, hidden: boolean) {
    const s = load();
    s.hidden = s.hidden.filter((id) => id !== itemId);
    if (hidden) s.hidden.push(itemId);
    save(s);
    return delay(undefined);
  },
};
