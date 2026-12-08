/* ============================================================================
 *  오른쪽 화면(#main) 그리기
 * ============================================================================
 *  renderMain()  state.view에 따라 그린다:
 *                  empty  빈 화면 (note 없음)
 *                  help   사용법 (renderHelp — 기능을 바꾸면 이 표도 같이 고친다)
 *                  trash  휴지통 (notes/trash.js)
 *                  note   보기 화면(A4 용지들) 또는 편집 화면(editToolbar + FMTBAR + 편집 용지)
 *  editToolbar() 편집 화면 위쪽 막대: 뒤로, 쪽수, 저장 상태, [캐러셀 | 한 장으로], 취소, 저장, 출력
 *
 *  화면을 바꿀 때마다 #main.innerHTML을 통째로 다시 쓴다. 이벤트는 core/events.js가 #main 하나에 걸어 둠.
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { ICON } from '../ui/icons.js';
import { updateAccount, updateStatus } from '../account/account.js';
import { current, docHtml, fmtDate, footLabel } from '../core/helpers.js';
import { pageVars } from '../page/page-settings.js';
import { fit, paginate, renderSheets, waitImages } from '../page/paginate.js';
import { FMTBAR } from '../editor/toolbar.js';
import { pageView, sideEdit, viewBtn } from './page-view.js';
import { backBtn, carNav } from './carousel.js';
import { syncPageControls, updateEdHead } from '../editor/editor.js';
import { setupEditorDom } from '../page/page-setup-dialog.js';
import { updatePreview } from '../editor/edit-layout.js';
import { histReset } from '../editor/history.js';
import { prepCodeBlocks } from '../editor/code-block.js';
import { firstHitPage, markHits, scrollToHit } from './search-hits.js';
import { renderTrash } from '../notes/trash.js';
import { hideImgSel } from '../editor/image-resize.js';
import { getMainSlot, setMainSlot } from '../ui/react-slots.js';
import { zoomCtl } from '../page/zoom.js';

const printBtn = (primary) => `<button class="btn${primary ? ' primary' : ''}" data-act="print" title="출력 (Ctrl+P)">${ICON.print}<span class="btn-label">출력</span></button>`;

// 편집 화면 위쪽 막대 HTML
function editToolbar() {
  return `
      <div class="toolbar editing">${backBtn}
        <span class="info" id="pageInfo"></span>
        <span class="status" id="saveStatus"></span>
        <div class="spacer"></div>
        ${viewBtn('edit')}
        <button class="btn" data-act="cancel">취소</button>
        <button class="btn primary" data-act="save">저장</button>
        ${printBtn(false)}
      </div>`;
}

// 아무 note도 선택하지 않았을 때의 빈 화면
function renderEmpty() {
  $('#main').innerHTML = `
      <div class="toolbar">${backBtn}</div>
      <div class="empty blank-state"><p>note를 고르거나 <strong>+</strong>로 새 note를 만드세요.</p></div>`;
}

// 사용법 화면 (기능을 바꾸면 이 표도 고친다)
function renderHelp() {
  const sec = (id, title) => `<h2 id="h-${id}">${title}</h2>`;
  $('#main').innerHTML = `
      <div class="toolbar">${backBtn}<span class="tb-title">사용법</span></div>
      <div class="help"><article class="help-inner">
        <h1>사용법</h1>
        <p class="muted" style="color:var(--muted)">문서를 A4 용지 단위로 정리하고, 화면에 보이는 그대로 출력하는 notes 앱입니다.</p>
        <div class="toc">
          ${[['start', '시작하기'], ['screen', '화면 구성'], ['edit', '편집 방식'], ['rich', '서식 도구'], ['a4', 'A4와 출력'], ['share', '공유 · 기록 · 휴지통'], ['keys', '단축키'], ['save', '저장과 백업']]
          .map(([id, t]) => `<button data-goto="h-${id}">${t}</button>`).join('')}
        </div>

        ${sec('start', '시작하기')}
        <ol>
          <li>왼쪽 위 <strong>+</strong> 버튼을 누르면 빈 A4 문서가 바로 열립니다.</li>
          <li>내용을 쓰다가 <kbd>Ctrl</kbd>+<kbd>S</kbd>로 수시로 저장합니다. 저장해도 편집 화면은 그대로입니다.</li>
          <li>다 쓰면 <strong>저장</strong> 버튼을 눌러 보기 화면으로 돌아갑니다.</li>
          <li>목록에서 note를 고른 뒤 <kbd>Enter</kbd>를 누르면 바로 편집할 수 있습니다.</li>
          <li>오른쪽 위 <strong>출력</strong> 버튼으로 인쇄하거나 PDF로 저장합니다.</li>
        </ol>
        <div class="callout">한 번도 저장하지 않고 취소하면 문서는 만들어지지 않습니다. 첫 줄이 목록의 이름이 됩니다.</div>

        ${sec('screen', '화면 구성')}
        <table><tbody>
          <tr><th>왼쪽 위</th><td>검색, 새 그룹(폴더 버튼), 새 문서(+). 검색은 제목과 본문을 찾고, 찾은 note를 열면 그 말이 <strong>노랗게 칠해지고</strong> 처음 나오는 장으로 넘어갑니다.</td></tr>
          <tr><th>왼쪽 목록</th><td>저장한 notes. 핀 버튼으로 맨 위에 <strong>고정</strong>하고, 줄을 끌어다 놓아 <strong>순서를 바꿉니다</strong>(터치 화면은 왼쪽 점 손잡이를 끕니다).</td></tr>
          <tr><th>그룹</th><td>폴더 버튼으로 그룹을 만들고, note를 그룹 안으로 끌어다 놓습니다. 접힌 그룹 이름 위에 놓아도 들어갑니다. 그룹 이름을 누르면 접고 펼치며, <strong>···</strong> 버튼(또는 오른쪽 클릭)으로 새 note · 이름 변경 · 순서 이동 · 그룹 삭제를 합니다. 그룹을 지워도 안의 notes는 남습니다.</td></tr>
          <tr><th>오른쪽 클릭</th><td>note를 오른쪽 클릭하면 고정, 그룹으로 이동, 삭제 메뉴가 열립니다.</td></tr>
          <tr><th>너비 조절</th><td>왼쪽 목록의 오른쪽 경계를 끌어서 넓히거나 좁힙니다. 두 번 누르면 원래 너비로 돌아갑니다.</td></tr>
          <tr><th>왼쪽 아래</th><td><strong>휴지통</strong>과 계정 칸. 계정 칸을 누르면 이름 변경, 프로필 이미지, 비밀번호 변경, 백업 파일 받기/복원, 테마 전환, 사용법, 로그아웃 메뉴가 열립니다.</td></tr>
          <tr><th>위쪽 도구 막대</th><td>쪽수, 저장 상태, 편집 · 기록 · 공유 · 삭제 · PDF · 출력 버튼. 화면이 좁으면 기록 · 공유 · PDF · 삭제는 <strong>⋯</strong> 버튼 안에 있습니다.</td></tr>
        </tbody></table>

        ${sec('edit', '편집 방식')}
        <p>워드처럼 A4 용지 위에서 바로 편집합니다. 주황색 점선은 다음 장이 시작되는 위치입니다. 도구 막대 대신 키보드로도 서식을 넣을 수 있습니다.</p>
        <table><tbody>
          <tr><th>쓰는 법</th><th>결과</th></tr>
          <tr><td>문단 맨 앞에서 <code>#</code> <code>##</code> <code>###</code> 다음 스페이스</td><td>제목 1 · 제목 2 · 제목 3. 바로 다음에 <kbd>Backspace</kbd>를 누르면 <code>#</code> 글자로 되돌아갑니다. 제목 끝에서 <kbd>Enter</kbd>를 치면 다음 줄은 일반 본문입니다.</td></tr>
          <tr><td>빈 줄에 <code>&#96;&#96;&#96;</code> (또는 <code>&#96;&#96;&#96;bash</code> · <code>&#96;&#96;&#96;ts</code>) 쓰고 <kbd>Enter</kbd></td><td><strong>코드 칸</strong>. <code>bash</code> · <code>ts</code>(TypeScript)를 붙이면 글자에 색이 칠해집니다. 코드 칸 안에서 <kbd>Enter</kbd>는 줄바꿈, 마지막 빈 줄에서 한 번 더 <kbd>Enter</kbd>를 치면 코드 칸 밖으로 나갑니다. 빈 코드 칸 맨 앞에서 <kbd>Backspace</kbd>는 일반 문단으로 되돌립니다. 붙여넣으면 서식 없이 글자 그대로 들어갑니다. 코드 칸에 마우스를 올리면 오른쪽 위에 <strong>복사</strong> 버튼이 나옵니다.</td></tr>
          <tr><td>첫 줄의 원하는 위치에서 <kbd>Shift</kbd>+<kbd>Tab</kbd></td><td><strong>내어쓰기</strong> (한글과 같음): 그 문단의 둘째 줄부터 커서 위치에 맞춰 시작합니다. 다른 위치에서 다시 누르면 위치가 바뀌고, 문단 맨 앞에서 누르면 풀립니다.</td></tr>
        </tbody></table>

        ${sec('rich', '서식 도구')}
        <table><tbody>
          <tr><th>제목</th><td>문단 맨 앞에서 <code>#</code> <code>##</code> <code>###</code> 다음 스페이스 → 제목 1 · 2 · 3</td></tr>
          <tr><th>글자</th><td>글자 크기(− / 크기 칸 / +, 칸에 숫자를 치고 Enter · ▾로 목록 · ↑ ↓로 한 단계), 굵게, 기울임, 밑줄, 취소선, 글자색, 형광펜</td></tr>
          <tr><th>정렬</th><td>왼쪽, 가운데, 오른쪽, 양쪽. 지금 문단의 정렬 버튼이 켜져 보입니다.</td></tr>
          <tr><th>삽입</th><td>링크, 이미지(붙여넣기 · 끌어놓기도 가능), 표, 구분선, 쪽 나눔</td></tr>
          <tr><th>이미지</th><td>이미지를 누르면 모서리 손잡이가 나옵니다. 끌어서 크기를 바꾸고, 막대에서 25% · 50% · 75% · 100%를 고르거나 지웁니다.</td></tr>
          <tr><th>표 편집</th><td>커서를 표 안에 두면 표 바로 위에 <strong>표 막대</strong>가 뜹니다. <strong>머리글 행 · 머리글 열</strong>(첫 행 · 첫 열을 굵게 · 회색 바탕으로, 둘 다 켤 수 있음), 위/아래에 행, 왼쪽/오른쪽에 열 넣기, 행 · 열 삭제, 열 너비 같게, 표 삭제를 합니다. 열 경계를 끌면 <strong>열 너비</strong>를 바꿀 수 있습니다.</td></tr>
          <tr><th>쪽 보기</th><td>위쪽 막대의 두 칸 버튼으로 고릅니다(이 기기에 기억). 보기와 편집은 같은 방식을 따릅니다: 캐러셀로 보면 캐러셀로 편집하고, 아래로 보면 한 장으로 편집합니다. 어느 화면에서 바꿔도 둘 다 바뀝니다. <strong>보기 화면 [캐러셀 | 아래로]</strong>: 캐러셀(기본)은 지금 장을 주황 테두리로 가운데에 두고 앞 · 뒤 장을 양옆에 흐리게 보여 줍니다. 양옆 화살표, 아래쪽 점, 흐린 옆 장 누르기, 트랙패드 · 터치로 옆으로 밀기, <kbd>←</kbd> <kbd>→</kbd>로 넘기고, 위쪽에 "2 / 4쪽"처럼 지금 장이 나옵니다. 아래로는 장을 아래로 이어 놓습니다. <strong>편집 화면 [캐러셀 | 한 장으로]</strong>: 캐러셀(기본)은 글이 한 장을 넘으면 오른쪽 장으로 이어지고 커서가 있는 장이 가운데로 옵니다. 한 장으로는 예전처럼 긴 용지 한 장에 이어 쓰고, 다음 장이 시작되는 곳을 주황색 점선으로 보여 줍니다(휴대폰은 항상 한 장으로).</td></tr>
          <tr><th>화면 크기</th><td>오른쪽 아래 <strong>[− 100% +]</strong>로 용지를 크게 · 작게 봅니다(50~200%, 이 기기에 기억). 가운데 숫자를 누르면 화면에 맞춤으로 돌아가고, 용지 위에서 <kbd>Ctrl</kbd>+마우스 휠 · 트랙패드 오므리기/벌리기로도 바꿉니다. 보이는 크기만 바뀌고 쪽 나눔 · 출력 · PDF는 그대로입니다. 캐러셀은 용지가 화면 폭보다 커지지 않고, 더 크게 보려면 아래로 보기를 쓰세요(옆으로 스크롤). 휴대폰 편집 화면에는 없습니다.</td></tr>
          <tr><th>쪽 설정</th><td><strong>여백</strong>(보통 20mm · 좁게 12.7mm · 아주 좁게 8mm)과 <strong>줄 간격</strong>(기본 1.3)은 도구 막대 왼쪽에서 바로 고릅니다. 칸 양옆 − / + 로 한 단계씩 바꾸고, 줄 간격은 숫자를 직접 쳐서 Enter로도 정할 수 있습니다(1.0 ~ 3.0, 예: 1.6). 오른쪽 끝 <strong>머리글·바닥글</strong> 버튼은 창을 열어 <strong>머리글</strong>(각 장 위쪽 가운데), <strong>바닥글</strong>(아래쪽 왼쪽: 자동=제목, 빈 문서는 첫 줄 · 직접 입력 · 없음), <strong>쪽 번호</strong>(1 / 3 · 1 · - 1 - · 없음)를 정합니다. 창에서는 고르는 대로 작은 A4 그림이 바뀌어 미리 볼 수 있고, 모두 출력에도 그대로 반영됩니다.</td></tr>
        </tbody></table>
        <p>복사한 글을 붙여넣으면 원래 서식(글자 크기 · 색 · 굵게 · 제목)은 버리고 <strong>붙여넣는 줄의 서식</strong>(그 자리의 글자 크기 · 색 · 굵게, 정렬 · 내어쓰기)을 그대로 따릅니다. 표 · 이미지가 들어 있으면 내용이 사라지지 않게 표 · 이미지 · 목록은 남기고 글자 크기 · 색만 지웁니다.</p>

        ${sec('a4', 'A4와 출력')}
        <ul>
          <li>내용이 한 장(본문 높이 251mm)을 넘으면 자동으로 다음 장으로 넘어갑니다. 목록 · 표 · 코드 블록은 장을 넘어 이어지고, 소제목은 다음 내용과 같은 장에 붙습니다.</li>
          <li>원하는 곳에서 장을 나누려면 <strong>쪽 나눔</strong>을 넣습니다.</li>
          <li>각 장 아래에는 제목과 쪽 번호가 찍힙니다. 도구 막대의 머리글·바닥글 버튼으로 바꿀 수 있습니다.</li>
          <li>출력 대화상자에서 <strong>배율 100%</strong>로 두세요. <strong>PDF</strong> 버튼을 누르고 대상에서 "PDF로 저장"을 고르면 파일 이름이 문서 제목이 됩니다.</li>
        </ul>

        ${sec('share', '공유 · 기록 · 휴지통')}
        <table><tbody>
          <tr><th>공유</th><td><strong>공유 → 링크 만들기</strong>. 링크를 아는 사람은 로그인 없이 읽기 전용으로 보고 출력할 수 있습니다. note를 고치면 링크 내용도 바로 바뀌고, <strong>링크 끊기</strong>를 누르거나 휴지통에 넣으면 더는 열리지 않습니다.</td></tr>
          <tr><th>버전 기록</th><td><strong>기록</strong> 버튼. 저장할 때 10분에 한 번씩 이전 내용이 남습니다(note마다 최근 20개). 골라서 A4로 미리 보고 되돌릴 수 있고, 되돌리기 전 내용도 기록에 남습니다.</td></tr>
          <tr><th>휴지통</th><td>삭제한 note는 휴지통에 30일 동안 남았다가 자동으로 지워집니다. 왼쪽 아래 <strong>휴지통</strong>에서 되살리거나 바로 완전히 지웁니다. 삭제 직후 알림의 <strong>되돌리기</strong>로도 되살립니다.</td></tr>
          <tr><th>파일 보관함</th><td>왼쪽 아래 <strong>파일 보관함</strong>. 아무 파일이나 끌어다 놓거나 골라서 올려 두면(파일 하나 25MB, 모두 700MB까지), 같은 계정으로 로그인한 다른 기기에서 <strong>내려받기</strong>로 받을 수 있습니다. <strong>삭제</strong>는 한 번 더 눌러야 지워집니다.</td></tr>
        </tbody></table>

        ${sec('keys', '단축키')}
        <table><tbody>
          <tr><th>키</th><th>기능</th></tr>
          <tr><td><kbd>/</kbd></td><td>검색창으로 이동</td></tr>
          <tr><td><kbd>Enter</kbd></td><td>편집 시작 (보기 화면 · 목록에서)</td></tr>
          <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>앞 장 / 다음 장 (캐러셀 보기, 편집 중이 아닐 때)</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>S</kbd></td><td>저장하고 계속 편집</td></tr>
          <tr><td><kbd>F5</kbd></td><td>편집 중: 커서 위치에 지금 시각 넣기 (예: 2026-12-02 15:15). 편집 중이 아니면 새로 고침</td></tr>
          <tr><td><kbd>Shift</kbd>+<kbd>Tab</kbd></td><td>내어쓰기: 문단의 둘째 줄부터 커서 위치에 맞추기 (문단 맨 앞에서 누르면 해제)</td></tr>
          <tr><td><code>#</code> + 스페이스</td><td>문단 맨 앞에서: 제목 1 (<code>##</code> 제목 2, <code>###</code> 제목 3)</td></tr>
          <tr><td><code>&#96;&#96;&#96;</code> + <kbd>Enter</kbd></td><td>코드 칸 (<code>&#96;&#96;&#96;bash</code> · <code>&#96;&#96;&#96;ts</code>면 색칠)</td></tr>
          <tr><td><kbd>Esc</kbd></td><td>편집 취소 · 창 닫기</td></tr>
          <tr><td><kbd>Delete</kbd></td><td>목록에서 고른 note를 휴지통으로</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>A</kbd></td><td>편집 중: 커서가 있는 줄(문단 · 제목 · 목록 한 칸 · 코드 칸 · 표 한 칸)만 선택. 한 번 더 누르면 전체 선택</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>P</kbd></td><td>출력</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd></td><td>굵게 / 기울임 / 밑줄</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>&lt;</kbd> <kbd>&gt;</kbd></td><td>글자 작게 / 크게</td></tr>
          <tr><td><kbd>Ctrl</kbd>+마우스 휠</td><td>용지 위에서: 화면 크기 크게 / 작게 (출력에는 영향 없음)</td></tr>
          <tr><td><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd>)</td><td>실행 취소 / 다시 실행. 글자뿐 아니라 표 행·열 · 머리글, 내어쓰기, 이미지 크기도 되돌립니다</td></tr>
        </tbody></table>

        ${sec('save', '저장과 백업')}
        <p>notes는 <strong>내 계정</strong>에 저장됩니다. 같은 아이디로 로그인하면 어느 기기, 어느 브라우저에서든 같은 notes가 보입니다.</p>
        <p><strong>자동 로그인</strong>을 켜면 30일 동안(쓰는 동안 계속 연장) 다시 묻지 않고, 끄면 브라우저를 닫을 때 로그아웃됩니다. 로그아웃, 비밀번호 변경, 프로필 이미지는 계정 메뉴에 있습니다. 프로필 이미지는 사진을 끌어다 놓거나 붙여넣은 뒤, 끌어서 위치를 맞추고 확대 · 회전해서 미리 보며 저장합니다. 비밀번호를 바꾸면 다른 기기의 로그인은 모두 끊깁니다. 비밀번호를 잊었으면 로그인 화면의 <strong>비밀번호를 잊으셨나요?</strong>로 가입한 이메일에 재설정 링크를 받습니다.</p>
        <p><strong>오프라인</strong>: notes는 이 기기에도 저장됩니다. 인터넷이 끊겨도 계속 쓰고 저장할 수 있고, 연결되면 자동으로 계정에 저장합니다. 인터넷 없이 열어도 마지막으로 본 notes가 열립니다. 로그아웃하면 이 기기의 저장본은 지워집니다.</p>
        <p><strong>임시 저장</strong>: 편집 중인 내용은 저장 버튼을 누르기 전에도 2초마다 이 브라우저에 따로 적어 둡니다. 브라우저가 멈추거나 PC가 꺼져도 다음에 열 때 <strong>되살리기</strong>를 물어봅니다. 저장하거나 취소하면 지워집니다.</p>
        <p><strong>여러 기기</strong>: 다른 기기에서 먼저 고쳐 저장한 note를 이 기기에서 저장하면 덮어쓰지 않고 묻습니다. <strong>둘 다 남기기</strong>는 다른 기기의 내용을 새 note "… (다른 기기)"로 남기고, <strong>내 것으로 덮어쓰기</strong>는 이 기기 내용만 남깁니다(다른 기기의 내용은 버전 기록에 남음).</p>
        <table><tbody>
          <tr><th>저장 상태 (위쪽 도구 막대)</th><th>뜻</th></tr>
          <tr><td><span class="status"><span class="st-txt">저장됨</span></span></td><td>계정에 저장되어 있습니다.</td></tr>
          <tr><td><span class="status warn"><span class="st-txt">변경 사항 있음</span></span></td><td>빨간 불: 아직 저장하지 않은 내용이 있습니다.</td></tr>
          <tr><td><span class="status warn"><span class="st-txt">저장 중…</span></span></td><td>서버에 저장하고 있습니다.</td></tr>
          <tr><td><span class="status warn"><span class="st-txt">저장 대기 · 충돌 확인</span></span></td><td>다른 기기에서 먼저 고친 note입니다. 창에서 어떻게 저장할지 고르면 저장합니다.</td></tr>
          <tr><td><span class="status warn"><span class="st-txt">오프라인 · 기기에 저장됨</span></span></td><td>인터넷이 끊겨 이 기기에만 저장했습니다. 연결되면 자동으로 계정에 저장합니다.</td></tr>
          <tr><td><span class="status err"><span class="st-txt">저장 실패</span></span></td><td>서버에 저장하지 못했습니다. 잠시 뒤 자동으로 다시 저장합니다.</td></tr>
        </tbody></table>
        <p>왼쪽 아래 <strong>계정 칸 → 백업 파일 받기</strong>로 전체 notes를 JSON 파일로 받고, <strong>백업에서 복원</strong>으로 되돌립니다. 백업 파일에는 이미지도 함께 들어갑니다. 본문 이미지는 따로 저장소에 올라가므로 note 크기(약 1.9MB 제한)를 거의 차지하지 않습니다.</p>
      </article></div>`;
}

// 오른쪽 화면 그리기 (state.view: empty | help | trash | note)
export function renderMain(retry) {
  hideImgSel(); // 화면을 다시 그리면 선택했던 이미지 요소가 사라지므로
  updateAccount(); // 휴지통 버튼 강조
  if (state.view !== 'trash' && getMainSlot()) setMainSlot(null); // React가 그리던 화면(휴지통)을 내린다
  if (state.view === 'empty') return renderEmpty();
  if (state.view === 'help') return renderHelp();
  if (state.view === 'trash') return renderTrash();
  const n = current();
  const main = $('#main');
  if (!n) { state.view = 'empty'; return renderEmpty(); }
  const blank = n.layout === 'blank'; // 빈 문서는 제목·날짜 칸이 없다
  // 아래로 보기에서 같은 note를 다시 그리면(이미지가 늦게 로드될 때 등) 보던 위치를 그대로 둔다
  const oldDesk = !state.editing && pageView === 'down' && $('#sheets:not(.side)') && main.dataset.note === n.id ? $('#main .desk') : null;
  const keepTop = oldDesk ? oldDesk.scrollTop : null;
  main.dataset.note = n.id;
  if (state.editing) {
    main.innerHTML = `
        ${editToolbar()}
        ${FMTBAR}
        <div class="workspace">
          <div class="desk">
            <div class="sheets edit-wrap${sideEdit() ? ' side' : ''}" id="editWrap">
              <div class="ed-sheets" id="edSheets" aria-hidden="true"></div>
              <div class="edit-paper" id="editPaper" style="${pageVars(state.edit)}">
                <div class="paper-flow${blank ? ' first-title' : ''}">
                  ${blank ? '' : `<h1 class="doc-title" id="edTitle" data-placeholder="제목"></h1>
                  <div class="doc-meta">${fmtDate(Date.now())}</div>`}
                  <div class="ed-body" id="edBody" contenteditable="true" spellcheck="false"></div>
                </div>
                <div class="markers" id="markers"></div>
                <div class="sheet-head" id="edHead" hidden></div>
              </div>
              <div class="ed-masks" id="edMasks" aria-hidden="true"></div>
            </div>
          </div>
          ${carNav()}
          ${zoomCtl()}
        </div>`;
    const t = $('#edTitle');
    if (t) {
      try { t.contentEditable = 'plaintext-only'; } catch (e) { /* 지원하지 않는 브라우저 */ }
      if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true';
      t.textContent = state.edit.title;
    }
    $('#edBody').innerHTML = state.edit.html || '<p><br></p>';
    prepCodeBlocks($('#edBody')); // 코드 칸 색칠 + 끝 표시 (editor/code-block.js)
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, true); } catch (e) {}
    setupEditorDom();
    syncPageControls();
    updateEdHead();
    S.savedRange = null;
    histReset();
    fit();
    updatePreview();
    return;
  }
  main.innerHTML = `
      <div class="toolbar">${backBtn}
        <span class="info" id="pageInfo"></span>
        <span class="status" id="saveStatus"></span>
        <div class="spacer"></div>
        ${viewBtn('view')}
        <button class="btn" data-act="edit" title="편집 (Enter)">편집</button>
        <button class="btn tb-more" data-act="history" title="버전 기록: 예전 내용 보기·되돌리기">${ICON.history}<span class="btn-label">기록</span></button>
        <button class="btn tb-more" data-act="share" title="읽기 전용 링크로 공유">${ICON.share}<span class="btn-label">공유</span></button>
        <button class="btn danger tb-more" data-act="delete" title="휴지통으로 옮기기 (30일 안에 되살릴 수 있음)">${ICON.trash}<span class="btn-label">삭제</span></button>
        <button class="btn tb-more" data-act="pdf" title="PDF로 저장">PDF</button>
        <button class="icon-btn more-btn" data-act="more" title="더보기" aria-label="더보기" aria-haspopup="menu">${ICON.more}</button>
        ${printBtn(true)}
      </div>
      <div class="workspace"><div class="desk"><div class="sheets${pageView === 'side' ? ' side' : ''}" id="sheets"></div></div>${carNav()}${zoomCtl()}</div>`;
  const html = docHtml(n);
  const r = paginate(html, blank, n);
  const opened = S.carNote !== n.id;
  if (opened) { S.carNote = n.id; S.carIdx = 0; } // 다른 note를 열면 첫 장부터
  renderSheets($('#sheets'), r.pages, footLabel(n), blank, n);
  // 검색 중이면 찾은 말을 칠하고, 새로 연 note는 처음 찾은 곳이 있는 장부터 보여 준다 (view/search-hits.js)
  const hitPage = state.q && markHits($('#sheets'), state.q) && opened ? firstHitPage($('#sheets')) : -1;
  if (hitPage > 0 && pageView === 'side') S.carIdx = hitPage;
  $('#pageInfo').textContent = `A4 · ${r.pages.length}쪽`;
  updateStatus();
  fit();
  if (pageView === 'down') {
    const desk = $('#main .desk');
    if (S.downReturn && S.downReturn.id === n.id) { // 편집을 끝내고 돌아오면 편집하던 장으로
      const sh = $('#sheets').children[S.downReturn.page];
      if (sh) desk.scrollTop += sh.getBoundingClientRect().top - desk.getBoundingClientRect().top - 12;
    } else if (hitPage >= 0) scrollToHit(); // 검색으로 연 note: 처음 찾은 곳이 화면 위쪽에 오게
    else if (keepTop !== null) desk.scrollTop = keepTop;
  } else if (hitPage >= 0) scrollToHit(); // 캐러셀: 그 장 안에서 찾은 곳까지 세로로
  S.downReturn = null;
  if (r.pending && !retry) waitImages(html, () => { if (!state.editing && current() === n) renderMain(true); });
}
