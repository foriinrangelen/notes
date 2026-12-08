/* ============================================================================
 *  버전 기록 창 열기
 * ============================================================================
 *  openHistory()  지금 note의 버전 기록 창을 연다. 창 자체는 React로 옮겼다 → src/notes-ui/HistoryDialog.tsx
 *                 (예전 버전 목록 · A4 미리보기 · 그 버전으로 되돌리기)
 *  막대의 "버전 기록" 버튼(data-act="history", core/events.js)이 부른다.
 * ========================================================================== */
import { state } from '../core/base.js';
import { current } from '../core/helpers.js';
import { openReactModal } from '../ui/modal.js';

// 버전 기록 창 열기 (편집 중에는 열지 않는다)
export function openHistory() {
  const n = current();
  if (!n || state.editing) return;
  openReactModal('history', { noteId: n.id });
}
