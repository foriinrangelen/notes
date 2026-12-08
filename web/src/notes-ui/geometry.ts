/* ============================================================================
 *  화면 위치 도우미 (본문 위에 띄우는 React 조각들이 같이 쓴다: CodeCopy · CurrentLine)
 * ============================================================================
 *  visibleBox(el)  el을 가리는 스크롤 상자들과 화면이 겹치는 영역 → 그 밖에 놓이면 막대 등을 덮으므로 숨긴다
 * ========================================================================== */

/** el을 가리는 스크롤 상자들과 화면이 겹치는 영역 (그 밖이면 보이지 않는다) */
export function visibleBox(el: Element) {
  let top = 0, bottom = innerHeight, left = 0, right = innerWidth;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const r = p.getBoundingClientRect();
    top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); left = Math.max(left, r.left); right = Math.min(right, r.right);
  }
  return { top, bottom, left, right };
}
