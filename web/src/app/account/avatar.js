import { S } from '../core/store.js';
import { $ } from '../core/base.js';
import { api } from '../data/api.js';
import { saveLocalSoon } from '../data/offline.js';
import { updateAccount } from './account.js';
import { ask, toast } from '../share/share-view.js';
import { closeModal, modalOpen, openModal, setModalFoot } from '../ui/modal.js';

/* ---------- 프로필 이미지 창 ----------
   1) 사진 고르기: 끌어다 놓기 · 눌러서 고르기 · Ctrl+V 붙여넣기
   2) 자르기: 사진을 끌어 위치를 맞추고, 휠·막대로 확대, 90° 회전. 동그라미 안이 결과이고 작은 크기 미리보기를 함께 보여 준다
   3) 저장: 256×256 JPEG(보통 20~40KB)로 만들어 계정의 image 칸에 저장. 서버가 형식·크기(220KB 이하)를 한 번 더 검사한다 */
const AVATAR_SIZE = 256, CROP_V = 260; // 결과 크기, 자르기 화면 크기(px)
const crop = { img: null, rot: 0, zoom: 1, ox: 0, oy: 0 };
export const ICON_UPLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>';

export function openAvatarDialog() {
  openModal({ title: '프로필 이미지', width: 540, kind: 'avatar', onClick: onAvatarClick });
  showAvatarDrop();
}
function showAvatarDrop() {
  crop.img = null;
  $('#modalBody').innerHTML = `
      <div class="drop-zone" id="avDrop" role="button" tabindex="0" data-av="pick">
        ${ICON_UPLOAD}
        <strong>사진을 여기로 끌어다 놓으세요</strong>
        <span>또는 눌러서 고르기 · 복사한 이미지는 Ctrl+V로 붙여넣기</span>
        <span>PNG · JPG · WEBP · GIF, 15MB 이하</span>
      </div>`;
  setModalFoot(`${S.currentUser.image ? '<button class="btn danger" data-av="remove">지금 이미지 삭제</button>' : ''}<span class="hint"></span><button class="btn" data-modal-close>취소</button>`);
  $('#avDrop').focus();
}
function showAvatarCrop() {
  $('#modalBody').innerHTML = `
      <div class="crop-wrap">
        <div class="crop-stage" id="cropStage" title="끌어서 위치 맞추기 · 휠로 확대/축소">
          <canvas id="cropCanvas" width="${CROP_V * 2}" height="${CROP_V * 2}"></canvas><div class="crop-mask"></div>
        </div>
        <div class="crop-side">
          <div>
            <div class="crop-ctl" style="margin-bottom:6px">미리보기</div>
            <div class="crop-previews">
              <canvas class="pv" width="144" height="144" style="width:72px;height:72px"></canvas>
              <canvas class="pv" width="80" height="80" style="width:40px;height:40px"></canvas>
              <canvas class="pv" width="56" height="56" style="width:28px;height:28px"></canvas>
            </div>
          </div>
          <label class="crop-ctl">작게 <input type="range" id="cropZoom" min="1" max="4" step="0.01" value="${crop.zoom}" aria-label="확대"> 크게</label>
          <div class="crop-btns">
            <button class="btn small" data-av="rotL" title="왼쪽으로 90° 회전">↺ 회전</button>
            <button class="btn small" data-av="rotR" title="오른쪽으로 90° 회전">↻ 회전</button>
            <button class="btn small" data-av="reset">처음대로</button>
          </div>
          <p class="lead" style="margin:0">사진을 끌어서 위치를 맞추고 휠이나 막대로 크기를 조절하세요. 동그라미 안이 프로필 이미지가 됩니다.</p>
        </div>
      </div>`;
  setModalFoot('<button class="btn" data-av="pick">다른 사진</button><span class="hint"></span><button class="btn" data-modal-close>취소</button><button class="btn primary" data-av="save">저장</button>');
  const stage = $('#cropStage');
  stage.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('grabbing');
    let x = e.clientX, y = e.clientY;
    const move = (ev) => { crop.ox += ev.clientX - x; crop.oy += ev.clientY - y; x = ev.clientX; y = ev.clientY; refreshCrop(); };
    const up = () => { stage.classList.remove('grabbing'); stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up); };
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
  });
  stage.addEventListener('wheel', (e) => { e.preventDefault(); setCropZoom(crop.zoom * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  $('#cropZoom').addEventListener('input', (e) => setCropZoom(parseFloat(e.target.value)));
  refreshCrop();
}
// 회전을 반영한 사진 크기, "동그라미를 꽉 채우는" 배율 × 확대 배율
const cropDims = () => (crop.rot % 180 ? { w: crop.img.naturalHeight, h: crop.img.naturalWidth } : { w: crop.img.naturalWidth, h: crop.img.naturalHeight });
const cropScale = () => { const { w, h } = cropDims(); return Math.max(CROP_V / w, CROP_V / h) * crop.zoom; };
function setCropZoom(z) {
  crop.zoom = Math.min(4, Math.max(1, z));
  if ($('#cropZoom')) $('#cropZoom').value = crop.zoom;
  refreshCrop();
}
// 사진이 자르기 칸 밖으로 빠져 빈 곳이 생기지 않게 위치를 제한한다
function clampCrop() {
  const { w, h } = cropDims(), s = cropScale();
  const mx = Math.max(0, (w * s - CROP_V) / 2), my = Math.max(0, (h * s - CROP_V) / 2);
  crop.ox = Math.min(mx, Math.max(-mx, crop.ox));
  crop.oy = Math.min(my, Math.max(-my, crop.oy));
}
// 자르기 화면(CROP_V px)과 같은 모양을 out×out 픽셀 캔버스에 그린다 (화면·미리보기·결과가 같은 함수)
function paintCrop(canvas, bg) {
  const out = canvas.width, k = out / CROP_V, ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, out, out);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.translate(CROP_V / 2 + crop.ox, CROP_V / 2 + crop.oy);
  ctx.rotate(crop.rot * Math.PI / 180);
  const s = cropScale();
  ctx.scale(s, s);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(crop.img, -crop.img.naturalWidth / 2, -crop.img.naturalHeight / 2);
}
function refreshCrop() {
  if (!crop.img || !$('#cropCanvas')) return;
  clampCrop();
  paintCrop($('#cropCanvas'), '#222');
  document.querySelectorAll('#modalBody canvas.pv').forEach((c) => paintCrop(c, '#fff'));
}
function loadAvatarFile(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { toast('PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다.'); return; }
  if (file.size > 15 * 1024 * 1024) { toast('15MB 이하의 이미지를 골라 주세요.'); return; }
  const reader = new FileReader();
  reader.onerror = () => toast('이미지를 읽을 수 없습니다.');
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => toast('이미지를 읽을 수 없습니다.');
    img.onload = () => {
      if (!modalOpen('avatar')) return;
      Object.assign(crop, { img, rot: 0, zoom: 1, ox: 0, oy: 0 });
      showAvatarCrop();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
async function saveAvatar(btn) {
  const c = document.createElement('canvas');
  c.width = c.height = AVATAR_SIZE;
  paintCrop(c, '#fff'); // 투명한 PNG는 흰 배경으로
  let image = c.toDataURL('image/jpeg', 0.85);
  if (image.length > 290000) image = c.toDataURL('image/jpeg', 0.7);
  btn.disabled = true;
  try {
    const r = await api('POST', '/api/auth/update-user', { image });
    S.currentUser = { ...S.currentUser, image: (r && typeof r.image === 'string' && r.image) || image }; // 서버가 저장소에 둔 주소 (/av/<id>)
    updateAccount();
    saveLocalSoon();
    closeModal();
    toast('프로필 이미지를 바꿨습니다.');
  } catch (err) {
    btn.disabled = false;
    toast(err.message || '프로필 이미지를 올리지 못했습니다.');
  }
}
async function onAvatarClick(t) {
  const b = t.closest('[data-av]');
  if (!b) return;
  const act = b.dataset.av;
  if (act === 'pick') $('#avatarFile').click();
  if (act === 'rotL' || act === 'rotR') { crop.rot = (crop.rot + (act === 'rotR' ? 90 : 270)) % 360; refreshCrop(); }
  if (act === 'reset') { Object.assign(crop, { rot: 0, ox: 0, oy: 0 }); setCropZoom(1); }
  if (act === 'save') saveAvatar(b);
  if (act === 'remove') {
    if (!(await ask({ message: '프로필 이미지를 삭제할까요?', ok: '삭제', danger: true }))) return;
    try {
      await api('POST', '/api/auth/update-user', { image: null });
      S.currentUser = { ...S.currentUser, image: null };
      updateAccount();
      saveLocalSoon();
      closeModal();
      toast('프로필 이미지를 삭제했습니다.');
    } catch (e) { toast(e.message); }
  }
}
$('#avatarFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; loadAvatarFile(f); });
// 창 안 어디에 놓아도 받는다
$('#modal').addEventListener('dragover', (e) => {
  if (!modalOpen('avatar') || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();
  const z = $('#avDrop'); if (z) z.classList.add('over');
});
$('#modal').addEventListener('dragleave', (e) => { const z = $('#avDrop'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
$('#modal').addEventListener('drop', (e) => {
  if (!modalOpen('avatar')) return;
  e.preventDefault();
  const z = $('#avDrop'); if (z) z.classList.remove('over');
  loadAvatarFile([...e.dataTransfer.files].find((f) => f.type.startsWith('image/')));
});
document.addEventListener('paste', (e) => {
  if (!modalOpen('avatar')) return;
  const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith('image/'));
  if (f) { e.preventDefault(); loadAvatarFile(f); }
});
document.addEventListener('keydown', (e) => { // 사진 고르기 칸에서 Enter/Space = 파일 고르기
  if (modalOpen('avatar') && e.target.id === 'avDrop' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#avatarFile').click(); }
});
