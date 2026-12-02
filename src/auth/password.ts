/**
 * ============================================================================
 *  비밀번호 해시 (Web Crypto PBKDF2-SHA256)
 * ============================================================================
 *
 *  비밀번호는 원문을 저장하지 않고, 되돌릴 수 없는 "해시"로 바꿔 저장한다.
 *  로그인할 때는 입력한 비밀번호를 같은 방법으로 해시해서 저장값과 같은지 비교한다.
 *
 *  왜 PBKDF2인가
 *    Better Auth의 기본값(scrypt)은 계산이 무거워서, Cloudflare Workers 무료 플랜의
 *    CPU 한도(요청당 10ms)를 넘어 가입·로그인이 실패할 수 있다.
 *    PBKDF2는 Workers에 내장된 Web Crypto로 빠르게 계산된다.
 *
 *  저장 형식
 *    pbkdf2_sha256$<반복 횟수>$<salt(base64)>$<hash(base64)>
 *    예) pbkdf2_sha256$50000$Pt9b...==$Xk2...=
 *
 *    - salt: 사용자마다 다른 무작위 값. 같은 비밀번호라도 저장값이 달라진다.
 *    - 반복 횟수를 저장값에 같이 적어 두기 때문에, 나중에 PASSWORD_ITERATIONS를 올려도
 *      예전에 가입한 사람의 비밀번호는 그때의 횟수로 그대로 확인된다.
 *
 *  반복 횟수 정하기
 *    횟수가 많을수록 안전하지만 CPU를 더 쓴다.
 *    - 무료 플랜: 50,000 (기본값, wrangler.jsonc의 PASSWORD_ITERATIONS)
 *    - 유료 플랜: 100,000 권장 (Workers의 PBKDF2 상한이 100,000회)
 * ============================================================================
 */

const PREFIX = 'pbkdf2_sha256'; // 저장 형식 이름 (나중에 방식을 바꿀 때 구분용)
const KEY_BITS = 256;           // 해시 길이 (256비트 = 32바이트)
const MAX_ITERATIONS = 100_000; // Workers가 허용하는 최대 반복 횟수

const enc = new TextEncoder();
const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** 비밀번호 + salt + 반복 횟수 → 해시 바이트 */
async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, KEY_BITS);
  return new Uint8Array(bits);
}

/**
 * 가입·비밀번호 변경 때 호출: 비밀번호를 저장용 문자열로 바꾼다.
 * @param iterations 반복 횟수. 10,000 ~ 100,000 사이로 맞춘다
 */
export async function hashPassword(password: string, iterations: number): Promise<string> {
  const iter = Math.min(MAX_ITERATIONS, Math.max(10_000, Math.floor(iterations) || 50_000));
  const salt = crypto.getRandomValues(new Uint8Array(16)); // 사용자마다 새 무작위 salt
  const hash = await derive(password, salt, iter);
  return `${PREFIX}$${iter}$${toB64(salt)}$${toB64(hash)}`;
}

/**
 * 로그인 때 호출: 입력한 비밀번호가 저장값과 맞는지 확인한다.
 * 형식이 다르거나 망가진 저장값이면 false.
 */
export async function verifyPassword(stored: string, password: string): Promise<boolean> {
  const [prefix, iterStr, saltB64, hashB64] = stored.split('$');
  const iter = Number(iterStr);
  if (prefix !== PREFIX || !Number.isInteger(iter) || iter < 1 || iter > MAX_ITERATIONS || !saltB64 || !hashB64) return false;

  const expected = fromB64(hashB64);
  const actual = await derive(password, fromB64(saltB64), iter); // 저장 당시의 salt·횟수로 다시 계산
  if (actual.length !== expected.length) return false;

  // 앞에서부터 하나씩 비교하다 틀리면 바로 멈추면, 걸린 시간으로 정답을 추측할 수 있다(타이밍 공격).
  // 그래서 끝까지 다 비교한 뒤 결과를 본다.
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}
