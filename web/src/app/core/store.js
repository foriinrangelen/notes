/* 여러 파일이 함께 읽고 바꾸는 값.
   ES 모듈은 다른 파일의 let 변수에 값을 넣을 수 없어서, 이런 값은 이 객체의 속성으로 둔다 (S.notes = …).
   이 파일은 다른 파일을 import하지 않는다 (가장 먼저 준비되어야 해서). */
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
};
