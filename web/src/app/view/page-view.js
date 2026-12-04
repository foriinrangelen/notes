/* ============================================================================
 *  쪽 보기 방식: side(캐러셀, 기본) | down(아래로 · 한 장으로)
 * ============================================================================
 *  보기 화면과 편집 화면이 같은 값을 쓴다 (localStorage knotes.pageView).
 *    보기 [캐러셀 | 아래로]  ↔  편집 [캐러셀 | 한 장으로]
 *  viewBtn(kind)     막대의 두 칸 버튼 HTML
 *  setPageView(k,v)  바꾸고 다시 그린다
 *  sideEdit()        캐러셀 편집인지 (휴대폰은 항상 한 장으로)
 *  pageView는 let으로 export된 값이라 다른 파일에서는 읽기만 한다 (바꾸는 건 이 파일의 setPageView).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, mobile, state } from '../core/base.js';
import { ICON } from '../ui/icons.js';
import { fit } from '../page/paginate.js';
import { carGo, carMark, followCaret } from './carousel.js';
import { renderMain } from './screens.js';
import { editorOpen } from '../editor/editor.js';
import { restoreRange, updatePreview } from '../editor/edit-layout.js';
import { placeTblBar } from '../editor/table-bar.js';
import { toast } from '../share/share-view.js';
import { hideImgSel } from '../editor/image-resize.js';

/* ---------- 쪽 보기 방식 (보기 · 편집이 같은 방식을 따른다, 이 기기에 기억) ----------
   side = 보기 캐러셀(기본, ← →로 넘김) · 편집 캐러셀 / down = 보기 아래로(장을 아래로 이어서) · 편집 한 장으로
   (긴 용지 한 장에 이어 쓰고 다음 장 시작 위치에 점선, 예전 방식). 보기 화면에서 고르든 편집 화면에서 고르든 둘 다 바뀐다.
   휴대폰 편집 화면은 A4 폭이 안 나와서 항상 한 장으로 */
const VIEW_KEY = 'knotes.pageView', EDIT_VIEW_KEY = 'knotes.editView'; // EDIT_VIEW_KEY: 예전에 따로 고르던 값, 이제 지운다
export let pageView = 'side', editView = 'side';
try { if (localStorage.getItem(VIEW_KEY) === 'down') pageView = editView = 'down'; localStorage.removeItem(EDIT_VIEW_KEY); } catch (e) {}
// 캐러셀 편집인지 (휴대폰은 항상 한 장으로)
export function sideEdit() { return editView === 'side' && !mobile(); }
// 위쪽 막대의 두 칸 버튼, 지금 방식이 칠해져 있다. 보기 화면: [캐러셀 | 아래로], 편집 화면: [캐러셀 | 한 장으로]
export function viewBtn(kind) {
  const cur = kind === 'edit' ? editView : pageView;
  const down = kind === 'edit'
    ? { icon: ICON.viewOne, label: '한 장으로', title: '한 장으로 편집: 긴 용지 한 장에 이어 쓰고, 다음 장이 시작되는 곳을 점선으로 표시 (예전 방식)' }
    : { icon: ICON.viewDown, label: '아래로', title: '장을 아래로 이어서 보기' };
  return `<div class="view-seg" role="radiogroup" aria-label="${kind === 'edit' ? '편집 방식' : '쪽 보기'}" data-kind="${kind}">
      <button type="button" class="btn" role="radio" data-act="pageView" data-v="side" aria-checked="${cur === 'side'}" title="${kind === 'edit' ? '캐러셀로 편집: 장을 옆으로 넘기며 쓰기' : '캐러셀로 보기 (← → 로 다음 장)'}">${ICON.viewSide}<span class="btn-label">캐러셀</span></button>
      <button type="button" class="btn" role="radio" data-act="pageView" data-v="down" aria-checked="${cur === 'down'}" title="${down.title}">${down.icon}<span class="btn-label">${down.label}</span></button>
    </div>`;
}
// 쪽 보기 방식 바꾸기 (보기 · 편집 함께) → 저장 · 다시 그리기
export function setPageView(kind, v) {
  if (v !== 'side' && v !== 'down') return;
  if (v === (kind === 'edit' ? editView : pageView)) return;
  pageView = editView = v; // 보기 · 편집 함께 (아래로 보기에서 편집하면 한 장으로, 캐러셀 보기에서 편집하면 캐러셀)
  try { localStorage.setItem(VIEW_KEY, v); } catch (e) {}
  document.querySelectorAll('.view-seg').forEach((x) => { x.outerHTML = viewBtn(x.dataset.kind); });
  if (kind === 'edit' && state.editing && editorOpen()) { // 편집 중: 본문은 그대로 두고 모양만 바꾼다 (편집 기록 · 커서 유지)
    hideImgSel();
    const wrap = $('#editWrap');
    wrap.classList.toggle('side', sideEdit());
    if (!sideEdit()) { wrap.style.zoom = ''; wrap.style.width = ''; wrap.style.removeProperty('--side-pad'); wrap.style.removeProperty('--side-gap'); $('#edSheets').innerHTML = ''; $('#edMasks').innerHTML = ''; }
    fit();
    updatePreview();
    restoreRange();
    if (sideEdit()) { carGo(S.carIdx, false); followCaret(); }
    else { carMark(); const n = getSelection().anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement); if (el) el.scrollIntoView({ block: 'nearest' }); }
    placeTblBar();
    toast(sideEdit() ? '캐러셀로 편집: 글이 한 장을 넘으면 오른쪽 장으로 이어집니다' : mobile() && v === 'side' ? '휴대폰 화면에서는 한 장으로 편집합니다' : '한 장으로 편집: 다음 장이 시작되는 곳을 점선으로 보여 줍니다');
  } else if (kind !== 'edit' && !state.editing && state.view === 'note') {
    renderMain();
    toast(pageView === 'side' ? '캐러셀로 보기: ← → 로 장을 넘깁니다' : '아래로 보기: 장을 아래로 이어서 보고, 편집은 한 장으로 합니다');
  }
}
