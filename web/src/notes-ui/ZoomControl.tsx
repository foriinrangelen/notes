/* ============================================================================
 *  화면 크기 버튼 [− 100% +] (예전 page/zoom.js의 버튼 부분을 React로 옮김)
 * ============================================================================
 *  보기 · 편집 화면 오른쪽 아래. − / + 는 한 단계씩, 가운데 숫자를 누르면 화면에 맞춤.
 *  배율 계산(fit) · 단계 · 이 기기에 기억 · Ctrl+휠은 기존 코드(page/zoom.js, page/paginate.js)가 맡는다.
 *  fit()이 알림판 zoom 자리에 { shown, now, manual, max }를 적으면 이 버튼이 다시 그려진다.
 *  자리: view/screens.js가 .workspace 안에 둔 #zoomSlot (display: contents) → NotesSlots가 portal로 그린다.
 *  편집 중 커서가 사라지지 않게 버튼의 mousedown 기본 동작을 막는다.
 * ========================================================================== */
import { ZOOM_MIN, setZoom, zoomStep, type ZoomSlot } from './legacy';

export default function ZoomControl({ slot }: { slot: ZoomSlot }) {
  if (!slot.shown) return null;
  const pct = Math.round(slot.now * 100);
  const fitLabel = slot.manual ? '눌러서 화면에 맞추기' : '화면에 맞춤 (지금)';
  return (
    <div className={'zoom-ctl' + (slot.manual ? ' manual' : '')} role="group" aria-label="화면 크기" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" className="zoom-btn" title="작게 (Ctrl+휠)" aria-label="작게"
        disabled={slot.now <= ZOOM_MIN + 0.004} onClick={() => zoomStep(-1)}>
        <Icon d="M5 12h14" />
      </button>
      <button type="button" className="zoom-val" title={fitLabel} aria-label={`${pct}%, ${slot.manual ? '눌러서 화면에 맞추기' : '화면에 맞춤'}`}
        onClick={() => setZoom(null)}>{pct}%</button>
      <button type="button" className="zoom-btn" title="크게 (Ctrl+휠)" aria-label="크게"
        disabled={slot.now >= slot.max - 0.004} onClick={() => zoomStep(1)}>
        <Icon d="M12 5v14M5 12h14" />
      </button>
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
