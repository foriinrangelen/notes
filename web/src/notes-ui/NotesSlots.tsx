/* ============================================================================
 *  notes 화면 안에서 React가 그리는 자리들 (창 · 휴지통 화면 · 화면 크기 버튼 · 메뉴 · 로그인 화면)
 * ============================================================================
 *  기존 코드가 알림판(app/ui/react-slots.js)에 "무엇을 어디에" 적으면, 이 컴포넌트가 구독하다가 그린다.
 *    modal 자리 → document.body에 창 (버전 기록 · 공유 링크 · 파일 보관함 · 프로필 이미지 · 머리글/바닥글)
 *    main 자리  → 기존 코드가 #main 안에 만든 빈 자리(#trashRoot)에 휴지통 화면
 *    zoom 자리  → 보기 · 편집 화면의 빈 자리(#zoomSlot)에 [− 100% +]
 *    menu 자리  → document.body에 ⋯ 메뉴 · 계정 메뉴
 *    auth 자리  → document.body에 로그인 화면 (key = rev: 기존 코드가 다시 띄우면 입력 칸 처음부터)
 *    (자리 없음) → 코드 칸 복사 버튼 CodeCopy: 항상 붙어 있고 마우스가 올라간 코드 칸을 스스로 찾는다
 *    (자리 없음) → 커서 줄 회색 바탕 CurrentLine: 편집 중 커서가 있는 블록을 스스로 찾는다
 *  둘 다 createPortal: React 트리는 App 안에 있지만 실제 DOM은 그 자리에 놓인다.
 *
 *  React로 창 · 화면을 하나 더 옮길 때
 *    1) 컴포넌트를 이 폴더에 만들고  2) legacy.ts의 ModalSlot/MainSlot에 kind 추가
 *    3) 아래 switch에 추가  4) 기존 코드에서 openReactModal(kind, props) 또는 setMainSlot(...)을 부른다
 * ========================================================================== */
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { getSlots, subscribeSlots, type ModalSlot } from './legacy';
import HistoryDialog from './HistoryDialog';
import ShareDialog from './ShareDialog';
import TrashView from './TrashView';
import CloudDialog from './CloudDialog';
import AvatarDialog from './AvatarDialog';
import PageSetupDialog from './PageSetupDialog';
import ZoomControl from './ZoomControl';
import MoreMenu from './MoreMenu';
import AcctMenu from './AcctMenu';
import AuthScreen from './AuthScreen';
import CodeCopy from './CodeCopy';
import CurrentLine from './CurrentLine';

export default function NotesSlots() {
  const { modal, main, zoom, menu, auth } = useSyncExternalStore(subscribeSlots, getSlots);
  return (
    <>
      {modal && createPortal(<ModalFor slot={modal} />, document.body)}
      {main?.kind === 'trash' && createPortal(<TrashView rev={main.rev} />, main.el)}
      {zoom && createPortal(<ZoomControl slot={zoom} />, zoom.el)}
      {menu?.kind === 'more' && createPortal(<MoreMenu slot={menu} />, document.body)}
      {menu?.kind === 'acct' && createPortal(<AcctMenu slot={menu} />, document.body)}
      {auth && createPortal(<AuthScreen key={auth.rev} slot={auth} />, document.body)}
      <CodeCopy />
      <CurrentLine />
    </>
  );
}

/** kind에 맞는 창. key로 note id를 줘서 다른 note의 창을 열면 처음부터 다시 그린다 */
function ModalFor({ slot }: { slot: ModalSlot }) {
  switch (slot.kind) {
    case 'history': return <HistoryDialog key={slot.props.noteId} noteId={slot.props.noteId} />;
    case 'share': return <ShareDialog key={slot.props.noteId} noteId={slot.props.noteId} name={slot.props.name} />;
    case 'cloud': return <CloudDialog />;
    case 'avatar': return <AvatarDialog />;
    case 'page': return <PageSetupDialog />;
  }
}
