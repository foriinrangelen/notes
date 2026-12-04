/* ============================================================================
 *  파일 보관함 창 (예전 cloud/cloud-files.js의 창 부분을 React로 옮김)
 * ============================================================================
 *  - 끌어다 놓기(창 어디에 놓아도) · 눌러서 고르기 · Enter/Space로 여러 파일 올리기
 *  - 목록 · 내려받기 링크 · 삭제(한 번 누르면 "정말 삭제", 3초 안에 한 번 더) · 사용량 막대 · 올리는 중인 파일과 진행률
 *  데이터와 올리기는 기존 코드(cloud/cloud-files.js)가 맡는다 → 창을 닫아도 계속 올리고, 로그아웃하면 멈춘다.
 *  기존 코드가 바뀔 때마다 알려 주면(subscribeCloud) 이 창이 다시 그려진다.
 *  여는 곳: 왼쪽 아래 #cloudBtn → openCloud() → openReactModal('cloud')
 * ========================================================================== */
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import Modal, { UploadIcon, focusOnMount } from './Modal';
import { cancelUpload, closeModal, cloud, deleteCloudFile, fmtBytes, getCloudRev, queueCloud, rel, subscribeCloud } from './legacy';

export default function CloudDialog() {
  useSyncExternalStore(subscribeCloud, getCloudRev); // 기존 코드가 바꾸면 다시 그린다 (값은 cloud에서 바로 읽음)
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false); // 파일을 창 위로 끌고 있는 중
  const [armed, setArmed] = useState<string | null>(null); // "정말 삭제"로 바뀐 파일 id
  const [deleting, setDeleting] = useState<string | null>(null);
  const armTimer = useRef(0);
  useEffect(() => () => clearTimeout(armTimer.current), []);

  const L = cloud.limits, files = cloud.files ?? [];
  const pick = () => input.current?.click();

  // 삭제: 첫 번째 누름은 "정말 삭제"로 바꾸기만, 3초 안에 같은 버튼을 한 번 더 누르면 지운다
  async function del(id: string) {
    clearTimeout(armTimer.current);
    if (armed !== id) {
      setArmed(id);
      armTimer.current = window.setTimeout(() => setArmed((a) => (a === id ? null : a)), 3000);
      return;
    }
    setArmed(null);
    setDeleting(id);
    await deleteCloudFile(id);
    setDeleting(null);
  }

  // 창 어디에 놓아도 받는다 (파일을 끌 때만)
  const hasFiles = (e: DragEvent) => [...e.dataTransfer.types].includes('Files');
  const wrapProps = {
    onDragOver: (e: DragEvent<HTMLDivElement>) => { if (!hasFiles(e)) return; e.preventDefault(); setOver(true); },
    onDragLeave: (e: DragEvent<HTMLDivElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
    onDrop: (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setOver(false); queueCloud([...e.dataTransfer.files]); },
  };

  const empty = cloud.error ? cloud.error : !cloud.files ? '불러오는 중…' : null;
  return (
    <Modal title="파일 보관함" width={560} wrapProps={wrapProps}
      foot={<>
        <span className="hint">같은 계정으로 로그인한 다른 기기에서 내려받을 수 있습니다.</span>
        <button className="btn" type="button" onClick={closeModal}>닫기</button>
      </>}>
      <div className={'drop-zone cloud-drop' + (over ? ' over' : '')} ref={focusOnMount} role="button" tabIndex={0} onClick={pick}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}>
        <UploadIcon />
        <strong>파일을 여기로 끌어다 놓으세요</strong>
        <span>또는 눌러서 고르기 · 여러 개 한 번에 · 파일 하나 {fmtBytes(L.file)}까지</span>
      </div>
      <input ref={input} type="file" multiple hidden
        onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; queueCloud(l); }} />
      <div className="cloud-usage">
        {cloud.files && <>
          <span>{fmtBytes(cloud.used)} / {fmtBytes(L.total)} 사용 · 파일 {files.length}개</span>
          <span className="bar"><i style={{ width: Math.min(100, (cloud.used / L.total) * 100).toFixed(1) + '%' }} /></span>
        </>}
      </div>
      <div className="cloud-list">
        {cloud.queue.map((u) => (
          <div className="cloud-item" key={u.key}>
            <FileIcon />
            <div className="ct">
              <b>{u.file.name}</b>
              <span>{u.started ? '올리는 중' : '기다리는 중'} · {fmtBytes(u.file.size)}</span>
              <div className="prog"><i style={{ width: (u.pct || 0) + '%' }} /></div>
            </div>
            <button className="btn small" type="button" onClick={() => cancelUpload(u.key)}>취소</button>
          </div>
        ))}
        {files.map((f) => (
          <div className="cloud-item" key={f.id}>
            <FileIcon />
            <div className="ct"><b title={f.name}>{f.name}</b><span>{fmtBytes(f.size)} · {rel(f.createdAt)}</span></div>
            <a className="btn small" href={'/api/files/' + encodeURIComponent(f.id)} download title="이 기기에 내려받기">내려받기</a>
            <button className="btn small danger" type="button" disabled={deleting === f.id} onClick={() => del(f.id)}>
              {armed === f.id ? '정말 삭제' : '삭제'}
            </button>
          </div>
        ))}
        {!cloud.queue.length && !files.length && (
          <div className="cloud-empty">
            {empty ?? <>올린 파일이 없습니다.<br />여기에 올려 두면 다른 기기에서 같은 계정으로 로그인해 내려받을 수 있습니다.</>}
          </div>
        )}
      </div>
    </Modal>
  );
}

/** 파일 아이콘 (목록 왼쪽) */
function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" />
    </svg>
  );
}
