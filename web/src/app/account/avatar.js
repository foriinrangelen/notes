/* ============================================================================
 *  프로필 이미지 — 저장 · 삭제 (계정 데이터)
 * ============================================================================
 *  창(사진 고르기 · 자르기 화면)은 React로 옮겼다: src/notes-ui/AvatarDialog.tsx.
 *  이 파일에는 계정 데이터(S.currentUser)를 바꾸는 일만 남았다.
 *    openAvatarDialog()    창 열기 → openReactModal('avatar') (계정 메뉴 account/account.js가 부른다)
 *    saveAvatarImage(url)  256px JPEG data URL을 /api/auth/update-user 로 보낸다
 *                          → 서버가 KV에 저장하고 /av/<id> 주소를 돌려준다 → 계정 버튼 · 이 기기 저장본 갱신
 *    removeAvatarImage()   프로필 이미지 삭제
 *  실패하면 오류를 던진다 (창이 알림을 띄운다).
 * ========================================================================== */
import { S } from '../core/store.js';
import { api } from '../data/api.js';
import { saveLocalSoon } from '../data/offline.js';
import { updateAccount } from './account.js';
import { openReactModal } from '../ui/modal.js';

// 프로필 이미지 창 열기
export function openAvatarDialog() { openReactModal('avatar'); }

// 자른 이미지(data URL) 저장. 서버가 저장소에 둔 주소(/av/<id>)를 계정에 넣는다
export async function saveAvatarImage(image) {
  const r = await api('POST', '/api/auth/update-user', { image });
  setImage((r && typeof r.image === 'string' && r.image) || image);
}
// 프로필 이미지 삭제
export async function removeAvatarImage() {
  await api('POST', '/api/auth/update-user', { image: null });
  setImage(null);
}
// 계정의 image 칸을 바꾸고 화면(계정 버튼 · 메뉴)과 이 기기 저장본에 반영
function setImage(image) {
  S.currentUser = { ...S.currentUser, image };
  updateAccount();
  saveLocalSoon();
}
