/* ============================================================================
 *  커서가 있는 줄(문단) 옅은 회색 바탕 (노션처럼)
 * ============================================================================
 *  2026-12-08 사용자 요청: "노션처럼 그 줄에 포커스가 있을 때 회색 바탕처럼" (빈 줄 안내 글 대신).
 *  편집 본문에 초점이 있고 커서가 한 점(선택 영역 없음)이면, 커서가 있는 블록(문단 · 제목 · 목록 항목)에 옅은 회색을 깐다.
 *    - 코드 칸 · 표 · 구분선은 깔지 않는다 (코드 칸은 이미 회색, 표는 칸이 많아 어지러움)
 *    - 글자를 고르는 중(드래그 선택)에는 숨긴다
 *  편집 본문(#edBody) DOM은 건드리지 않는다(편집 기록 · 저장에 섞이므로). 상자는 그 바깥의 #editPaper(편집 용지, position: relative)
 *  맨 끝에 position: absolute로 붙인다 → 스크롤하면 글자와 함께 움직인다.
 *  (예전에는 body에 position: fixed로 띄우고 스크롤 이벤트로 따라가게 했더니, 스크롤할 때 상자가 글자보다 늦게 따라와 흔들렸다 — 사용자 지적)
 *  mix-blend-mode: multiply로 겹쳐서 흰 종이 위에서는 회색 바탕, 글자는 그대로 보이게 한다. 마우스는 받지 않는다.
 *  캐러셀 편집에서 블록이 두 장에 걸치면 조각마다(getClientRects) 상자를 그린다. 화면 밖 장은 스크롤 상자(.desk)가 잘라 낸다.
 *  상자 크기는 블록의 글자 영역(content box). 좌표는 용지 안 CSS px (용지에 CSS zoom이 걸려 있어 화면 px ÷ 배율).
 *  React로 그리지 않고 DOM을 직접 다룬다: 편집 화면이 다시 그려지면 상자도 함께 지워지는데, React portal이면 남의 손에 지워진 노드 때문에 오류가 난다.
 *  위치 갱신은 화면을 그리기 전에 한다(어긋난 한 프레임이 보이면 `# ` 제목으로 바뀔 때 상자가 뒤늦게 튐):
 *    - #main 안의 DOM 변화(글자 입력 · 제목 바꾸기 · 캐러셀 장 나눔 · 확대 배율)는 MutationObserver(그리기 전 microtask)에서 바로
 *      (상자 자신의 변화는 무시 — 안 그러면 끝없이 돈다)
 *    - 커서 이동 · 초점은 이벤트에서 바로, 창 크기는 setTimeout 16ms로 묶음 (rAF는 화면이 숨겨지면 멈춤)
 *  출력에는 나오지 않는다(출력은 #printRoot를 따로 그림).
 * ========================================================================== */
import { useEffect } from 'react';

const PAD_X = 6; // 블록 양옆으로 조금 더 넓게 (용지 CSS px)
const PAD_Y = 1;
const CLS = 'current-line';

/** 커서가 있는 블록 (깔 곳이 없으면 null) */
function caretBlock(): HTMLElement | null {
  const b = document.getElementById('edBody');
  if (!b || document.activeElement !== b) return null;
  const s = getSelection();
  if (!s || !s.rangeCount || !s.isCollapsed || !s.anchorNode || !b.contains(s.anchorNode)) return null;
  const n = s.anchorNode;
  let el = (n.nodeType === 1 ? (n as Element) : n.parentElement) as HTMLElement | null;
  if (!el || el === b) return null;
  const li = el.closest('li');
  if (li && b.contains(li)) return li as HTMLElement;
  while (el && el.parentElement !== b) el = el.parentElement;
  if (!el || /^(PRE|TABLE|HR)$/.test(el.tagName) || el.classList.contains('pb')) return null;
  return el;
}

/** 상자 노드인가 (MutationObserver가 자기 변화를 무시하려고) */
const isBox = (n: Node) => n.nodeType === 1 && (n as Element).classList.contains(CLS);

export default function CurrentLine() {
  useEffect(() => {
    let timer = 0;
    let boxes: HTMLDivElement[] = [];

    /** 상자를 n개로 맞추고 host 끝에 붙여 둔다 (편집 화면이 다시 그려져 떨어진 상자는 새로 붙임) */
    const ensure = (host: HTMLElement | null, n: number) => {
      while (boxes.length > n) boxes.pop()!.remove();
      if (!host) return;
      while (boxes.length < n) {
        const d = document.createElement('div');
        d.className = CLS;
        d.setAttribute('aria-hidden', 'true');
        boxes.push(d);
      }
      boxes.forEach((d) => { if (d.parentElement !== host) host.appendChild(d); });
    };

    const place = () => {
      timer = 0;
      const el = caretBlock();
      const host = el?.closest<HTMLElement>('#editPaper') ?? null;
      if (!el || !host) { ensure(null, 0); return; }
      const hr = host.getBoundingClientRect();
      const zoom = hr.width / (host.offsetWidth || 1) || 1; // 용지 배율 (CSS zoom)
      // 글자 영역만: 위 여백 · 테두리는 첫 조각에서, 아래는 마지막 조각에서 뺀다 (두 장에 걸치면 조각이 여러 개)
      const cs = getComputedStyle(el);
      const padTop = (parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth)) * zoom;
      const padBottom = (parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth)) * zoom;
      const rects = [...el.getClientRects()].filter((r) => r.width && r.height);
      ensure(host, rects.length);
      rects.forEach((r, i) => {
        const top = (r.top + (i === 0 ? padTop : 0) - hr.top) / zoom - host.clientTop - PAD_Y;
        const bottom = (r.bottom - (i === rects.length - 1 ? padBottom : 0) - hr.top) / zoom - host.clientTop + PAD_Y;
        const left = (r.left - hr.left) / zoom - host.clientLeft - PAD_X;
        const width = r.width / zoom + PAD_X * 2;
        const st = boxes[i].style;
        const want = { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${Math.max(0, bottom - top)}px` };
        // 값이 같으면 쓰지 않는다 (style 쓰기는 MutationObserver 기록이 남음 — 무시하지만 일을 줄임)
        (Object.keys(want) as (keyof typeof want)[]).forEach((k) => { if (st[k] !== want[k]) st[k] = want[k]; });
      });
    };
    const now = () => { clearTimeout(timer); place(); };
    const soon = () => { if (!timer) timer = window.setTimeout(place, 16); };
    const events: [EventTarget, string, () => void][] = [
      [document, 'selectionchange', now], [document, 'focusin', now], [document, 'focusout', now], [window, 'resize', soon],
    ];
    events.forEach(([t, e, f]) => t.addEventListener(e, f));
    // 편집 본문 · 용지가 바뀌면 그리기 전에 다시 잰다. 상자 자신의 변화(붙이기 · style)만 있으면 무시
    const mo = new MutationObserver((recs) => {
      const mine = recs.every((r) => isBox(r.target) ||
        (r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(isBox)));
      if (!mine) now();
    });
    const main = document.getElementById('main');
    if (main) mo.observe(main, { subtree: true, childList: true, characterData: true, attributes: true });
    return () => {
      clearTimeout(timer); mo.disconnect(); ensure(null, 0);
      events.forEach(([t, e, f]) => t.removeEventListener(e, f));
    };
  }, []);

  return null;
}
