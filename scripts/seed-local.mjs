/**
 * 로컬 테스트 계정 만들기
 *
 *   1) 로컬 서버를 켠다:   npm run dev
 *   2) 다른 터미널에서:    npm run seed:local
 *
 * - 계정 정보는 프로젝트 폴더의 `.test-account` 파일에 저장된다 (Git에서 제외됨).
 *   파일이 없으면 무작위 비밀번호로 새로 만든다. 파일 내용을 바꾸면 그 정보로 만든다.
 * - 이미 있는 계정이면 로그인만 하고, 예시 notes(사용법 + 쪽 설정 예시)를 다시 넣는다(같은 id라 덮어쓰기).
 * - 운영 서버가 아니라 로컬 서버(기본 http://localhost:8787)에만 쓴다.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const BASE = process.env.LOCAL_URL || 'http://localhost:8787';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error(`로컬 주소에만 쓸 수 있습니다: ${BASE}`);
  process.exit(1);
}

/* 1) 계정 정보 읽기 (없으면 만들기) */
const FILE = new URL('../.test-account', import.meta.url);
let account;
if (existsSync(FILE)) {
  account = JSON.parse(readFileSync(FILE, 'utf8'));
} else {
  account = {
    username: 'tester',
    email: 'tester@example.com',
    password: `test-${randomBytes(6).toString('base64url')}`,
    note: '로컬 개발용 테스트 계정입니다. 운영 사이트와는 상관없습니다.',
  };
  writeFileSync(FILE, JSON.stringify(account, null, 2) + '\n');
}

/* 2) 가입 (이미 있으면 로그인) */
// Better Auth는 Origin 헤더가 없는 요청을 막으므로, 브라우저처럼 로컬 주소를 Origin으로 붙인다
const json = { 'Content-Type': 'application/json', Origin: BASE };
async function post(path, body, cookie) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { ...json, ...(cookie ? { Cookie: cookie, 'X-Requested-With': 'knotes' } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  const cookies = res.headers.getSetCookie?.() ?? [];
  const session = cookies.map((c) => c.split(';')[0]).find((c) => c.includes('session_token'));
  return { status: res.status, data, session };
}

let r;
try {
  r = await post('/api/auth/sign-up/email', {
    email: account.email, password: account.password, name: account.username, username: account.username, rememberMe: true,
  });
} catch {
  console.error(`로컬 서버에 연결할 수 없습니다 (${BASE}). 먼저 'npm run dev'로 서버를 켜 주세요.`);
  process.exit(1);
}
let created = r.status === 200;
if (!created) {
  r = await post('/api/auth/sign-in/username', { username: account.username, password: account.password, rememberMe: true });
  if (r.status !== 200) {
    console.error('가입도 로그인도 되지 않았습니다:', r.status, r.data.message || r.data.error || '');
    console.error('.test-account의 비밀번호가 기존 계정과 다르면 파일을 지우고 아이디를 바꿔 다시 실행하세요.');
    process.exit(1);
  }
}

/* 3) 예시 notes 넣기: 사용법(docs/usage-guide.json) + 쪽 설정 예시 */
const guide = JSON.parse(readFileSync(new URL('../docs/usage-guide.json', import.meta.url), 'utf8')).notes;
const now = Date.now();
const sample = {
  id: 'sample-page-settings',
  title: '',
  layout: 'blank',
  pinned: false,
  groupId: null,
  margin: 'narrow',   // 여백: 좁게
  lineHeight: 1.3,    // 줄 간격: 1.3
  createdAt: now,
  updatedAt: now,
  html: '<p>쪽 설정 예시</p><p>이 note는 <strong>여백 좁게</strong>, <strong>줄 간격 1.3</strong>으로 저장돼 있습니다. 편집을 누르고 위쪽 막대의 <strong>여백</strong>·<strong>줄 간격</strong>을 바꿔 보세요.</p>'
    + '<ul class="checklist"><li data-checked="true">여백을 "아주 좁게"로 바꾸면 한 장에 들어가는 양이 늘어난다</li><li>줄 간격을 1.0으로 줄여 본다</li><li>출력 버튼으로 미리보기를 확인한다</li></ul>'
    + `<p>${'여백과 줄 간격에 따라 쪽 수가 어떻게 바뀌는지 보기 위한 긴 문단입니다. '.repeat(10)}</p>`.repeat(6),
};
const notes = [...guide, sample];
const s = await post('/api/sync', { upserts: notes, deletes: [], order: notes.map((n) => n.id), groups: null }, r.session);
if (s.status !== 200) {
  console.error('예시 notes를 넣지 못했습니다:', s.status, s.data.error || '');
  process.exit(1);
}

console.log(`${created ? '테스트 계정을 만들었습니다' : '이미 있는 테스트 계정입니다'}: 아이디 "${account.username}"`);
console.log(`예시 notes ${notes.length}개를 넣었습니다 (사용법, 쪽 설정 예시).`);
console.log(`비밀번호는 프로젝트 폴더의 .test-account 파일에 있습니다.  →  ${BASE}`);
