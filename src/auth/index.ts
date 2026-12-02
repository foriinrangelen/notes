/**
 * ============================================================================
 *  인증 설정 (Better Auth)
 * ============================================================================
 *
 *  Better Auth가 /api/auth/* 주소로 아래 기능을 제공한다. (화면에서 쓰는 것만 정리)
 *
 *    POST /api/auth/sign-up/email      가입 { email, password, name, username, rememberMe }
 *    POST /api/auth/sign-in/username   로그인 { username, password, rememberMe }
 *    POST /api/auth/sign-out           로그아웃
 *    GET  /api/auth/get-session        지금 로그인한 사용자 (없으면 null)
 *    POST /api/auth/update-user        표시 이름 변경 { name }
 *    POST /api/auth/change-password    비밀번호 변경 { currentPassword, newPassword, revokeOtherSessions }
 *    POST /api/auth/request-password-reset  재설정 메일 요청 { email, redirectTo }  ← 화면은 /api/password-reset을 거쳐서 부른다
 *    GET  /api/auth/reset-password/:token   메일의 링크. 토큰을 확인하고 redirectTo?token=... 으로 보낸다
 *    POST /api/auth/reset-password     새 비밀번호 저장 { newPassword, token }
 *
 *  정책 요약
 *    - 로그인은 "아이디"로 한다(username 플러그인). 가입할 때 이메일도 받아 둔다(나중에 비밀번호 찾기용).
 *    - 비밀번호는 PBKDF2로 해시해서 저장한다 → src/auth/password.ts
 *    - 로그인 상태는 쿠키(HttpOnly, SameSite=Lax, https면 Secure)로 유지한다.
 *    - 세션은 30일. 쓰는 동안 하루에 한 번씩 만료일이 연장된다.
 *      "자동 로그인"을 끄고 로그인하면(rememberMe: false) 브라우저를 닫을 때 끝난다.
 *    - 비밀번호를 잊으면 가입 때 받은 이메일로 재설정 링크(1시간 유효)를 보낸다 → src/mail.ts
 *      재설정하면 모든 기기의 로그인이 끊긴다.
 *    - 로그인·가입 시도 횟수를 IP별로 제한한다. 기록은 DB(rate_limit 테이블)에 남긴다.
 *      (Workers는 요청마다 메모리가 공유되지 않아서 메모리에 세면 제한이 안 걸림)
 *
 *  왜 함수(createAuth)로 만들었나
 *    Workers에서는 D1 바인딩(env.DB)이 요청이 들어온 뒤에야 생긴다.
 *    그래서 파일을 읽을 때 한 번 만드는 대신, 요청마다 createAuth(env, origin)로 만든다.
 * ============================================================================
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { username } from 'better-auth/plugins/username';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../db/schema';
import { resetPasswordMail, sendMail } from '../mail';
import { hashPassword, verifyPassword } from './password';

const DAY = 60 * 60 * 24; // 하루(초). Better Auth의 시간 설정은 초 단위

/** 아이디에 쓸 수 있는 글자: 한글·영문 등 모든 글자, 숫자, _ . - (길이는 아래에서 2~20자로 제한) */
export const USERNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

/**
 * 요청 하나를 처리할 Better Auth 인스턴스를 만든다.
 * @param env            Cloudflare 바인딩과 환경 변수 (wrangler.jsonc, .dev.vars)
 * @param requestOrigin  지금 접속한 주소 (예: https://notes.example.workers.dev)
 * @param waitUntil      응답을 보낸 뒤에도 마저 실행할 작업을 맡기는 함수 (메일 발송용. Workers의 ctx.waitUntil)
 */
export function createAuth(env: Env, requestOrigin: string, waitUntil: (p: Promise<unknown>) => void = () => {}) {
  // 내 도메인을 연결했다면 wrangler.jsonc의 BETTER_AUTH_URL로 고정하는 것을 권장. 비어 있으면 접속 주소를 쓴다
  const baseURL = env.BETTER_AUTH_URL || requestOrigin;
  // 비밀번호 해시 반복 횟수 (wrangler.jsonc의 PASSWORD_ITERATIONS)
  const iterations = Number(env.PASSWORD_ITERATIONS) || 50_000;

  return betterAuth({
    appName: 'Notes',
    baseURL,
    basePath: '/api/auth',             // Better Auth 주소의 앞부분
    secret: env.BETTER_AUTH_SECRET,    // 세션·쿠키 서명용 비밀값 (로컬: .dev.vars / 배포: wrangler secret)
    trustedOrigins: [baseURL],         // 이 주소에서 온 요청만 믿는다

    // DB 연결: D1을 Drizzle로 감싸서 Better Auth에 넘긴다. 테이블 정의는 src/db/schema.ts
    database: drizzleAdapter(drizzle(env.DB, { schema }), { provider: 'sqlite', schema }),

    // 이메일+비밀번호 방식 켜기 (username 플러그인이 이 위에서 "아이디 로그인"을 추가한다)
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true, // 가입하면 바로 로그인된 상태가 된다
      // 기본 scrypt 대신 PBKDF2 사용 (Workers 무료 플랜 CPU 한도 때문. 자세한 이유는 password.ts)
      password: {
        hash: (password) => hashPassword(password, iterations),
        verify: ({ hash, password }) => verifyPassword(hash, password),
      },
      // 비밀번호 재설정 메일. 응답을 먼저 보내고 메일은 뒤에서 보낸다
      // (기다렸다 응답하면 "가입된 이메일이면 느리다"는 차이로 가입 여부가 드러날 수 있어서)
      sendResetPassword: async ({ user, url }) => {
        waitUntil(sendMail(env, baseURL, resetPasswordMail(user.email, user.name, url)));
      },
      resetPasswordTokenExpiresIn: 60 * 60, // 재설정 링크 유효 시간: 1시간
      revokeSessionsOnPasswordReset: true,  // 재설정하면 다른 기기의 로그인을 모두 끊는다
    },

    plugins: [
      // 아이디 로그인. 아이디는 소문자로 바꿔 저장하므로(username) 대소문자를 구분하지 않고,
      // 사용자가 입력한 모양은 displayUsername에 따로 남는다.
      username({
        minUsernameLength: 2,
        maxUsernameLength: 20,
        usernameValidator: (name) => USERNAME_RE.test(name),
      }),
    ],

    session: {
      expiresIn: 30 * DAY, // 로그인 유지 기간
      updateAge: DAY,      // 이 간격마다 만료일을 다시 30일 뒤로 미룬다 (쓰는 동안 계속 유지)
    },

    // 시도 횟수 제한. window(초) 동안 max번을 넘으면 429(Too Many Requests)
    // 성공한 요청도 횟수에 포함된다.
    rateLimit: {
      enabled: true,          // 기본값은 "운영 환경에서만"이라 명시적으로 켠다
      storage: 'database',    // rate_limit 테이블에 기록
      window: 60,             // 그 밖의 인증 요청: 1분에
      max: 100,               //                    100번까지
      customRules: {
        '/sign-in/username': { window: 15 * 60, max: 10 }, // 로그인: 15분에 10번
        '/sign-in/email': { window: 15 * 60, max: 10 },
        '/sign-up/email': { window: 60 * 60, max: 10 },    // 가입: 1시간에 10번
        '/change-password': { window: 15 * 60, max: 10 },  // 비밀번호 변경: 15분에 10번
        '/request-password-reset': { window: 60 * 60, max: 5 }, // 재설정 메일: 1시간에 5번 (메일 폭탄 방지)
        '/reset-password': { window: 15 * 60, max: 10 },   // 새 비밀번호 저장: 15분에 10번
      },
    },

    advanced: {
      // 시도 제한에 쓸 "접속한 사람의 IP". Cloudflare가 넣어 주는 헤더라 사용자가 위조할 수 없다
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      // https 주소일 때만 쿠키에 Secure를 붙인다 (로컬 http://localhost 개발에서도 로그인되게)
      useSecureCookies: baseURL.startsWith('https://'),
    },
  });
}

/** createAuth가 돌려주는 인스턴스의 타입 (src/types.ts에서 사용) */
export type Auth = ReturnType<typeof createAuth>;
