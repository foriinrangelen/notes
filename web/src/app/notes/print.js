/* ============================================================================
 *  출력 · PDF
 * ============================================================================
 *  buildPrint()  출력용 화면(#printRoot)에 화면과 같은 쪽 나눔으로 A4 용지를 그린다 (출력 직전 beforeprint)
 *  savePdf()     브라우저 인쇄 창에서 "PDF로 저장"을 고르게 안내하고 연다
 *  fitInto()     용지들을 담는 칸의 폭에 맞게 축소한다 (좁은 화면의 미리보기)
 *  출력 모양은 styles/print.css.
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { current, docHtml, footLabel, noteName } from '../core/helpers.js';
import { paginate, renderSheets } from '../page/paginate.js';
import { draft, editorOpen } from '../editor/editor.js';
import { toast } from '../share/share-view.js';

// shareNote: core/store.js의 S.shareNote 로 옮김 // 공유 링크로 연 화면의 note (출력할 때 씀)
export function buildPrint() {
  const root = $('#printRoot');
  const n = S.shareNote || (state.editing && editorOpen() ? draft() : current());
  if (!n) { root.innerHTML = ''; S.printTitle = null; return; }
  const blank = n.layout === 'blank';
  renderSheets(root, paginate(docHtml(n), blank, n).pages, footLabel(n), blank, n);
  S.printTitle = noteName(n);
}

/* PDF 저장: 브라우저의 인쇄 창에서 "PDF로 저장"을 고르면 화면과 같은 A4 그대로 저장된다.
   (따로 PDF 라이브러리를 넣으면 한글 글꼴을 함께 실어야 해서 수 MB가 늘어난다) */
export function savePdf() {
  toast('인쇄 창의 "대상(프린터)"에서 "PDF로 저장"을 고르세요.');
  setTimeout(() => window.print(), 60);
}

// A4 미리보기를 작은 창 너비에 맞춘다 (버전 기록 미리보기)
export function fitInto(sheets) {
  const box = sheets.parentElement;
  const cs = getComputedStyle(box);
  const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  if (avail > 0) sheets.style.zoom = Math.min(1, avail / S.SHEET_W);
}
