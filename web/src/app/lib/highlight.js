/* ============================================================================
 *  코드 칸 글자 색칠 (Bash · TypeScript)
 * ============================================================================
 *  highlightCode(text, lang)  코드 글자 → 색 span을 붙인 HTML (lang: 'bash' | 'ts', 그 밖은 글자만)
 *  CODE_LANGS                 고를 수 있는 언어와 표시 이름 { bash: 'Bash', ts: 'TypeScript' }
 *  codeLangOf(word)           ```뒤에 쓴 말 · 붙여넣은 class 이름 → 'bash' | 'ts' | '' (모르면 '' = 글자만)
 *
 *  색 span(class="tk-…")은 화면용이다. 저장할 때는 sanitize.js가 코드 칸 안을 글자만 남기므로 저장되지 않고,
 *  보기 · 출력(page/paginate.js) · 편집(editor/code-block.js)에서 그릴 때마다 다시 칠한다.
 *  색은 굵기 · 기울임 없이 글자색만 (높이 · 폭이 바뀌면 쪽 나눔이 달라지므로). 색은 styles/sheet.css .tk-*
 *  이 파일은 다른 파일을 import하지 않는다 (paginate.js가 불러오는 순간 쓰지는 않지만 고리를 만들지 않게).
 * ========================================================================== */
export const CODE_LANGS = { bash: 'Bash', ts: 'TypeScript' };

// ```뒤의 말 (bash, sh, shell, zsh, ts, typescript …) → 언어 이름
export function codeLangOf(word) {
  const w = String(word || '').trim().toLowerCase().replace(/^language-|^lang-/, '');
  if (/^(bash|sh|shell|zsh|console|shellscript)$/.test(w)) return 'bash';
  if (/^(ts|typescript|tsx|mts|cts)$/.test(w)) return 'ts';
  return '';
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const TS_KEYWORDS = 'abstract as async await break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in infer instanceof interface is keyof let namespace new null of private protected public readonly return satisfies set static super switch this throw true try type typeof undefined unique var void while with yield';
const TS_TYPES = 'any bigint boolean never number object string symbol unknown Array Promise Record Partial Readonly Map Set Date Error';
const BASH_KEYWORDS = 'if then else elif fi for while until do done case esac in function return local export readonly declare select time break continue exit source alias unset shift trap eval exec set';

const words = (list) => new Set(list.split(' '));
const TSK = words(TS_KEYWORDS), TST = words(TS_TYPES), BK = words(BASH_KEYWORDS);

// 언어마다 한 번에 찾는 규칙 (앞에 있는 것이 먼저). 이름 = 색 class
const RULES = {
  ts: [
    ['c', /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
    ['s', /`(?:\\[\s\S]|[^\\`])*`?|'(?:\\.|[^\\'\n])*'?|"(?:\\.|[^\\"\n])*"?/y],
    ['n', /\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?n?)\b/y],
    ['d', /@[A-Za-z_$][\w$]*/y],
    ['w', /[A-Za-z_$][\w$]*/y],
  ],
  bash: [
    ['c', /(?<=^|[\s;])#[^\n]*/my],
    ['s', /'[^']*'?|"(?:\\.|[^\\"])*"?/y],
    ['v', /\$(?:\{[^}\n]*\}?|[A-Za-z_]\w*|[0-9@#?*!$-])/y],
    ['o', /(?<=^|[\s|;&(])--?[A-Za-z0-9][\w-]*/my],
    ['n', /\b\d+\b/y],
    ['w', /[A-Za-z_][\w.-]*/y],
  ],
};

// 낱말 하나의 색: 키워드 · 타입 · 함수(뒤에 괄호) · 명령(줄 맨 앞 · | ; && 다음) · 그냥 글자
function wordClass(lang, w, text, start, end) {
  if (lang === 'ts') {
    if (TSK.has(w)) return 'k';
    if (TST.has(w)) return 't';
    if (/^\s*\(/.test(text.slice(end, end + 20)) || /^\s*<[^>\n]*>\s*\(/.test(text.slice(end, end + 60))) return 'f';
    if (/^[A-Z]/.test(w) && /\b(?:type|interface|class|extends|implements|new|as|:)\s*$/.test(text.slice(Math.max(0, start - 30), start))) return 't';
    return '';
  }
  if (BK.has(w)) return 'k';
  const before = text.slice(0, start);
  if (/(?:^|\n|[|;&(]|\b(?:then|do|else|sudo|time))\s*$/.test(before)) return 'f'; // 명령 이름
  return '';
}

// 코드 글자 → 색 span HTML. 모르는 언어면 글자만 (HTML 이스케이프)
export function highlightCode(text, lang) {
  const rules = RULES[lang];
  if (!rules) return esc(text);
  let out = '', i = 0, plain = '';
  const flushPlain = () => { if (plain) { out += esc(plain); plain = ''; } };
  while (i < text.length) {
    let hit = null;
    for (const [cls, re] of rules) {
      re.lastIndex = i;
      const m = re.exec(text);
      if (m && m[0]) { hit = [cls, m[0]]; break; }
    }
    if (!hit) { plain += text[i++]; continue; }
    let [cls, s] = hit;
    if (cls === 'w') {
      cls = wordClass(lang, s, text, i, i + s.length);
      if (!cls) { plain += s; i += s.length; continue; }
    }
    flushPlain();
    out += `<span class="tk-${cls}">${esc(s)}</span>`;
    i += s.length;
  }
  flushPlain();
  return out;
}
