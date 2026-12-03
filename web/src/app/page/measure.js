import { S } from '../core/store.js';
import { $ } from '../core/base.js';

/* ---------- A4 pagination ---------- */
export function metrics() {
  S.PAGE_H = $('#measureH').getBoundingClientRect().height;
  S.SHEET_W = $('#measureW').getBoundingClientRect().width;
}
export function outerH(el) {
  const cs = getComputedStyle(el);
  return el.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
}
