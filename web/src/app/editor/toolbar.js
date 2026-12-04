/* ============================================================================
 *  서식 도구 막대 HTML (FMTBAR)
 * ============================================================================
 *  편집 화면 위쪽 두 번째 줄: 되돌리기 | 여백 · 줄 간격 | 글자 크기 | B I U S 색 형광펜 서식지우기 |
 *  정렬 | 링크 이미지 표 구분선 쪽나눔 | 머리글 · 바닥글.
 *  버튼은 data-fmt="명령" 을 달고, 누르면 core/events.js → editor/table.js onFmt()가 실행한다.
 *  data-state가 있는 버튼은 커서 위치의 서식에 따라 눌린 모양이 된다 (quick-input.js updateToolbarState).
 *
 *  주의: 사용자가 디자인을 예전 모양으로 되돌리라고 한 적이 있다. 모양을 바꾸기 전에 먼저 물어볼 것.
 * ========================================================================== */
import { FONT_SIZES } from '../core/base.js';
import { ICON } from '../ui/icons.js';
import { DEFAULT_LH, LINE_HEIGHTS, MARGINS, MARGIN_LABELS, lhText } from '../page/page-settings.js';

// 쪽 설정: 여백 · 줄 간격은 막대 왼쪽(되돌리기 옆)에서 바로 고르고,
// 머리글 · 바닥글 · 쪽 번호는 막대 오른쪽 끝 버튼으로 창을 연다
const MARGIN_CONTROL = `
        <label class="tb-lbl" title="A4 여백. 좁힐수록 한 장에 쓰는 공간이 넓어집니다">여백
          <select class="tb-select" id="marginSel" aria-label="A4 여백">
            ${Object.keys(MARGINS).map((k) => `<option value="${k}" title="${MARGINS[k]}mm">${MARGIN_LABELS[k]}</option>`).join('')}
          </select>
        </label>
        <label class="tb-lbl" title="본문 줄 간격 (문서 전체)">줄 간격
          <select class="tb-select" id="lhSel" aria-label="줄 간격">
            ${LINE_HEIGHTS.map((v) => `<option value="${v}"${v === DEFAULT_LH ? ' title="기본 줄 간격"' : ''}>${lhText(v)}</option>`).join('')}
          </select>
        </label>`;
const PAGE_CONTROLS = `
        <button class="tb text" data-act="page" title="머리글 · 바닥글 · 쪽 번호 정하기 (미리 보기)">${ICON.page}머리글·바닥글</button>`;

/* 서식 도구 막대: 자주 쓰는 순서대로 무리 지어 둔다
   되돌리기 | 여백 · 줄 간격 | 글자 크기 | 글자 꾸밈·서식 지우기 | 정렬 | 넣기 | 머리글·바닥글
   표 안에 커서가 있으면 표 바로 위에 표 편집 막대(#tblBar)가 뜬다 */
export const FMTBAR = `
    <div class="fmtbar" id="fmtbar" role="toolbar" aria-label="서식">
      <div class="tb-grp">
        <button class="tb" data-fmt="undo" title="실행 취소 (Ctrl+Z)" aria-label="실행 취소">${ICON.undo}</button>
        <button class="tb" data-fmt="redo" title="다시 실행 (Ctrl+Y · Ctrl+Shift+Z)" aria-label="다시 실행">${ICON.redo}</button>
      </div>
      <div class="tb-grp tb-page">${MARGIN_CONTROL}
      </div>
      <div class="tb-grp tb-size">
        <button class="tb" data-fmt="sizeDown" title="글자 작게 (Ctrl+Shift+&lt;)" aria-label="글자 작게">−</button>
        <select class="tb-select" id="sizeSel" title="글자 크기 (pt)" aria-label="글자 크기">
          <option value="">크기</option>
          ${FONT_SIZES.map((s) => `<option value="${s}"${s === 10.5 ? ' title="기본 크기"' : ''}>${s}</option>`).join('')}
        </select>
        <button class="tb" data-fmt="sizeUp" title="글자 크게 (Ctrl+Shift+&gt;)" aria-label="글자 크게">+</button>
      </div>
      <div class="tb-grp">
        <button class="tb" data-fmt="bold" data-state="bold" title="굵게 (Ctrl+B)" aria-label="굵게"><b>B</b></button>
        <button class="tb" data-fmt="italic" data-state="italic" title="기울임 (Ctrl+I)" aria-label="기울임"><i>I</i></button>
        <button class="tb" data-fmt="underline" data-state="underline" title="밑줄 (Ctrl+U)" aria-label="밑줄"><u>U</u></button>
        <button class="tb" data-fmt="strikeThrough" data-state="strikeThrough" title="취소선" aria-label="취소선"><s>S</s></button>
        <button class="tb" data-fmt="color" title="글자색" aria-label="글자색"><span class="clr">A<i></i></span></button>
        <button class="tb" data-fmt="highlight" title="형광펜" aria-label="형광펜">${ICON.marker}</button>
        <button class="tb" data-fmt="removeFormat" title="서식 지우기" aria-label="서식 지우기">${ICON.clear}</button>
      </div>
      <div class="tb-grp">
        <button class="tb" data-fmt="justifyLeft" data-state="justifyLeft" title="왼쪽 정렬" aria-label="왼쪽 정렬">${ICON.left}</button>
        <button class="tb" data-fmt="justifyCenter" data-state="justifyCenter" title="가운데 정렬" aria-label="가운데 정렬">${ICON.center}</button>
        <button class="tb" data-fmt="justifyRight" data-state="justifyRight" title="오른쪽 정렬" aria-label="오른쪽 정렬">${ICON.right}</button>
        <button class="tb" data-fmt="justifyFull" data-state="justifyFull" title="양쪽 정렬" aria-label="양쪽 정렬">${ICON.justify}</button>
      </div>
      <div class="tb-grp">
        <button class="tb" data-fmt="link" title="링크" aria-label="링크">${ICON.link}</button>
        <button class="tb" data-fmt="image" title="이미지 (붙여넣기 · 끌어다 놓기도 됨)" aria-label="이미지">${ICON.image}</button>
        <button class="tb" data-fmt="table" title="표 (3×3)" aria-label="표">${ICON.table}</button>
        <button class="tb" data-fmt="hr" title="구분선" aria-label="구분선">${ICON.hr}</button>
        <button class="tb" data-fmt="pagebreak" title="쪽 나눔 (이후 내용을 다음 장으로)" aria-label="쪽 나눔">${ICON.pagebreak}</button>
      </div>
      <div class="tb-grp tb-page">${PAGE_CONTROLS}
      </div>
    </div>
    <div class="tbl-bar" id="tblBar" role="toolbar" aria-label="표 편집" hidden>
      <span class="tbl-lbl">${ICON.table}표</span>
      <button class="tb text" data-fmt="hdrRow" title="첫 행을 머리글로 (굵게 · 회색 바탕). 다시 누르면 해제">머리글 행</button>
      <button class="tb text" data-fmt="hdrCol" title="첫 열을 머리글로 (굵게 · 회색 바탕). 다시 누르면 해제">머리글 열</button>
      <span class="sep"></span>
      <button class="tb text" data-fmt="rowAbove" title="위에 행 넣기">위에 행</button>
      <button class="tb text" data-fmt="rowAdd" title="아래에 행 넣기">아래에 행</button>
      <button class="tb text" data-fmt="colLeft" title="왼쪽에 열 넣기">왼쪽에 열</button>
      <button class="tb text" data-fmt="colAdd" title="오른쪽에 열 넣기">오른쪽에 열</button>
      <span class="sep"></span>
      <button class="tb text" data-fmt="rowDel" title="커서가 있는 행 지우기">행 삭제</button>
      <button class="tb text" data-fmt="colDel" title="커서가 있는 열 지우기">열 삭제</button>
      <span class="sep"></span>
      <button class="tb text" data-fmt="colEven" title="열 너비를 똑같이 (칸 경계를 끌면 너비를 바꿀 수 있습니다)">열 너비 같게</button>
      <button class="tb text danger" data-fmt="tableDel" title="표 전체 지우기">표 삭제</button>
    </div>`;
