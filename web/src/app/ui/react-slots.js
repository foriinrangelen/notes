/* ============================================================================
 *  기존 notes 코드 → React 화면 자리 알림판 (React로 옮긴 창 · 화면을 띄우는 곳)
 * ============================================================================
 *  기존 코드는 React를 직접 부르지 않고, 여기에 "무엇을 어디에 그려 달라"고 적기만 한다.
 *  React(src/notes-ui/NotesSlots.tsx)가 이 값을 구독하고 있다가 바뀌면 그린다.
 *
 *    modal 자리  { kind, props }        → 화면 가운데 창 (ui/modal.js의 openReactModal이 넣는다)
 *                kind: history · share · cloud · avatar · page
 *    main 자리   { kind: 'trash', el, rev } → 오른쪽 화면(#main) 안의 el에 그린다 (notes/trash.js가 넣는다)
 *                rev: 같은 화면을 다시 그려 달라는 표시 (기존 render()가 불릴 때마다 1씩 오른다)
 *    zoom 자리   { el, shown, now, manual, max } → 보기 · 편집 화면 오른쪽 아래 [− 100% +] (page/zoom.js가 넣는다)
 *    menu 자리   { kind: 'more', right, top } → 버튼 아래 작은 메뉴 (list/menus.js moreMenu가 넣는다)
 *                { kind: 'acct', left, bottom } → 계정 버튼 위 계정 메뉴 (account/account.js openAcctMenu가 넣는다)
 *    auth 자리   { mode, message, ok, rev }  → 로그인 화면 (account/login.js showAuth가 넣는다, null = 앱 화면)
 *                mode: login · signup · forgot · reset, message: 빨간 오류 글, ok: 초록 안내 글, rev: 부를 때마다 새로 (입력 칸 처음부터)
 *
 *  이 파일은 다른 파일을 import하지 않는다 (서로 import하는 고리가 생기지 않게. CLAUDE.md 9장).
 * ========================================================================== */
let modal = null;
let main = null;
let zoom = null;
let menu = null;
let auth = null;
let snap = { modal, main, zoom, menu, auth };
const subs = new Set();

// 바뀌었다고 구독자(React)에게 알린다. snap은 바뀔 때만 새 객체 (React useSyncExternalStore 규칙)
function emit() { snap = { modal, main, zoom, menu, auth }; subs.forEach((fn) => fn()); }

/** React가 쓰는 구독 · 읽기 */
export function subscribeSlots(fn) { subs.add(fn); return () => { subs.delete(fn); }; }
export function getSlots() { return snap; }

// 가운데 창 자리 (null = 닫힘)
export function getModalSlot() { return modal; }
export function setModalSlot(m) { modal = m; emit(); }

// 오른쪽 화면 자리 (null = React가 그리는 화면 없음)
export function getMainSlot() { return main; }
export function setMainSlot(m) { main = m; emit(); }

// 화면 크기 버튼 자리 (null = 버튼 없음). 값이 같으면 알리지 않는다 (fit()이 자주 부른다)
export function getZoomSlot() { return zoom; }
export function setZoomSlot(z) {
  const same = z && zoom && Object.keys(z).every((k) => z[k] === zoom[k]);
  if (same || (!z && !zoom)) return;
  zoom = z; emit();
}

// 작은 메뉴 자리 (null = 닫힘)
export function getMenuSlot() { return menu; }
export function setMenuSlot(m) { if (m || menu) { menu = m; emit(); } }

// 로그인 화면 자리 (null = 로그인 화면 없음)
export function getAuthSlot() { return auth; }
export function setAuthSlot(a) { if (a || auth) { auth = a; emit(); } }
