/* ============================================================================
 *  글자 크기 · 링크 넣기
 * ============================================================================
 *  applyFontSize(pt)  선택한 글자를 그 크기로 (브라우저 fontSize 명령으로 감싼 뒤 pt 값으로 바꿔 넣음)
 *  sizeStep(+1/-1)    한 단계 크게 / 작게 (Ctrl+> / Ctrl+<)
 *  currentPt()        커서 위치의 글자 크기
 *  insertLink()       링크 주소를 묻고 선택한 글자에 링크
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, FONT_SIZES } from '../core/base.js';
import { esc } from '../core/helpers.js';
import { afterEdit, exec, restoreRange } from './edit-layout.js';
import { histFlush } from './history.js';
import { ask, toast } from '../share/share-view.js';

/* 글자 크기: 브라우저 명령(fontSize 7)으로 감싼 뒤 실제 pt 값으로 바꿔 넣는다 */
export function fixFontSpans() {
  const b = $('#edBody');
  if (!b || !S.pendingPt) return;
  b.querySelectorAll('font[size="7"]').forEach((f) => {
    const s = document.createElement('span');
    s.style.fontSize = S.pendingPt + 'pt';
    while (f.firstChild) s.appendChild(f.firstChild);
    f.replaceWith(s);
  });
  b.querySelectorAll('span[style*="xxx-large"]').forEach((s) => { s.style.fontSize = S.pendingPt + 'pt'; });
}
// 선택한 글자를 pt 크기로 (선택이 없으면 다음에 칠 글자에)
export function applyFontSize(pt) {
  if (!pt) return;
  S.pendingPt = pt;
  histFlush();
  restoreRange();
  try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
  document.execCommand('fontSize', false, '7');
  afterEdit();
}
// 커서 위치의 글자 크기(pt). 본문에 커서가 없으면 마지막으로 기억한 커서 자리(S.savedRange)
export function currentPt() {
  const s = getSelection(), b = $('#edBody');
  let n = s.rangeCount ? s.anchorNode : null;
  if ((!n || !b || !b.contains(n)) && S.savedRange) n = S.savedRange.startContainer; // 막대의 글자 크기 칸 등에 초점이 있으면 마지막 커서 자리
  if (n && n.nodeType === 3) n = n.parentNode;
  if (!n || !b || !b.contains(n)) return null;
  return Math.round(parseFloat(getComputedStyle(n).fontSize) * 0.75 * 2) / 2;
}
// 글자 크기 한 단계 크게(+1) / 작게(-1)
export function sizeStep(dir) {
  const cur = currentPt() || 10.5;
  const next = dir > 0 ? FONT_SIZES.find((s) => s > cur) : [...FONT_SIZES].reverse().find((s) => s < cur);
  if (next) applyFontSize(next);
}

// 링크 주소를 묻고 선택한 글자에 링크 걸기
export async function insertLink() {
  const range = S.savedRange && S.savedRange.cloneRange();
  const url = ((await ask({ message: '링크 주소를 입력하세요', input: true, value: 'https://' })) || '').trim();
  if (!url || url === 'https://') return;
  if (!/^(https?:\/\/|mailto:)/i.test(url)) { toast('http://, https://, mailto: 로 시작하는 주소만 넣을 수 있습니다.'); return; }
  S.savedRange = range;
  if (range && !range.collapsed) exec('createLink', url);
  else exec('insertHTML', `<a href="${esc(url)}">${esc(url)}</a>&nbsp;`);
}
