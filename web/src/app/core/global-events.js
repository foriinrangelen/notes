import { S } from './store.js';
import { $, mobile, state } from './base.js';
import { sync } from '../data/sync.js';
import { closeAcctMenu } from '../account/account.js';
import { current } from './helpers.js';
import { fit } from '../page/paginate.js';
import { closeCtx } from '../list/menus.js';
import { pageView } from '../view/page-view.js';
import { carStep } from '../view/carousel.js';
import { applyPageSetup, focusEditor } from '../page/page-setup-dialog.js';
import { exec, schedulePreview, selClosest } from '../editor/edit-layout.js';
import { insertNow } from '../editor/insert-now.js';
import { histGo } from '../editor/history.js';
import { hangIndent, undoAutoHeading } from '../editor/quick-input.js';
import { sizeStep } from '../editor/font-size.js';
import { cancelEdit, dirty, saveEdit, startEdit } from '../notes/actions.js';
import { buildPrint } from '../notes/print.js';
import { closeDlg } from '../share/share-view.js';
import { pop } from '../editor/image-resize.js';
import { closeModal, modalOpen } from '../ui/modal.js';

$('#dlg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-dlg]');
  if (b) closeDlg(b.dataset.dlg === 'ok');
  else if (e.target.id === 'dlg') closeDlg(false); // 바깥을 누르면 취소
});

document.addEventListener('keydown', (e) => {
  // F5: 편집 중이면 새로 고침 대신 지금 시각을 넣는다. 편집 중이 아니면 브라우저 새로 고침 그대로 (Ctrl+F5도 그대로)
  if (e.key === 'F5' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && state.editing && !document.body.classList.contains('locked') && document.body.dataset.page !== 'market') {
    e.preventDefault();
    insertNow();
    return;
  }
  if (!$('#dlg').hidden) { // 창이 열려 있으면 Enter=확인, Esc=취소만 처리
    if (e.key === 'Escape') { e.preventDefault(); closeDlg(false); }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); closeDlg(true); }
    return;
  }
  if (!$('#modal').hidden) { // 공용 창이 열려 있으면 Esc=닫기, 쪽 설정 창에서 Enter=적용. 앱 단축키는 쓰지 않는다
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
    else if (e.key === 'Enter' && !e.isComposing && modalOpen('page') && e.target.tagName === 'INPUT') { e.preventDefault(); applyPageSetup(); }
    return;
  }
  if (document.body.classList.contains('locked') || document.body.classList.contains('share-mode') || document.body.dataset.page !== 'notes') return; // 로그인 화면·공유 화면·다른 페이지에서는 notes 단축키를 쓰지 않는다
  if (e.key === 'Escape' && !$('#acctMenu').hidden) { closeAcctMenu(); $('#acctBtn').focus(); return; }
  if (e.key === 'Escape' && !$('#ctxMenu').hidden) { closeCtx(); return; }
  const ae = document.activeElement;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable;
  if (state.editing) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveEdit(true); return; }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!pop.hidden) pop.hidden = true; else cancelEdit();
      return;
    }
    if (ae.id === 'edTitle' && e.key === 'Enter') {
      e.preventDefault();
      focusEditor();
      return;
    }
    if (ae.id === 'edBody' && (e.ctrlKey || e.metaKey) && e.shiftKey && /^[<>,.]$/.test(e.key)) {
      e.preventDefault();
      sizeStep(e.key === '>' || e.key === '.' ? 1 : -1);
      return;
    }
    if (ae.id === 'edBody' && (e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY')) {
      e.preventDefault(); // 브라우저 기본 실행 취소 대신 편집 기록으로 (한글 입력 상태에서도 되게 e.code로 본다)
      histGo(e.code === 'KeyY' || e.shiftKey ? 1 : -1);
      return;
    }
    if (ae.id === 'edBody') {
      if (e.key === 'Tab' && selClosest('li')) { e.preventDefault(); exec(e.shiftKey ? 'outdent' : 'indent'); return; }
      if (e.key === 'Tab' && selClosest('pre')) { e.preventDefault(); document.execCommand('insertText', false, '  '); return; }
      if (e.key === 'Tab' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); hangIndent(); return; } // 한글의 내어쓰기
      if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && undoAutoHeading()) { e.preventDefault(); return; }
      if (e.key === 'Enter' && selClosest('ul.checklist > li')) {
        setTimeout(() => { const li = selClosest('li'); if (li) li.removeAttribute('data-checked'); }, 0);
      }
    }
  }
  if (!typing && e.key === '/') { e.preventDefault(); $('#search').focus(); }
  // 좌우 보기 화면(편집 중이 아닐 때)에서 ← →: 앞 장 / 다음 장
  if (!typing && !state.editing && state.view === 'note' && pageView === 'side' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
      !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && $('#sheets.side')) { e.preventDefault(); carStep(e.key === 'ArrowRight' ? 1 : -1); return; }
  // 보기 화면에서 Enter: 바로 편집 (버튼·링크에 초점이 있으면 그 버튼 동작을 따른다)
  if (!typing && e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing &&
      !state.editing && state.view === 'note' && current() && !/^(BUTTON|A)$/.test(ae.tagName)) {
    e.preventDefault();
    startEdit();
  }
});

window.addEventListener('beforeprint', () => {
  if (document.body.classList.contains('locked')) { $('#printRoot').innerHTML = ''; S.printTitle = null; return; }
  buildPrint();
  S.savedTitle = document.title;
  if (S.printTitle) document.title = S.printTitle; // PDF 저장 시 파일 이름이 note 제목이 되도록
});
window.addEventListener('afterprint', () => { document.title = S.savedTitle; $('#printRoot').innerHTML = ''; });
// 창을 닫을 때: 편집 중 저장 안 한 변경이 있거나 지금 보내는 중이면 묻는다.
// (오프라인이라 못 보낸 변경은 이 기기에 저장되어 있으므로 묻지 않는다 — 다음에 열 때 이어서 저장)
window.addEventListener('beforeunload', (e) => {
  if (!S.currentUser) return;
  if (dirty() || sync.busy || sync.timer || (sync.error && !sync.offline)) { e.preventDefault(); e.returnValue = ''; }
});

let resizeRaf;
window.addEventListener('resize', () => {
  pop.hidden = true;
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(fit);
  if (state.editing && mobile()) schedulePreview(); // 좁은 화면 편집 용지는 폭에 따라 글이 다시 흘러서 점선 위치도 다시
  closeAcctMenu();
  closeCtx();
});
