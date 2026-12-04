/* ============================================================================
 *  화면 확대/축소 (용지를 크게 · 작게 보기) — 오른쪽 아래 [− 100% +]
 * ============================================================================
 *  보이는 크기만 바꾼다. 용지는 그대로 A4라 쪽 나눔 · 출력 · PDF는 바뀌지 않는다.
 *  S.zoom    고른 배율. null = 화면에 맞춤(기본, 예전과 같음), 숫자 = A4 실제 크기의 배율 (1 = 100%)
 *            이 기기에 기억한다 (localStorage knotes.zoom, core/store.js가 처음 읽음)
 *  S.zoomNow 지금 실제로 보이는 배율. page/paginate.js fit()이 정하고 syncZoomCtl()로 버튼에 보인다
 *            (캐러셀은 용지가 화면 폭보다 커질 수 없어서 고른 값보다 작을 수 있다)
 *
 *  버튼 [− 100% +]은 React로 옮겼다: src/notes-ui/ZoomControl.tsx (배율 계산 · 휠 처리는 여기 그대로)
 *  zoomCtl()      버튼이 들어갈 빈 자리 HTML (보기 · 편집 화면의 .workspace 안, view/screens.js)
 *  syncZoomCtl()  fit()이 부른다: 지금 배율 · 쓸 수 있는지를 알림판(ui/react-slots.js zoom 자리)에 적는다
 *  setZoom(z)     배율 바꾸기 (null = 맞춤). 아래로 보기에서는 보던 위치를 유지한다
 *  zoomStep(±1)   다음 단계로 (50 · 67 · 75 · 80 · 90 · 100 · 110 · 125 · 150 · 175 · 200%)
 *  Ctrl+마우스 휠 · 트랙패드 오므리기/벌리기도 이 파일이 받는다.
 *  휴대폰 편집 화면은 용지 폭이 화면에 맞춰 글이 다시 흐르므로 버튼을 숨긴다 (fit()이 zoom 1로 둠).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $ } from '../core/base.js';
import { fit } from './paginate.js';
import { getZoomSlot, setZoomSlot } from '../ui/react-slots.js';

export const ZOOM_MIN = 0.5, ZOOM_MAX = 2;
const STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const KEY = 'knotes.zoom';

// 버튼이 들어갈 빈 자리 (display: contents라 버튼은 .workspace 기준으로 오른쪽 아래에 놓인다)
export function zoomCtl() { return '<div class="react-slot" id="zoomSlot"></div>'; }

// fit()이 부른다: shown = 이 화면에서 확대/축소를 쓸 수 있는지, max = 지금 화면에서 가능한 최대 배율 (캐러셀은 화면 폭까지)
export function syncZoomCtl(shown, max) {
  const el = $('#zoomSlot');
  setZoomSlot(el ? { el, shown, now: S.zoomNow, manual: S.zoom != null, max: Math.min(ZOOM_MAX, max) } : null);
}

// 배율 바꾸기 (null = 화면에 맞춤). 아래로 보기 · 한 장으로 편집에서는 화면 가운데 보던 곳이 그대로 가운데 오게 스크롤을 맞춘다
export function setZoom(z) {
  S.zoom = z == null ? null : Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));
  try { if (S.zoom == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(S.zoom)); } catch (e) {}
  const desk = $('#main .desk');
  const keep = desk && !desk.querySelector('.sheets.side') && desk.scrollHeight > 0
    ? { y: (desk.scrollTop + desk.clientHeight / 2) / desk.scrollHeight, x: (desk.scrollLeft + desk.clientWidth / 2) / desk.scrollWidth } : null;
  fit();
  if (keep) {
    desk.scrollTop = keep.y * desk.scrollHeight - desk.clientHeight / 2;
    desk.scrollLeft = keep.x * desk.scrollWidth - desk.clientWidth / 2;
  }
}

// 한 단계 크게(+1) · 작게(-1). 지금 보이는 배율에서 다음 단계로
export function zoomStep(dir) {
  const cur = S.zoomNow;
  const next = dir > 0 ? STEPS.find((s) => s > cur + 0.005) : [...STEPS].reverse().find((s) => s < cur - 0.005);
  setZoom(next ?? (dir > 0 ? ZOOM_MAX : ZOOM_MIN));
}

const main = $('#main');
// Ctrl+휠 · 트랙패드 오므리기/벌리기(브라우저가 ctrlKey 휠로 보낸다): 용지 위에서만, 브라우저 전체 확대 대신
let wheelZ = null, wheelRaf = 0; // 쌓인 배율 · 다시 그리기 예약
main.addEventListener('wheel', (e) => {
  if (!e.ctrlKey || !e.target.closest('.desk') || !getZoomSlot()?.shown) return;
  e.preventDefault();
  wheelZ = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, (wheelZ ?? S.zoomNow) * Math.exp(-e.deltaY * 0.002)));
  if (wheelRaf) return;
  wheelRaf = requestAnimationFrame(() => { const z = wheelZ; wheelZ = null; wheelRaf = 0; setZoom(z); }); // 한 화면에 한 번만 다시 그린다
}, { passive: false });
