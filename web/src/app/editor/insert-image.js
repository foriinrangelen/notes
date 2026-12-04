/* ============================================================================
 *  본문에 이미지 넣기
 * ============================================================================
 *  고르기 · 붙여넣기 · 끌어다 놓기 → 크면 줄이고(shrinkImage) → /api/images 로 올림 → <img src="/img/<id>">
 *  서버에 못 올리면(오프라인 등) data URL로 본문에 직접 넣는다.
 *  올리는 동안 커서가 움직여도 원래 자리에 넣는다 (S.savedRange 복사본).
 * ========================================================================== */
import { S } from '../core/store.js';
import { $, state } from '../core/base.js';
import { exec } from './edit-layout.js';
import { toast } from '../share/share-view.js';

/* 본문 이미지 넣기
   - 큰 사진은 줄인다 (저장소에 올릴 때 가로 1600px, note 안에 넣을 때 1200px, JPEG)
   - 서버에 이미지 저장소(KV)가 있으면 올리고 본문에는 주소(/img/<id>)만 넣는다 → note가 가볍다
   - 저장소가 없거나 오프라인이면 예전처럼 note 안에 data: 주소로 넣는다 */
export function readDataUrl(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); }); }
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('이미지를 읽을 수 없습니다.')); i.src = src; });
// 큰 이미지를 max px 안으로 줄이고 keepUnder 바이트보다 작게
async function shrinkImage(file, max, keepUnder) {
  const dataUrl = await readDataUrl(file);
  const img = await loadImg(dataUrl);
  let w = img.naturalWidth, h = img.naturalHeight;
  if (w <= max && file.size <= keepUnder) return { blob: file, dataUrl, w, h }; // 작으면 그대로 (GIF 움직임·PNG 투명 유지)
  const s = Math.min(1, max / w);
  w = Math.round(w * s); h = Math.round(h * s);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
  return { blob, dataUrl: c.toDataURL('image/jpeg', 0.85), w, h };
}
// 이미지를 /api/images 로 올리고 주소(/img/<id>)를 돌려준다
async function uploadImage(blob) {
  let res;
  try {
    res = await fetch('/api/images', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type, 'X-Requested-With': 'knotes' }, body: blob });
  } catch (e) { throw { offline: true, message: '오프라인' }; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, message: data.error || `이미지를 올리지 못했습니다 (${res.status}).` };
  return data.url;
}
// 이미지 파일을 커서 자리에 넣기 (올리기 실패 시 data URL로)
export async function insertImageFile(file) {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) { toast('PNG, JPG, GIF, WEBP 이미지만 넣을 수 있습니다.'); return; }
  const range = S.savedRange && S.savedRange.cloneRange(); // 올리는 동안 커서가 움직여도 원래 자리에 넣는다
  const put = (src, w, h) => {
    if (!state.editing || !$('#edBody')) { toast('편집을 마쳐서 이미지를 넣지 못했습니다.'); return; }
    S.savedRange = range;
    exec('insertHTML', `<img src="${src}" width="${w}" height="${h}" alt="">`);
  };
  try {
    if (S.config.images && S.currentUser && navigator.onLine !== false) {
      const r = await shrinkImage(file, 1600, 1.5 * 1024 * 1024);
      toast('이미지를 올리는 중…');
      try {
        put(await uploadImage(r.blob), r.w, r.h);
        return;
      } catch (e) {
        if (e.status === 413 || e.status === 400) { toast(e.message); return; }
        toast('이미지 저장소에 올리지 못해 note 안에 넣었습니다.');
      }
    }
    const r = await shrinkImage(file, 1200, 400 * 1024);
    put(r.dataUrl, r.w, r.h);
  } catch (e) {
    toast(e.message || '이미지를 읽을 수 없습니다.');
  }
}
