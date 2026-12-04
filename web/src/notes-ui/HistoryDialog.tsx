/* ============================================================================
 *  버전 기록 창 (예전 notes/versions.js를 React로 옮김)
 * ============================================================================
 *  저장할 때 서버가 덮어쓰기 전 내용을 남겨 둔다 (10분에 한 번, note마다 최근 20개).
 *  왼쪽: [현재] + 예전 버전 목록 (GET /api/notes/:id/versions)
 *  오른쪽: 고른 버전을 A4로 미리 보기 (GET /api/notes/:id/versions/:vid → 기존 쪽 나눔 코드로 그림)
 *  "이 버전으로 되돌리기": 지금 내용을 먼저 서버에 보내고(기록으로 남게) 그 버전 내용으로 바꾼다.
 *    되돌리기 직전 내용도 기록에 남으므로 되돌린 것을 다시 되돌릴 수 있다.
 *  여는 곳: notes/versions.js openHistory() → openReactModal('history', { noteId })
 * ========================================================================== */
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import {
  api, ask, closeModal, docHtml, fitInto, flushSync, footLabel, paginate, persist, render, renderSheets,
  sanitizeNote, S, sync, toast, waitImages, type ApiError, type LegacyNote,
} from './legacy';

/** 버전 목록의 한 줄 (서버 응답) */
interface VersionInfo { id: number | string; savedAt: number; title: string; preview: string }
/** 버전 하나의 내용 (서버 응답) */
interface VersionBody { title: string; html: string; margin: string; lineHeight: number; savedAt: number }

const findNote = (id: string) => S.notes.find((x) => x.id === id) ?? null;
const versionUrl = (id: string, vid?: string) =>
  `/api/notes/${encodeURIComponent(id)}/versions` + (vid ? `/${encodeURIComponent(vid)}` : '');

export default function HistoryDialog({ noteId }: { noteId: string }) {
  const [versions, setVersions] = useState<VersionInfo[] | null>(null); // null = 불러오는 중
  const [listError, setListError] = useState('');
  const [sel, setSel] = useState('now'); // 'now' = 현재 내용, 아니면 버전 id
  const [shown, setShown] = useState<{ key: string; note: LegacyNote } | null>(null); // 오른쪽에 그린 것

  // 처음 열 때: 지금 내용을 먼저 서버에 보내고(그래야 목록이 최신) 버전 목록을 받는다
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        try { await flushSync(); } catch { /* 오프라인이어도 목록은 시도한다 */ }
        const r = await api<{ versions?: VersionInfo[] }>('GET', versionUrl(noteId));
        if (alive) setVersions(r.versions ?? []);
      } catch (e) {
        if (!alive) return;
        const err = e as ApiError;
        setVersions([]);
        setListError(err.offline ? '오프라인이라 기록을 불러올 수 없습니다.' : err.message || '기록을 불러오지 못했습니다.');
      }
    })();
    return () => { alive = false; };
  }, [noteId]);

  // 고른 것이 바뀌면 그 내용을 준비한다 (현재 = 바로, 예전 버전 = 서버에서 받아서)
  useEffect(() => {
    const cur = findNote(noteId);
    if (!cur) { closeModal(); return; } // 그사이 note가 지워졌다
    if (sel === 'now') { setShown({ key: 'now', note: cur }); return; }
    let alive = true;
    api<VersionBody>('GET', versionUrl(noteId, sel))
      .then((v) => {
        if (!alive) return;
        const note = sanitizeNote({ ...cur, title: v.title, html: v.html, margin: v.margin, lineHeight: v.lineHeight, updatedAt: v.savedAt });
        setShown({ key: sel, note });
      })
      .catch((e: ApiError) => { if (alive) toast(e.message || '기록을 불러오지 못했습니다.'); });
    return () => { alive = false; };
  }, [noteId, sel]);

  async function restore() {
    const cur = findNote(noteId);
    if (!cur || sel === 'now') return;
    if (!(await ask({ message: '이 버전으로 되돌릴까요?\n지금 내용은 버전 기록에 남아서 다시 되돌릴 수 있습니다.', ok: '되돌리기' }))) return;
    try {
      await flushSync(); // 지금 내용이 먼저 서버에 있어야 기록으로 남는다
      const v = await api<VersionBody>('GET', versionUrl(noteId, sel));
      const clean = sanitizeNote({ ...cur, title: v.title, html: v.html, margin: v.margin, lineHeight: v.lineHeight });
      Object.assign(cur, { title: clean.title, html: clean.html, margin: clean.margin, lineHeight: clean.lineHeight, updatedAt: Date.now() });
      sync.snapshot.add(noteId); // 덮어쓰기 전 내용을 꼭 기록에 남기라고 서버에 알린다
      persist();
      closeModal();
      render();
      toast('예전 버전으로 되돌렸습니다.');
    } catch (e) { toast((e as Error).message || '되돌리지 못했습니다.'); }
  }

  const cur = findNote(noteId);
  const canRestore = sel !== 'now' && shown?.key === sel;

  return (
    <Modal
      title="버전 기록"
      width={1060}
      foot={<>
        <span className="hint">저장할 때 10분에 한 번씩 예전 내용이 남습니다 (최근 20개).</span>
        <button className="btn" type="button" onClick={closeModal}>닫기</button>
        <button className="btn primary" type="button" disabled={!canRestore} onClick={restore}>이 버전으로 되돌리기</button>
      </>}
    >
      <div className="hist">
        <div className="hist-list">
          <HistItem active={sel === 'now'} onClick={() => setSel('now')} head="현재"
            sub={cur ? new Date(cur.updatedAt).toLocaleString('ko-KR') : ''} />
          {versions?.map((v) => (
            <HistItem key={v.id} active={sel === String(v.id)} onClick={() => setSel(String(v.id))}
              head={new Date(v.savedAt).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              sub={[v.title, v.preview].filter(Boolean).join(' — ') || '빈 문서'} />
          ))}
          {versions === null && <div className="hist-empty">불러오는 중…</div>}
          {listError && <div className="hist-empty">{listError}</div>}
          {versions?.length === 0 && !listError && (
            <div className="hist-empty">아직 남은 기록이 없습니다.<br />내용을 고쳐 저장하면 이전 내용이 여기에 남습니다.</div>
          )}
        </div>
        <div className="hist-view">{shown && <Preview note={shown.note} />}</div>
      </div>
    </Modal>
  );
}

function HistItem({ active, onClick, head, sub }: { active: boolean; onClick: () => void; head: string; sub: string }) {
  return (
    <button type="button" className={'hist-item' + (active ? ' active' : '')} onClick={onClick}>
      <b>{head}</b><span>{sub}</span>
    </button>
  );
}

/** note를 A4 용지로 그린다 (기존 쪽 나눔 코드). 이미지가 늦게 오면 다 온 뒤 다시 그린다 */
function Preview({ note }: { note: LegacyNote }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    const draw = () => {
      const el = ref.current;
      if (!alive || !el) return;
      const blank = note.layout === 'blank';
      const html = docHtml(note);
      const r = paginate(html, blank, note);
      renderSheets(el, r.pages, footLabel(note), blank, note);
      fitInto(el);
      if (r.pending) waitImages(html, draw);
    };
    draw();
    // 창 크기가 바뀌면 용지 크기를 다시 맞춘다
    const onResize = () => { if (ref.current) fitInto(ref.current); };
    window.addEventListener('resize', onResize);
    return () => { alive = false; window.removeEventListener('resize', onResize); };
  }, [note]);
  // 안의 용지는 기존 코드가 직접 그린다 → React 자식을 넣지 않는다
  return <div className="sheets" ref={ref} />;
}
