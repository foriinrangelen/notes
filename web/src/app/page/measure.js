/* ============================================================================
 *  A4 크기 재기
 * ============================================================================
 *  metrics()  index.html의 숨긴 측정용 요소(#measureH, #measureW)로 A4 본문 높이(S.PAGE_H)와 용지 폭(S.SHEET_W)을 px로 잰다.
 *  outerH(el) 요소 높이 + 위아래 바깥 여백
 *  쪽 나눔(page/paginate.js)은 이 값으로 계산한다.
 * ========================================================================== */
import { S } from '../core/store.js';
import { $ } from '../core/base.js';

/* ---------- A4 pagination ---------- */
export function metrics() {
  S.PAGE_H = $('#measureH').getBoundingClientRect().height;
  S.SHEET_W = $('#measureW').getBoundingClientRect().width;
}
// 요소 높이 + 위아래 margin (px)
export function outerH(el) {
  const cs = getComputedStyle(el);
  return el.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
}
