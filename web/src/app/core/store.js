/* ============================================================================
 *  여러 파일이 함께 읽고 바꾸는 값 (S)
 * ============================================================================
 *  ES 모듈은 다른 파일의 let 변수에 값을 넣을 수 없다 (import한 변수는 읽기 전용).
 *  그래서 여러 파일이 바꾸는 값은 이 객체의 속성으로 둔다:  S.notes = [...]
 *    S.notes / S.trash / S.groups   목록의 notes · 휴지통 · 그룹
 *    S.currentUser / S.config       로그인한 사용자 · 서버 기능 설정(/api/config)
 *    S.carIdx / S.carNote           캐러셀에서 가운데 장 번호 · 그 장을 보던 note
 *    S.PAGE_H / S.SHEET_W           A4 본문 높이 · 용지 폭(px, page/measure.js가 잰다)
 *    S.zoom / S.zoomNow             화면 확대/축소: 고른 배율(null = 화면에 맞춤) · 지금 보이는 배율 (page/zoom.js)
 *    나머지는 타이머 · 선택 영역 기억 등 (아래 속성마다 원래 있던 파일을 적어 둠)
 *
 *  이 파일은 다른 파일을 import하지 않는다 (가장 먼저 준비되어야 해서).
 * ========================================================================== */
export const S = {
  notes: [], // core/base.js
  trash: [], // core/base.js
  groups: [], // core/base.js
  config: { passwordReset: false, images: false, files: false }, // core/base.js
  toastTimer: undefined, // core/base.js
  previewTimer: undefined, // core/base.js
  printTitle: null, // core/base.js
  savedTitle: document.title, // core/base.js
  savedRange: null, // core/base.js
  PAGE_H: 0, // core/base.js
  SHEET_W: 0, // core/base.js
  pendingPt: null, // core/base.js
  currentUser: null, // account/account.js
  carIdx: 0, // view/carousel.js
  carNote: null, // view/carousel.js
  followTimer: null, // view/carousel.js
  downReturn: null, // notes/actions.js
  shareNote: null, // notes/print.js
  resetToken: null, // account/login.js
  // page/zoom.js: 고른 배율 (null = 화면에 맞춤, 0.5~2). 이 기기에 기억한 값으로 시작
  zoom: (() => { try { const v = parseFloat(localStorage.getItem('knotes.zoom')); return v >= 0.5 && v <= 2 ? v : null; } catch (e) { return null; } })(),
  zoomNow: 1, // page/paginate.js fit()이 정하는 지금 배율
};
