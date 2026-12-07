/* ============================================================================
 *  쪽 나눔 계산과 A4 용지 그리기 (화면 · 출력 공통)
 * ============================================================================
 *  paginate(html, page)  본문을 숨긴 A4 폭에 그려 재고, 장마다 들어갈 블록을 나눈다.
 *                        표 · 목록은 행 · 항목 단위로 나눌 수 있다. 장마다 start = { k, tag, sub }
 *                        (그 장의 첫 블록 번호)를 함께 돌려줘서 편집 화면도 같은 곳에서 나눈다.
 *  renderSheets()        나눈 결과로 A4 용지들(머리글 · 바닥글 · 쪽 번호 포함)을 그린다
 *  fit()                 창 크기에 맞춰 A4 확대 비율을 정한다 (캐러셀은 양옆 장이 조금 보이게)
 *  footerText / pageNumText  바닥글 · 쪽 번호 글자
 *  waitImages()          이미지가 다 불러와져야 높이를 정확히 잴 수 있어서 기다린다
 *
 *  주의: 화면과 출력의 쪽 나눔이 같아야 한다. 여기를 고치면 보기 · 편집 · 출력을 모두 확인할 것.
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, mobile } from '../core/base.js';
import { fragment } from '../lib/sanitize.js';
import { highlightCode } from '../lib/highlight.js';
import { esc } from '../core/helpers.js';
import { outerH } from './measure.js';
import { pageVars } from './page-settings.js';
import { carGo } from '../view/carousel.js';
import { ZOOM_MAX, syncZoomCtl } from './zoom.js';

// 블록을 실제로 배치해 높이를 재고 A4 한 장 본문 높이에 맞게 나눈다. (여백이 좁을수록 한 장에 더 많이 들어감)
// 목록·표·코드 블록은 장을 넘어 이어지고, 소제목은 다음 내용과 같은 장에 붙인다.
export function paginate(html, firstTitle = false, page = {}) {
  const measure = $('#measure');
  $('#metrics').setAttribute('style', pageVars(page)); // 이 문서의 여백·줄 간격으로 잰다
  S.PAGE_H = $('#measureH').getBoundingClientRect().height;
  measure.classList.toggle('first-title', firstTitle); // 빈 문서는 첫 줄이 제목 크기라 높이도 그대로 잰다
  measure.innerHTML = html;
  measure.querySelectorAll(':scope > pre[data-lang]').forEach((pre) => { pre.innerHTML = highlightCode(pre.textContent, pre.dataset.lang); }); // 코드 칸 글자 색 (색만이라 높이는 같다)
  const base = measure.getBoundingClientRect().top;
  const Y = (el) => el.getBoundingClientRect().top - base;
  const pageH = S.PAGE_H - 2;
  const pages = [];
  // start = 장의 첫 블록이 원본의 어디인지 { k: 맨 위 블록 번호, tag, sub: 목록·표를 나눈 경우 행 번호 } (좌우 보기 편집에서 씀)
  let cur = [], hs = [], ys = [], ss = [], used = 0;
  const room = () => pageH - used;
  const add = (node, h, y, src) => { cur.push(node); hs.push(h); ys.push(y); ss.push(src); used += h; };
  const flush = (keepHeading) => {
    let carry = null;
    if (keepHeading && cur.length > 1 && /^H[2-4]$/.test(cur[cur.length - 1].tagName)) carry = [cur.pop(), hs.pop(), ys.pop(), ss.pop()];
    pages.push({ nodes: cur, y: ys.length ? ys[0] : 0, start: ss[0] });
    cur = []; hs = []; ys = []; ss = []; used = 0;
    if (carry) add(...carry);
  };
  const mbOf = (el) => parseFloat(getComputedStyle(el).marginBottom) || 0;

  function splitRows(items, make, extra, onChunk, src) {
    let [chunk, box] = make(), ch = extra, count = 0, cy = 0, cs = null;
    items.forEach((it, j) => {
      const lh = outerH(it);
      if (ch + lh > room() && (count || cur.length)) {
        if (count) { add(chunk, ch, cy, cs); onChunk(count); }
        flush(!count);
        [chunk, box] = make(); ch = extra; count = 0;
      }
      if (!count) { cy = Y(it); cs = { ...src, sub: j }; }
      box.appendChild(it.cloneNode(true)); ch += lh; count++;
    });
    if (count) add(chunk, ch, cy, cs);
  }

  function splitPre(el, src) {
    const lines = el.textContent.split('\n');
    const cs = getComputedStyle(el);
    const mb = parseFloat(cs.marginBottom) || 0;
    const padB = (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
    const y0 = Y(el);
    const probe = el.cloneNode(false);
    measure.appendChild(probe);
    const heightOf = (arr) => { probe.textContent = arr.join('\n') || ' '; return probe.getBoundingClientRect().height + mb; };
    const code = el.textContent;
    const piece = (arr) => { const c = probe.cloneNode(false); c.innerHTML = highlightCode(arr.join('\n') || ' ', el.dataset.lang); c.dataset.code = code; return c; }; // 나눈 조각도 색칠, 복사 버튼은 원래 코드 전체를 복사 (notes-ui/CodeCopy.tsx)
    let i = 0;
    while (i < lines.length) {
      if (heightOf(lines.slice(i, i + 1)) > room() && cur.length) flush(true);
      let n = 1;
      while (i + n < lines.length && heightOf(lines.slice(i, i + n + 1)) <= room()) n++;
      const cy = i ? y0 + heightOf(lines.slice(0, i)) - mb - padB : y0;
      const h = heightOf(lines.slice(i, i + n));
      add(piece(lines.slice(i, i + n)), h, cy, i ? { sub: -1 } : src); // 코드 블록 중간에서 이어지는 장은 브라우저가 나눈다
      i += n;
      if (i < lines.length) flush(false);
    }
    probe.remove();
  }

  for (const [k, el] of [...measure.children].entries()) {
    if (el.classList.contains('pb')) { if (cur.length) flush(false); continue; }
    const h = outerH(el), tag = el.tagName, src = { k, tag };
    if (h <= room()) { add(el.cloneNode(true), h, Y(el), src); continue; }
    if ((tag === 'UL' || tag === 'OL') && el.children.length > 1) {
      let start = tag === 'OL' ? (parseInt(el.getAttribute('start'), 10) || 1) : 1;
      splitRows([...el.children], () => { const c = el.cloneNode(false); if (tag === 'OL') c.setAttribute('start', start); return [c, c]; }, mbOf(el), (n) => { start += n; }, src);
      continue;
    }
    if (tag === 'TABLE' && el.rows.length > 1) {
      const cg = el.querySelector(':scope > colgroup'); // 열 너비는 다음 장으로 이어지는 표에도 그대로
      splitRows([...el.rows], () => { const t = el.cloneNode(false); if (cg) t.appendChild(cg.cloneNode(true)); const tb = document.createElement('tbody'); t.appendChild(tb); return [t, tb]; }, mbOf(el) + 2, () => {}, src);
      continue;
    }
    if (tag === 'PRE' && (h > pageH || room() > pageH * 0.3)) { splitPre(el, src); continue; }
    if (cur.length) flush(true);
    add(el.cloneNode(true), h, Y(el), src);
  }
  if (cur.length || !pages.length) pages.push({ nodes: cur, y: ys.length ? ys[0] : 0, start: ss[0] });
  const pending = [...measure.querySelectorAll('img')].some((img) => !img.complete);
  const count = measure.children.length;
  measure.innerHTML = '';
  return { pages, pending, count };
}

// 이미지가 아직 로드되지 않아 높이를 모르면, 로드된 뒤 한 번 더 계산한다
export function waitImages(html, cb) {
  const srcs = [...fragment(html).querySelectorAll('img')].map((i) => i.getAttribute('src'));
  Promise.all(srcs.map((s) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = s; }))).then(cb);
}

// 쪽 번호 모양: total "1 / 3", plain "1", dash "- 1 -", none 없음
export function pageNumText(fmt, i, total) { return ({ plain: `${i}`, dash: `- ${i} -`, none: '' })[fmt] ?? `${i} / ${total}`; }
// 바닥글 왼쪽 글자: null이면 자동(title = 문서 제목, 빈 문서는 첫 줄), 그 밖에는 직접 입력한 글자('' = 없음)
export function footerText(page, title) { return (page && page.footer !== null && page.footer !== undefined ? page.footer : title || ''); }

// 나눈 장들을 A4 용지로 그린다 (머리글 · 바닥글 · 쪽 번호 포함)
export function renderSheets(container, pages, title, firstTitle = false, page = {}) {
  container.innerHTML = '';
  const left = footerText(page, title);
  pages.forEach(({ nodes }, i) => {
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.setAttribute('style', pageVars(page)); // 여백·줄 간격
    const body = document.createElement('div');
    body.className = 'sheet-body paper-flow' + (firstTitle && i === 0 ? ' first-title' : '');
    nodes.forEach((n) => body.appendChild(n));
    sheet.appendChild(body);
    if (page.header) {
      const head = document.createElement('div');
      head.className = 'sheet-head';
      head.textContent = page.header;
      sheet.appendChild(head);
    }
    const num = pageNumText(page.pageNum, i + 1, pages.length);
    if (left || num) {
      const foot = document.createElement('div');
      foot.className = 'sheet-foot';
      if (page.pageNum === 'dash' && !left) { foot.style.justifyContent = 'center'; foot.innerHTML = `<span>${esc(num)}</span>`; } // "- 1 -"만 있으면 가운데
      else foot.innerHTML = `<span>${esc(left)}</span><span>${esc(num)}</span>`;
      sheet.appendChild(foot);
    }
    container.appendChild(sheet);
  });
}

// 작업 영역 너비에 맞게 A4 용지 크기(zoom)를 정한다 (인쇄에는 영향 없음)
// 사용자가 고른 배율(S.zoom, page/zoom.js)이 있으면 그 크기로, 없으면 화면에 맞춘다(최대 100%)
export function fit() {
  let shown = false, max = ZOOM_MAX; // 오른쪽 아래 크기 버튼에 알릴 것 (#main의 용지 기준)
  document.querySelectorAll('.desk .sheets').forEach((sheets) => {
    if (sheets.classList.contains('edit-wrap') && mobile()) { sheets.style.zoom = 1; return; } // 휴대폰 편집: 용지 폭이 화면에 맞춰 글이 다시 흐른다
    const desk = sheets.parentElement;
    const cs = getComputedStyle(desk);
    const avail = desk.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (avail <= 0) return;
    const inMain = !!sheets.closest('#main .workspace');
    let z;
    if (!sheets.classList.contains('side')) { // 아래로 보기 · 한 장으로 편집: 화면보다 크면 옆으로 스크롤
      z = S.zoom ?? Math.min(1, avail / S.SHEET_W);
      sheets.style.zoom = z;
    } else {
      // 캐러셀: 양옆에 앞 · 뒤 장이 peek만큼 보이게 지금 장 크기를 정하고, 첫 장 · 마지막 장도 가운데 올 수 있게 양옆 여유를 둔다
      // 고른 배율이 있으면 그 크기로. 단 옆으로 스크롤할 수 없어서 화면 폭(avail)보다 크게는 안 된다
      const m = mobile(), peek = m ? 18 : 56, gap = m ? 10 : 28;
      const cap = avail / S.SHEET_W;
      z = S.zoom != null ? Math.max(0.2, Math.min(S.zoom, cap)) : Math.max(0.2, Math.min(1, (avail - 2 * (peek + gap)) / S.SHEET_W));
      sheets.style.zoom = z;
      sheets.style.setProperty('--side-pad', Math.max(0, (avail / z - S.SHEET_W) / 2).toFixed(1) + 'px');
      sheets.style.setProperty('--side-gap', (gap / z).toFixed(1) + 'px');
      if (inMain) max = cap;
      carGo(S.carIdx, false);
    }
    if (inMain) { S.zoomNow = z; shown = true; }
  });
  syncZoomCtl(shown, max);
}
