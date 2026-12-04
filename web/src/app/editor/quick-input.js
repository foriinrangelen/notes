/* ============================================================================
 *  빠른 입력: "# " 빠른 제목 · Shift+Tab 내어쓰기 · 막대 상태
 * ============================================================================
 *  autoHeading(e)      문단 맨 앞에서 "# " "## " "### " → 제목 1 · 2 · 3
 *  undoAutoHeading()   바로 다음 Backspace면 제목을 다시 "# " 글자로
 *  hangIndent()        커서의 가로 위치에 문단의 둘째 줄부터 맞춘다 (한글의 Shift+Tab)
 *  updateToolbarState() 커서 위치 서식에 맞춰 막대 버튼의 눌림 · 글자 크기 표시를 바꾼다
 *  다른 마크다운식 입력(**굵게** 등)은 사용자가 "우선 제목만"이라고 해서 아직 없다.
 * ========================================================================== */
import { $, FONT_SIZES } from '../core/base.js';
import { hangOf, setHang } from '../lib/sanitize.js';
import { afterEdit, selClosest } from './edit-layout.js';
import { histFlush, histPush } from './history.js';
import { placeTblBar } from './table-bar.js';
import { currentPt } from './font-size.js';
import { stepOff } from './editor.js';
import { toast } from '../share/share-view.js';

/* 빠른 제목: 문단 맨 앞에서 "# " "## " "### " → 제목 1 · 2 · 3 (h2 · h3 · h4, 문단 스타일 고르기와 같은 결과).
   바로 다음 Backspace면 "# " 글자로 되돌린다. 일반 문단에서만 (표 · 인용 · 코드 블록 · 목록 안은 그대로) */
let autoHead = null, skipAuto = false; // autoHead: { el: 바꾼 제목, mark: "# " }
// 입력 직후(input 이벤트): 문단 맨 앞 "# " 등을 제목으로 바꾼다
export function autoHeading(e) {
  autoHead = null;
  if (skipAuto || e.inputType !== 'insertText' || e.isComposing || !/[ \u00a0]$/.test(e.data || '')) return; // \uc2a4\ud398\uc774\uc2a4\ub85c \ub05d\ub098\ub294 \uc785\ub825 (\ud55c \ubc88\uc5d0 "# "\uac00 \ub4e4\uc5b4\uc640\ub3c4)
  const b = $('#edBody'), s = getSelection();
  if (!b || !s.rangeCount || !s.isCollapsed) return;
  const blk = selClosest('p');
  if (!blk || blk.parentElement !== b) return;
  const r = document.createRange();
  r.setStart(blk, 0);
  r.setEnd(s.anchorNode, s.anchorOffset);
  const m = /^(#{1,3})[ \u00a0]$/.exec(r.toString());
  if (!m) return;
  histPush(); // Ctrl+Z 한 번이면 "# " 글자로 돌아가게
  const mm = hangOf(blk);
  s.removeAllRanges(); s.addRange(r);
  document.execCommand('delete');
  const tag = 'h' + (m[1].length + 1);
  document.execCommand('formatBlock', false, `<${tag}>`);
  const h = selClosest(tag);
  if (h && mm) setHang(h, mm);
  if (h) autoHead = { el: h, mark: m[1] + ' ' };
  afterEdit();
}
// 방금 바꾼 제목을 "# " 글자로 되돌린다. 되돌렸으면 true
export function undoAutoHeading() {
  const a = autoHead;
  autoHead = null;
  const s = getSelection();
  if (!a || !a.el.isConnected || !s.rangeCount || !s.isCollapsed || selClosest('h2,h3,h4') !== a.el) return false;
  const r = document.createRange();
  r.setStart(a.el, 0);
  r.setEnd(s.anchorNode, s.anchorOffset);
  if (r.toString()) return false; // 제목 맨 앞에서만
  histFlush();
  document.execCommand('formatBlock', false, '<p>');
  skipAuto = true; // 되돌려 넣는 "# "가 다시 제목으로 바뀌지 않게
  document.execCommand('insertText', false, a.mark);
  skipAuto = false;
  afterEdit();
  return true;
}

/* 내어쓰기 (한글의 Shift+Tab): 커서가 있는 가로 위치에 문단의 둘째 줄부터를 맞춘다.
   다른 위치에서 다시 누르면 그 위치로 바뀌고, 문단 맨 앞에서 누르면 푼다.
   값은 mm로 저장해서 화면 · 쪽 나눔 · 출력 · 다른 기기에서 같은 자리가 된다 (setHang) */
export function hangIndent() {
  const b = $('#edBody'), s = getSelection();
  if (!b || !s.rangeCount) return;
  histFlush();
  const blk = selClosest('p,h2,h3,h4');
  if (!blk || blk.parentElement !== b) { toast('내어쓰기는 일반 문단과 제목에서 쓸 수 있습니다.'); return; }
  if (/^(center|right)$/.test(getComputedStyle(blk).textAlign)) { toast('가운데 · 오른쪽 정렬 문단에는 내어쓰기를 할 수 없습니다.'); return; }
  const caret = s.getRangeAt(0).cloneRange();
  caret.collapse(true);
  const before = document.createRange();
  before.setStart(blk, 0);
  before.setEnd(caret.startContainer, caret.startOffset);
  let mm = 0;
  if (before.toString()) {
    let x = null;
    const cr = caret.getClientRects()[0];
    if (cr) x = cr.left;
    else if (caret.startContainer.nodeType === 3 && caret.startOffset > 0) { // 커서 바로 앞 글자의 오른쪽 끝
      const r = document.createRange();
      r.setStart(caret.startContainer, caret.startOffset - 1);
      r.setEnd(caret.startContainer, caret.startOffset);
      const rs = r.getClientRects(); if (rs.length) x = rs[rs.length - 1].right;
    } else { const rs = before.getClientRects(); if (rs.length) x = rs[rs.length - 1].right; }
    if (x == null) return;
    const br = blk.getBoundingClientRect(), zoom = br.width / blk.offsetWidth || 1; // 화면 배율(zoom)을 빼고 잰다
    const px = (x - br.left) / zoom, MMPX = 96 / 25.4;
    mm = Math.min(px, blk.offsetWidth - 20 * MMPX) / MMPX; // 줄 끝 20mm는 남긴다
  }
  setHang(blk, mm >= 1 ? mm : 0);
  toast(mm >= 1 ? `내어쓰기: 둘째 줄부터 ${Math.round(mm * 10) / 10}mm` : '내어쓰기를 풀었습니다.');
  afterEdit();
}

// 커서 위치 서식에 맞춰 막대 버튼 눌림 · 글자 크기 표시 갱신
export function updateToolbarState() {
  if (!$('#fmtbar')) return;
  document.querySelectorAll('[data-state]').forEach((b) => {
    let on = false;
    try { on = document.queryCommandState(b.dataset.state); } catch (e) {}
    b.classList.toggle('on', on);
  });
  const pt = currentPt(), inp = $('#sizeInp');
  if (inp && document.activeElement !== inp) inp.value = pt ? String(pt) : ''; // 치는 중이면 건드리지 않는다
  $('#sizeSel').value = FONT_SIZES.includes(pt) ? String(pt) : '';
  const cur = pt || 10.5; // 목록 끝이면 − / + 끄기 (sizeStep은 목록 안에서만 움직인다)
  stepOff('sizeDown', cur <= FONT_SIZES[0]); stepOff('sizeUp', cur >= FONT_SIZES[FONT_SIZES.length - 1]);
  placeTblBar();
}
