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
export function applyFontSize(pt) {
  if (!pt) return;
  S.pendingPt = pt;
  histFlush();
  restoreRange();
  try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
  document.execCommand('fontSize', false, '7');
  afterEdit();
}
export function currentPt() {
  const s = getSelection(), b = $('#edBody');
  let n = s.rangeCount ? s.anchorNode : null;
  if (n && n.nodeType === 3) n = n.parentNode;
  if (!n || !b || !b.contains(n)) return null;
  return Math.round(parseFloat(getComputedStyle(n).fontSize) * 0.75 * 2) / 2;
}
export function sizeStep(dir) {
  const cur = currentPt() || 10.5;
  const next = dir > 0 ? FONT_SIZES.find((s) => s > cur) : [...FONT_SIZES].reverse().find((s) => s < cur);
  if (next) applyFontSize(next);
}

export async function insertLink() {
  const range = S.savedRange && S.savedRange.cloneRange();
  const url = ((await ask({ message: '링크 주소를 입력하세요', input: true, value: 'https://' })) || '').trim();
  if (!url || url === 'https://') return;
  if (!/^(https?:\/\/|mailto:)/i.test(url)) { toast('http://, https://, mailto: 로 시작하는 주소만 넣을 수 있습니다.'); return; }
  S.savedRange = range;
  if (range && !range.collapsed) exec('createLink', url);
  else exec('insertHTML', `<a href="${esc(url)}">${esc(url)}</a>&nbsp;`);
}
