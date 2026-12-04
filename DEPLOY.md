# 배포 가이드

메모 앱을 Cloudflare에 배포하고 운영하는 절차입니다.

## 0. 구성

```
브라우저 ──https──▶ Cloudflare Worker "notes"
                     ├─ 화면: web/ 을 Vite로 빌드한 dist/client (정적 파일, 무료·무제한)
                     ├─ 서버: src/index.ts  (Hono, TypeScript)
                     │    ├─ /api/auth/*  Better Auth (가입·로그인·세션·비밀번호 변경·재설정)
                     │    ├─ /api/data, /api/sync, /api/notes/*  메모·버전 기록·공유 링크 (로그인 필요)
                     │    ├─ /api/images, /img/:id, /av/:id  본문 이미지 올리기·보기, 프로필 이미지
                     │    ├─ /api/files  파일 보관함 (올리기·목록·내려받기·삭제)
                     │    └─ /api/config, /api/password-reset, /api/public/share/:token  (로그인 불필요)
                     ├─ DB:   D1 "notes-db" (Drizzle ORM, 마이그레이션은 migrations/)
                     ├─ 파일:  KV "notes-blobs" (본문 이미지 · 프로필 이미지 · 파일 보관함)
                     ├─ 메일: Resend API (비밀번호 재설정 메일)
                     └─ 매일 03:17(한국 시각) 정리 작업: 30일 지난 휴지통, 안 쓰는 이미지, 만료 토큰
```

| 파일 | 역할 |
|---|---|
| `wrangler.jsonc` | 배포 설정 (Worker 이름, 화면 폴더, D1 연결, 환경 변수) |
| `src/index.ts` | Hono 앱: 라우팅, 출처(CSRF) 확인, 로그인 확인 |
| `src/auth/index.ts` | Better Auth 설정 (아이디 로그인, 세션, 시도 제한) |
| `src/auth/password.ts` | 비밀번호 해시 (PBKDF2) |
| `src/routes/notes.ts` | 메모 API (저장·버전 기록·공유 링크) |
| `src/routes/images.ts` | 본문 이미지 (KV) |
| `src/routes/files.ts` | 파일 보관함 (KV) |
| `src/routes/public.ts` | 로그인 없이 쓰는 API (설정, 비밀번호 재설정 요청, 공유 링크 읽기) |
| `src/jobs/cleanup.ts` | 매일 도는 정리 작업 (Cron Trigger) |
| `src/mail.ts` | 메일 보내기 (Resend). 키가 없으면 로컬에서는 터미널에 링크를 찍는다 |
| `src/db/schema.ts` | Drizzle 스키마 (Better Auth 테이블 + 메모 테이블) |
| `migrations/` | `drizzle-kit generate`로 만든 SQL. wrangler가 D1에 순서대로 한 번씩 적용 |
| `worker-configuration.d.ts` | `npm run cf-typegen`으로 만드는 env 타입 (wrangler.jsonc를 바꾸면 다시 생성) |
| `.dev.vars` | 로컬 전용 비밀값 (Git에 올리지 않음) |
| `web/` | 화면 원본 (Vite + React). `index.html`, `src/`(React `main.tsx` · `App.tsx` · `pages/`, notes 코드 `app/`, CSS `styles/`), `public/`(`_headers` 보안 헤더, `sw.js` 오프라인용 서비스 워커), `tsconfig.json`(React 타입 검사) |
| `vite.config.js` | 화면 빌드 · 개발 서버 설정 (`@cloudflare/vite-plugin`으로 Worker도 함께 띄움) |
| `.dev.vars.example` | `.dev.vars` 예시 (저장소에 올라가는 건 이쪽) |
| `.github/workflows/ci.yml` | PR·브랜치 push 때 검사 (타입·배포 점검·마이그레이션 누락) |
| `.github/workflows/deploy.yml` | `main`에 병합되면 자동 배포 |
| `.github/dependabot.yml` | 의존성 업데이트 PR 자동 생성 |

### 인증 요약 (Better Auth)
- **가입**: 아이디 + 이메일 + 비밀번호(8자 이상). 로그인은 **아이디**로 한다. 아이디는 대소문자를 구분하지 않는다.
- **비밀번호 해시**: Web Crypto PBKDF2-SHA256, 사용자별 salt. 저장 형식 `pbkdf2_sha256$반복횟수$salt$hash`.
  무료 플랜 CPU 한도(요청당 10ms)에 맞춰 반복 횟수 **50,000**(`PASSWORD_ITERATIONS`). 유료 플랜이면 100,000으로 올리는 것을 권장 (예전 비밀번호도 그대로 확인됨).
- **세션**: `HttpOnly; SameSite=Lax` 쿠키(https에서는 `Secure` + `__Secure-` 접두사). 30일, 쓰는 동안 하루마다 연장. "자동 로그인"을 끄면 브라우저를 닫을 때 끝남.
- **시도 제한** (DB에 기록): 로그인 15분에 10회, 가입 1시간에 10회, 비밀번호 변경 15분에 10회, 재설정 메일 요청 1시간에 5회, 재설정 15분에 10회, 그 밖의 인증 요청 1분에 100회 (IP 기준, Cloudflare의 `cf-connecting-ip`).
- **비밀번호 재설정**: 메일의 링크는 1시간 동안 한 번만 쓸 수 있고, 바꾸면 모든 기기의 로그인이 끝난다. 요청 화면은 가입 여부와 상관없이 같은 안내를 보여 준다.
- **출처 확인**: 다른 사이트에서 온 POST는 403. 메모 저장은 전용 헤더(`X-Requested-With: knotes`)도 요구.

---

## 1. 처음 한 번만 하는 설정

Node.js가 설치된 컴퓨터에서, 이 폴더(`package.json`이 있는 곳)에서 실행합니다.

### 1-1. 설치와 로그인
```powershell
npm install
npx wrangler login
```

### 1-2. D1 데이터베이스 만들기
```powershell
npx wrangler d1 create notes-db
```
출력된 `database_id`를 `wrangler.jsonc`의 `"database_id": "REPLACE_WITH_D1_DATABASE_ID"` 자리에 붙여 넣습니다.

### 1-3. 인증 비밀값 넣기 (한 번만)
세션 서명에 쓰는 비밀값입니다. 긴 무작위 문자열을 만들어서 넣습니다.
```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b) | npx wrangler secret put BETTER_AUTH_SECRET
```
이 값은 잃어버려도 되지만 **바꾸면 모든 사용자가 다시 로그인해야** 합니다. 파일이나 채팅에 붙여 넣지 마세요.
(로컬 개발용 값은 `.dev.vars`에 따로 있습니다.)

### 1-3a. 파일 저장소(KV) 만들기 (한 번만)
본문 이미지 · 프로필 이미지 · 파일 보관함은 Workers KV에 저장합니다. 무료 플랜 그대로, 결제 수단 없이 쓸 수 있습니다.
```powershell
npx wrangler kv namespace create notes-blobs
```
- 나온 `id`를 `wrangler.jsonc`의 `kv_namespaces` → `BLOBS`의 `id`에 넣습니다. (이 저장소의 id는 이미 들어 있습니다)
- 키: `img/<id>` 본문 이미지, `av/<id>` 프로필 이미지, `file/<userId>/<id>` 파일 보관함
- 무료 한도: 저장 1GB, 쓰기·삭제 하루 1,000번, 읽기 하루 10만 번, 값 하나 25MB.
  그래서 사용자 한 명당 이미지 200MB, 파일 보관함 700MB(파일 하나 25MB)로 제한합니다.
- KV는 전 세계에 퍼지는 데 최대 1분쯤 걸려서, 올린 직후 먼 지역의 다른 기기에서는 잠깐 안 보일 수 있습니다.

### 1-3b. 메일 보내기 설정 (비밀번호 찾기, 선택)
[Resend](https://resend.com)에서 API 키를 만들어 넣습니다.
```powershell
npx wrangler secret put RESEND_API_KEY
```
- 키가 없으면 로그인 화면에 "비밀번호를 잊으셨나요?"가 나오지 않습니다 (나머지 기능은 그대로).
- 보내는 주소는 `wrangler.jsonc`의 `MAIL_FROM`. 기본값 `onboarding@resend.dev`는 **Resend 계정 본인 메일로만** 보낼 수 있으므로, 다른 사용자에게 보내려면 Resend에서 내 도메인을 인증하고 `MAIL_FROM`을 `"Notes <no-reply@내도메인>"`으로 바꿉니다.
- 로컬(`npm run dev`)에서는 키 없이도 재설정 링크가 터미널에 찍혀서 시험해 볼 수 있습니다.

### 1-4. 배포
```powershell
npm run deploy
```
`npm run deploy`는 차례로
1. `tsc --noEmit` — 타입 검사
2. `vite build` — 화면(`web/`)을 `dist/client`로 빌드
3. `wrangler d1 migrations apply notes-db --remote` — 아직 적용 안 된 DB 변경만 적용
4. `wrangler deploy` — 화면과 서버 코드 업로드

끝나면 `https://notes.<계정 하위 도메인>.workers.dev` 주소가 출력됩니다.

### 1-5. (권장) 내 도메인 연결
Cloudflare 대시보드 → Workers & Pages → `notes` → Settings → Domains & Routes → Custom domain 추가.
연결했다면 `wrangler.jsonc`의 `BETTER_AUTH_URL`을 `"https://내도메인"`으로 정해 두고 다시 배포합니다.
(주소를 바꾸면 사용자는 다시 로그인해야 하지만, 메모는 서버에 있어서 그대로입니다.)

---

## 2. 평소 개발 흐름

### 2-1. 내 컴퓨터에서 실행
```powershell
npm install
npm run db:migrate:local
npm run dev
```
`http://localhost:8787`에서 실제와 같은 서버·DB로 동작합니다. 로컬 DB는 `.wrangler/`에 따로 저장되어 실제 서비스 데이터와 섞이지 않습니다.

### 2-2. 배포
```powershell
npm run deploy
```
배포 전에 확인할 것
- [ ] 로컬에서 가입 → 메모 작성 → 새로고침 → 로그아웃 → 다시 로그인이 되는지
- [ ] `npm run typecheck`가 통과하는지
- [ ] DB 구조를 바꿨다면 마이그레이션을 새로 만들었는지 (2-3)

### 2-3. DB 구조를 바꿀 때 (Drizzle)
1. `src/db/schema.ts` 수정
2. 마이그레이션 생성 — `migrations/000N_이름.sql`이 새로 생긴다
   ```powershell
   npm run db:generate -- --name 변경_이름
   ```
3. 로컬 적용·확인 → `npm run db:migrate:local`
4. `npm run deploy` (원격 DB에도 적용됨)

이미 적용된 마이그레이션 파일은 **고치지 않습니다**. 데이터를 지우는 변경(DROP 등)은 배포 전에 5장의 백업을 먼저 받습니다.
Better Auth 플러그인을 추가하면 필요한 칼럼·테이블을 `schema.ts`에 함께 추가해야 합니다(플러그인 문서의 Schema 항목 참고).

### 2-3a. 정리 작업(Cron) 시험하기
```powershell
npm run dev
```
그다음 `http://localhost:8787/cdn-cgi/handler/scheduled` 를 열면 정리 작업이 한 번 돌고 터미널에 결과가 찍힙니다.
운영에서는 대시보드 → Workers & Pages → `notes` → Settings → Triggers에서 일정을 확인합니다.

### 2-4. wrangler.jsonc를 바꿨을 때
바인딩이나 `vars`를 바꿨다면 env 타입을 다시 만듭니다.
```powershell
npm run cf-typegen
```

---

## 3. 문제가 생겼을 때

| 상황 | 방법 |
|---|---|
| 방금 배포한 코드에 문제가 있음 | `npx wrangler rollback` (이전 버전으로 즉시 되돌림. DB는 되돌리지 않음) |
| 배포 목록 보기 | `npx wrangler deployments list` |
| 실시간 서버 로그 | `npx wrangler tail` |
| 가입·로그인에서 "CPU 시간 초과(1102)" 오류 | `PASSWORD_ITERATIONS`를 낮추거나 Workers 유료 플랜으로 전환 |
| DB를 특정 시점으로 되돌리기 | `npx wrangler d1 time-travel restore notes-db --timestamp=<시각>` (보관 기간·요금은 공식 문서 확인) |
| 사용자가 비밀번호를 잊음 | 이메일 발송을 붙이기 전까지는 지원 불가 (6장) |

---

## 4. GitHub로 관리·자동 배포

저장소: 공개(public) `notes`. 버전은 Git 태그(`v1.0.0` …)와 GitHub 릴리스로 표시합니다.
`node_modules/`, `.wrangler/`, `.dev.vars`, `.claude/`는 `.gitignore`로 제외되어 올라가지 않습니다.

### 4-1. 자동 배포 연결 (처음 한 번)
1. Cloudflare 대시보드 → My Profile → API Tokens → Create Token → **Edit Cloudflare Workers** 템플릿 + 권한에 **Account · D1 · Edit** 추가.
2. GitHub 저장소 → Settings → Secrets and variables → Actions 에 등록
   - `CLOUDFLARE_API_TOKEN`: 1번 토큰
   - `CLOUDFLARE_ACCOUNT_ID`: Cloudflare 대시보드 Workers 화면 오른쪽의 Account ID
3. 1장의 1-2(D1 생성, `database_id` 커밋)와 1-3(비밀값)을 먼저 해 둡니다.

Secrets가 없으면 Deploy 워크플로는 검사만 하고 배포 단계는 건너뜁니다(경고만 표시).
`BETTER_AUTH_SECRET`은 Cloudflare에 한 번 넣어 두면 되고, GitHub에는 넣지 않습니다.

### 4-2. 평소 작업 흐름
```
main ──┬──────────────────────────────▶ (병합되면 Deploy가 자동 배포)
       └─ feature/무엇 ─ push ─ PR ─ CI 통과 ─ 병합
```
1. 브랜치 만들기: `git switch -c feature/무엇`
2. 작업 → 커밋 → `git push -u origin feature/무엇`
3. GitHub에서 Pull Request 열기 → **CI**가 타입 검사·배포 점검·마이그레이션 누락·로컬 D1 적용을 확인
4. 병합 → **Deploy**가 운영 DB 마이그레이션 후 배포 (Actions 탭에서 진행 상황 확인)

### 4-3. 버전 내기
```powershell
npm version minor --no-git-tag-version   # package.json 버전 올리기 (patch/minor/major)
git commit -am "v1.1.0"
git tag v1.1.0
git push origin main --tags
gh release create v1.1.0 --generate-notes  # 변경 내역이 자동으로 정리된 릴리스 생성
```

### 4-4. 의존성 업데이트
Dependabot이 매주 업데이트 PR을 올립니다. CI가 통과하면 병합하면 됩니다.
Drizzle(`drizzle-orm`, `drizzle-kit`)과 Cloudflare 도구는 각각 한 PR로 묶여서 옵니다.

### 4-5. (권장) main 브랜치 보호
GitHub 저장소 → Settings → Branches → Add rule → `main`
- Require a pull request before merging
- Require status checks to pass → `check`(CI) 선택

이렇게 하면 CI를 통과하지 않은 코드가 바로 배포되는 것을 막을 수 있습니다.

---

## 5. 백업

```powershell
npx wrangler d1 export notes-db --remote --output backup-YYYYMMDD.sql
```
DB 전체(계정·메모 포함)를 SQL로 받습니다. 개인정보가 들어 있으니 안전하게 보관합니다.
사용자 개인은 앱의 계정 메뉴 → **백업 파일 받기**로 자기 메모를 JSON으로 받을 수 있습니다.

---

## 6. 다음 단계 후보

- **이메일 인증**: 메일 발송은 연결되어 있으므로 Better Auth `emailVerification` 설정만 추가하면 됨
- **회원 탈퇴**: Better Auth `user.deleteUser` 설정 + 화면 (KV의 이미지·파일도 함께 지우기)
- **동시 편집 충돌 처리**: 두 기기에서 같은 메모를 동시에 고치면 나중에 저장한 쪽이 남음
- **React로 더 옮기기**: 바깥 틀(navbar · 페이지 이동)은 React로 바뀌었다. notes 안쪽(창 · 목록)을 옮길 때도 `/api/*`는 그대로 사용. 로그인을 React로 옮긴다면 `better-auth/react`의 `createAuthClient`(+ `usernameClient` 플러그인)로 같은 주소를 부르면 됨
