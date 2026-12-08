/* ============================================================================
 *  공유 링크 창 열기
 * ============================================================================
 *  openShare()  지금 note의 공유 링크 창을 연다. 창 자체는 React로 옮겼다 → src/notes-ui/ShareDialog.tsx
 *               (읽기 전용 링크 /s/<토큰> 만들기 · 복사 · 열기 · 끊기)
 *  막대의 "공유" 버튼(data-act="share", core/events.js)이 부른다.
 * ========================================================================== */
import { state } from '../core/base.js';
import { current, noteName } from '../core/helpers.js';
import { openReactModal } from '../ui/modal.js';

// 공유 링크 창 열기 (편집 중에는 열지 않는다)
export function openShare() {
  const n = current();
  if (!n || state.editing) return;
  openReactModal('share', { noteId: n.id, name: noteName(n) });
}
