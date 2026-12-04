/* ============================================================================
 *  밝은 / 어두운 화면 바꾸기
 * ============================================================================
 *  고른 값은 localStorage(THEME_KEY)에 남긴다. 안 골랐으면 운영체제 설정을 따른다.
 *  A4 용지는 테마와 관계없이 항상 종이 색이다 (styles/sheet.css).
 * ========================================================================== */
import { THEME_KEY } from './base.js';

/* ---------- Theme ---------- */
function applyTheme(t) { if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; }
try { applyTheme(localStorage.getItem(THEME_KEY)); } catch (e) {}
// 밝은 ↔ 어두운 화면 바꾸고 기억
export function toggleTheme() {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = cur === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
}
