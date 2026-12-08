/* ============================================================================
 *  편집 중 임시 저장 (브라우저가 멈추거나 PC가 꺼져도 편집한 글을 되살린다)
 * ============================================================================
 *  2026-12-08 사용자 요청. 저장 방식(편집 → 저장 버튼)은 그대로 두고, 저장 안 한 편집만 이 브라우저에 따로 적어 둔다.
 *    saveDraftNow()  편집 중이고 바뀐 게 있으면 localStorage에 적는다 (2초마다 · 탭을 숨길 때 · 떠나기 전)
 *    clearDraft()    임시 저장본을 지운다 (저장 · 취소 · 버리기 = endEdit, Ctrl+S 저장, 로그아웃)
 *    offerDraft()    앱을 열 때(loadAccount · 오프라인으로 열기) 임시 저장본이 있으면 "되살릴까요?" → 편집 화면으로
 *
 *  저장 위치: localStorage `knotes.draft.<userId>` (편집은 한 번에 한 note라 하나만). 동기식이라 탭이 닫히기 직전에도 적힌다.
 *  내용: { noteId, isNew, layout, groupId, noteUpdatedAt(편집을 시작한 note의 updatedAt), title, html, 쪽 설정, at }
 *  되살리면 그 note의 편집 화면이 임시 저장본으로 열린다(actions.js openDraft). 저장 버튼을 눌러야 계정에 반영된다.
 *  주의: 2초마다 부르지만 편집 본문 · 제목 · 쪽 설정이 그대로면 아무것도 하지 않는다 (draft()의 HTML 정리는 바뀔 때만).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { current, noteName, rel } from '../core/helpers.js';
import { canon } from '../lib/sanitize.js';
import { draft, editorOpen } from '../editor/editor.js';
import { ask, toast } from '../share/share-view.js';
import { dirty, openDraft } from './actions.js';

// 시각 → "12월 8일 오전 09:12 (3분 전)"
const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ` (${rel(t)})`;
const KEY = () => (S.currentUser ? 'knotes.draft.' + S.currentUser.id : '');
let seen = '';    // 마지막으로 살펴본 편집 화면 (같으면 건너뜀)
let written = ''; // 마지막으로 적은 내용 (at 빼고)

// 편집 중이고 저장 안 한 변경이 있으면 적는다. 변경이 없어졌으면(되돌림) 지운다
export function saveDraftNow() {
  if (!KEY() || !state.editing || !editorOpen()) return;
  const n = current();
  if (!n) return;
  const t = $('#edTitle'), b = $('#edBody');
  const look = n.id + '\n' + (t ? t.textContent : '') + '\n' + JSON.stringify(state.edit) + '\n' + b.innerHTML;
  if (look === seen) return;
  seen = look;
  if (!dirty()) { if (written) clearDraft(); return; }
  const d = draft();
  const rec = {
    noteId: n.id, isNew: !!state.isNew, layout: n.layout, groupId: n.groupId || null, noteUpdatedAt: n.updatedAt,
    title: d.title, html: canon(d.html), margin: d.margin, lineHeight: d.lineHeight, header: d.header, footer: d.footer, pageNum: d.pageNum,
  };
  const s = JSON.stringify(rec);
  if (s === written) return;
  try { localStorage.setItem(KEY(), JSON.stringify({ ...rec, at: Date.now() })); written = s; } catch (e) { /* 저장 공간이 꽉 참: 임시 저장만 못 할 뿐 */ }
}
// 임시 저장본 지우기
export function clearDraft() {
  seen = ''; written = '';
  try { if (KEY()) localStorage.removeItem(KEY()); } catch (e) {}
}
// 적어 둔 임시 저장본 (없거나 깨졌으면 null)
function readDraft() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY()) || 'null');
    return r && typeof r.noteId === 'string' && typeof r.html === 'string' ? r : null;
  } catch (e) { return null; }
}
// 임시 저장본 다시 적기 (버린 뒤 "되돌리기")
function writeDraft(rec) { try { localStorage.setItem(KEY(), JSON.stringify(rec)); } catch (e) {} }

// 앱을 열 때: 임시 저장본이 있으면 되살릴지 묻는다
export async function offerDraft() {
  if (!KEY() || state.editing) return;
  const rec = readDraft();
  if (!rec) return;
  const n = S.notes.find((x) => x.id === rec.noteId);
  if (n && n.title === rec.title && n.html === rec.html && n.margin === rec.margin && n.lineHeight === rec.lineHeight) { clearDraft(); return; } // 이미 저장된 내용
  const name = noteName({ title: rec.title, html: rec.html, layout: rec.layout }) || '제목 없음';
  const later = n && n.updatedAt > rec.noteUpdatedAt ? '\n그 뒤에 이 note가 다시 저장되었습니다. 되살린 내용을 저장하면 그 내용 위에 덮어씁니다.' : '';
  const ok = await ask({ message: `저장하지 않은 편집이 남아 있습니다.\n"${name}" · ${when(rec.at || Date.now())}${later}\n\n편집 화면으로 되살릴까요?`, ok: '되살리기', cancel: '버리기' });
  if (ok) { await openDraft(rec); return; }
  clearDraft();
  toast('임시 저장본을 버렸습니다.', { label: '되돌리기', act: () => { writeDraft(rec); openDraft(rec); } });
}

// 2초마다 · 탭을 숨길 때 · 페이지를 떠날 때 적는다
setInterval(saveDraftNow, 2000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveDraftNow(); });
window.addEventListener('pagehide', saveDraftNow);
