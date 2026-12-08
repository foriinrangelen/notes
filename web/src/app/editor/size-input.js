/* ============================================================================
 *  글자 크기 · 줄 간격 직접 입력 칸
 * ============================================================================
 *  서식 막대의 글자 크기(#sizeInp) · 줄 간격(#lhInp) 칸은 숫자를 직접 치고 Enter로 바꾼다.
 *  칸 오른쪽 ▾를 누르면 예전처럼 목록에서 고른다 (투명한 <select> #sizeSel · #lhSel를 칸 전체에 깔아 둠, editor/toolbar.js numCombo).
 *  - Enter        입력한 값 적용 (범위를 넘으면 끝 값으로 맞추고 알림) → 커서는 본문으로 돌아간다
 *  - Esc          입력을 취소하고 본문으로 (편집 취소로 넘어가지 않게 이벤트를 여기서 멈춘다)
 *  - ↑ / ↓        목록의 다음 · 앞 값으로 바로 적용 (입력 칸에 그대로 머문다)
 *  막대의 − / + 버튼: 글자 크기는 font-size.js sizeStep(), 여백 · 줄 간격은 여기 pageStep()
 *  - 다른 곳 클릭  적용하지 않고 지금 값으로 되돌린다
 *  지금 값 표시: 글자 크기는 quick-input.js updateToolbarState(), 줄 간격은 editor.js syncPageControls().
 *  주의: 범위(PT_MIN~PT_MAX, LH_MIN~LH_MAX)는 core/base.js · page/page-settings.js, 서버 clampLineHeight와 같아야 한다.
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, FONT_SIZES, PT_MAX, PT_MIN, main, state } from '../core/base.js';
import { LH_MAX, LH_MIN, LINE_HEIGHTS, MARGIN_ORDER, lhText, lineHeightOf } from '../page/page-settings.js';
import { applyFontSize, currentPt } from './font-size.js';
import { changePageSetting } from './editor.js';
import { restoreRange } from './edit-layout.js';
import { toast } from '../share/share-view.js';

// 칸마다: 목록 · 범위 · 반올림 단위 · 지금 값 · 적용 · 표시 글자
const FIELDS = {
  sizeInp: {
    list: FONT_SIZES, min: PT_MIN, max: PT_MAX, step: 0.5, unit: 'pt', topic: '글자 크기는', example: '13',
    now: () => currentPt(),
    apply: (v) => applyFontSize(v),
    text: (v) => String(v),
  },
  lhInp: {
    list: LINE_HEIGHTS, min: LH_MIN, max: LH_MAX, step: 0.01, unit: '', topic: '줄 간격은', example: '1.6',
    now: () => lineHeightOf(state.edit),
    apply: (v) => { changePageSetting({ lineHeight: v }); restoreRange(); },
    text: lhText,
  },
};
const fieldOf = (el) => el && el.classList && el.classList.contains('tb-num') ? FIELDS[el.id] : null;

// 입력 글자 → 숫자 ("12pt", "1,5"도 받는다). 숫자가 아니면 NaN
function parseNum(s) { return parseFloat(String(s).trim().replace(',', '.').replace(/pt$/i, '')); }
// 범위 안으로 + 반올림 단위로
function tidy(f, v) { return Math.round(Math.min(f.max, Math.max(f.min, v)) / f.step) * f.step; }
// 소수 오차 없이 (0.1+0.2 같은 값) 비교 · 표시
const fix = (v) => Math.round(v * 100) / 100;

// 칸에 지금 값을 다시 보여 준다 (입력 취소)
export function showNow(inp) {
  const f = fieldOf(inp);
  if (!f) return;
  const v = f.now();
  inp.value = v ? f.text(v) : '';
  const sel = inp.parentNode.querySelector('select');
  if (sel) sel.value = v && f.list.includes(v) ? String(v) : '';
}

// 입력한 값을 적용
function commit(inp) {
  const f = fieldOf(inp), raw = inp.value.trim();
  if (!raw) { showNow(inp); restoreRange(); return; }
  const n = parseNum(raw);
  if (!Number.isFinite(n)) { showNow(inp); inp.select(); toast(`숫자를 입력하세요 (예: ${f.example})`); return; }
  const v = fix(tidy(f, n));
  if (n < f.min || n > f.max) toast(`${f.topic} ${f.text(f.min)}~${f.text(f.max)}${f.unit} 사이만 됩니다 → ${f.text(v)}${f.unit}`);
  f.apply(v);
  showNow(inp);
}

// 목록에서 cur 다음(+1) · 앞(-1) 값 (목록에 없는 값이면 가장 가까운 큰 · 작은 값). 없으면 undefined
export function nextIn(list, cur, dir) {
  return dir > 0 ? list.find((x) => x > cur + 1e-9) : [...list].reverse().find((x) => x < cur - 1e-9);
}

// 막대의 − / + 버튼 (data-fmt lhDown · lhUp · marginDown · marginUp → editor/table.js onFmt)
// 줄 간격은 목록의 앞 · 다음 값, 여백은 좁게 · 넓게 (MARGIN_ORDER). 끝이면 버튼이 꺼져 있다 (editor.js syncPageControls)
export function pageStep(kind, dir) {
  if (kind === 'margin') {
    const k = MARGIN_ORDER[MARGIN_ORDER.indexOf((state.edit && state.edit.margin) || 'normal') + dir];
    if (k) changePageSetting({ margin: k });
  } else {
    const next = nextIn(LINE_HEIGHTS, lineHeightOf(state.edit), dir);
    if (next !== undefined) changePageSetting({ lineHeight: next });
  }
  restoreRange();
}

// ↑ / ↓: 목록의 다음 · 앞 값으로 바로 적용하고 칸에 머문다
function step(inp, dir) {
  const f = fieldOf(inp);
  const typed = parseNum(inp.value);
  const cur = Number.isFinite(typed) ? typed : f.now() || f.list[0];
  const next = nextIn(f.list, cur, dir);
  if (next === undefined) return;
  f.apply(next);
  // 적용하면서 본문으로 간 커서(선택 범위)를 기억해 두고 칸으로 돌아온다 (다음 ↑ / ↓도 같은 글자에)
  const s = getSelection(), b = $('#edBody');
  if (b && s.rangeCount && b.contains(s.anchorNode)) S.savedRange = s.getRangeAt(0).cloneRange();
  inp.focus();
  showNow(inp);
  inp.select();
}

main.addEventListener('keydown', (e) => {
  const inp = e.target, f = fieldOf(inp);
  if (!f || e.isComposing) return;
  if (e.key === 'Enter') { e.preventDefault(); commit(inp); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); showNow(inp); restoreRange(); }
  else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); step(inp, e.key === 'ArrowUp' ? 1 : -1); }
});
// 칸에 들어가면 글자 전체 선택 (바로 새 값을 칠 수 있게). 마우스로 눌렀을 때 mouseup이 선택을 풀지 않게 한 번 막는다
let justFocused = null;
main.addEventListener('focusin', (e) => { if (fieldOf(e.target)) { e.target.select(); justFocused = e.target; } });
main.addEventListener('mouseup', (e) => { if (e.target === justFocused) e.preventDefault(); justFocused = null; });
// 다른 곳으로 나가면 적용하지 않고 지금 값으로
main.addEventListener('focusout', (e) => { if (fieldOf(e.target)) showNow(e.target); });

// ▾ 목록에서 고르기
main.addEventListener('change', (e) => {
  if (e.target.id === 'sizeSel') applyFontSize(parseFloat(e.target.value));
  if (e.target.id === 'lhSel') { changePageSetting({ lineHeight: parseFloat(e.target.value) }); restoreRange(); }
  if (e.target.id === 'sizeSel' || e.target.id === 'lhSel') showNow(e.target.parentNode.querySelector('.tb-num'));
});
