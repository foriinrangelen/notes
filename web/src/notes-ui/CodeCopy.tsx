/* ============================================================================
 *  코드 칸 복사 버튼 (코드 칸 오른쪽 위)
 * ============================================================================
 *  2026-12-08 사용자 요청: "코드칸 우측에 복사 버튼 추가"
 *  마우스를 코드 칸(.paper-flow pre) 위에 올리면 그 칸 오른쪽 위에 [복사] 버튼이 뜨고, 누르면 코드 글자를 클립보드에 넣는다.
 *  보기 화면 · 편집 화면 · 버전 기록 · 휴지통 미리보기 어디서나 같다. NotesSlots가 항상 붙여 둔다(알림판 자리 없음).
 *
 *  - 코드 칸 DOM은 건드리지 않는다: 편집 본문을 바꾸면 편집 기록 · 저장에 섞이므로, 버튼은 document.body에 띄우고
 *    코드 칸의 화면 위치(getClientRects)를 따라 position: fixed로 놓는다. 스크롤 · 창 크기가 바뀌면 다시 맞춘다.
 *  - 스크롤 상자 밖으로 가려진 코드 칸이면 버튼을 숨긴다 (막대 위에 뜨지 않게).
 *  - 복사할 글자: 장을 넘어 나뉜 코드 칸 조각은 data-code(원래 코드 전체, page/paginate.js), 그 밖은 글자 그대로.
 *    편집 중 코드 칸 끝의 "\n"(끝 표시, editor/code-block.js)은 뺀다.
 *  - 버튼을 눌러도 편집 본문의 커서 · 선택이 풀리지 않게 mousedown을 막는다. 출력에는 나오지 않는다(print.css가 body 바로 아래를 숨김).
 * ========================================================================== */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from './legacy';
import { visibleBox } from './geometry';

const PAD = 4; // 코드 칸 모서리에서 띄우는 거리(px)

/** 예전 방식 복사 (보이지 않는 입력 칸을 골라 copy 명령). 편집 본문의 초점 · 커서는 되돌려 놓는다 */
function oldCopy(text: string) {
  const active = document.activeElement as HTMLElement | null, sel = getSelection();
  const ranges = sel ? Array.from({ length: sel.rangeCount }, (_, i) => sel.getRangeAt(i)) : [];
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.readOnly = true;
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  if (active && active !== document.body) active.focus({ preventScroll: true });
  if (sel) { sel.removeAllRanges(); ranges.forEach((r) => sel.addRange(r)); }
  return ok;
}

export default function CodeCopy() {
  const [pre, setPre] = useState<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const [done, setDone] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const preRef = useRef<HTMLElement | null>(null);
  preRef.current = pre;

  // 마우스가 올라간 코드 칸 찾기 (버튼 위로 옮겨 가는 동안은 그대로)
  useEffect(() => {
    const over = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || !t.closest) return;
      if (btn.current && btn.current.contains(t)) return;
      const p = t.closest<HTMLElement>('.paper-flow pre');
      if (p !== preRef.current) { setPre(p); setDone(false); }
    };
    const leave = (e: MouseEvent) => { if (!e.relatedTarget) setPre(null); }; // 창 밖으로 나감
    document.addEventListener('mouseover', over);
    document.documentElement.addEventListener('mouseleave', leave);
    return () => { document.removeEventListener('mouseover', over); document.documentElement.removeEventListener('mouseleave', leave); };
  }, []);

  // 버튼 위치 = 코드 칸(장을 넘어 나뉘었으면 첫 조각)의 오른쪽 위. 스크롤 · 크기 바뀜 · 다시 그리기를 따라간다
  useEffect(() => {
    if (!pre) { setPos(null); return; }
    let raf = 0;
    const place = () => {
      raf = 0;
      if (!pre.isConnected) { setPre(null); return; } // 화면을 다시 그려서 사라짐
      const r = pre.getClientRects()[0];
      const box = visibleBox(pre);
      const h = btn.current ? btn.current.offsetHeight : 24;
      if (!r || r.top + PAD < box.top || r.top + PAD + h > box.bottom || r.right > box.right + 1 || r.right - 60 < box.left) { setPos(null); return; }
      setPos({ top: Math.round(r.top + PAD), right: Math.round(innerWidth - r.right + PAD) });
    };
    const soon = () => { if (!raf) raf = requestAnimationFrame(place); };
    place();
    addEventListener('scroll', soon, true);
    addEventListener('resize', soon);
    const ro = new ResizeObserver(soon);
    ro.observe(pre);
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', soon, true); removeEventListener('resize', soon); ro.disconnect(); };
  }, [pre]);

  // "복사됨" 표시는 1.5초 뒤 되돌린다
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(t);
  }, [done]);

  const copy = async () => {
    if (!pre) return;
    const text = pre.dataset.code ?? (pre.textContent || '').replace(/\n$/, '');
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = oldCopy(text); } // 클립보드 권한이 막힌 곳(앱 안 브라우저 등)은 예전 방식으로
    if (ok) setDone(true);
    else toast('복사하지 못했습니다. 코드를 선택해서 Ctrl+C로 복사해 주세요.');
  };

  if (!pre || !pos) return null;
  return createPortal(
    <button
      ref={btn}
      type="button"
      className={'code-copy' + (done ? ' done' : '')}
      style={{ top: pos.top, right: pos.right }}
      title="코드 복사"
      aria-label={done ? '복사됨' : '코드 복사'}
      onMouseDown={(e) => e.preventDefault()}
      onClick={copy}
    >
      {done ? (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      ) : (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></svg>
      )}
      <span>{done ? '복사됨' : '복사'}</span>
    </button>,
    document.body,
  );
}
