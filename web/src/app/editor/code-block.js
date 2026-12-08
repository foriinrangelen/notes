/* ============================================================================
 *  코드 칸 (``` 로 만들기 · Bash / TypeScript 글자 색)
 * ============================================================================
 *  2026-12-08 사용자 요청: "```으로 코드칸 만드는거 추가해주고 bash와 타입스크립트 두개 추가"
 *    codeBeforeInput(e)   beforeinput에서 코드 칸 관련 입력을 가로챈다. 처리했으면 true (core/events.js)
 *                         - 일반 문단에 ``` (또는 ```bash · ```ts …)만 쓰고 Enter → 그 문단이 코드 칸이 된다
 *                         - 코드 칸 안 Enter / Shift+Enter → 줄바꿈 (새 문단 · <br> 대신 글자 "\n")
 *                         - 코드 칸 마지막 빈 줄에서 Enter → 빈 줄을 지우고 코드 칸 아래 새 문단으로 나간다
 *                         - 빈 코드 칸 맨 앞에서 Backspace → 일반 문단으로 되돌린다
 *    codeInput(e)         input 뒤: 코드 칸 안에서 친 글자의 색을 잠시 뒤(0.25초) 다시 칠한다
 *    prepCodeBlocks(b)    편집을 시작할 때 본문의 코드 칸을 색칠하고 끝 표시 "\n"을 붙인다
 *    pasteIntoCode(text)  코드 칸 안에 붙여넣기 → 서식 없이 글자 그대로 (editor/paste.js)
 *
 *  코드 칸 = <pre data-lang="bash|ts">글자</pre> (data-lang이 없으면 색 없는 코드 칸).
 *  편집 중 코드 칸의 글자는 항상 "\n"으로 끝나게 둔다(끝 표시): pre-wrap에서 마지막 "\n" 뒤의 빈 줄은
 *  그려지지 않아서, 끝에서 Enter를 친 빈 줄에 커서를 둘 수 없기 때문. 저장할 때 sanitize.js가 끝의 "\n"을 지운다.
 *  색 span은 highlight.js가 만들고, 저장할 때는 sanitize.js가 코드 칸 안을 글자만 남겨서 저장되지 않는다.
 *  주의: 코드로 본문을 바꾸므로 histFlush() 후 바꾸고 afterEdit()를 부른다 (편집 기록 한 단계).
 * ========================================================================== */
import { $ } from '../core/base.js';
import { codeLangOf, highlightCode } from '../lib/highlight.js';
import { afterEdit, selClosest } from './edit-layout.js';
import { histFlush } from './history.js';

// 본문 바로 아래의 tag 블록 (커서가 그 안에 있을 때)
function topBlock(tag) {
  const el = selClosest(tag), b = $('#edBody');
  return el && el.parentElement === b ? el : null;
}
// 블록 맨 앞부터 (node, off)까지의 글자 수
function offsetIn(el, node, off) {
  const r = document.createRange();
  r.setStart(el, 0);
  r.setEnd(node, off);
  return r.toString().length;
}
// 블록 안 n번째 글자 자리에 커서를 둔다
function setCaret(el, n) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let t, left = n, node = null, off = 0;
  while ((t = w.nextNode())) {
    if (left <= t.length) { node = t; off = left; break; }
    left -= t.length;
  }
  const r = document.createRange();
  if (node) r.setStart(node, off); else r.setStart(el, el.childNodes.length);
  r.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
// 코드 칸을 글자로 다시 채우고 색칠한다 (끝 표시 "\n"을 붙여서)
function fillPre(pre, text) {
  if (!text.endsWith('\n')) text += '\n';
  pre.innerHTML = highlightCode(text, pre.dataset.lang);
}
// 커서 · 선택 영역의 코드 칸 안 글자 위치 [시작, 끝]
function selRange(pre) {
  const r = getSelection().getRangeAt(0);
  const a = pre.contains(r.startContainer) ? offsetIn(pre, r.startContainer, r.startOffset) : 0;
  const z = pre.contains(r.endContainer) ? offsetIn(pre, r.endContainer, r.endOffset) : pre.textContent.length;
  return [a, z];
}
// 코드 칸의 커서 자리에 글자를 넣는다 (선택 영역은 바꾼다)
function insertInPre(pre, str) {
  const text = pre.textContent, [a, z] = selRange(pre);
  histFlush();
  fillPre(pre, text.slice(0, a) + str + text.slice(z));
  setCaret(pre, a + str.length);
  afterEdit();
}

// beforeinput: 코드 칸 만들기 · 줄바꿈 · 나가기 · 되돌리기. 처리했으면 true
export function codeBeforeInput(e) {
  const s = getSelection();
  if (!s.rangeCount) return false;
  const t = e.inputType;
  if (t === 'insertParagraph' || t === 'insertLineBreak') {
    const pre = topBlock('pre');
    if (pre) {
      e.preventDefault();
      const text = pre.textContent, body = text.replace(/\n$/, ''), [a, z] = selRange(pre);
      // 마지막 줄이 비어 있고 커서가 그 줄에 있으면(빈 줄에서 Enter) 코드 칸에서 나간다
      if (t === 'insertParagraph' && a === z && a >= body.length && body.endsWith('\n')) {
        histFlush();
        fillPre(pre, body.slice(0, -1));
        const p = document.createElement('p'); p.innerHTML = '<br>';
        pre.after(p);
        const r = document.createRange(); r.setStart(p, 0); r.collapse(true);
        s.removeAllRanges(); s.addRange(r);
        afterEdit();
        return true;
      }
      insertInPre(pre, '\n');
      return true;
    }
    // 일반 문단에 ``` 만 쓰고 Enter → 코드 칸
    const p = topBlock('p');
    if (t === 'insertParagraph' && p && s.isCollapsed) {
      const m = /^\s*```\s*([\w+#.-]*)\s*$/.exec(p.textContent);
      if (m && offsetIn(p, s.anchorNode, s.anchorOffset) >= p.textContent.replace(/\s+$/, '').length) {
        e.preventDefault();
        histFlush();
        const pre = document.createElement('pre'), lang = codeLangOf(m[1]);
        if (lang) pre.dataset.lang = lang;
        fillPre(pre, '');
        p.replaceWith(pre);
        setCaret(pre, 0);
        afterEdit();
        return true;
      }
    }
    return false;
  }
  if (t === 'deleteContentBackward' && s.isCollapsed) {
    const pre = topBlock('pre');
    if (!pre || selRange(pre)[0] !== 0) return false;
    e.preventDefault(); // 코드 칸 맨 앞의 Backspace: 앞 문단과 합쳐서 글자가 섞이지 않게 막는다
    if (pre.textContent.replace(/\n$/, '') === '') { // 빈 코드 칸 → 일반 문단
      histFlush();
      const p = document.createElement('p'); p.innerHTML = '<br>';
      pre.replaceWith(p);
      const r = document.createRange(); r.setStart(p, 0); r.collapse(true);
      s.removeAllRanges(); s.addRange(r);
      afterEdit();
    }
    return true;
  }
  return false;
}

// 코드 칸 안에 붙여넣기: 서식 없이 글자 그대로. 코드 칸 안이 아니면 false
export function pasteIntoCode(text) {
  const pre = topBlock('pre');
  if (!pre) return false;
  insertInPre(pre, String(text || '').replace(/\r\n?/g, '\n'));
  return true;
}

/* 친 글자 다시 색칠하기: 치는 동안은 기다렸다가 0.25초 쉬면 그 코드 칸만 다시 칠한다.
   한글 조합 중에는 글자를 바꾸면 조합이 깨지므로 끝날 때까지 미룬다 */
let timer = 0, composing = false;
document.addEventListener('compositionstart', () => { composing = true; });
document.addEventListener('compositionend', () => { composing = false; if (timer) later(); });
// 잠시 뒤 커서가 있는 코드 칸을 다시 칠한다
function later() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = 0;
    if (composing) { timer = -1; return; } // compositionend가 다시 부른다
    const pre = topBlock('pre');
    if (!pre) return;
    const text = pre.textContent;
    const html = highlightCode(text.endsWith('\n') ? text : text + '\n', pre.dataset.lang);
    if (pre.innerHTML === html) return;
    const s = getSelection(), n = s.rangeCount && pre.contains(s.anchorNode) ? offsetIn(pre, s.anchorNode, s.anchorOffset) : null;
    pre.innerHTML = html;
    if (n !== null) setCaret(pre, n);
  }, 250);
}
// input 뒤: 코드 칸 안이면 끝 표시를 지키고 색칠을 예약한다
export function codeInput() {
  const pre = topBlock('pre');
  if (!pre) return;
  if (!pre.textContent.endsWith('\n')) pre.appendChild(document.createTextNode('\n')); // 끝 표시가 지워졌으면 다시 (커서는 그 앞이라 그대로)
  later();
}

// 편집 시작: 본문의 코드 칸을 모두 색칠하고 끝 표시 "\n"을 붙인다
export function prepCodeBlocks(b) {
  b.querySelectorAll(':scope > pre').forEach((pre) => fillPre(pre, pre.textContent));
}
