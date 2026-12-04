/* ============================================================================
 *  마크다운 → HTML (예전 데이터 · 가져오기용)
 * ============================================================================
 *  편집기는 서식 편집 하나뿐이지만, 예전에 마크다운으로 쓴 note(body 칸)나
 *  마크다운 백업을 불러올 때 HTML로 바꾸는 데 쓴다 (data/storage.js sanitizeNote).
 * ========================================================================== */
/* ---------- 마크다운 → HTML ----------
   기본 마크다운 + 표(GFM) + 체크리스트 + 취소선 + \newpage(쪽 나눔).
   색·밑줄·정렬처럼 마크다운에 없는 서식은 HTML 태그를 그대로 쓸 수 있고, 결과는 항상 sanitizeHtml을 거친다. */
const escMd = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 한 줄 안의 마크다운(굵게 · 기울임 · 코드 · 링크 …) → HTML
function mdInline(s) {
  const ph = [];
  const hold = (html) => { ph.push(html); return '\u0000' + (ph.length - 1) + '\u0000'; };
  s = s.replace(/`([^`]+)`/g, (m, c) => hold('<code>' + escMd(c) + '</code>'));
  s = s.replace(/\\([\\`*_\[\]~|#>!+.\-])/g, (m, c) => hold(escMd(c)));
  s = s.replace(/!\[([^\]]*)\]\(([^\s)]+)\)/g, (m, a, src) => hold(`<img src="${escMd(src)}" alt="${escMd(a)}">`));
  s = s.replace(/\[([^\]]+)\]\(([^\s)]+)\)/g, (m, t, href) => `<a href="${escMd(href)}">${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
       .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
       .replace(/~~([^~]+)~~/g, '<s>$1</s>');
  return s.replace(/\u0000(\d+)\u0000/g, (m, k) => ph[k]);
}
// 목록 줄들 → 들여쓰기에 맞춘 <ul>/<ol> (체크리스트 포함)
function mdList(items) {
  let i = 0;
  const rec = (base) => {
    const lis = [];
    const ord = items[i].ord, start = items[i].num;
    while (i < items.length && items[i].ind >= base) {
      const it = items[i];
      if (it.ind > base) { // 더 깊이 들여쓴 줄은 바로 위 항목의 하위 목록
        const sub = rec(it.ind);
        if (lis.length) lis[lis.length - 1].sub += sub; else lis.push({ text: '', task: null, sub });
        continue;
      }
      i++;
      const m = it.text.match(/^\[( |x)\]\s+(.*)$/i);
      lis.push({ text: m ? m[2] : it.text, task: m ? m[1].toLowerCase() === 'x' : null, sub: '' });
    }
    const check = !ord && lis.every((l) => l.task !== null);
    const tag = ord ? 'ol' : 'ul';
    const attr = ord && start > 1 ? ` start="${start}"` : check ? ' class="checklist"' : '';
    return `<${tag}${attr}>` + lis.map((l) => {
      const text = check || l.task === null ? l.text : (l.task ? '☑ ' : '☐ ') + l.text;
      return `<li${check && l.task ? ' data-checked="true"' : ''}>${mdInline(text)}${l.sub}</li>`;
    }).join('') + `</${tag}>`;
  };
  return rec(items[0].ind);
}
// 마크다운 글 → HTML
export function mdToHtml(src) {
  const lines = String(src).replace(/\r/g, '').split('\n');
  const out = [];
  const LIST = /^(\s*)([-*+]|\d+\.)\s+(.*)$/;
  const RAW = /^<(p|div|h[1-6]|table|ul|ol|blockquote|pre|hr|img)[\s>/]/i;
  const isSep = (l) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
  const isTable = (k) => /^\s*\|/.test(lines[k] || '') && isSep(lines[k + 1] || '');
  const isBlockStart = (k) => /^(```|#{1,6}\s|>|\\newpage\s*$|(-{3,}|\*{3,})\s*$)/.test(lines[k]) || LIST.test(lines[k]) || RAW.test(lines[k]) || isTable(k);
  const cells = (row) => {
    let r = row.trim();
    if (r.startsWith('|')) r = r.slice(1);
    if (r.endsWith('|') && !r.endsWith('\\|')) r = r.slice(0, -1);
    return r.split(/(?<!\\)\|/).map((c) => c.trim());
  };
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (/^\\newpage\s*$/.test(l)) { out.push('<div class="pb"></div>'); i++; continue; }
    if (/^```/.test(l)) {
      const b = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) b.push(lines[i++]);
      i++;
      out.push('<pre>' + escMd(b.join('\n')) + '</pre>');
      continue;
    }
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) { const lv = Math.min(4, h[1].length + 1); out.push(`<h${lv}>${mdInline(h[2])}</h${lv}>`); i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (RAW.test(l)) { const b = []; while (i < lines.length && lines[i].trim()) b.push(lines[i++]); out.push(b.join('\n')); continue; }
    if (/^>/.test(l)) {
      const b = [];
      while (i < lines.length && /^>/.test(lines[i])) b.push(mdInline(lines[i++].replace(/^>\s?/, '')));
      out.push('<blockquote>' + b.join('<br>') + '</blockquote>');
      continue;
    }
    if (isTable(i)) {
      const head = cells(l);
      const aligns = cells(lines[i + 1]).map((c) => (/^:.*:$/.test(c) ? 'center' : /:$/.test(c) ? 'right' : ''));
      i += 2;
      const body = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) body.push(cells(lines[i++]));
      const cell = (tag, c, k) => `<${tag}${aligns[k] ? ` style="text-align: ${aligns[k]}"` : ''}>${mdInline(c || '') || '<br>'}</${tag}>`;
      out.push('<table><tbody><tr>' + head.map((c, k) => cell('th', c, k)).join('') + '</tr>' +
        body.map((r) => '<tr>' + head.map((_, k) => cell('td', r[k], k)).join('') + '</tr>').join('') + '</tbody></table>');
      continue;
    }
    if (LIST.test(l)) {
      const items = [];
      while (i < lines.length && LIST.test(lines[i])) {
        const m = lines[i++].match(LIST);
        items.push({ ind: m[1].replace(/\t/g, '    ').length, ord: /\d/.test(m[2]), num: parseInt(m[2], 10) || 1, text: m[3] });
      }
      out.push(mdList(items));
      continue;
    }
    const b = [mdInline(l)]; i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(i)) b.push(mdInline(lines[i++]));
    out.push('<p>' + b.join('<br>') + '</p>');
  }
  return out.join('');
}
