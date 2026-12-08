/* ============================================================================
 *  Ctrl+A = 지금 줄(블록)만 선택 → 한 번 더 누르면 전체 선택 (노션처럼)
 * ============================================================================
 *  global-events.js가 편집 본문(#edBody)에서 Ctrl+A를 누르면 selectBlock()을 부른다.
 *  - 커서가 있는 블록(본문 바로 아래 문단 · 제목 · 코드 칸 / 목록이면 그 li / 표면 그 칸)의
 *    글자를 전부 선택하고 true를 돌려준다 → 브라우저 기본 동작(전체 선택)을 막는다.
 *  - 이미 그 블록이 다 선택돼 있거나, 빈 줄이거나, 선택이 여러 블록에 걸쳐 있으면 false
 *    → 브라우저가 본문 전체를 선택한다.
 *  회색 바탕(notes-ui/CurrentLine.tsx)이 가리키는 블록과 같은 단위다.
 *  주의: 편집 중 코드 칸 글자는 끝 표시 "\n"으로 끝난다(code-block.js) → 그 글자는 선택하지 않는다.
 * ========================================================================== */
import { $ } from '../core/base.js';

// 노드가 들어 있는 블록 (li → 표 칸 → 본문 바로 아래 요소 순서). 구분선 · 쪽 나눔은 null
function blockOf(node, body) {
  let el = node.nodeType === 1 ? node : node.parentElement;
  if (!el || !body.contains(el) || el === body) return null;
  const inner = el.closest('li, td, th');
  if (inner && body.contains(inner)) return inner;
  while (el && el.parentElement !== body) el = el.parentElement;
  if (!el || el.tagName === 'HR' || el.classList.contains('pb')) return null;
  return el;
}

// 블록 글자 전체를 덮는 범위 (li 안의 아래 단계 목록 · 코드 칸 끝 표시 "\n"은 뺀다)
function blockRange(el) {
  const r = document.createRange();
  r.selectNodeContents(el);
  if (el.tagName === 'LI') {
    const sub = [...el.children].find((c) => /^(UL|OL)$/.test(c.tagName));
    if (sub) r.setEndBefore(sub);
  }
  if (el.tagName === 'PRE') {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last = null;
    while (walk.nextNode()) if (walk.currentNode.data) last = walk.currentNode;
    if (last && last.data.endsWith('\n')) r.setEnd(last, last.data.length - 1);
  }
  return r;
}

// a 지점부터 b 지점까지의 글자 (a가 b보다 뒤면 빈 글자)
function textBetween(ac, ao, bc, bo) {
  const r = document.createRange();
  r.setStart(ac, ao);
  r.setEnd(bc, bo); // b가 a보다 앞이면 범위가 접혀 빈 글자가 된다
  return r.toString();
}

// Ctrl+A: 지금 블록만 선택했으면 true (아니면 브라우저 전체 선택에 맡긴다)
export function selectBlock() {
  const body = $('#edBody'), s = getSelection();
  if (!body || !s || !s.rangeCount) return false;
  const r = s.getRangeAt(0);
  if (!body.contains(r.startContainer) || !body.contains(r.endContainer)) return false;
  const el = blockOf(r.startContainer, body);
  if (!el || el !== blockOf(r.endContainer, body)) return false; // 여러 블록에 걸친 선택 → 전체 선택
  const br = blockRange(el);
  if (!br.toString().trim()) return false; // 빈 줄 → 전체 선택
  const covered = !textBetween(br.startContainer, br.startOffset, r.startContainer, r.startOffset) &&
    !textBetween(r.endContainer, r.endOffset, br.endContainer, br.endOffset);
  if (covered) return false; // 두 번째 Ctrl+A → 전체 선택
  s.removeAllRanges();
  s.addRange(br);
  return true;
}
