/* ============================================================================
 *  휴지통 화면 (예전 notes/trash.js renderTrash()를 React로 옮김)
 * ============================================================================
 *  위쪽 막대: 뒤로(휴대폰) · "휴지통" · notes N개 · [되살리기 · 완전히 삭제](고른 것) · 휴지통 비우기
 *  왼쪽: 지운 notes 목록 (언제 지웠는지 · 며칠 뒤 완전히 삭제되는지, 되살리기 버튼)
 *  오른쪽: 고른 note를 A4로 미리 보기 (기존 쪽 나눔 코드)
 *
 *  데이터(S.trash)와 고른 note(state.trashSel)의 주인은 기존 코드다. 되살리기 · 삭제는 기존 함수를 부르고,
 *  기존 코드가 render() → renderTrash()를 부르면 rev가 올라 이 화면이 다시 그려진다.
 *  자리: 기존 코드가 #main 안에 만든 #trashRoot (display: contents) → NotesSlots가 portal로 그린다.
 *  휴대폰(560px 이하)에서는 막대가 넘치지 않게 .btn-label을 숨겨 (넓은 화면에서는 버튼의 gap이 띄어쓰기 역할) "삭제" · "비우기"로 짧게 보인다.
 *  뒤로 버튼은 data-act="back"을 그대로 둬서 기존 클릭 처리(core/events.js)가 받는다.
 * ========================================================================== */
import { useEffect, useRef } from 'react';
import { LegacyIcon } from './Modal';
import {
  DAY_MS, ICON, S, TRASH_DAYS, docHtml, emptyTrash, fit, footLabel, noteName, paginate, purgeNote, rel,
  renderSheets, renderTrash, restoreNote, state, type LegacyNote,
} from './legacy';

/** 완전히 삭제되기까지 남은 날 */
const daysLeft = (n: LegacyNote) => Math.max(0, Math.ceil(((n.deletedAt ?? 0) + TRASH_DAYS * DAY_MS - Date.now()) / DAY_MS));

/** rev: 기존 코드가 다시 그려 달라고 할 때마다 바뀐다 (S.trash를 다시 읽게) */
export default function TrashView({ rev }: { rev: number }) {
  const trash = S.trash;
  const sel = trash.find((n) => n.id === state.trashSel) ?? null;
  const select = (id: string) => { state.trashSel = id; renderTrash(); };

  return (
    <>
      <div className="toolbar">
        <button className="icon-btn back-btn" data-act="back" aria-label="목록으로" dangerouslySetInnerHTML={{ __html: ICON.back }} />
        <span className="tb-title">휴지통</span>
        <span className="info trash-count">{trash.length ? `notes ${trash.length}개` : ''}</span>
        <div className="spacer" />
        {sel && <>
          <button className="btn" type="button" onClick={() => restoreNote(sel.id)}>
            <LegacyIcon svg={ICON.restore} /><span className="btn-label">되살리기</span>
          </button>
          <button className="btn danger" type="button" title="완전히 삭제" aria-label="완전히 삭제" onClick={() => purgeNote(sel.id)}><span className="btn-label">완전히</span>삭제</button>
        </>}
        {trash.length > 0 && <button className="btn danger" type="button" title="휴지통 비우기" aria-label="휴지통 비우기" onClick={() => emptyTrash()}><span className="btn-label">휴지통</span>비우기</button>}
      </div>
      <div className="trash">
        <div className="trash-list">
          <div className="trash-note">지운 notes는 {TRASH_DAYS}일 동안 여기에 보관된 뒤 완전히 삭제됩니다. 눌러서 내용을 확인하고 되살릴 수 있습니다.</div>
          {trash.map((n) => (
            <div key={n.id} className={'trash-item' + (sel === n ? ' active' : '')} role="button" tabIndex={0}
              onClick={() => select(n.id)}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(n.id); } }}>
              <span className="tt"><b>{noteName(n)}</b><span>{rel(n.deletedAt ?? 0)} 삭제 · {daysLeft(n)}일 뒤 완전히 삭제</span></span>
              <button className="icon-btn" type="button" title="되살리기" aria-label="되살리기"
                onClick={(e) => { e.stopPropagation(); restoreNote(n.id); }}>
                <LegacyIcon svg={ICON.restore} />
              </button>
            </div>
          ))}
          {!trash.length && <div className="list-empty">휴지통이 비어 있습니다.</div>}
        </div>
        <div className="desk">
          {sel ? <TrashPreview note={sel} rev={rev} /> : (
            <div className="empty blank-state" style={{ height: '100%', display: 'grid', placeItems: 'center' }}>
              <p>휴지통 목록에서 note를 고르면 내용을 볼 수 있습니다.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** 고른 note를 A4로 그리고 화면 폭에 맞춘다 (id="sheets": 기존 fit()이 .desk .sheets를 찾는다) */
function TrashPreview({ note, rev }: { note: LegacyNote; rev: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const blank = note.layout === 'blank';
    renderSheets(ref.current, paginate(docHtml(note), blank, note).pages, footLabel(note), blank, note);
    fit();
  }, [note, rev]);
  return <div className="sheets" id="sheets" ref={ref} />;
}
