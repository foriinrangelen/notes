/* ============================================================================
 *  공통 기본값: 저장 키 · 화면 상태(state) · 자주 쓰는 도구
 * ============================================================================
 *  - 저장 키(KEY, THEME_KEY, SIDE_KEY …), 휴지통 보관 기간(TRASH_DAYS)
 *  - $(선택자): document.querySelector 줄임
 *  - mobile(): 화면 폭이 760px 이하인지 (휴대폰 · 좁은 창)
 *  - state: 지금 화면 상태 (보고 있는 note, 편집 중인지, 검색어, 휴지통 선택 …)
 *  - TEXT_COLORS · HIGHLIGHTS · FONT_SIZES · toPt(): 글자색 · 형광펜 · 글자 크기 목록
 *  - main: 오른쪽 큰 화면 요소 (#main)
 *
 *  이 파일은 다른 파일을 import하지 않는다. 다른 파일이 불러오는 순간 바로 써도 안전하다.
 *  state는 객체라 다른 파일에서 속성을 바꿀 수 있다 (state.editing = true).
 *  파일끼리 "변수 자체"를 바꿔 넣어야 하는 값은 core/store.js의 S에 둔다.
 * ========================================================================== */
export const KEY = 'knotes.v1';
export const THEME_KEY = 'knotes.theme';
// document.querySelector 줄임
export function $(s) { return document.querySelector(s); }
// 휴대폰 · 좁은 창(760px 이하)인지
export function mobile() { return matchMedia('(max-width: 760px)').matches; }

// notes: core/store.js의 S.notes 로 옮김
// trash: core/store.js의 S.trash 로 옮김  // 휴지통에 넣은 notes (deletedAt 있음). 30일 뒤 완전히 지운다
// groups: core/store.js의 S.groups 로 옮김 // [{ id, name, collapsed }]
// 서버가 켜 둔 기능 (/api/config): passwordReset=비밀번호 찾기 메일, images=이미지 저장소(KV), files=파일 보관함(KV)
// config: core/store.js의 S.config 로 옮김
export const TRASH_DAYS = 30;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const GROUPS_KEY = 'knotes.groups';
export const SIDE_KEY = 'knotes.sideWidth';
// toastTimer, previewTimer, printTitle, savedTitle, savedRange: core/store.js의 S.… 로 옮김
// PAGE_H, SHEET_W: core/store.js의 S.… 로 옮김
export const ORDER_KEY = 'knotes.ordered';
// edit: 편집 중인 내용
// view: 'empty'(선택 없음) | 'note'(문서) | 'help'(사용법)
// trashSel: 휴지통 화면에서 내용을 보고 있는 note id
export const state = { view: 'empty', q: '', selectedId: null, editing: false, isNew: false, edit: null, trashSel: null };

export const TEXT_COLORS = ['#1d1f23', '#6a7079', '#d0342c', '#e5700d', '#1f8a3b', '#0051c3', '#7b3fc4'];
export const HIGHLIGHTS = ['transparent', '#fff3a0', '#d9f5d0', '#d6ebff', '#ffdbe7'];
export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48];
export const PT_MIN = 1, PT_MAX = 200; // 글자 크기 직접 입력 범위 (pt, editor/size-input.js)
// pendingPt: core/store.js의 S.pendingPt 로 옮김 // 마지막으로 고른 글자 크기 (커서만 있을 때 이어서 입력하는 글자에 적용)

// '16px', '12pt' → pt 숫자 (0.5 단위, 6~72pt). 그 밖의 값은 버린다
export function toPt(v) {
  const m = String(v).match(/^([\d.]+)(pt|px)$/);
  if (!m) return null;
  const pt = Math.round((m[2] === 'px' ? +m[1] * 0.75 : +m[1]) * 2) / 2;
  return pt >= 6 && pt <= 72 ? pt : null;
}

export const main = $('#main');
