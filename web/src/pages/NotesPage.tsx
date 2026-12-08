/* ============================================================================
 *  notes 페이지: 기존 notes 화면(편집기 · 목록 · 창)을 감싸는 자리
 * ============================================================================
 *  notes 화면 안은 React가 아니라 기존 코드(src/app/)가 그린다.
 *  이 컴포넌트는 빈 <div>를 하나 만들고, 그 안으로 notes 화면(index.html의 .app)을 옮겨 보여 줄 뿐이다.
 *
 *  App.tsx가 이 컴포넌트를 <Activity>로 감싸서, 다른 페이지로 가면
 *    - 이 <div>는 지우지 않고 숨긴다 (display: none)
 *    - useEffect의 정리 함수가 불린다 → hideNotes(): notes 위에 떠 있던 메뉴 등을 닫는다
 *  다시 돌아오면 useEffect가 다시 불린다 → showNotes(): 보여 주고 A4 크기를 다시 맞춘다
 *
 *  주의: React가 이 <div> 안을 다시 그리면 기존 코드가 붙여 둔 화면이 사라진다.
 *        그래서 이 <div>에는 React 자식을 넣지 않는다.
 * ========================================================================== */
import { useEffect, useRef } from 'react';
import { hideNotes, showNotes } from '../app/bridge.js';

export default function NotesPage() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    showNotes(host.current);
    return () => hideNotes();
  }, []);

  return <div ref={host} className="notes-host" />;
}
