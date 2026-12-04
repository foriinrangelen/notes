/* ============================================================================
 *  표 막대(#tblBar) 위치 잡기
 * ============================================================================
 *  placeTblBar()  커서가 표 안에 있으면 그 표 위에 막대를 띄운다.
 *                 캐러셀 편집에서 표가 여러 장에 걸치면 커서가 있는 조각 위에 띄운다.
 * ========================================================================== */
import { $, state } from '../core/base.js';
import { selClosest } from './edit-layout.js';
import { hdrState } from './table.js';

/* 표 편집 막대: 커서가 표 안에 있으면 그 표 바로 위에 뜬다.
   표 위쪽이 화면 밖으로 올라가면 서식 막대 바로 아래에 붙어 있다가, 표가 다 지나가면 사라진다 */
export function placeTblBar() {
  const bar = $('#tblBar'), fb = $('#fmtbar');
  if (!bar || !fb) return;
  const table = state.editing && selClosest('table');
  if (!table || !table.isConnected) { bar.hidden = true; return; }
  bar.hidden = false;
  const hs = hdrState(table);
  bar.querySelector('[data-fmt="hdrRow"]').classList.toggle('on', hs.hr);
  bar.querySelector('[data-fmt="hdrCol"]').classList.toggle('on', hs.hc);
  // 좌우 보기에서 장을 넘어 나뉜 표는 커서가 있는 쪽 조각 위에 띄운다
  const cell = selClosest('td, th'), cr = cell && cell.getBoundingClientRect();
  const r = (cr && [...table.getClientRects()].find((f) => cr.left >= f.left - 1 && cr.right <= f.right + 1 && cr.top >= f.top - 1 && cr.bottom <= f.bottom + 1)) || table.getBoundingClientRect();
  const top0 = fb.getBoundingClientRect().bottom + 6;
  const h = bar.offsetHeight, w = bar.offsetWidth;
  const top = Math.max(top0, r.top - h - 6);
  bar.style.visibility = r.bottom < top0 + h || r.top > innerHeight ? 'hidden' : '';
  bar.style.top = top + 'px';
  bar.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
}
document.addEventListener('scroll', () => { if ($('#tblBar') && !$('#tblBar').hidden) requestAnimationFrame(placeTblBar); }, true);
window.addEventListener('resize', () => requestAnimationFrame(placeTblBar));
