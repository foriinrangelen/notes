/* ============================================================================
 *  보기 막대의 ⋯ 메뉴 (예전 list/menus.js moreMenu의 메뉴 부분을 React로 옮김)
 * ============================================================================
 *  오른쪽 화면이 좁을 때(860px 이하, styles/responsive.css) 막대에 다 안 들어가는 버튼 4개를 담는다:
 *  버전 기록 · 공유 · PDF로 저장 · 휴지통으로. 버튼 바로 아래, 오른쪽 끝을 버튼 오른쪽 끝에 맞춘다.
 *  열기/닫기는 기존 코드가 맡는다: ⋯ 버튼 → moreMenu() → 알림판 menu 자리. 바깥 클릭 · Esc · 창 열기 → closeCtx().
 *  모양은 오른쪽 클릭 메뉴와 같은 .menu / .menu-item. .react-menu는 "메뉴 안 클릭"을 알아보는 표시(core/events.js).
 * ========================================================================== */
import { useLayoutEffect, useRef, useState } from 'react';
import { LegacyIcon } from './Modal';
import { ICON, closeCtx, openHistory, openShare, removeNote, savePdf, type MenuSlot } from './legacy';

export default function MoreMenu({ slot }: { slot: Extract<MenuSlot, { kind: 'more' }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // 메뉴 크기를 잰 뒤 위치를 정한다 (화면 밖으로 나가지 않게)
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    setPos({
      left: Math.max(8, slot.right - m.offsetWidth),
      top: Math.max(8, Math.min(slot.top, innerHeight - m.offsetHeight - 8)),
    });
  }, [slot]);

  const items: ({ text: string; icon: string; act: () => void; danger?: boolean } | null)[] = [
    { text: '버전 기록', icon: ICON.history, act: openHistory },
    { text: '공유', icon: ICON.share, act: openShare },
    { text: 'PDF로 저장', icon: ICON.page, act: savePdf },
    null, // 구분선
    { text: '휴지통으로', icon: ICON.trash, act: () => removeNote(), danger: true },
  ];
  return (
    <div ref={ref} className="menu react-menu" role="menu"
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: 'hidden' }}>
      {items.map((it, i) => it ? (
        <button key={i} type="button" role="menuitem" className={'menu-item' + (it.danger ? ' danger' : '')}
          onClick={() => { closeCtx(); it.act(); }}>
          <LegacyIcon svg={it.icon} /><span>{it.text}</span>
        </button>
      ) : <div key={i} className="menu-sep" />)}
    </div>
  );
}
