/* ---------- 쪽 설정 (문서마다: 여백, 줄 간격) ---------- */
export const MARGINS = { normal: 20, narrow: 12.7, tight: 8 }; // A4 여백(mm): 보통 / 좁게 / 아주 좁게
export const LINE_HEIGHTS = [1, 1.15, 1.3, 1.5, 1.7, 2];          // 줄 간격 선택지 (1.7이 기본)
export const MARGIN_LABELS = { normal: '보통', narrow: '좁게', tight: '아주 좁게' };
export function lhText(v) { return (v % 1 ? String(v) : v.toFixed(1)); } // 1 → "1.0", 1.15 → "1.15"
export const DEFAULT_LH = 1.7;
export function marginMm(p) { return MARGINS[p && p.margin] || MARGINS.normal; }
export function lineHeightOf(p) { return (p && Number(p.lineHeight)) || DEFAULT_LH; }
// CSS 변수로 넘긴다: --m(여백), --lh(줄 간격). 화면 A4, 편집 용지, 높이 측정, 출력이 같은 값을 쓴다
export function pageVars(p) { return `--m:${marginMm(p)}mm;--lh:${lineHeightOf(p)}`; }
