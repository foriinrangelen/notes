/* ============================================================================
 *  머리글 · 바닥글 창 + 편집 본문 준비
 * ============================================================================
 *  창(머리글, 바닥글 자동/직접/없음, 쪽 번호 + 작은 A4 미리보기)은 React로 옮겼다: src/notes-ui/PageSetupDialog.tsx
 *  (여백 · 줄 간격은 사용자 요청으로 창에서 빼고 서식 막대에 둠)
 *  openPageSetup()        창 열기 → openReactModal('page')
 *  pageSetupInfo()        창이 처음 보여 줄 값 (지금 문서 기준)
 *  applyPageSetup(patch)  적용 → changePageSetting() · syncPageControls()
 *  focusEditor()     본문 맨 앞에 커서
 *  setupEditorDom()  본문 DOM 정리 (쪽 나눔 편집 불가, 글자 크기 span 정리, 끝에 빈 문단 보장)
 * ========================================================================== */
import { $, state } from '../core/base.js';
import { PAGE_NUMS, oneLine } from '../data/storage.js';
import { current, footLabel } from '../core/helpers.js';
import { lineHeightOf } from './page-settings.js';
import { changePageSetting, draft, pageMeta, syncPageControls } from '../editor/editor.js';
import { placeCaret } from '../editor/edit-layout.js';
import { fixFontSpans } from '../editor/font-size.js';
import { toast } from '../share/share-view.js';
import { closeModal, openReactModal } from '../ui/modal.js';

// 머리글 · 바닥글 창 열기 (편집 중일 때만). 창은 React: src/notes-ui/PageSetupDialog.tsx
export function openPageSetup() {
  if (!state.editing) return;
  openReactModal('page');
}
// 창이 처음 보여 줄 값: 지금 문서의 머리글 · 바닥글 · 쪽 번호 + 미리보기에 쓸 여백 · 줄 간격 · 자동 바닥글 글자
export function pageSetupInfo() {
  const m = pageMeta(state.edit);
  return {
    header: m.header || '',
    footer: m.footer, // null = 자동, '' = 없음
    pageNum: m.pageNum,
    blank: !!(current() && current().layout === 'blank'), // 빈 문서면 자동 바닥글 = 첫 줄
    margin: (state.edit && state.edit.margin) || 'normal', // 여백 · 줄 간격은 도구 막대에서 고른 값 (미리보기용)
    lineHeight: lineHeightOf(state.edit),
    autoFoot: footLabel(draft()) || '제목',
  };
}
// 바닥글 값: 자동 = null, 없음 = '', 직접 입력 = 그 글자 (비워 두면 자동)
export function footerValue(mode, text) {
  const t = oneLine(text);
  return mode === 'none' ? '' : mode === 'custom' && t ? t : null;
}
// 창에서 고른 값을 지금 문서에 적용 ({ header, footMode: auto|custom|none, footText, pageNum })
export function applyPageSetup({ header, footMode, footText, pageNum }) {
  changePageSetting({ header: oneLine(header), footer: footerValue(footMode, footText), pageNum: PAGE_NUMS.includes(pageNum) ? pageNum : 'total' });
  syncPageControls();
  closeModal();
  toast('머리글 · 바닥글을 바꿨습니다. 저장해야 남습니다 (Ctrl+S).');
}
// 본문 맨 앞에 커서
export function focusEditor() {
  const b = $('#edBody');
  b.focus({ preventScroll: true });
  placeCaret(b.firstElementChild || b, true);
}
// 편집 본문 DOM 정리: 쪽 나눔 편집 불가, 글자 크기 span 정리, 끝에 빈 문단, 빈 문서 표시
export function setupEditorDom() {
  const b = $('#edBody');
  if (!b) return;
  b.querySelectorAll('.pb').forEach((p) => p.setAttribute('contenteditable', 'false'));
  fixFontSpans();
  const last = b.lastElementChild;
  if (!last || /^(PRE|TABLE|HR|BLOCKQUOTE|UL|OL)$/.test(last.tagName) || last.classList.contains('pb')) {
    const p = document.createElement('p'); p.innerHTML = '<br>'; b.appendChild(p);
  }
  b.classList.toggle('is-empty', !b.textContent.trim() && !b.querySelector('img,table,hr,.pb,li'));
  const t = $('#edTitle');
  if (t && t.tagName !== 'INPUT' && !t.textContent) t.innerHTML = '';
}
