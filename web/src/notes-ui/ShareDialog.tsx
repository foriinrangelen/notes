/* ============================================================================
 *  공유 링크 창 (예전 share/share-link.js를 React로 옮김)
 * ============================================================================
 *  링크를 아는 사람은 로그인 없이 읽기 전용으로 볼 수 있다 (/s/<추측할 수 없는 32자>).
 *  note를 고치면 링크로 보는 내용도 바로 바뀐다. 링크를 끊거나 휴지통에 넣으면 더는 열리지 않는다.
 *  서버: GET(지금 링크) · POST(만들기) · DELETE(끊기)  /api/notes/:id/share
 *  여는 곳: share/share-link.js openShare() → openReactModal('share', { noteId, name })
 * ========================================================================== */
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { api, ask, closeModal, flushSync, toast, type ApiError } from './legacy';

export default function ShareDialog({ noteId, name }: { noteId: string; name: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(true); // 처음 링크가 있는지 확인하는 중
  const busy = useRef(false); // 서버 요청은 한 번에 하나
  const base = `/api/notes/${encodeURIComponent(noteId)}/share`;
  const link = token ? location.origin + '/s/' + token : '';

  // 서버 요청 하나를 실행 (겹치면 무시, 실패하면 알림)
  async function run(fn: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); } catch (e) {
      const err = e as ApiError;
      toast(err.offline ? '오프라인에서는 공유 링크를 바꿀 수 없습니다.' : err.message || '처리하지 못했습니다.');
    } finally { busy.current = false; setChecking(false); }
  }

  useEffect(() => {
    run(async () => { setToken((await api<{ token: string | null }>('GET', base)).token); });
    // 창을 열 때 한 번만 (StrictMode가 두 번 불러도 busy 때문에 요청은 한 번)
  }, []);

  const create = () => run(async () => { await flushSync(); setToken((await api<{ token: string }>('POST', base, {})).token); });
  const revoke = () => run(async () => {
    if (!(await ask({ message: '공유 링크를 끊을까요?\n이 링크로는 더 이상 볼 수 없습니다. 다시 만들면 새 주소가 됩니다.', ok: '링크 끊기', danger: true }))) return;
    await api('DELETE', base);
    setToken(null);
    toast('공유 링크를 끊었습니다.');
  });
  const copy = () => copyText(link).then((ok) => toast(ok ? '링크를 복사했습니다.' : '복사하지 못했습니다. 링크를 직접 선택해 복사하세요.'));

  let body, foot;
  if (checking) {
    body = <p className="lead">확인하는 중…</p>;
  } else if (!token) {
    body = <p className="lead">링크를 만들면, 링크를 아는 사람은 로그인 없이 이 note를 <b>읽기 전용</b>으로 볼 수 있습니다.
      note를 고치면 링크로 보는 내용도 바로 바뀝니다.</p>;
    foot = <>
      <span className="hint" />
      <button className="btn" type="button" onClick={closeModal}>닫기</button>
      <button className="btn primary" type="button" onClick={create}>링크 만들기</button>
    </>;
  } else {
    body = <>
      <p className="lead">링크를 아는 사람은 누구나 볼 수 있습니다. 더 공유하고 싶지 않으면 링크를 끊으세요.</p>
      <div className="share-link">
        <input className="field" readOnly value={link} aria-label="공유 링크" onFocus={(e) => e.target.select()} />
        <button className="btn primary" type="button" onClick={copy}>복사</button>
        <button className="btn" type="button" onClick={() => window.open(link, '_blank', 'noopener')}>열기</button>
      </div>
    </>;
    foot = <>
      <span className="hint">휴지통에 넣어도 링크가 끊깁니다.</span>
      <button className="btn danger" type="button" onClick={revoke}>링크 끊기</button>
      <button className="btn" type="button" onClick={closeModal}>닫기</button>
    </>;
  }

  return <Modal title={'공유 — ' + name} width={480} foot={foot}>{body}</Modal>;
}

/** 글자를 클립보드에 복사 (안 되면 예전 방식으로). 성공하면 true */
async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 예전 방식 */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* 실패 */ }
  ta.remove();
  return ok;
}
