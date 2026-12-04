/* ============================================================================
 *  F5 = 지금 시각 넣기 ("2026-12-04 15:15")
 * ============================================================================
 *  편집 중일 때만 global-events.js가 F5를 가로채서 부른다. 커서가 제목 칸 · 입력 칸이면 그곳에,
 *  아니면 본문 커서 위치에 넣는다. 편집 중이 아니거나 Ctrl+F5면 브라우저 새로 고침 그대로.
 * ========================================================================== */
import { $ } from '../core/base.js';
import { exec } from './edit-layout.js';
import { modalOpen } from '../ui/modal.js';

/* F5 = 지금 시각 넣기 (메모장처럼). 모양: 2026-12-02 15:15
   편집 중일 때만 동작한다. 커서가 있는 칸(본문 · 제목 · 창 안의 입력 칸)에 넣고, Ctrl+Z로 되돌릴 수 있다 */
const nowStamp = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
// 지금 시각을 커서 자리에 넣기 (제목 칸 · 입력 칸 · 본문)
export function insertNow() {
  const text = nowStamp(), ae = document.activeElement;
  if (ae && ae.classList.contains('tb-num')) return; // 글자 크기 · 줄 간격 칸에는 넣지 않는다
  const field = ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && /^(text|search)$/.test(ae.type)));
  if (field || (ae && ae.id === 'edTitle')) { // 입력 칸 · 제목: 그 자리에 넣는다 (input 이벤트가 나서 미리보기도 바뀐다)
    if (!document.execCommand('insertText', false, text) && field) {
      ae.setRangeText(text, ae.selectionStart, ae.selectionEnd, 'end');
      ae.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  if (modalOpen() || !$('#dlg').hidden) return; // 창이 열려 있는데 입력 칸이 아니면 넣지 않는다
  if ($('#edBody')) exec('insertText', text); // 서식 편집: 마지막 커서 위치에
}
