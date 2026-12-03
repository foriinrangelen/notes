/* ---------- 페이지 이동 (위쪽 navbar) ----------
   주소만 바꾸고(history.pushState) 화면을 바꿔 끼운다. 새로 고침이 없어서 notes 편집 중인 내용도 그대로 남는다.
   서버(src/index.ts)도 같은 주소에 같은 index.html을 내보낸다 → 주소를 직접 열거나 새로 고침해도 그 페이지가 나온다.
   React로 옮기면 React Router가 이 일을 맡는다. */
import { hideImgSel, pop } from './app/editor/image-resize.js';
import { closeCtx } from './app/list/menus.js';
import { closeAcctMenu } from './app/account/account.js';

// 주소 → 페이지 이름. 새 페이지는 여기, index.html(navbar 링크 · 페이지 칸), src/index.ts(PAGES)에 함께 추가한다
const PAGES = { '/': 'notes', '/market': 'market' };
const pageOf = (path) => PAGES[path.replace(/\/+$/, '') || '/'] || 'notes';

const views = {
  notes: document.querySelector('.app'),
  market: document.getElementById('marketPage'),
};

function show(page) {
  const prev = document.body.dataset.page;
  if (prev === page) return;
  if (prev === 'notes') { // notes 화면 위에 떠 있던 것(이미지 선택 상자, 색 고르기, 메뉴)은 닫는다
    hideImgSel(); pop.hidden = true; closeCtx(); closeAcctMenu();
  }
  document.body.dataset.page = page;
  for (const [name, el] of Object.entries(views)) el.hidden = name !== page;
  document.querySelectorAll('.topnav [data-page]').forEach((a) => {
    if (a.dataset.page === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // 숨겨져 있는 동안 창 크기가 바뀌었을 수 있으니 A4 크기 · 캐러셀 위치를 다시 맞춘다
  if (page === 'notes' && prev) dispatchEvent(new Event('resize'));
}

export function go(path) {
  if (location.pathname !== path) history.pushState(null, '', path);
  show(pageOf(path));
}

document.querySelector('.topnav').addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // 새 탭으로 열기는 브라우저에 맡긴다
  e.preventDefault();
  go(a.getAttribute('href'));
});
addEventListener('popstate', () => show(pageOf(location.pathname)));

// 공유 링크 화면(/s/...)은 navbar 없이 따로 그린다 (share-view.js)
if (!/^\/s\//.test(location.pathname)) show(pageOf(location.pathname));
