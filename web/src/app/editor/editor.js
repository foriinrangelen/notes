/* ============================================================================
 *  편집 상태 기본 함수
 * ============================================================================
 *  draft()             편집 중인 내용(제목 · 본문 · 쪽 설정)을 note 모양으로
 *  pageMeta / sameMeta 머리글 · 바닥글 · 쪽 번호 값 꺼내기 · 비교
 *  editorOpen()        편집 본문(#edBody)이 화면에 있는지
 *  changePageSetting() 여백 · 줄 간격 · 머리글 등을 바꾸고 편집 용지에 바로 반영
 *  syncPageControls()  막대의 여백 · 줄 간격 고르기를 지금 문서 값에 맞춤
 *  updateEdHead()      편집 용지 위쪽에 머리글 미리 보여 주기
 *  편집 중인 값은 core/base.js의 state.edit에 있다.
 * ========================================================================== */
import { $, state } from '../core/base.js';
import { sanitizeHtml } from '../lib/sanitize.js';
import { current } from '../core/helpers.js';
import { lineHeightOf, pageVars } from '../page/page-settings.js';
import { updatePreview } from './edit-layout.js';

/* ---------- Editor ---------- */
export function draft() {
  const t = $('#edTitle');
  const title = t ? (t.tagName === 'INPUT' ? t.value : t.textContent).replace(/\s+/g, ' ').trim() : '';
  const layout = current() ? current().layout : 'doc';
  const html = sanitizeHtml($('#edBody').innerHTML);
  const e = state.edit || {};
  return { title, html, layout, margin: e.margin || 'normal', lineHeight: lineHeightOf(e), ...pageMeta(e), updatedAt: Date.now() };
}
// 머리글·바닥글·쪽 번호 (문서마다)
export function pageMeta(p) { return ({ header: (p && p.header) || '', footer: p && p.footer !== undefined ? p.footer : null, pageNum: (p && p.pageNum) || 'total' }); }
// 머리글 · 바닥글 · 쪽 번호가 같은지
export function sameMeta(a, b) { return a.header === b.header && a.footer === b.footer && a.pageNum === b.pageNum; }
// 편집 본문이 화면에 있는지
export function editorOpen() { return !!$('#edBody'); }
// 막대의 여백 · 줄 간격 고르기를 지금 문서 값에 맞춘다
export function syncPageControls() {
  if ($('#marginSel')) $('#marginSel').value = (state.edit && state.edit.margin) || 'normal';
  if ($('#lhSel')) $('#lhSel').value = String(lineHeightOf(state.edit));
}
// 여백·줄 간격·머리글을 바꾸면 편집 용지에 바로 반영하고 쪽 나눔을 다시 계산한다 (저장은 Ctrl+S / 저장 버튼)
export function changePageSetting(patch) {
  state.edit = { ...state.edit, ...patch };
  const paper = $('#editPaper');
  if (paper) paper.setAttribute('style', pageVars(state.edit));
  updateEdHead();
  updatePreview();
  if ($('#edBody')) $('#edBody').focus({ preventScroll: true });
}
// 서식 편집 용지 위쪽 여백에 머리글을 미리 보여 준다
export function updateEdHead() {
  const h = $('#edHead');
  if (!h) return;
  h.textContent = (state.edit && state.edit.header) || '';
  h.hidden = !h.textContent;
}
