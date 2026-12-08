/* ============================================================================
 *  HTML 정리 (허용한 태그 · 속성 · 스타일만 남기기)
 * ============================================================================
 *  붙여넣기 · 저장 · 불러오기 때 본문 HTML을 이 함수로 거른다. 스크립트 · 이벤트 속성 등은 버린다.
 *  남기는 것: 문단 · 제목 · 목록 · 표 · 이미지 · 링크 · 글자색/형광펜 · 글자 크기 · 정렬 · 내어쓰기 등
 *    sanitizeHtml(html)  정리한 HTML 글자
 *    fragment / htmlText / isEmptyHtml / canon  HTML 조각 · 글자만 · 비었는지 · 비교용 모양
 *    hangOf / setHang    내어쓰기(padding-left + 음수 text-indent 짝) 읽기 · 쓰기
 *    imgWidthPct         이미지 너비(%)
 *
 *  주의: 편집기에 새 서식을 추가하면 여기서도 그 태그 · 스타일을 허용해야 저장된다.
 *        data-pgbreak 같은 화면용 표시는 일부러 남기지 않는다 (저장되면 안 됨).
 *        코드 칸(PRE)은 글자만 남기고(색 span 버림) data-lang(bash · ts)만 둔다. 끝의 줄바꿈은 지운다.
 * ========================================================================== */
import { toPt } from '../core/base.js';
import { codeLangOf } from './highlight.js';

/* ---------- HTML sanitizer ---------- */
const DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|TITLE|NOSCRIPT|TEMPLATE|SVG|MATH|FORM|INPUT|BUTTON|SELECT|TEXTAREA|CANVAS|VIDEO|AUDIO|HEAD)$/;
const BLOCK = /^(P|H2|H3|H4|UL|OL|BLOCKQUOTE|PRE|HR|TABLE|DIV)$/;
const KEEP = /^(P|BR|H2|H3|H4|STRONG|EM|U|S|SPAN|A|UL|OL|LI|BLOCKQUOTE|PRE|CODE|HR|TABLE|COLGROUP|COL|THEAD|TBODY|TR|TH|TD|IMG|SUB|SUP)$/;
const MAP = { H1: 'H2', H5: 'H4', H6: 'H4', B: 'STRONG', I: 'EM', STRIKE: 'S', DEL: 'S', INS: 'U', FONT: 'SPAN', MARK: 'SPAN' };
const nums = (v) => (v.match(/[\d.]+/g) || []).map(Number);

// 글자색 넣기 (기본 글자색과 비슷한 검정 계열이면 버린다)
function setColor(el, v) {
  el.style.color = v;
  const n = nums(el.style.color);
  if (n.length >= 3 && n[0] < 60 && n[1] < 60 && n[2] < 60) el.style.removeProperty('color'); // 기본 글자색과 같으면 버린다
}
// 형광펜(배경색) 넣기 (투명 · 흰색이면 버린다)
function setBg(el, v) {
  el.style.backgroundColor = v;
  const n = nums(el.style.backgroundColor);
  if (/transparent/.test(el.style.backgroundColor) || (n.length === 4 && n[3] === 0) || (n.length >= 3 && n[0] > 245 && n[1] > 245 && n[2] > 245)) {
    el.style.removeProperty('background-color');
  }
}

// src의 자식들을 정리해서 dst에 붙인다
function cleanChildren(src, dst, inPre) { for (const ch of [...src.childNodes]) cleanNode(ch, dst, inPre); }
// 노드 하나 정리: 허용한 태그 · 속성 · 스타일만 새 요소로 옮긴다
function cleanNode(node, dst, inPre) {
  if (node.nodeType === 3) { dst.appendChild(document.createTextNode(node.nodeValue)); return; }
  if (node.nodeType !== 1) return;
  let tag = node.tagName.toUpperCase();
  if (DROP.test(tag)) return;
  if (inPre) { // 코드 블록 안은 텍스트만 남긴다
    if (tag === 'BR') dst.appendChild(document.createTextNode('\n'));
    else cleanChildren(node, dst, true);
    return;
  }
  if (tag === 'DIV' && node.classList.contains('pb')) { const d = document.createElement('div'); d.className = 'pb'; dst.appendChild(d); return; }
  if (tag === 'DIV') {
    const hasBlock = [...node.children].some((c) => /^(P|H[1-6]|UL|OL|BLOCKQUOTE|PRE|HR|TABLE|DIV|SECTION|ARTICLE|FIGURE|HEADER|FOOTER|MAIN|NAV|ASIDE)$/.test(c.tagName));
    if (hasBlock || /^(LI|TD|TH|P|BLOCKQUOTE)$/.test(dst.tagName || '')) { cleanChildren(node, dst, false); if (!hasBlock && dst.tagName && node.nextSibling) dst.appendChild(document.createElement('br')); return; }
    tag = 'P';
  }
  if ((tag === 'B' || tag === 'STRONG') && /^(normal|[1-4]00)$/.test(node.style.fontWeight)) { cleanChildren(node, dst, false); return; }
  const srcTag = tag;
  tag = MAP[tag] || tag;
  if (!KEEP.test(tag)) { cleanChildren(node, dst, false); return; }

  let href = '', src = '';
  if (tag === 'A') {
    href = (node.getAttribute('href') || '').trim();
    if (!/^(https?:|mailto:)/i.test(href)) { cleanChildren(node, dst, false); return; }
  }
  if (tag === 'IMG') {
    src = (node.getAttribute('src') || '').trim();
    // data: 이미지(예전 방식), 이미지 저장소에 올린 이미지(/img/<id>), 외부 https 이미지만
    if (!/^(data:image\/(png|jpe?g|gif|webp);base64,|https?:\/\/|\/img\/[A-Za-z0-9_-]{20,40}$)/i.test(src)) return;
  }

  const el = document.createElement(tag);
  if (tag === 'A') { el.setAttribute('href', href); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
  if (tag === 'IMG') {
    el.setAttribute('src', src);
    el.setAttribute('alt', node.getAttribute('alt') || '');
    const w = parseInt(node.getAttribute('width'), 10), h = parseInt(node.getAttribute('height'), 10);
    if (w > 0 && h > 0 && w < 10000 && h < 10000) { el.setAttribute('width', w); el.setAttribute('height', h); }
    const pct = imgWidthPct(node); // 크기조절로 정한 너비(본문 너비 대비 %)
    if (pct) el.style.width = pct + '%';
  }
  if (tag === 'OL') { const s = parseInt(node.getAttribute('start'), 10); if (s > 1) el.setAttribute('start', s); }
  if (tag === 'PRE') { // 코드 칸 언어 (bash · ts만). 다른 곳에서 붙여넣은 class="language-…"도 알아본다
    const lang = codeLangOf(node.getAttribute('data-lang')) || codeLangOf((/\b(?:language|lang)-([\w+#.-]+)/.exec(node.className + ' ' + ((node.querySelector('code') || {}).className || '')) || [])[1]);
    if (lang) el.setAttribute('data-lang', lang);
  }
  // 표 열 너비: <colgroup>은 표 바로 아래에서만, <col>은 width:N%만 남긴다
  if (tag === 'COLGROUP' && dst.tagName !== 'TABLE') return;
  if (tag === 'COL') {
    if (dst.tagName !== 'COLGROUP') return;
    const m = /^(\d{1,3}(?:\.\d+)?)%$/.exec(node.style.width || '');
    if (m && +m[1] >= 2 && +m[1] <= 98) el.style.width = (Math.round(+m[1] * 10) / 10) + '%';
    dst.appendChild(el);
    return;
  }
  if (tag === 'UL' && node.classList.contains('checklist')) el.className = 'checklist';
  if (tag === 'LI' && node.getAttribute('data-checked') === 'true') el.setAttribute('data-checked', 'true');
  if (tag === 'TD' || tag === 'TH') {
    for (const a of ['colspan', 'rowspan']) { const v = parseInt(node.getAttribute(a), 10); if (v > 1 && v <= 20) el.setAttribute(a, v); }
  }
  // 색상과 정렬만 남긴다
  const st = node.style;
  if (st) {
    if (st.color) setColor(el, st.color);
    if (st.backgroundColor) setBg(el, st.backgroundColor);
    if ((BLOCK.test(tag) || /^(LI|TD|TH)$/.test(tag)) && /^(left|center|right|justify)$/.test(st.textAlign)) el.style.textAlign = st.textAlign;
    if (/^(P|H2|H3|H4)$/.test(tag)) setHang(el, hangOf(node)); // 내어쓰기 (Shift+Tab)
    if (tag === 'SPAN' && st.fontSize) { const pt = toPt(st.fontSize); if (pt) el.style.fontSize = pt + 'pt'; }
  }
  if (srcTag === 'FONT' && node.getAttribute('color')) setColor(el, node.getAttribute('color'));
  if (srcTag === 'MARK' && !el.style.backgroundColor) el.style.backgroundColor = '#fff3a0';

  if (tag === 'SPAN') { // 다른 편집기에서 붙여넣은 굵게/기울임 스타일을 태그로 바꾼다
    const wraps = [];
    const fw = st.fontWeight;
    if (fw === 'bold' || parseInt(fw, 10) >= 600) wraps.push('STRONG');
    if (st.fontStyle === 'italic') wraps.push('EM');
    const td = st.textDecorationLine || st.textDecoration || '';
    if (td.includes('underline')) wraps.push('U');
    if (td.includes('line-through')) wraps.push('S');
    let inner = el.getAttribute('style') ? el : null, top = inner;
    for (const W of wraps) { const w = document.createElement(W); if (top) w.appendChild(top); else inner = w; top = w; }
    if (!top) { cleanChildren(node, dst, false); return; }
    cleanChildren(node, inner, false);
    dst.appendChild(top);
    return;
  }
  if (tag === 'COLGROUP') { for (const c of node.children) if (c.tagName === 'COL') cleanNode(c, el, false); dst.appendChild(el); return; }
  if (!/^(IMG|HR|BR)$/.test(tag)) cleanChildren(node, el, tag === 'PRE');
  if (tag === 'PRE' && /\n$/.test(el.textContent)) el.textContent = el.textContent.replace(/\n+$/, ''); // 편집 중 끝 표시 "\n"은 저장하지 않는다 (editor/code-block.js)
  dst.appendChild(el);
}
// 최상위에 떠 있는 글자와 인라인 요소를 문단으로 감싼다 (쪽 나눔은 블록 단위로 계산하므로)
function normalizeTop(root) {
  let p = null;
  for (const n of [...root.childNodes]) {
    if (n.nodeType === 1 && BLOCK.test(n.tagName)) { p = null; continue; }
    if (n.nodeType === 1 && n.tagName === 'LI') { const ul = document.createElement('ul'); root.insertBefore(ul, n); ul.appendChild(n); p = null; continue; }
    if (n.nodeType === 3 && !n.nodeValue.trim() && !p) { n.remove(); continue; }
    if (!p) { p = document.createElement('p'); root.insertBefore(p, n); }
    p.appendChild(n);
  }
}
// 내어쓰기(Shift+Tab): "padding-left: Xmm; text-indent: -Xmm" 짝으로만 남긴다 (둘째 줄부터 X만큼 들어감)
export function hangOf(el) {
  const st = el.style || {};
  const a = /^(\d{1,3}(?:\.\d+)?)mm$/.exec(st.paddingLeft || ''), b = /^-(\d{1,3}(?:\.\d+)?)mm$/.exec(st.textIndent || '');
  if (!a || !b || +a[1] !== +b[1]) return 0;
  return +a[1] >= 1 && +a[1] <= 150 ? +a[1] : 0;
}
// 내어쓰기 넣기/빼기 (padding-left + 음수 text-indent 짝, mm)
export function setHang(el, mm) {
  if (mm) { const v = Math.round(mm * 10) / 10; el.style.paddingLeft = v + 'mm'; el.style.textIndent = -v + 'mm'; }
  else { el.style.removeProperty('padding-left'); el.style.removeProperty('text-indent'); if (!el.getAttribute('style')) el.removeAttribute('style'); }
}
// 이미지 너비는 '본문 너비 대비 %'로만 저장한다 → 여백을 바꿔도 비율이 유지되고 화면·쪽 나눔·출력이 같다
export function imgWidthPct(img) {
  const m = /^(\d{1,3}(?:\.\d+)?)%$/.exec((img.style && img.style.width) || '');
  if (!m) return 0;
  const v = Math.round(parseFloat(m[1]));
  return v >= 5 && v <= 100 ? v : 0;
}
// HTML 정리. wrap이면 맨 위의 글자를 <p>로 감싼다
export function sanitizeHtml(html, wrap = true) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const out = document.createElement('div');
  cleanChildren(tpl.content, out, false);
  if (wrap) normalizeTop(out);
  return out.innerHTML;
}
// HTML 글자 → DOM 조각 (화면에 붙이지 않음)
export function fragment(html) { const t = document.createElement('template'); t.innerHTML = html; return t.content; }
// HTML의 글자만
export function htmlText(html) { return fragment(html).textContent; }
// 글자 · 이미지 · 표 · 구분선 · 쪽 나눔이 하나도 없으면 true
export function isEmptyHtml(html) { const f = fragment(html); return !f.textContent.trim() && !f.querySelector('img,table,hr,.pb'); }
// 비교용 HTML (빈 문서는 "", 끝의 빈 문단 제거)
export function canon(html) { return (isEmptyHtml(html) ? '' : html.replace(/(<p><br><\/p>\s*)+$/, '')); }
