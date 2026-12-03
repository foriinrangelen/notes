/* ---------- 서버 통신 ---------- */
// 같은 주소의 /api/* 로 요청. 실패하면 { status, message } 또는 { offline: true }를 던진다
export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'knotes' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw { offline: true, message: '서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.' };
  }
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const d = data || {};
    throw { status: res.status, message: AUTH_ERRORS[d.code] || (res.status === 429 ? AUTH_ERRORS.TOO_MANY : d.error || d.message) || `요청을 처리하지 못했습니다 (${res.status}).` };
  }
  return data;
}
// Better Auth 오류 코드 → 안내 문구
export const AUTH_ERRORS = {
  INVALID_USERNAME_OR_PASSWORD: '아이디 또는 비밀번호가 맞지 않습니다.',
  USERNAME_IS_ALREADY_TAKEN: '이미 쓰이고 있는 아이디입니다.',
  USER_ALREADY_EXISTS: '이미 가입된 이메일입니다.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: '이미 가입된 이메일입니다.',
  USERNAME_TOO_SHORT: '아이디는 2자 이상이어야 합니다.',
  USERNAME_TOO_LONG: '아이디는 20자 이하여야 합니다.',
  INVALID_USERNAME: '아이디는 글자·숫자·_ . - 만 쓸 수 있습니다.',
  INVALID_EMAIL: '이메일 형식이 올바르지 않습니다.',
  PASSWORD_TOO_SHORT: '비밀번호는 8자 이상으로 정하세요.',
  PASSWORD_TOO_LONG: '비밀번호가 너무 깁니다.',
  INVALID_PASSWORD: '현재 비밀번호가 맞지 않습니다.',
  TOO_MANY: '시도가 너무 많습니다. 잠시 뒤 다시 시도하세요.',
  INVALID_TOKEN: '링크가 만료되었거나 이미 쓴 링크입니다. 비밀번호 찾기를 다시 해 주세요.',
};
// Better Auth 사용자 → 화면에서 쓰는 형태
export function toUser(u) { return ({ id: u.id, username: u.displayUsername || u.username || '', displayName: u.name || u.displayUsername || u.username || '', image: u.image || null }); }
