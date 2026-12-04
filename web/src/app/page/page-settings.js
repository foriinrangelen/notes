/* ============================================================================
 *  쪽 설정 상수 (여백 · 줄 간격)
 * ============================================================================
 *  MARGINS (mm)        normal 20 / narrow 12.7 / tight 8
 *  LINE_HEIGHTS        목록에서 고를 수 있는 줄 간격, 기본 DEFAULT_LH = 1.3 (직접 입력은 LH_MIN~LH_MAX)
 *  pageVars(note)      CSS 변수 "--m:..mm;--lh:.." → 화면 A4 · 편집 용지 · 쪽 나눔 계산 · 출력이 같은 값을 쓴다
 *  이 파일은 다른 파일을 import하지 않는다 (불러오는 순간 쓰는 곳이 있어서).
 * ========================================================================== */
/* ---------- 쪽 설정 (문서마다: 여백, 줄 간격) ---------- */
export const MARGINS = { normal: 20, narrow: 12.7, tight: 8 }; // A4 여백(mm): 보통 / 좁게 / 아주 좁게
export const LINE_HEIGHTS = [1, 1.15, 1.3, 1.5, 1.7, 2];          // 줄 간격 선택지 (1.3이 기본)
export const MARGIN_LABELS = { normal: '보통', narrow: '좁게', tight: '아주 좁게' };
export const MARGIN_ORDER = ['tight', 'narrow', 'normal']; // 여백 − / + 버튼 순서 (좁은 → 넓은)
// 줄 간격 표시 글자
export function lhText(v) { return (v % 1 ? String(v) : v.toFixed(1)); } // 1 → "1.0", 1.15 → "1.15"
export const DEFAULT_LH = 1.3; // 새 note 기본 줄 간격 (2026-12-04 사용자 요청으로 1.7 → 1.3. 이미 있는 note는 저장된 값 그대로)
export const LH_MIN = 1, LH_MAX = 3; // 줄 간격 직접 입력 범위 (data/storage.js · 서버 clampLineHeight와 같게)
// note의 여백(mm)
export function marginMm(p) { return MARGINS[p && p.margin] || MARGINS.normal; }
// note의 줄 간격 (없으면 기본값)
export function lineHeightOf(p) { return (p && Number(p.lineHeight)) || DEFAULT_LH; }
// CSS 변수로 넘긴다: --m(여백), --lh(줄 간격). 화면 A4, 편집 용지, 높이 측정, 출력이 같은 값을 쓴다
export function pageVars(p) { return `--m:${marginMm(p)}mm;--lh:${lineHeightOf(p)}`; }
