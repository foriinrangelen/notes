import { $, state } from '../core/base.js';
import { api } from '../data/api.js';
import { current, esc, noteName } from '../core/helpers.js';
import { ask, toast } from './share-view.js';
import { modalOpen, openModal, setModalFoot } from '../ui/modal.js';
import { flushSync } from '../account/login.js';

/* ---------- 공유 링크 ----------
   링크를 아는 사람은 로그인 없이 읽기 전용으로 볼 수 있다 (/s/<추측할 수 없는 32자>).
   note를 고치면 링크로 보는 내용도 바로 바뀐다. 링크 끊기를 누르거나 휴지통에 넣으면 더는 열리지 않는다. */
export async function openShare() {
  const n = current();
  if (!n || state.editing) return;
  const id = n.id, base = `/api/notes/${encodeURIComponent(id)}/share`;
  let token = null, busy = false;
  const link = () => location.origin + '/s/' + token;
  const draw = () => {
    const b = $('#modalBody');
    if (!b || !modalOpen('share')) return;
    if (!token) {
      b.innerHTML = `<p class="lead">링크를 만들면, 링크를 아는 사람은 로그인 없이 이 note를 <b>읽기 전용</b>으로 볼 수 있습니다.
          note를 고치면 링크로 보는 내용도 바로 바뀝니다.</p>`;
      setModalFoot('<span class="hint"></span><button class="btn" data-modal-close>닫기</button><button class="btn primary" data-sh="create">링크 만들기</button>');
    } else {
      b.innerHTML = `<p class="lead">링크를 아는 사람은 누구나 볼 수 있습니다. 더 공유하고 싶지 않으면 링크를 끊으세요.</p>
          <div class="share-link"><input class="field" id="shareUrl" readonly value="${esc(link())}" aria-label="공유 링크">
          <button class="btn primary" data-sh="copy">복사</button><button class="btn" data-sh="open">열기</button></div>`;
      setModalFoot('<span class="hint">휴지통에 넣어도 링크가 끊깁니다.</span><button class="btn danger" data-sh="revoke">링크 끊기</button><button class="btn" data-modal-close>닫기</button>');
      $('#shareUrl').addEventListener('focus', (e) => e.target.select());
    }
  };
  const run = async (fn) => {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (e) { toast(e.offline ? '오프라인에서는 공유 링크를 바꿀 수 없습니다.' : e.message || '처리하지 못했습니다.'); }
    finally { busy = false; draw(); }
  };
  openModal({
    title: '공유 — ' + noteName(n), width: 480, kind: 'share',
    body: '<p class="lead">확인하는 중…</p>',
    onClick: (t) => {
      const b = t.closest('[data-sh]');
      if (!b) return;
      const act = b.dataset.sh;
      if (act === 'create') run(async () => { await flushSync(); token = (await api('POST', base, {})).token; });
      if (act === 'revoke') run(async () => {
        if (!(await ask({ message: '공유 링크를 끊을까요?\n이 링크로는 더 이상 볼 수 없습니다. 다시 만들면 새 주소가 됩니다.', ok: '링크 끊기', danger: true }))) return;
        await api('DELETE', base); token = null; toast('공유 링크를 끊었습니다.');
      });
      if (act === 'copy') copyText(link()).then((ok) => toast(ok ? '링크를 복사했습니다.' : '복사하지 못했습니다. 링크를 직접 선택해 복사하세요.'));
      if (act === 'open') window.open(link(), '_blank', 'noopener');
    },
  });
  setModalFoot('');
  run(async () => { token = (await api('GET', base)).token; });
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) {}
  ta.remove();
  return ok;
}
