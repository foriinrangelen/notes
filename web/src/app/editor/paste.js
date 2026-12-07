/* ============================================================================
 *  본문에 붙여넣기 (붙여넣는 자리의 서식에 맞춘다)
 * ============================================================================
 *  2026-12-04 사용자 요청: 복사한 글을 붙여넣으면 원래 서식(글자 크기 · 색 · 굵게 · 제목 등)을 버리고
 *  붙여넣는 줄의 서식(그 자리의 글자 크기 · 색 · 굵게, 문단 정렬 · 내어쓰기)을 그대로 따른다.
 *    pasteClipboard(cd)  붙여넣기 이벤트의 clipboardData를 본문에 넣는다 (core/events.js paste)
 *  - 글만 있으면: 글자만(text/plain) 넣는다. 직접 친 것처럼 insertText로 넣어서 브라우저가 그 자리의 서식을 이어 쓴다.
 *    여러 줄이면 줄마다 Enter를 친 것과 같다 (다음 문단도 같은 서식). 끝의 빈 줄은 버린다.
 *  - 표 · 이미지가 들어 있으면: 내용이 사라지지 않게 구조(표 · 이미지 · 목록 · 링크)는 남기고
 *    글자 크기 · 글자색 · 형광펜만 지워서 붙인다 (sanitizeHtml을 거친 뒤).
 *  - 이미지 파일(스크린샷 등)은 기존처럼 이미지로 넣는다 (insert-image.js).
 *  - 코드 칸 안이면 서식 없이 글자 그대로 넣는다 (code-block.js pasteIntoCode).
 *  주의: 코드로 본문을 바꾸므로 histFlush() 후 넣고 afterEdit()를 부른다 (편집 기록 한 단계).
 * ========================================================================== */
import { fragment, sanitizeHtml } from '../lib/sanitize.js';
import { afterEdit } from './edit-layout.js';
import { histFlush } from './history.js';
import { insertImageFile } from './insert-image.js';
import { pasteIntoCode } from './code-block.js';

// 표 · 이미지처럼 글자만으로는 옮길 수 없는 내용이 있는지
const RICH = /<(table|img)\b/i;

// 정리된 HTML에서 글자 크기 · 글자색 · 형광펜을 지우고, 꾸밈이 남지 않은 span은 풀어 버린다
function plainStyles(html) {
  const t = document.createElement('template');
  t.content.appendChild(fragment(html));
  t.content.querySelectorAll('[style]').forEach((el) => {
    el.style.removeProperty('font-size');
    el.style.removeProperty('color');
    el.style.removeProperty('background-color');
    if (!el.getAttribute('style')) el.removeAttribute('style');
  });
  t.content.querySelectorAll('span:not([style])').forEach((s) => s.replaceWith(...s.childNodes));
  return t.innerHTML;
}

// 붙여넣기: 이미지 파일 → 이미지, 표 · 이미지가 든 HTML → 구조만 남기고, 그 밖 → 그 자리 서식으로 글자만
export function pasteClipboard(cd) {
  const files = [...cd.files].filter((f) => f.type.startsWith('image/'));
  if (files.length) { files.forEach(insertImageFile); return; }
  const html = cd.getData('text/html'), text = cd.getData('text/plain');
  if (text && pasteIntoCode(text)) return; // 코드 칸 안: 글자 그대로 (editor/code-block.js)
  histFlush();
  if (html && RICH.test(html)) {
    document.execCommand('insertHTML', false, plainStyles(sanitizeHtml(html, false)));
  } else {
    const t = (text || '').replace(/\r\n?/g, '\n').replace(/\n+$/, ''); // 줄 끝 모양 통일 + 끝의 빈 줄 버림
    if (!t) return;
    document.execCommand('insertText', false, t); // 직접 친 것처럼 → 그 자리의 글자 크기 · 색 · 굵게를 이어 쓴다
  }
  afterEdit();
}
