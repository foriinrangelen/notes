/**
 * ============================================================================
 *  DB 스키마 (Drizzle ORM, Cloudflare D1 = SQLite)
 * ============================================================================
 *
 *  테이블 목록
 *    [Better Auth가 쓰는 테이블]  ← 칼럼 이름·종류는 Better Auth가 정한 규칙을 따른다
 *      user          사용자 (username 플러그인이 username, displayUsername 칼럼을 추가)
 *      session       로그인 세션 (쿠키의 토큰과 연결)
 *      account       로그인 수단. 비밀번호 로그인은 providerId='credential', password 칸에 해시 저장
 *      verification  이메일 인증·비밀번호 재설정 토큰 (지금은 안 쓰지만 Better Auth 기본 테이블)
 *      rateLimit     로그인·가입 시도 횟수 기록
 *    [메모 앱 테이블]
 *      note          메모
 *      noteGroup     메모 그룹(폴더)
 *
 *  - 코드에서 쓰는 이름(camelCase, 예: userId)과 DB 칼럼 이름(snake_case, 예: user_id)을 따로 적는다.
 *  - 시간: Better Auth 테이블은 Date로 다룬다(DB에는 ms 숫자로 저장).
 *          메모 테이블은 화면과 똑같이 ms 숫자(Date.now())로 다룬다.
 *  - 사용자를 지우면 그 사람의 세션·계정·메모·그룹도 함께 지워진다(onDelete: 'cascade').
 *
 *  이 파일을 고친 뒤에는 반드시 마이그레이션을 새로 만든다 → drizzle.config.ts 참고
 *    npm run db:generate -- --name 바꾼_내용
 * ============================================================================
 */
import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** 만든 시각 / 고친 시각. 값을 안 주면 지금 시각이 들어가고, 고칠 때마다 updatedAt이 갱신된다 */
const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date()).$onUpdate(() => new Date()),
};

/* ===========================================================================
 * Better Auth 테이블
 * ========================================================================= */

/** 사용자 */
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),                         // Better Auth가 만드는 고유 id
  name: text('name').notNull(),                        // 표시 이름 (계정 메뉴 "이름 변경")
  email: text('email').notNull().unique(),             // 가입 때 받은 이메일 (나중에 비밀번호 찾기용)
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false), // 이메일 인증 여부
  image: text('image'),                                // 프로필 사진 주소 (지금은 안 씀)
  username: text('username').unique(),                 // 로그인 아이디. 소문자로 정규화되어 대소문자 구분 없음
  displayUsername: text('display_username'),           // 사용자가 입력한 그대로의 아이디 (화면 표시용)
  ...timestamps,
});

/** 로그인 세션. 쿠키에 담긴 토큰으로 "누가 로그인했는지"를 찾는다 */
export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(), // 이 시각이 지나면 로그아웃된 것으로 본다
  token: text('token').notNull().unique(),             // 세션 토큰 (쿠키 값과 연결)
  ipAddress: text('ip_address'),                       // 로그인한 IP (기록용)
  userAgent: text('user_agent'),                       // 로그인한 브라우저 정보 (기록용)
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  ...timestamps,
}, (t) => [index('session_user_id_idx').on(t.userId)]);

/** 로그인 수단 (비밀번호, 나중에 구글 로그인 등을 붙이면 한 사용자에 여러 개) */
export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),             // 로그인 수단 안에서의 id (비밀번호 로그인은 user id와 같음)
  providerId: text('provider_id').notNull(),           // 'credential' = 아이디/비밀번호 로그인
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),                   // ┐
  refreshToken: text('refresh_token'),                 // │ 소셜 로그인(OAuth)용 칸.
  idToken: text('id_token'),                           // │ 아이디/비밀번호 로그인에서는 비어 있다
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
  scope: text('scope'),                                // ┘
  password: text('password'),                          // 비밀번호 해시 "pbkdf2_sha256$반복$salt$hash" (src/auth/password.ts)
  ...timestamps,
}, (t) => [index('account_user_id_idx').on(t.userId)]);

/** 이메일 인증·비밀번호 재설정용 일회성 토큰 */
export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),            // 누구/무엇에 대한 토큰인지
  value: text('value').notNull(),                      // 토큰 값
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  ...timestamps,
}, (t) => [index('verification_identifier_idx').on(t.identifier)]);

/**
 * 로그인·가입 시도 횟수 기록 (src/auth/index.ts의 rateLimit 설정에서 사용)
 * Workers는 요청마다 메모리가 공유되지 않아서 DB에 둔다.
 * 코드 이름 rateLimit은 Better Auth가 찾는 이름이라 바꾸면 안 된다.
 */
export const rateLimit = sqliteTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),                 // "IP + 주소" 조합
  count: integer('count').notNull(),                   // 지금 구간에서 몇 번 시도했는지
  lastRequest: integer('last_request').notNull(),      // 마지막 시도 시각 (ms)
});

/* ===========================================================================
 * 메모 앱 테이블
 *  기본 키를 (user_id, id) 둘로 잡아서, 메모 id는 사용자 안에서만 겹치지 않으면 된다
 *  (화면이 만든 id를 그대로 쓰기 때문).
 * ========================================================================= */

/** note (메모 한 개) */
export const note = sqliteTable('note', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }), // 주인
  id: text('id').notNull(),                            // 화면이 만든 메모 id
  title: text('title').notNull().default(''),          // 제목 (빈 문서는 비어 있고 첫 줄이 제목 역할)
  html: text('html').notNull().default(''),            // 본문 HTML (이미지는 본문 안에 data: 주소로 들어감)
  layout: text('layout', { enum: ['blank', 'doc'] }).notNull().default('blank'), // blank=빈 A4, doc=제목·날짜 머리가 있는 양식
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),       // 목록 맨 위에 고정
  groupId: text('group_id'),                           // 들어 있는 그룹 id (없으면 null)
  sort: integer('sort').notNull().default(0),          // 목록 순서 (작을수록 위)
  // 쪽 설정 (문서마다 다름)
  margin: text('margin', { enum: ['normal', 'narrow', 'tight'] }).notNull().default('normal'), // A4 여백: 보통 20mm / 좁게 12.7mm / 아주 좁게 8mm
  lineHeight: real('line_height').notNull().default(1.7), // 본문 줄 간격 (글자 크기의 배수, 1.0 ~ 2.0)
  createdAt: integer('created_at').notNull(),          // 만든 시각 (ms 숫자)
  updatedAt: integer('updated_at').notNull(),          // 마지막으로 저장한 시각 (ms 숫자)
}, (t) => [primaryKey({ columns: [t.userId, t.id] })]);

/** notes 그룹(폴더) */
export const noteGroup = sqliteTable('note_group', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }), // 주인
  id: text('id').notNull(),                            // 화면이 만든 그룹 id
  name: text('name').notNull(),                        // 그룹 이름 (최대 30자)
  collapsed: integer('collapsed', { mode: 'boolean' }).notNull().default(false),       // 목록에서 접혀 있는지
  sort: integer('sort').notNull().default(0),          // 그룹 순서
}, (t) => [primaryKey({ columns: [t.userId, t.id] })]);
