# 배포 가이드

메모 앱을 Cloudflare에 배포하고 운영하는 절차입니다.

## 0. 구성

```
브라우저 ──https──▶ Cloudflare Worker "notes"
                     ├─ 화면: knowledge-notes/index.html (정적 파일, 무료·무제한)
                     ├─ 서버: src/index.ts  (Hono, TypeScript)
                     │    ├─ /api/auth/*  Better Auth (가입·로그인·세션·비밀번호 변경)
                     │    └─ /api/data, /api/sync  메모 불러오기·저장 (로그인 필요)
                     └─ DB:   D1 "notes-db" (Drizzle ORM, 마이그레이션은 migrations/)
```

| 파일 | 역할 |
|---|---|
| `wrangler.jsonc` | 배포 설정 (Worker 이름, 화면 폴더, D1 연결, 환경 변수) |
| `src/index.ts` | Hono 앱: 라우팅, 출처(CSRF) 확인, 로그인 확인 |
| `src/auth/index.ts` | Better Auth 설정 (아이디 로그인, 세션, 시도 제한) |
| `src/auth/password.ts` | 비밀번호 해시 (PBKDF2) |
| `src/routes/notes.ts` | 메모 API |
| `src/db/schema.ts` | Drizzle 스키마 (Better Auth 테이블 + 메모 테이블) |
| `migrations/` | `drizzle-kit generate`로 만든 SQL. wrangler가 D1에 순서대로 한 번씩 적용 |
| `worker-configuration.d.ts` | `npm run cf-typegen`으로 만드는 env 타입 (wrangler.jsonc를 바꾸면 다시 생성) |
| `.dev.vars` | 로컬 전용 비밀값 (Git에 올리지 않음) |
| `knowledge-notes/` | 화면 파일. `_headers`는 보안 헤더 |
| `.dev.vars.example` | `.dev.vars` 예시 (저장소에 올라가는 건 이쪽) |
| `.github/workflows/ci.yml` | PR·브랜치 push 때 검사 (타입·배포 점검·마이그레이션 누락) |
| `.github/workflows/deploy.yml` | `main`에 병합되면 자동 배포 |
| `.github/dependabot.yml` | 의존성 업데이트 PR 자동 생성 |

### 인증 요약 (Better Auth)
- **가입**: 아이디 + 이메일 + 비밀번호(8자 이상). 로그인은 **아이디**로 한다. 아이디는 대소문자를 구분하지 않는다.
- **비밀번호 해시**: Web Crypto PBKDF2-SHA256, 사용자별 salt. 저장 형식 `pbkdf2_sha256$반복횟수$salt$hash`.
  무료 플랜 CPU 한도(요청당 10ms)에 맞춰 반복 횟수 **50,000**(`PASSWORD_ITERATIONS`). 유료 플랜이면 100,000으로 올리는 것을 권장 (예전 비밀번호도 그대로 확인됨).
- **세션**: `HttpOnly; SameSite=Lax` 쿠키(https에서는 `Secure` + `__Secure-` 접두사). 30일, 쓰는 동안 하루마다 연장. "자동 로그인"을 끄면 브라우저를 닫을 때 끝남.
- **시도 제한** (DB에 기록): 로그인 15분에 10회, 가입 1시간에 10회, 비밀번호 변경 15분에 10회, 그 밖의 인증 요청 1분에 100회 (IP 기준, Cloudflare의 `cf-connecting-ip`).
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

### 1-4. 배포
```powershell
npm run deploy
```
`npm run deploy`는 차례로
1. `tsc --noEmit` — 타입 검사
2. `wrangler d1 migrations apply notes-db --remote` — 아직 적용 안 된 DB 변경만 적용
3. `wrangler deploy` — 화면과 서버 코드 업로드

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

- **비밀번호 찾기·이메일 인증**: 이메일 발송 서비스(Resend 등)를 연결하고 Better Auth의 `sendResetPassword` / `emailVerification` 설정 추가 (가입 때 이메일을 이미 받고 있음)
- **회원 탈퇴**: Better Auth `user.deleteUser` 설정 + 화면
- **이미지 저장소 분리**: 지금은 이미지가 메모 본문에 들어가 메모 하나가 약 1.9MB로 제한됨 → R2로 옮기면 해결
- **동시 편집 충돌 처리**: 두 기기에서 같은 메모를 동시에 고치면 나중에 저장한 쪽이 남음
- **React 전환**: 화면만 바꾸고 `/api/*`는 그대로 사용. 로그인은 `better-auth/react`의 `createAuthClient`(+ `usernameClient` 플러그인)로 같은 주소를 부르면 됨. 빌드 결과 폴더를 `wrangler.jsonc`의 `assets.directory`로 지정
