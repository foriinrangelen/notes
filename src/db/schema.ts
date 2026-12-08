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
 *      verification  비밀번호 재설정 토큰 등 (Better Auth가 관리)
 *      rateLimit     로그인·가입 시도 횟수 기록
 *    [메모 앱 테이블]
 *      note          note (휴지통에 들어간 note는 deleted_at에 시각이 들어 있다)
 *      noteGroup     note 그룹(폴더)
 *      noteVersion   note의 이전 내용 (버전 기록). 덮어쓸 때 예전 내용을 남긴다
 *      share         읽기 전용 공유 링크 (/s/토큰)
 *      image         KV에 올린 본문 이미지 목록 (주인·크기. 파일 자체는 KV에 있다)
 *      cloud_file    파일 보관함 목록 (이름·크기. 파일 자체는 KV에 있다)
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
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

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
  image: text('image'),                                // 프로필 이미지 (256×256 JPEG data URL)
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
  lineHeight: real('line_height').notNull().default(1.7), // 본문 줄 간격 (글자 크기의 배수, 1.0 ~ 3.0). 서버가 항상 값을 넣으므로 DB 기본값(1.7)은 쓰이지 않음 — 화면 기본값은 1.3
  // 머리글·바닥글 (문서마다 다름)
  header: text('header').notNull().default(''),        // 각 장 위쪽 가운데 글자 (비우면 없음)
  footer: text('footer'),                              // 각 장 아래쪽 왼쪽 글자. null=자동(문서 제목), ''=없음, 그 밖=직접 입력
  pageNum: text('page_num', { enum: ['total', 'plain', 'dash', 'none'] }).notNull().default('total'), // 쪽 번호: "1 / 3", "1", "- 1 -", 없음
  createdAt: integer('created_at').notNull(),          // 만든 시각 (ms 숫자)
  updatedAt: integer('updated_at').notNull(),          // 마지막으로 저장한 시각 (ms 숫자)
  deletedAt: integer('deleted_at'),                    // 휴지통에 넣은 시각 (ms). null이면 휴지통이 아님. 30일 뒤 완전히 지운다
}, (t) => [primaryKey({ columns: [t.userId, t.id] }), index('note_deleted_at_idx').on(t.deletedAt)]);

/** notes 그룹(폴더) */
export const noteGroup = sqliteTable('note_group', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }), // 주인
  id: text('id').notNull(),                            // 화면이 만든 그룹 id
  name: text('name').notNull(),                        // 그룹 이름 (최대 30자)
  collapsed: integer('collapsed', { mode: 'boolean' }).notNull().default(false),       // 목록에서 접혀 있는지
  sort: integer('sort').notNull().default(0),          // 그룹 순서
}, (t) => [primaryKey({ columns: [t.userId, t.id] })]);

/**
 * note 버전 기록
 *  note를 저장(덮어쓰기)할 때 "바로 전 내용"을 여기에 남긴다.
 *  - 너무 자주 쌓이지 않게 같은 note는 10분에 한 번만 남긴다 (되돌리기 직전에는 항상 남김)
 *  - note 하나당 최근 20개까지만 둔다
 *  - note를 완전히 지우면 기록도 함께 지운다 (휴지통에 있는 동안은 남아 있다)
 */
export const noteVersion = sqliteTable('note_version', {
  id: integer('id').primaryKey({ autoIncrement: true }), // 기록 번호 (클수록 최근)
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }), // 주인
  noteId: text('note_id').notNull(),                   // 어느 note의 기록인지
  title: text('title').notNull().default(''),
  html: text('html').notNull().default(''),
  margin: text('margin', { enum: ['normal', 'narrow', 'tight'] }).notNull().default('normal'),
  lineHeight: real('line_height').notNull().default(1.7),
  savedAt: integer('saved_at').notNull(),              // 이 내용이 저장됐던 시각 (화면에 보여 주는 시각)
  createdAt: integer('created_at').notNull(),          // 기록을 남긴 시각 (10분 간격 계산용)
}, (t) => [index('note_version_note_idx').on(t.userId, t.noteId, t.id)]);

/**
 * 읽기 전용 공유 링크
 *  /s/<token> 주소를 아는 사람은 로그인 없이 그 note를 볼 수 있다 (고칠 수는 없음).
 *  note 하나에 링크 하나. "링크 끊기"를 하면 행을 지워서 예전 주소가 더 이상 열리지 않는다.
 */
export const share = sqliteTable('share', {
  token: text('token').primaryKey(),                   // 주소에 들어가는 추측할 수 없는 무작위 문자열 (32자)
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  noteId: text('note_id').notNull(),
  createdAt: integer('created_at').notNull(),
}, (t) => [uniqueIndex('share_note_idx').on(t.userId, t.noteId)]);

/**
 * KV에 올린 이미지 (본문 이미지)
 *  파일은 KV의 "img/<id>"에 있고, 본문에는 "/img/<id>" 주소만 들어간다.
 *  id는 추측할 수 없는 무작위 문자열이라 주소를 아는 사람만 볼 수 있다 (공유 링크·출력에서도 보이도록).
 *  어떤 note에도 쓰이지 않는 이미지는 매일 한 번 정리 작업(cron)이 지운다.
 */
export const image = sqliteTable('image', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull(),         // image/png, image/jpeg, image/gif, image/webp
  size: integer('size').notNull(),                     // 바이트
  createdAt: integer('created_at').notNull(),
  checkedAt: integer('checked_at').notNull().default(0), // 정리 작업이 마지막으로 "쓰이는지" 확인한 시각 (오래된 것부터 돌아가며 확인)
}, (t) => [index('image_user_idx').on(t.userId), index('image_checked_idx').on(t.checkedAt)]);

/* 파일 보관함: 아무 파일이나 올려 두고 다른 기기에서 내려받는 임시 클라우드.
   실제 파일은 KV의 file/<userId>/<id>에 있고, 여기에는 이름·크기만 둔다 → src/routes/files.ts */
export const cloudFile = sqliteTable('cloud_file', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),                        // 올린 파일 이름 (내려받을 때 그대로 쓴다)
  size: integer('size').notNull(),                     // 바이트
  createdAt: integer('created_at').notNull(),
}, (t) => [index('cloud_file_user_idx').on(t.userId, t.createdAt)]);
