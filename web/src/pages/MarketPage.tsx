/* ============================================================================
 *  중고거래 피드 페이지 (/market)
 * ============================================================================
 *  워커(Cron)가 키워드마다 당근 · 중고나라 · 번개장터 글을 자동으로 모아 두면,
 *  이 페이지는 API에서 그 결과를 불러와 최신순으로 보여 준다. 검색하는 화면이 아니다.
 *
 *  화면 구성
 *    - 키워드 탭: 키워드마다 피드 하나. 새 글이 있으면 탭에 "+N". "+ 키워드"로 추가, 고른 탭의 ×로 삭제
 *    - 수집 상태: 마지막 수집 · 다음 수집 시각, 화면은 1분마다 자동 새로 고침 (TanStack Query refetchInterval)
 *    - [피드 | 숨긴 글] : 눈 단추로 숨긴 글은 피드에서 빠지고 "숨긴 글"에서만 보인다 (다시 보이기 가능)
 *    - [카드 | 목록] 보기 전환 (고른 방식은 이 브라우저에 기억)
 *    - 글: 사이트 로고, NEW, 올라온 시각 "12/4 09:12 · 4분 전", 제목, 가격, 지역. 누르면 원문 판매글(새 탭)
 *
 *  "새 글" 기준: 키워드마다 마지막으로 본 시각(seenAt)을 서버에 저장한다 (market/api.ts markSeen).
 *    피드를 열면 바로 "여기까지 봤음"을 보내서 navbar 배지가 줄어들고,
 *    화면 안의 NEW 표시는 열기 전 기준(baseline)으로 계속 보여 준다 (다른 키워드로 가거나 "모두 확인"까지).
 *
 *  데이터: market/api.ts (지금은 USE_MOCK = true 가짜 API) · 모양: market/types.ts · 공용 훅: market/queries.ts
 *  스타일: styles/market.css
 * ========================================================================== */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { USE_MOCK, addKeyword, getFeed, markSeen, removeKeyword, setHidden } from './market/api';
import { KEYWORDS_KEY, REFRESH_MS, feedKey, useKeywords } from './market/queries';
import { SITE_BY_ID, SiteLogo, safeUrl, type Site } from './market/sites';
import type { Feed, ItemKind, Keyword, MarketItem } from './market/types';

/** 보기 방식: 카드 격자 / 행 목록. 고른 값은 이 브라우저에 기억한다 (사람마다 편한 방식이 달라서) */
type Layout = 'grid' | 'list';
const LAYOUT_KEY = 'knotes.market.layout';
const readLayout = (): Layout => { try { return localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; } };

export default function MarketPage() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const keywordsQ = useKeywords();
  const keywords = keywordsQ.data ?? [];

  // 지금 고른 키워드 = 주소의 ?k= (없거나 지워졌으면 첫 키워드). 주소에 두어서 새로 고침 · 뒤로 가기에도 유지
  const active = keywords.find((k) => k.id === params.get('k')) ?? keywords[0] ?? null;
  const select = (id: string | null) => setParams(id ? { k: id } : {}, { replace: true });

  const add = useMutation({
    mutationFn: addKeyword,
    onSuccess: (k) => { qc.invalidateQueries({ queryKey: KEYWORDS_KEY }); select(k.id); },
  });
  const remove = useMutation({
    mutationFn: removeKeyword,
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEYWORDS_KEY }); select(null); },
  });

  return (
    <section className="route-page market" aria-labelledby="marketTitle">
      <div className="route-inner market-inner">
        <header className="mk-head">
          <h1 id="marketTitle">중고거래 모아보기</h1>
          <p className="route-sub">키워드를 넣어 두면 당근 · 중고나라 · 번개장터의 새 글을 자동으로 모아 보여 줍니다.</p>
          {USE_MOCK && <p className="mk-draft">예시 데이터 · 서버 수집기를 만들기 전이라 가짜 API로 동작합니다</p>}
        </header>

        <KeywordTabs
          keywords={keywords}
          activeId={active?.id ?? null}
          loading={keywordsQ.isPending}
          onSelect={select}
          onAdd={(text) => add.mutateAsync(text)}
          onRemove={(k) => { if (confirm(`"${k.text}" 키워드를 지울까요?\n모아 둔 글도 함께 지워집니다.`)) remove.mutate(k.id); }}
        />

        {keywordsQ.isError ? (
          <ErrorBox message={(keywordsQ.error as Error).message} onRetry={() => keywordsQ.refetch()} />
        ) : active ? (
          // key: 키워드를 바꾸면 피드 상태(새 글 기준 · 보기 방식)를 새로 시작한다
          <FeedView key={active.id} keyword={active} />
        ) : !keywordsQ.isPending ? (
          <div className="mk-empty">
            <b>모을 키워드가 없습니다.</b>
            <span>위의 <b>+ 키워드</b>로 찾고 싶은 물건을 넣으면, 워커가 주기적으로 새 글을 모아 여기에 보여 줍니다.</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ============================== 키워드 탭 ============================== */
function KeywordTabs({ keywords, activeId, loading, onSelect, onAdd, onRemove }: {
  keywords: Keyword[];
  activeId: string | null;
  loading: boolean;
  onSelect: (id: string) => void;
  onAdd: (text: string) => Promise<unknown>;
  onRemove: (k: Keyword) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await onAdd(text);
      setText(''); setAdding(false); setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="mk-tabs-wrap">
      <div className="mk-tabs" role="tablist" aria-label="키워드">
        {loading && <span className="mk-tab skeleton" />}
        {keywords.map((k) => {
          const on = k.id === activeId;
          const hasNew = !on && k.newCount > 0;
          return (
            <div key={k.id} className={'mk-tab' + (on ? ' on' : '')}>
              <button type="button" role="tab" aria-selected={on} onClick={() => onSelect(k.id)}>
                {k.text}
                {hasNew && <span className="mk-tab-new" aria-label={`새 글 ${k.newCount}개`}>+{k.newCount}</span>}
              </button>
              {on && (
                <button type="button" className="mk-tab-x" aria-label={`"${k.text}" 키워드 지우기`} title="키워드 지우기" onClick={() => onRemove(k)}>
                  <XIcon />
                </button>
              )}
            </div>
          );
        })}
        {adding ? (
          <form className="mk-add" onSubmit={submit}>
            <input
              autoFocus
              value={text}
              maxLength={30}
              placeholder="예: 아이폰 15 프로"
              aria-label="새 키워드"
              onChange={(e) => { setText(e.target.value); setError(''); }}
              onKeyDown={(e) => { if (e.key === 'Escape') { setAdding(false); setText(''); setError(''); } }}
            />
            <button type="submit" className="btn primary small">추가</button>
            <button type="button" className="btn small" onClick={() => { setAdding(false); setText(''); setError(''); }}>취소</button>
          </form>
        ) : (
          <button type="button" className="mk-tab-add" onClick={() => setAdding(true)}>
            <PlusIcon /> 키워드
          </button>
        )}
      </div>
      {error && <div className="mk-error" role="alert">{error}</div>}
    </div>
  );
}

/* ============================== 피드 ============================== */
function FeedView({ keyword }: { keyword: Keyword }) {
  const qc = useQueryClient();
  const [view, setView] = useState<'feed' | 'hidden'>('feed');
  const [layout, setLayoutState] = useState<Layout>(readLayout);
  const setLayout = (l: Layout) => { setLayoutState(l); try { localStorage.setItem(LAYOUT_KEY, l); } catch { /* 기억 못 해도 동작 */ } };
  const feedQ = useQuery({ queryKey: feedKey(keyword.id), queryFn: () => getFeed(keyword.id), refetchInterval: REFRESH_MS });
  const items = feedQ.data?.items;

  // 화면의 NEW 기준 = 이 피드를 열기 직전에 서버에 저장돼 있던 "마지막으로 본 시각" (열어 있는 동안 고정)
  const [baseline, setBaseline] = useState(keyword.seenAt);
  const newest = useMemo(() => (items?.length ? Math.max(...items.map((i) => i.collectedAt)) : 0), [items]);

  // 피드를 보고 있으면 "여기까지 봤음"을 서버에 저장한다 (자동 새로 고침으로 새 글이 와도 다시 저장).
  // → 키워드 목록을 다시 불러와 탭 · navbar의 +N이 줄어든다. NEW 표시는 baseline 기준이라 그대로 남는다
  const qcSeen = useMutation({
    mutationFn: (at: number) => markSeen(keyword.id, at),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYWORDS_KEY }),
  });
  const markedRef = useRef(keyword.seenAt);
  useEffect(() => {
    if (newest > markedRef.current) { markedRef.current = newest; qcSeen.mutate(newest); }
  }, [newest]); // eslint-disable-line react-hooks/exhaustive-deps -- newest가 늘 때만

  const isNew = (i: MarketItem) => i.collectedAt > baseline;
  const sorted = useMemo(() => [...(items ?? [])].sort((a, b) => b.postedAt - a.postedAt), [items]);
  const shown = sorted.filter((i) => (view === 'hidden' ? i.hidden : !i.hidden));
  const hiddenCount = sorted.filter((i) => i.hidden).length;
  const newCount = sorted.filter((i) => !i.hidden && isNew(i)).length;

  // 숨기기 / 다시 보이기: 화면을 먼저 바꾸고(낙관적 업데이트) 서버에 보낸다. 실패하면 다시 불러온다
  const hide = useMutation({
    mutationFn: ({ id, hidden }: { id: string; hidden: boolean }) => setHidden(id, hidden),
    onMutate: ({ id, hidden }) => {
      qc.setQueryData<Feed>(feedKey(keyword.id), (d) => d && { ...d, items: d.items.map((i) => (i.id === id ? { ...i, hidden } : i)) });
    },
    onError: () => qc.invalidateQueries({ queryKey: feedKey(keyword.id) }),
  });

  const markAllSeen = () => setBaseline(newest); // 서버에는 이미 저장됨 → 화면의 NEW만 지운다

  return (
    <>
      <div className="mk-status-bar">
        <span className={'mk-live' + (feedQ.isFetching ? ' busy' : '')} aria-hidden="true" />
        <span>
          자동 수집
          {feedQ.data?.lastRunAt ? <> · 마지막 <b>{fmtTime(feedQ.data.lastRunAt)}</b></> : ' · 아직 수집 전'}
          {feedQ.data?.nextRunAt ? <> · 다음 약 {fmtClock(feedQ.data.nextRunAt)}</> : null}
        </span>
        <span className="spacer" />
        <span className="mk-refresh-note">화면은 1분마다 새로 고침</span>
        <button type="button" className="btn small" onClick={() => feedQ.refetch()} disabled={feedQ.isFetching}>
          <RefreshIcon /> 새로 고침
        </button>
      </div>

      <div className="mk-bar">
        <div className="mk-seg" role="tablist" aria-label="보기">
          <button type="button" role="tab" aria-selected={view === 'feed'} onClick={() => setView('feed')}>
            피드 <span className="mk-count">{sorted.length - hiddenCount}</span>
          </button>
          <button type="button" role="tab" aria-selected={view === 'hidden'} onClick={() => setView('hidden')}>
            <EyeOffIcon /> 숨긴 글 <span className="mk-count">{hiddenCount}</span>
          </button>
        </div>
        <span className="spacer" />
        {view === 'feed' && newCount > 0 && (
          <span className="mk-new-sum">
            새 글 <b>{newCount}</b>개
            <button type="button" className="mk-link" onClick={markAllSeen}>모두 확인</button>
          </span>
        )}
        <div className="mk-seg mk-layout" role="group" aria-label="보기 방식">
          <button type="button" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')} title="카드로 보기"><GridIcon /><span>카드</span></button>
          <button type="button" aria-pressed={layout === 'list'} onClick={() => setLayout('list')} title="목록으로 보기"><ListIcon /><span>목록</span></button>
        </div>
      </div>

      {feedQ.isPending ? (
        <ul className={layout === 'list' ? 'mk-list' : 'mk-grid'} aria-busy="true">
          {[0, 1, 2, 3].map((i) => <li key={i} className={(layout === 'list' ? 'mk-row' : 'mk-card') + ' skeleton'} />)}
        </ul>
      ) : feedQ.isError ? (
        <ErrorBox message={(feedQ.error as Error).message} onRetry={() => feedQ.refetch()} />
      ) : shown.length ? (
        <ul className={layout === 'list' ? 'mk-list' : 'mk-grid'}>
          {shown.map((i) => {
            const Item = layout === 'list' ? ItemRow : ItemCard;
            return <Item key={i.id} item={i} isNew={view === 'feed' && isNew(i)} keyword={keyword.text} onToggleHidden={() => hide.mutate({ id: i.id, hidden: !i.hidden })} />;
          })}
        </ul>
      ) : (
        <div className="mk-empty">
          {view === 'hidden' ? '숨긴 글이 없습니다. 피드에서 카드의 눈 단추를 누르면 여기로 옮겨집니다.' : '아직 모은 글이 없습니다. 다음 수집 때 채워집니다.'}
        </div>
      )}
    </>
  );
}

/* ============================== 글 하나 (카드 · 행) ============================== */
interface ItemProps { item: MarketItem; isNew: boolean; keyword: string; onToggleHidden: () => void }

const statusTextOf = (i: MarketItem) => (i.status === 'reserved' ? '예약중' : i.status === 'sold' ? '판매완료' : '');
const priceText = (i: MarketItem) => (i.price ? i.price.toLocaleString('ko-KR') + '원' : '나눔');

/** 원문 판매글로 가는 링크 (새 탭). 주소가 그 사이트 https 주소가 아니면 링크 없이 그린다 */
function OriginLink({ site, item, className, children }: { site: Site; item: MarketItem; className?: string; children: ReactNode }) {
  const href = safeUrl(site, item.url);
  if (!href) return <div className={className} title="원문 주소가 없습니다">{children}</div>;
  const title = USE_MOCK ? `예시 글이라 ${site.name}의 같은 키워드 검색 결과로 이동합니다` : `${site.name}에서 원문 보기 (새 탭)`;
  return <a className={className} href={href} target="_blank" rel="noopener noreferrer" title={title}>{children}</a>;
}

/** 숨기기 / 다시 보이기 단추 (링크 밖에 둔다 — 누르면 원문으로 가지 않게) */
function HideButton({ item, onClick }: { item: MarketItem; onClick: () => void }) {
  return (
    <button
      type="button"
      className="mk-hide"
      onClick={onClick}
      aria-label={item.hidden ? '다시 보이기' : '이 글 숨기기'}
      title={item.hidden ? '피드에 다시 보이기' : '이 글 숨기기 (숨긴 글에서 다시 볼 수 있음)'}
    >
      {item.hidden ? <EyeIcon /> : <EyeOffIcon />}
    </button>
  );
}

/** 올라온 시각 "🕒 12/4 09:12 · 4분 전" */
function PostedTime({ ts }: { ts: number }) {
  return (
    <time className="mk-time" dateTime={new Date(ts).toISOString()} title={`올라온 시각 ${new Date(ts).toLocaleString('ko-KR')}`}>
      <ClockIcon /> {fmtTime(ts)} · {ago(ts)}
    </time>
  );
}

/** 카드 보기: 사진 위 · 글 아래. 누르면 원문(새 탭). 오른쪽 위 눈 단추 = 숨기기 / 다시 보이기 */
function ItemCard({ item, isNew, onToggleHidden }: ItemProps) {
  const site = SITE_BY_ID[item.site];
  const statusText = statusTextOf(item);
  return (
    <li className={'mk-card' + (item.status === 'sold' ? ' sold' : '') + (isNew ? ' new' : '')} style={{ '--site': site.color } as CSSProperties}>
      <OriginLink site={site} item={item} className="mk-card-link">
        <div className="mk-thumb">
          {item.thumb ? <img src={item.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <KindIcon kind={item.kind} />}
          <span className="mk-thumb-site"><SiteLogo site={site} size={24} /></span>
          {isNew && <span className="mk-new">NEW</span>}
          {statusText && <span className={'mk-status ' + item.status}>{statusText}</span>}
        </div>
        <div className="mk-body">
          <PostedTime ts={item.postedAt} />
          <div className="mk-title">{item.title}</div>
          <div className="mk-price">{priceText(item)}</div>
          <div className="mk-meta">{item.region}</div>
          <div className="mk-foot">
            <span className="mk-from">{site.name}</span>
            <span className="mk-likes" aria-label={`관심 ${item.likes}`}><HeartIcon />{item.likes}</span>
          </div>
        </div>
      </OriginLink>
      <HideButton item={item} onClick={onToggleHidden} />
    </li>
  );
}

/** 목록 보기: 한 줄에 로고 · 시각 · 제목 · 가격 · 지역. 많이 훑어볼 때 */
function ItemRow({ item, isNew, onToggleHidden }: ItemProps) {
  const site = SITE_BY_ID[item.site];
  const statusText = statusTextOf(item);
  return (
    <li className={'mk-row' + (item.status === 'sold' ? ' sold' : '') + (isNew ? ' new' : '')} style={{ '--site': site.color } as CSSProperties}>
      <OriginLink site={site} item={item} className="mk-row-link">
        <span className="mk-row-site"><SiteLogo site={site} size={22} labelled /></span>
        <span className="mk-row-main">
          <span className="mk-row-title">
            {isNew && <span className="mk-new inline">NEW</span>}
            {statusText && <span className={'mk-status inline ' + item.status}>{statusText}</span>}
            {item.title}
          </span>
          <span className="mk-row-sub"><PostedTime ts={item.postedAt} /><span className="mk-meta">{item.region}</span></span>
        </span>
        <span className="mk-price">{priceText(item)}</span>
        <ExternalIcon />
      </OriginLink>
      <HideButton item={item} onClick={onToggleHidden} />
    </li>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mk-empty" role="alert">
      <b>불러오지 못했습니다.</b>
      <span>{message}</span>
      <button type="button" className="btn small" onClick={onRetry}>다시 시도</button>
    </div>
  );
}

/* ============================== 시간 표시 ============================== */
const pad = (n: number) => String(n).padStart(2, '0');
/** "09:12" */
function fmtClock(ts: number) { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
/** "12/4 09:12" (올해가 아니면 "2025/12/4 09:12") */
function fmtTime(ts: number) {
  const d = new Date(ts);
  const y = d.getFullYear() === new Date().getFullYear() ? '' : `${d.getFullYear()}/`;
  return `${y}${d.getMonth() + 1}/${d.getDate()} ${fmtClock(ts)}`;
}
/** "방금 전 / 4분 전 / 3시간 전 / 2일 전" */
function ago(ts: number) {
  const min = Math.floor((Date.now() - ts) / 60_000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  return `${Math.floor(min / 60 / 24)}일 전`;
}

/* ============================== 아이콘 ============================== */
const svgProps = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
function PlusIcon() { return <svg {...svgProps} width={14} height={14}><path d="M12 5v14M5 12h14" /></svg>; }
function XIcon() { return <svg {...svgProps} width={13} height={13}><path d="M18 6 6 18M6 6l12 12" /></svg>; }
function RefreshIcon() { return <svg {...svgProps} width={14} height={14}><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5" /></svg>; }
function ClockIcon() { return <svg {...svgProps} width={13} height={13}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>; }
function HeartIcon() { return <svg {...svgProps} width={13} height={13}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>; }
function GridIcon() { return <svg {...svgProps} width={14} height={14}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>; }
function ListIcon() { return <svg {...svgProps} width={14} height={14}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>; }
function ExternalIcon() { return <svg {...svgProps} width={14} height={14} className="mk-ext"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>; }
function EyeIcon() { return <svg {...svgProps}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>; }
function EyeOffIcon() { return <svg {...svgProps}><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" /></svg>; }

/** 썸네일이 없을 때 그리는 물건 종류 아이콘 */
const KIND_PATHS: Record<ItemKind, string> = {
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  laptop: 'M5 5h14a1 1 0 0 1 1 1v9H4V6a1 1 0 0 1 1-1zM2 19h20',
  tablet: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  game: 'M6 9h12a4 4 0 0 1 0 8h-1l-2-2H9l-2 2H6a4 4 0 0 1 0-8zM8 11v4M6 13h4M15 12h.01M17 14h.01',
  bike: 'M5.5 17.5m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M18.5 17.5m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M5.5 17.5 9 10h6l3.5 7.5M9 10l3 7.5M14 6h2l-1 4',
  camera: 'M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  etc: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
};
function KindIcon({ kind }: { kind: ItemKind }) {
  return <svg {...svgProps} width={44} height={44} strokeWidth={1.5} className="mk-kind"><path d={KIND_PATHS[kind]} /></svg>;
}
