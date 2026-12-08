/* ============================================================================
 *  프로필 이미지 창 (예전 account/avatar.js의 창 부분을 React로 옮김)
 * ============================================================================
 *  1) 사진 고르기: 끌어다 놓기(창 어디에 놓아도) · 눌러서 고르기 · Enter/Space · Ctrl+V 붙여넣기
 *  2) 자르기: 사진을 끌어 위치를 맞추고, 휠 · 막대로 확대(1~4배), 90° 회전. 동그라미 안이 결과이고 작은 미리보기 3개
 *  3) 저장: 256×256 JPEG(보통 20~40KB) → saveAvatarImage()(account/avatar.js)가 서버에 보내고 계정에 반영
 *  자르기 상태(이미지 · 회전 · 확대 · 위치)는 useRef에 두고 캔버스에 직접 그린다 (끌 때마다 React를 다시 그리지 않게).
 *  여는 곳: 계정 메뉴 "프로필 이미지" → openAvatarDialog() → openReactModal('avatar')
 * ========================================================================== */
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import Modal, { UploadIcon, focusOnMount } from './Modal';
import { S, ask, closeModal, removeAvatarImage, saveAvatarImage, toast } from './legacy';

const AVATAR_SIZE = 256, CROP_V = 260; // 결과 크기, 자르기 화면 크기(px)
interface Crop { img: HTMLImageElement; rot: number; zoom: number; ox: number; oy: number }

// 회전을 반영한 사진 크기
const dims = (c: Crop) => (c.rot % 180 ? { w: c.img.naturalHeight, h: c.img.naturalWidth } : { w: c.img.naturalWidth, h: c.img.naturalHeight });
// "동그라미를 꽉 채우는" 배율 × 확대 배율
const scaleOf = (c: Crop) => { const { w, h } = dims(c); return Math.max(CROP_V / w, CROP_V / h) * c.zoom; };
// 사진이 자르기 칸 밖으로 빠져 빈 곳이 생기지 않게 위치를 제한한다
function clamp(c: Crop) {
  const { w, h } = dims(c), s = scaleOf(c);
  const mx = Math.max(0, (w * s - CROP_V) / 2), my = Math.max(0, (h * s - CROP_V) / 2);
  c.ox = Math.min(mx, Math.max(-mx, c.ox));
  c.oy = Math.min(my, Math.max(-my, c.oy));
}
// 자르기 화면(CROP_V px)과 같은 모양을 canvas 크기에 맞춰 그린다 (화면 · 미리보기 · 결과가 같은 함수)
function paint(c: Crop, canvas: HTMLCanvasElement, bg: string) {
  const out = canvas.width, k = out / CROP_V, ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, out, out);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.translate(CROP_V / 2 + c.ox, CROP_V / 2 + c.oy);
  ctx.rotate(c.rot * Math.PI / 180);
  const s = scaleOf(c);
  ctx.scale(s, s);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c.img, -c.img.naturalWidth / 2, -c.img.naturalHeight / 2);
}

export default function AvatarDialog() {
  const input = useRef<HTMLInputElement>(null);
  const crop = useRef<Crop | null>(null);
  const [step, setStep] = useState<'drop' | 'crop'>('drop');
  const [imgKey, setImgKey] = useState(0); // 새 사진을 고를 때마다 바뀐다 (자르기 화면을 처음부터)
  const [zoom, setZoomState] = useState(1); // 막대 표시용 (실제 값은 crop.current.zoom)
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const big = useRef<HTMLCanvasElement>(null);
  const previews = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []); // 개발 모드(StrictMode)는 붙였다 떼었다 다시 붙이므로 붙을 때 true로

  // 자르기 화면과 미리보기를 다시 그린다
  function refresh() {
    const c = crop.current;
    if (!c || !big.current) return;
    clamp(c);
    paint(c, big.current, '#222');
    previews.current?.querySelectorAll('canvas').forEach((cv) => paint(c, cv, '#fff'));
  }
  function setZoom(z: number) {
    const c = crop.current;
    if (!c) return;
    c.zoom = Math.min(4, Math.max(1, z));
    setZoomState(c.zoom);
    refresh();
  }
  useLayoutEffect(() => { if (step === 'crop') refresh(); }, [step, imgKey]);

  // 휠로 확대/축소 (페이지가 스크롤되지 않게 passive: false)
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); if (crop.current) setZoom(crop.current.zoom * Math.exp(-e.deltaY * 0.0015)); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [step]);

  // 고른 파일을 확인하고(형식 · 15MB) 불러와 자르기 화면으로
  function load(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { toast('PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다.'); return; }
    if (file.size > 15 * 1024 * 1024) { toast('15MB 이하의 이미지를 골라 주세요.'); return; }
    const reader = new FileReader();
    reader.onerror = () => toast('이미지를 읽을 수 없습니다.');
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => toast('이미지를 읽을 수 없습니다.');
      img.onload = () => {
        if (!alive.current) return; // 그사이 창을 닫았으면 무시
        crop.current = { img, rot: 0, zoom: 1, ox: 0, oy: 0 };
        setZoomState(1);
        setImgKey((k) => k + 1);
        setStep('crop');
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }
  const pick = () => input.current?.click();

  // Ctrl+V로 복사한 이미지 붙여넣기 (창이 열려 있는 동안)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith('image/'));
      if (f) { e.preventDefault(); load(f); }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  // 사진을 끌어 위치 맞추기
  const drag = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
    setGrabbing(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current, c = crop.current;
    if (!d || !c) return;
    c.ox += e.clientX - d.x; c.oy += e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    refresh();
  };
  const onPointerUp = () => { drag.current = null; setGrabbing(false); };

  const rotate = (deg: number) => { const c = crop.current; if (c) { c.rot = (c.rot + deg) % 360; refresh(); } };
  const reset = () => { const c = crop.current; if (c) { Object.assign(c, { rot: 0, ox: 0, oy: 0 }); setZoom(1); } };

  // 자른 모양을 256px JPEG로 만들어 저장
  async function save() {
    const c = crop.current;
    if (!c) return;
    const cv = document.createElement('canvas');
    cv.width = cv.height = AVATAR_SIZE;
    paint(c, cv, '#fff'); // 투명한 PNG는 흰 배경으로
    let image = cv.toDataURL('image/jpeg', 0.85);
    if (image.length > 290000) image = cv.toDataURL('image/jpeg', 0.7);
    setSaving(true);
    try {
      await saveAvatarImage(image);
      closeModal();
      toast('프로필 이미지를 바꿨습니다.');
    } catch (err) {
      if (alive.current) setSaving(false);
      toast((err as Error).message || '프로필 이미지를 올리지 못했습니다.');
    }
  }
  async function remove() {
    if (!(await ask({ message: '프로필 이미지를 삭제할까요?', ok: '삭제', danger: true }))) return;
    try {
      await removeAvatarImage();
      closeModal();
      toast('프로필 이미지를 삭제했습니다.');
    } catch (e) { toast((e as Error).message); }
  }

  // 창 어디에 놓아도 받는다
  const wrapProps = {
    onDragOver: (e: DragEvent<HTMLDivElement>) => { if (![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); setOver(true); },
    onDragLeave: (e: DragEvent<HTMLDivElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
    onDrop: (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setOver(false); load([...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))); },
  };

  const fileInput = <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden
    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; load(f); }} />;

  if (step === 'drop') {
    return (
      <Modal title="프로필 이미지" width={540} wrapProps={wrapProps}
        foot={<>
          {S.currentUser?.image && <button className="btn danger" type="button" onClick={remove}>지금 이미지 삭제</button>}
          <span className="hint" />
          <button className="btn" type="button" onClick={closeModal}>취소</button>
        </>}>
        <div className={'drop-zone' + (over ? ' over' : '')} ref={focusOnMount} role="button" tabIndex={0} onClick={pick}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}>
          <UploadIcon />
          <strong>사진을 여기로 끌어다 놓으세요</strong>
          <span>또는 눌러서 고르기 · 복사한 이미지는 Ctrl+V로 붙여넣기</span>
          <span>PNG · JPG · WEBP · GIF, 15MB 이하</span>
        </div>
        {fileInput}
      </Modal>
    );
  }

  return (
    <Modal title="프로필 이미지" width={540} wrapProps={wrapProps}
      foot={<>
        <button className="btn" type="button" onClick={pick}>다른 사진</button>
        <span className="hint" />
        <button className="btn" type="button" onClick={closeModal}>취소</button>
        <button className="btn primary" type="button" disabled={saving} onClick={save}>저장</button>
      </>}>
      <div className="crop-wrap">
        <div ref={stage} className={'crop-stage' + (grabbing ? ' grabbing' : '')} title="끌어서 위치 맞추기 · 휠로 확대/축소"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <canvas ref={big} width={CROP_V * 2} height={CROP_V * 2} /><div className="crop-mask" />
        </div>
        <div className="crop-side">
          <div>
            <div className="crop-ctl" style={{ marginBottom: 6 }}>미리보기</div>
            <div className="crop-previews" ref={previews}>
              <canvas className="pv" width={144} height={144} style={{ width: 72, height: 72 }} />
              <canvas className="pv" width={80} height={80} style={{ width: 40, height: 40 }} />
              <canvas className="pv" width={56} height={56} style={{ width: 28, height: 28 }} />
            </div>
          </div>
          <label className="crop-ctl">작게 <input type="range" min={1} max={4} step={0.01} value={zoom} aria-label="확대"
            onChange={(e) => setZoom(parseFloat(e.target.value))} /> 크게</label>
          <div className="crop-btns">
            <button className="btn small" type="button" title="왼쪽으로 90° 회전" onClick={() => rotate(270)}>↺ 회전</button>
            <button className="btn small" type="button" title="오른쪽으로 90° 회전" onClick={() => rotate(90)}>↻ 회전</button>
            <button className="btn small" type="button" onClick={reset}>처음대로</button>
          </div>
          <p className="lead" style={{ margin: 0 }}>사진을 끌어서 위치를 맞추고 휠이나 막대로 크기를 조절하세요. 동그라미 안이 프로필 이미지가 됩니다.</p>
        </div>
      </div>
      {fileInput}
    </Modal>
  );
}
