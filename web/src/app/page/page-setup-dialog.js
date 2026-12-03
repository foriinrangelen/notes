import { $, state } from '../core/base.js';
import { PAGE_NUMS, oneLine } from '../data/storage.js';
import { current, esc, footLabel } from '../core/helpers.js';
import { MARGINS, lineHeightOf } from './page-settings.js';
import { footerText, pageNumText } from './paginate.js';
import { changePageSetting, draft, pageMeta, syncPageControls } from '../editor/editor.js';
import { placeCaret } from '../editor/edit-layout.js';
import { fixFontSpans } from '../editor/font-size.js';
import { toast } from '../share/share-view.js';
import { closeModal, openModal } from '../ui/modal.js';

/* 쪽 설정 창: 여백 · 줄 간격 · 머리글 · 바닥글 · 쪽 번호를 한곳에서 정한다.
   오른쪽 작은 A4 그림이 고르는 대로 바로 바뀌어서 결과를 미리 볼 수 있다.
   적용하면 편집 용지에 바로 반영되고, 저장은 Ctrl+S / 저장 버튼 */
export function openPageSetup() {
  if (!state.editing) return;
  $('#pop').hidden = true;
  const m = pageMeta(state.edit);
  const blank = current() && current().layout === 'blank';
  const seg = (name, items, cur) => `<div class="opt-seg" role="radiogroup" data-seg="${name}">${items.map(([v, label, sub]) =>
    `<button type="button" role="radio" data-v="${v}" aria-checked="${String(v) === String(cur)}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`;
  openModal({
    title: '머리글 · 바닥글', width: 560, kind: 'page',
    body: `
        <div class="ps">
          <div class="ps-form">
            <label class="form-row">머리글 <small>각 장 위쪽 가운데</small>
              <input class="field" id="psHeader" maxlength="100" placeholder="비우면 없음" value="${esc(m.header)}" autocomplete="off"></label>
            <div class="form-row">바닥글 <small>각 장 아래쪽 왼쪽</small>
              ${seg('foot', [['auto', '자동', blank ? '첫 줄' : '제목'], ['custom', '직접 입력'], ['none', '없음']], m.footer === null ? 'auto' : m.footer === '' ? 'none' : 'custom')}
              <input class="field" id="psFooter" maxlength="100" placeholder="바닥글에 넣을 글자" value="${esc(m.footer || '')}" autocomplete="off" aria-label="바닥글 글자"></div>
            <div class="form-row">쪽 번호 <small>각 장 아래쪽 오른쪽</small>
              ${seg('num', [['total', '1 / 3'], ['plain', '1'], ['dash', '- 1 -'], ['none', '없음']], m.pageNum)}</div>
          </div>
          <div class="ps-preview" aria-hidden="true"><div class="ps-sheet" id="psSheet"></div><span>미리보기</span></div>
        </div>`,
    foot: '<span class="hint">적용한 뒤 저장해야 남습니다 (Ctrl+S)</span><button class="btn" data-modal-close>취소</button><button class="btn primary" data-ps="ok">적용</button>',
    onClick: (t) => {
      const b = t.closest('.opt-seg button');
      if (b) {
        b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        drawPagePreview(); // 입력 칸이 보이게 된 뒤에 초점을 옮긴다
        if (b.closest('[data-seg="foot"]') && b.dataset.v === 'custom') $('#psFooter').focus();
        return;
      }
      if (t.closest('[data-ps="ok"]')) applyPageSetup();
    },
  });
  $('#modalBody').addEventListener('input', drawPagePreview);
  drawPagePreview();
}
// 창에서 지금 고른 값
function readPageSetup() {
  const pick = (name) => { const b = $(`[data-seg="${name}"] [aria-checked="true"]`); return b ? b.dataset.v : null; };
  const mode = pick('foot'), custom = oneLine($('#psFooter').value);
  return {
    margin: (state.edit && state.edit.margin) || 'normal', // 여백 · 줄 간격은 도구 막대에서 고른 값 (미리보기용)
    lineHeight: lineHeightOf(state.edit),
    header: oneLine($('#psHeader').value),
    footer: mode === 'auto' || (mode === 'custom' && !custom) ? null : mode === 'none' ? '' : custom,
    footMode: mode,
    pageNum: PAGE_NUMS.includes(pick('num')) ? pick('num') : 'total',
  };
}
// 작은 A4 그림: 여백만큼 안쪽에 본문 줄(줄 간격만큼 띄움), 위에 머리글, 아래에 바닥글·쪽 번호
function drawPagePreview() {
  const box = $('#psSheet');
  if (!box) return;
  const p = readPageSetup();
  $('#psFooter').hidden = p.footMode !== 'custom';
  const W = 150, scale = W / 210, pad = MARGINS[p.margin] * scale;
  const left = footerText(p, footLabel(draft()) || '제목');
  const num = pageNumText(p.pageNum, 1, 3);
  const lines = [];
  const gap = 3.2 * p.lineHeight;
  for (let y = 0; y + 2 < 212 - pad * 2 - 12; y += gap) lines.push(`<i style="top:${y.toFixed(1)}px;width:${[100, 94, 98, 72, 100, 88][lines.length % 6]}%"></i>`);
  box.style.setProperty('--pad', pad.toFixed(1) + 'px');
  box.innerHTML = `
      ${p.header ? `<div class="ps-head">${esc(p.header)}</div>` : ''}
      <div class="ps-body">${lines.join('')}</div>
      ${left || num ? `<div class="ps-foot${p.pageNum === 'dash' && !left ? ' c' : ''}"><span>${esc(left)}</span><span>${esc(num)}</span></div>` : ''}`;
}
export function applyPageSetup() {
  const { footMode, ...patch } = readPageSetup();
  changePageSetting(patch);
  syncPageControls();
  closeModal();
  toast('머리글 · 바닥글을 바꿨습니다. 저장해야 남습니다 (Ctrl+S).');
}
export function focusEditor() {
  const b = $('#edBody');
  b.focus({ preventScroll: true });
  placeCaret(b.firstElementChild || b, true);
}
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
