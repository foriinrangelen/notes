# CLAUDE.md — 프로젝트 인수인계 (새 세션은 이 파일부터 읽는다)

이 파일은 이전 Claude Code 세션이 끝나도 다음 세션이 같은 맥락으로 이어서 일할 수 있도록 정리한 인수인계 문서다.
Claude Code는 이 폴더에서 세션을 열면 이 파일을 자동으로 읽는다. 내용이 실제 코드와 다르면 **코드가 맞다** — 확인 후 이 파일도 고친다.

> **2026-12-09: 사용자가 Claude 계정을 바꿨다.** 이전 계정의 대화 기록 · 메모리는 새 계정에서 이어지지 않는다고 보고, 필요한 맥락은 전부 이 파일에 옮겨 두었다(메모리 폴더는 비어 있었다). 새 계정의 첫 세션은 **13장 "계정 · PC가 바뀌었을 때"의 첫 확인**부터 한다.

마지막 갱신: 2026-12-09 (main = 운영 배포본, 열린 브랜치 · PR 없음. 최근: PR #16 Ctrl+A 줄 선택, PR #17 중고거래 페이지 · TanStack Query 전부 삭제, Dependabot #1 · #2 GitHub Actions v7, PR #18 문서. 1장에 '구조 한눈에' 추가)

---

## 1. 프로젝트 한눈에

- **무엇:** A4 용지 단위로 정리하고, 화면에 보이는 그대로 출력하는 메모(notes) 웹앱. 서식 편집(워드처럼, `#` 빠른 제목 · Shift+Tab 내어쓰기), 자동 쪽 나눔, 쪽 보기(좌우 기본 / 아래로), 출력·PDF. (마크다운 편집 모드는 2026-12-03 사용자 요청으로 없앰)
- **운영 주소:** https://notes.kyyyy8629.workers.dev (Cloudflare Workers, workers.dev 서브도메인)
- **저장소:** GitHub `foriinrangelen/notes` (사용자가 **비공개**로 바꿈). 기본 브랜치 `main`.
- **로컬 폴더:** `C:\Users\SAMSUNG\Desktop\notes` (Windows, PowerShell 기본 + Git Bash 사용 가능)
- **버전:** `package.json` 1.0.0, 태그는 아직 없음.
- **구조 한눈에** (2026-12-09 사용자에게 설명한 내용):
  - **워커 하나에 화면 + API를 같이 배포**한다. `wrangler.jsonc`의 `assets`(= `dist/client`, Vite가 만든 React 빌드)와 `main`(= `src/index.ts`, Hono API). 요청 주소에 맞는 파일이 있으면 코드 실행 없이 파일을 내보내고, 없으면(`/api/*`, `/img/*`, `/av/*`, `/s/:token`) 워커 코드가 처리한다. 화면은 `fetch('/api/...')`(같은 주소, `credentials: 'same-origin'`)로 부른다 → CORS · 쿠키 SameSite 설정이 필요 없고 `npm run deploy` 한 번에 둘 다 바뀐다. 따로 배포로 바꾸면 API 주소 환경 변수 · `credentials: 'include'` · Hono `cors()` · Better Auth `trustedOrigins` · SameSite=None · `sameOrigin` CSRF 검사 수정이 필요하다.
  - **`package.json` · `node_modules`는 하나**(화면 · 서버 공용). 각 빌드가 import한 것만 담는다(화면 JS에 better-auth · drizzle 없음, 서버 묶음에 react 없음). 타입 검사 설정만 둘: 루트 `tsconfig.json`(서버) · `web/tsconfig.json`(화면).
  - **사용자 단위 멀티테넌시**: DB · KV를 모두 함께 쓰고 사용자 데이터 테이블마다 `user_id`(주인, `onDelete: cascade`) 칸, 조회 · 수정은 항상 로그인 세션의 userId 조건. KV 키 `file/<userId>/…`, IndexedDB `u:<userId>`. 조직 · 워크스페이스 개념은 없다(팀 기능을 넣으면 `workspace_id`를 더할 자리).

## 2. 사용자와 일하는 규칙 (꼭 지킬 것)

1. **답은 한국어로.** 사용자는 한국어로 지시한다. 설명은 쉬운 말로, 결과 요약은 짧게.
2. **결과물을 먼저 보여 준다.** 기능을 만들면 로컬 미리보기(아래 6장)에서 직접 확인하고 스크린샷·확인 내용을 보고한다.
   사용자의 원래 지시: "배포나 푸쉬는 하지 말고 먼저 결과물 보여줘".
3. **커밋 · 푸시 · PR · 머지 · 배포는 사용자가 그때그때 시킬 때만.** 한 번 허락했다고 다음에도 하는 게 아니다.
   - `main`에서 바로 작업하지 말고 브랜치(`feature/…`, `chore/…`)를 만든다.
   - 사용자가 "머지까지/배포까지"라고 하면: PR 생성 → CI 통과 확인(`gh pr checks <번호> --watch`) → `gh pr merge <번호> --merge` → `main` pull → `npm run deploy`.
   - 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, PR 본문 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
4. **사용자가 만든 note는 건드리지 않는다.** 시험은 "이미지 크기조절 테스트" note에서 하고 **저장하지 않고 취소**한다. ("dsdsds"→"제목", "쪽 설정 예시" 등은 사용자/예시 데이터)
   - 서버 API 시험은 admin 계정 대신 로컬에 임시 계정을 만들어서 한다(6-4).
5. **비밀값을 출력하거나 커밋하지 않는다.** `.dev.vars`, `.test-account`, 토큰, 비밀번호. 비밀값은 로컬 `.dev.vars` 또는 `npx wrangler secret put`으로만.
   생성한 계정 정보를 채팅에 다시 적지 않는다. 사용자의 이메일 등 개인정보를 외부 요청에 넣지 않는다.
6. **결제 · 계정 설정은 사용자가 직접.** (예: R2 활성화에는 결제 수단 등록이 필요해서 KV로 바꿨다 → 9장)
7. 사용자가 고르게 할 일(방법 선택, 커밋 여부 등)이 있으면 답 끝에 질문 하나로 묻는다.
   - 사용자 말투 예: "커밋푸쉬배포ㄱㄱ" = 브랜치 커밋 → 푸시 → PR → CI 통과 → 머지 → main pull → 배포 → 운영 확인까지 한 번에. "머지까지"면 배포는 하지 않고 끝에 배포할지 묻는다.
   - 개념 질문(구조 · 배포 방식 · 멀티테넌시 등)에는 일반론보다 **이 프로젝트의 실제 파일 · 줄 번호 · 코드 조각**으로 설명하고, 비교 표를 곁들인다(사용자가 "내 현재 코드로 예시"를 원함).
   - 사용자가 짧게 오타 섞어 쓴다("claude.me" = CLAUDE.md, "디펜다봇" = Dependabot). 뜻이 분명하면 되묻지 않는다.
8. **새 화면 조각은 처음부터 React로** (2026-12-04 사용자가 규칙으로 정함): 창 · 메뉴 · 버튼 묶음 · 페이지 같은 새 UI는 `web/src/notes-ui/`(notes 안) 또는 `pages/` · `components/`에 .tsx로 만들고, 기존 코드와는 알림판(`app/ui/react-slots.js`) · `legacy.ts`로만 연결한다(9장 "React로 옮기기"). 기존 JS에 두는 것은 편집기 · 쪽 나눔 · 캐러셀 · 출력처럼 **편집기 핵심에 붙는 동작**뿐. 기존 JS의 작은 버그 수정은 그 자리에서 고쳐도 된다.

## 3. 기술 스택

| 영역 | 사용 |
|---|---|
| 런타임 · 배포 | Cloudflare Workers (정적 파일 + API를 Worker 하나로). `wrangler` 4.x |
| 서버 | TypeScript, Hono 4 |
| 인증 | Better Auth 1.7 (username 플러그인, PBKDF2 해시 — `src/auth/password.ts`) |
| DB | Cloudflare D1 (`notes-db`) + Drizzle ORM 0.45, 마이그레이션은 drizzle-kit |
| 파일 | **Cloudflare Workers KV** (`notes-blobs`, 바인딩 `BLOBS`): 본문 이미지 · 프로필 이미지 · 파일 보관함 |
| 메일 | Resend API (비밀번호 재설정). 운영에는 키가 **아직 없음** |
| 예약 작업 | Cron Trigger `17 18 * * *` (UTC = 한국 03:17) |
| 화면 | **Vite 8 + React 19 + React Router 8** (`web/`). React는 바깥 틀(navbar · 페이지 이동 · 새 페이지)만, notes 화면 안(편집기 · 목록 · 창)은 기존 순수 JS 모듈(`web/src/app/`)을 감싸서 그대로. `@cloudflare/vite-plugin`이 개발 중 Worker도 같은 주소(8787)에 띄움. 필요하면 Zustand |

Node 22 이상. TypeScript 7.

## 4. 폴더 · 파일 지도

```
notes/
├─ CLAUDE.md                  ← 이 파일 (인수인계)
├─ README.md                  기능 · 명령어 · API 표 (사용자용)
├─ DEPLOY.md                  배포 · 운영 가이드 (Cloudflare 준비, 비밀값, KV, Cron, GitHub Actions)
├─ wrangler.jsonc             Worker 설정: name "notes", assets, D1, KV, vars, cron
├─ worker-configuration.d.ts  `npm run cf-typegen`이 만든 Env 타입 (wrangler.jsonc 바꾸면 다시 생성)
├─ drizzle.config.ts          마이그레이션 생성 설정
├─ .claude/launch.json        로컬 미리보기 서버 설정 (Git에 올라감). settings.local.json만 제외
├─ .github/workflows/         ci.yml (PR·브랜치 검사), deploy.yml (main push 시 배포 — 토큰 없으면 건너뜀)
├─ docs/usage-guide.json      "사용법" 예시 note (seed:local이 넣음)
├─ scripts/seed-local.mjs     로컬 테스트 계정 + 예시 notes 만들기 (.test-account에 저장)
├─ migrations/                0000_init, 0001_page_settings, 0002_trash_versions_share_images, 0003_cloud_files
├─ vite.config.js            Vite 설정 (root = web/, React 플러그인, 빌드 → dist/client, 로컬 D1·KV = .wrangler/state)
├─ web/                       화면 원본 (빌드 결과 dist/는 Git 제외)
│  ├─ index.html              HTML 뼈대: #root(React가 그림) + notes 화면 .app(hidden, React가 옮겨 보여 줌) + 창 · 측정용 요소
│  ├─ tsconfig.json           React(.tsx) 타입 검사 (`npm run typecheck`가 서버와 함께 검사, .js는 검사 안 함)
│  ├─ public/sw.js            서비스 워커 (캐시 이름 knotes-shell-v4)
│  ├─ public/favicon.png      탭 아이콘 64px + apple-touch-icon.png 180px (로고와 같은 사진, index.html <link>)
│  ├─ public/logo.jpg         navbar 왼쪽 위 로고 (2026-12-04 사용자가 준 얼굴 사진을 160px 정사각형 JPEG로 자름, CSS로 36px 사각, 모서리 4px)
│  ├─ public/_headers         보안 헤더 + "/", "/index.html", "/sw.js" no-cache, "/assets/*" 1년 캐시
│  └─ src/
│     ├─ main.tsx             시작점: ① import './app/index.js'(notes 코드 실행) ② React 그리기
│     ├─ App.tsx              BrowserRouter + navbar + 주소별 페이지 (/ notes, /s/:token, 그 밖 → /)
│     ├─ components/TopNav.tsx  위쪽 navbar (NavLink → aria-current)
│     ├─ pages/NotesPage.tsx  빈 div에 notes 화면(.app)을 옮겨 보여 줌 (React 자식 넣지 말 것)
│     ├─ notes-ui/            notes 화면 안에서 React로 옮긴 것 (④): NotesSlots.tsx(알림판 구독 → portal), Modal.tsx(창 틀 · LegacyIcon · UploadIcon · focusOnMount), HistoryDialog · ShareDialog · CloudDialog · AvatarDialog · PageSetupDialog(창), TrashView(휴지통 화면), ZoomControl([− 100% +]), MoreMenu(⋯ 메뉴), AcctMenu(계정 메뉴), AuthScreen(로그인 화면), CodeCopy(코드 칸 복사 버튼), CurrentLine(커서 줄 회색 바탕), geometry.ts(`visibleBox()`), legacy.ts(기존 JS 함수에 타입 붙이는 한곳)
│     ├─ styles/              index.css가 base → layout → sheet → nav → responsive → print 순서로 @import
│     └─ app/                 notes 앱 (예전 단일 파일의 스크립트를 섹션별로 나눈 것, 9장). index.js = 모듈을 예전 순서대로 import, bridge.js = React 연결
└─ src/                       서버
   ├─ index.ts                진입점: 미들웨어(CSRF·로그인), 라우트 연결, 프로필 이미지 처리, /img /av /s 라우트, scheduled
   ├─ auth/index.ts           Better Auth 설정 (baseURL = BETTER_AUTH_URL || 접속 주소, 시도 제한, 재설정 메일)
   ├─ auth/password.ts        PBKDF2
   ├─ routes/notes.ts         /api/data, /api/sync, 버전 기록, 공유 링크, randomToken()
   ├─ routes/images.ts        /api/images, serveBlob()/serveImage(), sniff(), deleteImage()
   ├─ routes/files.ts         /api/files (파일 보관함)
   ├─ routes/public.ts        /api/config, /api/password-reset, /api/public/share/:token
   ├─ jobs/cleanup.ts         매일 정리 (휴지통 30일, 안 쓰는 이미지 100개씩, 만료 토큰)
   ├─ mail.ts                 Resend 발송 (키 없으면 로컬에서는 터미널에 링크 출력)
   ├─ db/schema.ts            테이블 정의
   ├─ types.ts                AppEnv (Bindings/Variables)
   └─ env.d.ts                선택 비밀값 타입 (RESEND_API_KEY?)
```

## 5. Cloudflare 리소스 · 설정

| 항목 | 값 |
|---|---|
| Worker 이름 | `notes` → 주소 `notes.<계정 서브도메인>.workers.dev` |
| D1 | `notes-db`, id `a2d4fd49-1ec6-4e99-8a69-bc5432378d07` |
| KV | `notes-blobs`, id `9f6d07a2b22f4a63a1344c5ce94c8b5c`, 바인딩 `BLOBS` |
| vars | `PASSWORD_ITERATIONS="50000"`, `BETTER_AUTH_URL=""`(빈 값 = 접속 주소 사용), `MAIL_FROM="Notes <onboarding@resend.dev>"` |
| 비밀값 | `BETTER_AUTH_SECRET` (운영에 설정됨), `RESEND_API_KEY` (**운영에 없음** → 비밀번호 찾기 꺼짐) |
| R2 | 쓰지 않음. 계정에 R2가 꺼져 있고 켜려면 결제 수단 필요 |
| 로그인 | 이 PC의 wrangler는 OAuth로 로그인돼 있음 (`npx wrangler whoami`) |

KV 키 규칙: `img/<id>` 본문 이미지, `av/<id>` 프로필 이미지, `file/<userId>/<id>` 파일 보관함.
KV 무료 한도: 저장 1GB, 쓰기·삭제 하루 1,000번, 읽기 하루 10만 번, 값 하나 25MB. 전 세계 반영까지 최대 약 1분.

## 6. 로컬 개발 · 확인 방법

### 6-1. 실행
```powershell
npm install
Copy-Item .dev.vars.example .dev.vars   # 처음 한 번, BETTER_AUTH_SECRET을 긴 무작위 값으로
npm run db:migrate:local
npm run dev                             # http://localhost:8787
```
- Claude 데스크톱 앱에서는 Bash로 서버를 띄우지 말고 **preview_start `{name: "knowledge-notes"}`** 를 쓴다 (`.claude/launch.json`: `node node_modules/vite/bin/vite.js`, 화면을 고치면 바로 반영).
  빌드 결과(배포될 파일 그대로)를 보려면 `npm run build` 후 **`{name: "knowledge-notes (build)"}`** (vite preview, 같은 8787 포트라 dev를 먼저 끈다). 서비스 워커 · 오프라인 시험은 이쪽에서.
- `wrangler.jsonc`의 바인딩을 바꾸면 미리보기 서버를 **껐다 켜야** 한다 (preview_stop → preview_start).
- 이 PC에서 다른 프로그램(`g2b-proxy.mjs`, 사용자의 다른 작업 — 끄지 말 것)이 8787을 잡고 있을 때가 있다. 그러면 preview_start가 "8788 배정"이라고 하지만 vite 로그는 8787이고, 8788 탭은 열리지 않는다 → **`http://localhost:8787/`로 navigate**하면 된다(2026-12-09).
- 정리 작업 시험: `http://localhost:8787/cdn-cgi/handler/scheduled` (예전 `/__scheduled`는 vite에서 안 됨).

### 6-2. 로컬 계정
- 사용자가 요청해서 만든 로컬 **admin** 계정이 있다 (비밀번호는 사용자가 안다 — 채팅에 적지 말 것). 2026-12-09에는 세션이 끝나 미리보기가 로그인 화면이었다 → admin으로 다시 로그인하지 말고 아래처럼 임시 계정으로 시험.
- `npm run seed:local`은 `tester` 계정을 만들고 `.test-account`(Git 제외)에 정보를 저장, 예시 notes를 넣는다.
- 이전 세션들이 시험용으로 만든 임시 계정이 로컬 DB에 있다: `kvtest…` 2개, `selt…` 1개 (지워도 됨). 새로 만들 때는 미리보기 페이지에서 `fetch('/api/auth/sign-up/email', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Requested-With': 'knotes'}, body: JSON.stringify({email, password, name, username})})` — 값은 JS에서 무작위로 만들고 채팅에 적지 않는다. 가입하면 바로 로그인된다(새로 고침).

### 6-3. 검사
```powershell
npm run check        # 타입 검사 + 화면 빌드 + 업로드 없는 배포 점검 (CI와 같음)
```
- 화면 JS 문법 검사: `npm run build` (또는 파일마다 `node --check web/src/app/…js`).
- 스키마를 바꾸면 `npm run db:generate -- --name 이름` → `migrations/`에 SQL 생성 → `npm run db:migrate:local`. CI가 마이그레이션 누락을 잡는다.

### 6-4. 미리보기 시험 요령 (겪은 함정)
- 브라우저 창 크기를 에뮬레이션(resize_window)하면 스크린샷 좌표가 축소된다 → **클릭은 좌표 대신 `find`/`read_page`의 ref로**.
- 자바스크립트로 커서를 옮긴 직후 버튼을 누르면 `selectionchange`가 아직 안 돌아서 예전 위치에 적용된다 → 150ms쯤 기다린 뒤 클릭.
- 끝나면 `resize_window {preset: "desktop"}`으로 되돌린다. 편집 시험은 **취소 → 버리기**.
- 서버 API 시험은 Python(urllib) 스크립트로 임시 계정을 만들어서 한다. Better Auth 쿠키 요청에는 **`Origin` 헤더가 필수**(없으면 403 MISSING_OR_NULL_ORIGIN). 쓰기 요청에는 `X-Requested-With: knotes`.
- 미리보기의 첫 로드가 서버보다 빨라 서비스 워커 캐시(예전 화면)가 뜰 때가 있다 → `[...document.scripts].map(s => s.src)`로 `/src/main.tsx`(dev)인지 확인하고 새로 고침.
- 여러 줄 수정은 scratchpad에 Python 스크립트를 써서 `python -I script.py`로 실행(문자열 정확히 1번 나오는지 assert). Git Bash heredoc 안의 한글·따옴표가 깨지는 경우가 있어 **Write 도구로 스크립트 파일을 만드는 편이 안전**하다.
- 커밋 시 CRLF→LF 경고는 무시해도 된다.
- 미리보기(dev)를 켠 채 `npm run build` / `npm run check`를 돌리면 vite dev 서버가 스스로 다시 시작하면서 라이브러리 캐시 번호가 어긋나, 화면이 반쯤만 뜨고(readyState interactive, #root 비어 있음) 멈출 수 있다 → preview_stop → preview_start로 다시 켠다.

## 7. 배포 방법

- GitHub의 Deploy 워크플로는 `CLOUDFLARE_API_TOKEN` Secret이 **없어서 배포 단계를 건너뛴다.** 실제 배포는 이 PC에서:
```powershell
git switch main; git pull
$env:CI = "true"; npm run deploy   # 타입 검사 → vite build → 운영 D1 마이그레이션 → wrangler deploy
```
  (Git Bash에서는 `CI=true npm run deploy`. CI=true면 마이그레이션 확인 질문에 자동으로 yes)
- 배포 후 확인: `curl https://notes.kyyyy8629.workers.dev/api/config` → `{"passwordReset":false,"images":true,"files":true}`, `/api/files`는 로그인 없이 401.
- 운영에서 계정을 새로 만들어 시험하지 않는다(사용자 허락 없이).

## 8. 데이터 구조

### D1 테이블 (`src/db/schema.ts`)
- Better Auth: `user`(image 칸 = `/av/<id>` 또는 예전 data URL), `session`, `account`, `verification`, `rate_limit`
- `note`: id, userId, title, html, layout(`doc`|`blank`), pinned, groupId, margin(`normal`|`narrow`|`tight`), lineHeight, header, footer(null=자동), pageNum(`total`|`plain`|`dash`|`none`), createdAt, updatedAt, deletedAt(휴지통)
- `note_group`, `note_version`(버전 기록), `share`(공유 링크 토큰), `image`(본문 이미지 목록, checkedAt), `cloud_file`(파일 보관함: id, userId, name, size, createdAt)

### API (모두 `src/index.ts`에서 연결)
| 주소 | 설명 |
|---|---|
| `/api/auth/*` | Better Auth (가입 `sign-up/email`, 로그인 `sign-in/username`, 로그아웃, 세션, 비밀번호 변경·재설정) |
| `POST /api/auth/update-user` | 이름 변경, 프로필 이미지(data URL 받아 KV에 저장 → `/av/<id>`, 응답에 `image` 추가) |
| `GET /api/data`, `POST /api/sync` | notes · 그룹 불러오기 / 바뀐 것만 저장 (upsert마다 `base`로 충돌 확인 → 응답 `conflicts`) |
| `/api/notes/:id/versions[/:vid]`, `/api/notes/:id/share` | 버전 기록, 공유 링크 |
| `POST /api/images`, `GET /img/:id` | 본문 이미지 (5MB, 사용자당 200MB) |
| `GET /av/:id` | 프로필 이미지 |
| `GET/POST /api/files`, `GET/DELETE /api/files/:id` | 파일 보관함 (25MB, 사용자당 700MB, 500개). 이름은 `X-File-Name`(URL 인코딩) |
| `GET /api/config` | `{ passwordReset, images, files }` |
| `POST /api/password-reset`, `GET /api/public/share/:token`, `/s/:token` | 로그인 없이 쓰는 것 |

보안: 쓰기 요청은 같은 출처 + `X-Requested-With: knotes` 헤더 확인(CSRF), `/api/*` 응답은 `Cache-Control: no-store`, 이미지·파일 응답은 `nosniff` + `sandbox` CSP, 파일은 항상 attachment로 내려보냄.

## 9. 화면(`web/`) 구조

예전 단일 파일(`knowledge-notes/index.html`, PR #10까지)의 스크립트를 2026-12-04에 Babel로 분석해 **동작 그대로** 섹션별 ES 모듈로 나눴다(쪽 나눔 결과를 예전 코드와 비교해 같음을 확인). **파일마다 맨 위에 설명 주석**(하는 일 · 주요 함수 · 연결 · 주의)이 있고, 함수마다 한 줄 설명이 있다 — 새 파일 · 함수도 같은 모양으로 단다. `web/src/app/`:
- `core/` base.js(상수 · `$` · `state` · `main` 등, import 없음), **store.js**(`S`), helpers.js, theme.js, events.js(목록 · 끌기 · 캐러셀 입력), global-events.js(대화 상자 · **단축키 keydown** · 출력 · beforeunload · resize)
- `lib/` sanitize.js, markdown.js, highlight.js(코드 칸 색칠 `highlightCode()` · `codeLangOf()`, import 없음) / `data/` storage.js, api.js(`api()`), sync.js(서버 동기화), offline.js(IndexedDB)
- `account/` account.js(계정 버튼 · 메뉴 열기/닫기 · 메뉴 항목 실행 `onAcct`), avatar.js(프로필 이미지 저장 · 삭제), login.js(`showAuth` · 로그인/가입/재설정 서버 요청 · 로그아웃) / `cloud/cloud-files.js`(파일 보관함 데이터 · 올리기 엔진) / `ui/` icons.js(`ICON`, `svg()`, import 없음), modal.js(React 창 열기 · 닫기), react-slots.js(알림판)
- `page/` measure.js, page-settings.js(여백 · 줄 간격 상수, import 없음), paginate.js(`paginate()` · `renderSheets()` · `fit()`), page-setup-dialog.js(머리글 · 바닥글 값 읽기 · 적용 + 편집 본문 준비), zoom.js(화면 확대/축소 배율 · Ctrl+휠)
- `view/` render.js(목록), search-hits.js(검색어 강조 · 찾은 장으로), page-view.js(쪽 보기 방식), carousel.js, screens.js(`editToolbar()` · 빈 화면 · `renderHelp()` 사용법)
- `list/` groups.js, menus.js(오른쪽 클릭), drag-order.js / `notes/` actions.js(`startEdit`/`endEdit` · `openDraft` 등), draft-save.js(편집 중 임시 저장), conflict.js(여러 기기 저장 충돌 묻기), trash.js, versions.js, print.js / `share/` share-link.js, share-view.js
- `editor/` paste.js(붙여넣기 → 그 줄 서식에 맞춤), editor.js, toolbar.js(`FMTBAR` · `MARGIN_CONTROL` · `numCombo()`), size-input.js(글자 크기 · 줄 간격 직접 입력), edit-layout.js(점선 · `layoutSide()` · `pageStartEl()`), insert-now.js(F5), **history.js**(편집 기록), quick-input.js(빠른 제목 · 제목 끝 Enter · 내어쓰기), code-block.js(``` 코드 칸), select-block.js(Ctrl+A 줄 선택), table-bar.js, font-size.js, insert-image.js, table.js, image-resize.js
- 모듈 규칙: 여러 파일이 **값을 바꾸는** 변수는 `core/store.js`의 `S` 객체 속성이다(`S.notes`, `S.carIdx`, `S.currentUser`, `S.config` …). ES 모듈은 다른 파일의 `let`에 대입할 수 없어서. 읽기만 하는 값 · 함수는 그냥 export/import.
- **불러오는 순간(최상위 코드에서) 다른 파일의 값을 쓰면** 그 값은 import가 없는 파일(base.js, icons.js, page-settings.js, store.js)에 둔다. 모듈끼리 서로 import하는 고리 때문에 아직 실행 안 된 파일의 `const`를 읽으면 "Cannot access 'X' before initialization"으로 화면 전체가 멈춘다(처음 나눌 때 `ICON`에서 겪음). 함수는 hoisting되어 괜찮다.
- **React 감싸기 (2단계)**: `main.tsx`가 notes 코드(`app/index.js`)를 먼저 실행하고 React를 그린다. `App.tsx`가 `<Activity mode={notes면 visible, 아니면 hidden}><NotesPage/></Activity>`로 notes를 **항상 붙여 둔 채 숨기기만** 한다(편집 중 내용 · 편집 기록 · 커서 유지). `NotesPage`의 useEffect → `bridge.js` `showNotes(host)`(index.html의 `.app`을 host div로 appendChild, hidden 해제, resize 이벤트로 A4 크기 다시 맞춤), 정리 함수 → `hideNotes()`(이미지 선택 상자 · 색 고르기 · 오른쪽 클릭 메뉴 · 계정 메뉴 닫고 hidden). `.app`은 React가 만들지 않으므로 다시 만들어지지 않는다. 주소가 바뀔 때마다 `setCurrentPage()`가 `document.body.dataset.page`(notes | share)를 넣고, global-events.js가 notes가 아니면 notes 단축키(Enter, F5, ← → 등)를 쓰지 않는다. 공유 화면(/s/:token)은 React가 아무것도 그리지 않고 기존 코드(share-view.js)가 그린다.
- **React로 옮기기 (④, 진행 중)**: 편집기 · 쪽 나눔 · 캐러셀 · 출력은 옮기지 않고, 창 · 메뉴 · 목록을 하나씩 `web/src/notes-ui/`로 옮긴다. 데이터의 주인은 그대로 기존 코드(`S`, `state`) — React는 읽고, 바꿀 때는 기존 함수(restoreNote 등)를 부른다. 연결은 **알림판 `app/ui/react-slots.js`**(import 없음, 자리 5개: modal · main · zoom · menu(⋯ `more` · 계정 `acct`) · auth): 기존 코드가 `openReactModal(kind, props)`(ui/modal.js) · `setMainSlot({kind, el, rev})` · `setZoomSlot(...)` · `setMenuSlot(...)`를 적으면 `NotesSlots`(App.tsx에 항상 있음)가 portal로 그린다. 창이 닫혀도 계속 돌아야 하는 것(파일 올리기 대기열)은 기존 코드에 두고 작은 알림(`subscribeCloud` · `getCloudRev`)으로 React에 알린다. `closeModal()` · `modalOpen()`은 React 창도 본다(Esc · F5 · 단축키 막기가 그대로 동작). 휴지통은 `renderTrash()`가 #main에 `#trashRoot`(`.react-slot` = display: contents)를 두고 rev를 올린다 → 기존 `render()`가 불리면 React가 다시 그림, `renderMain()`이 다른 화면으로 갈 때 자리를 내린다. React 컴포넌트는 기존 함수를 `legacy.ts`를 거쳐서만 쓴다. 클래스 이름을 기존과 같게 해서 CSS는 그대로. 옮긴 것: 창 5개 전부(버전 기록 · 공유 링크 · 파일 보관함 · 프로필 이미지 · 머리글/바닥글 — 예전 HTML 창 `#modal` · `openModal()` · `#cloudFile` · `#avatarFile`은 지움, 파일 입력은 각 창 안에), 휴지통 화면, 화면 크기 버튼(`#zoomSlot` 자리, 배율 계산 fit() · Ctrl+휠은 JS), 보기 막대 ⋯ 메뉴(`closeCtx()`가 오른쪽 클릭 메뉴와 함께 닫음, `ctxOpen()`), 계정 메뉴(`openAcctMenu()` · `acctMenuOpen()` · `closeAcctMenu()`, 항목은 기존 `onAcct(act)` 실행, 계정 버튼 자체는 JS 그대로 `updateAccount()`), 로그인 화면(`showAuth(mode, message, ok)` → auth 자리, rev가 key라 다시 부르면 입력 칸 처음부터. 입력 확인 · 오류 · 흔들기 · 로그인↔가입↔찾기 이동은 React, 서버 요청은 login.js `signIn` · `requestPasswordReset` · `resetPassword`, 성공하면 기존 코드가 `enterApp()`으로 화면을 내림. 예전 `#auth` · `#acctMenu` HTML은 지움). 머리글/바닥글 창의 Enter = 적용은 창이 직접 처리(global-events.js에서 뺌). 개발 모드는 StrictMode라 effect가 붙었다 떼었다 다시 붙는다 → "창이 살아 있나" ref는 붙을 때 true로 다시 넣을 것(프로필 창에서 겪음). React의 `autoFocus`는 div에 안 되므로 `ref={focusOnMount}`. 다음 후보: note 목록(가장 어려움, 이때 알림 붙은 저장소를 도입). 로그인 화면 시험은 admin을 로그아웃하지 않고 `import('/src/app/account/login.js')`로 `showAuth()` · `sessionExpired()`를 부르고, 로그인 · 재설정 요청은 fetch를 가로채 가짜 응답(성공이면 get-session의 admin user)으로 했다(쿠키가 바뀌지 않음).
- **위쪽 navbar** (`components/TopNav.tsx`, `styles/nav.css`, 높이 `--nav-h` 44px → `.app` 높이 = 화면 − 44px): 로고(얼굴 사진 `logo.jpg`, 예전 문서 아이콘 대신 · /) · **NOTES**(사용자 요청으로 대문자, navbar에서만). React Router `NavLink`가 지금 링크에 `aria-current="page"` → 주황 밑줄. 로그인 화면(`body.locked`)에서는 숨기고 공유 화면에서는 그리지 않는다. 출력에는 안 나온다.
- **새 페이지 추가** = `App.tsx`의 `pageOf()` · `<Routes>` + `components/TopNav.tsx`의 `LINKS` + `pages/새페이지.tsx` + 서버 `src/index.ts` PAGES(그 주소로 바로 들어와도 index.html을 내보내게). (지금은 notes · 공유 화면뿐, PAGES는 빈 배열.) 새 페이지는 React로 만든다 (CSS는 `.route-page` 틀, Tailwind는 쓴다면 preflight 끄고).

핵심 요소:
- **보기 화면 위쪽 막대**: 뒤로, 쪽수, 저장 상태, [캐러셀 | 아래로], 편집, 기록 · 공유 · 삭제 · PDF(`.tb-more`), ⋯(`.more-btn`), 출력. 오른쪽 화면(`.main`, `container: main`) 폭이 **860px 이하**면 container query로 `.tb-more`를 숨기고 ⋯를 보인다 → `moreMenu()`(list/menus.js) → React `MoreMenu.tsx`(버튼 아래 오른쪽 맞춤, 다시 누르면 · 바깥 클릭 · Esc로 닫힘). 359px 이하면 쪽수 글자도 숨김. 휴지통 막대는 560px 이하에서 개수 글자 숨김 · "삭제" · "비우기"로 짧게(.btn-label). 좁은 화면 목록은 `.app { grid-template-columns: minmax(0, 1fr) }`(띄어쓰기 없는 긴 제목이 화면을 넓히던 것 고침). 2026-12-04 사용자가 ⋯ 더보기 방식을 고름. 320 · 360 · 375 · 600 · 760 · 1024 · 1280px에서 가로 넘침 없음 확인.
- **위쪽 편집 막대** `editToolbar()`: 뒤로, 쪽수, 저장 상태, 편집 방식 두 칸 버튼 [캐러셀 | 한 장으로] (`viewBtn('edit')`), 취소, 저장, 출력. (서식/마크다운 전환은 없앰 → 편집은 서식 편집 하나)
- **서식 도구 막대** `FMTBAR` (`#fmtbar`, `.tb-grp` 무리, 좁으면 두 줄로 접힘 / 휴대폰은 한 줄 가로 스크롤. 2026-12-03에 현대적 디자인을 시도했다가 사용자가 **예전 디자인으로 되돌리라**고 함 → 디자인 바꾸기 전에 먼저 물을 것. 단 **여백 · 줄 간격 · 글자 크기 칸만** 2026-12-04 사용자 요청으로 새 모양: 세 칸 모두 테두리 없는 옅은 회색 알약 `[이름표 − 값 ▾ +]`(`stepper()`, `.tb-field.tb-stepper`, 초점이면 흰 바탕 + 주황 테두리). 이름표는 막대가 두꺼워지지 않게 칸 안 왼쪽. −/+ = data-fmt `marginDown/Up`(여백 좁게 · 넓게, `MARGIN_ORDER`) · `lhDown/Up`(목록 앞 · 다음 값) → `pageStep()`(size-input.js), `sizeDown/Up` → `sizeStep()`. 끝 값이면 버튼을 끔(`stepOff()`, editor.js — `changePageSetting()`이 `syncPageControls()`까지 부름). 여백 값은 appearance none select(`.tb-selbox`)):
  되돌리기 | **여백** `#marginSel` · **줄 간격** `#lhInp`(`MARGIN_CONTROL`) | 글자 크기 −/`#sizeInp`/+ | B I U S 글자색 형광펜 서식지우기 | **정렬 버튼 4개** | 링크 이미지 표 구분선 쪽나눔 | "머리글·바닥글" 버튼(`PAGE_CONTROLS` → `openPageSetup()` 창).
  **글자 크기 · 줄 간격 칸은 직접 입력** (2026-12-04 사용자 요청, `editor/size-input.js`): 숫자를 치고 Enter(범위 밖은 끝 값으로 맞추고 알림, 숫자가 아니면 알림 후 되돌림) · Esc = 입력 취소(편집 취소로 안 넘어가게 이벤트를 멈춤) · ↑ ↓ = 목록의 다음/앞 값 바로 적용 · 다른 곳 클릭 = 되돌림. ▾ 목록은 투명한 `<select>`(`#sizeSel` · `#lhSel`)를 칸 전체에 깔아 둔 것(`numCombo()`, toolbar.js). 범위: 글자 크기 `PT_MIN~PT_MAX` 1~200pt(base.js), 줄 간격 `LH_MIN~LH_MAX` 1.0~3.0(page-settings.js · storage.js · 서버 `clampLineHeight` 세 곳 같게, 예전 1.0~2.0). **새 note 줄 간격 기본값 = 1.3**(`DEFAULT_LH`, 2026-12-04 사용자 요청, 예전 1.7 — 이미 있는 note는 저장된 값 그대로. 같이 맞춘 곳: storage.js 대체값 · 서버 `clampLineHeight` 대체값 · sheet.css `:root --lh`. DB 칸 기본값 `default(1.7)`은 서버가 늘 값을 넣어서 안 쓰이므로 마이그레이션 없이 둠). 입력 칸에 초점이 있어도 `currentPt()`는 `S.savedRange`로 지금 크기를 읽는다.
  문단 스타일 고르기(본문/제목 1~3/인용/코드)는 사용자 요청으로 **없앰** → 제목은 `# ` 빠른 제목으로만, 인용 · 코드 블록은 새로 만들 수 없음(기존 문서 것은 그대로 보이고 편집됨).
  글머리·번호·체크리스트 버튼은 사용자 요청으로 **없앰** (그래서 `- `·`1. ` 자동 목록도 만들지 않음).
- **표 막대** `#tblBar`: 커서가 표 안에 있으면 표 위에 뜬다 (`placeTblBar()`): **머리글 행 · 머리글 열** 켜고 끄기(`hdrState()`/`applyHeaders()`, 첫 행 · 첫 열 칸을 th로, 행·열을 넣고 지워도 유지), 위/아래 행, 왼쪽/오른쪽 열, 행·열 삭제, 열 너비 같게, 표 삭제. 열 경계를 끌어 너비 조절(`<colgroup>` %).
- **머리글 · 바닥글 창** (`openPageSetup()`, 제목 "머리글 · 바닥글"): 머리글 · 바닥글(자동/직접/없음) · 쪽 번호 + 작은 A4 미리보기(React `PageSetupDialog.tsx`의 `PagePreview`, 여백 · 줄 간격은 막대에서 고른 값 `pageSetupInfo()`로 그림). 여백 · 줄 간격은 사용자 요청으로 창에서 뺌. 적용(버튼 · 입력 칸 Enter) = `applyPageSetup({header, footMode, footText, pageNum})` → `changePageSetting()` → `syncPageControls()`.
- **붙여넣기 = 그 줄의 서식에 맞춤** (`editor/paste.js` `pasteClipboard()`, 2026-12-04 사용자 요청): 글만 있으면 text/plain을 `insertText`로 넣어 브라우저가 그 자리의 서식(글자 크기 · 색 · 굵게 span, 문단 정렬 · 내어쓰기)을 이어 쓰게 한다(여러 줄 = Enter를 친 것과 같음, 끝의 빈 줄은 버림). 표 · 이미지(`<table|img`)가 든 HTML은 내용을 잃지 않게 `sanitizeHtml` 후 글자 크기 · 글자색 · 형광펜만 지우고 넣는다. 이미지 파일은 예전처럼 이미지로. 예전에는 HTML을 정리만 해서 원래 서식(크기 · 색 · 제목)까지 들어왔다. 제목 칸(#edTitle)은 예전처럼 한 줄 글자만.
- **편집 중 임시 저장** (`notes/draft-save.js`, 2026-12-08 사용자 요청): 저장 방식(편집 → 저장 버튼)은 그대로, 저장 안 한 편집만 localStorage `knotes.draft.<userId>`에 2초마다(본문 · 제목 · 쪽 설정이 그대로면 건너뜀) · 탭 숨길 때 · pagehide에 적는다. `endEdit()`(저장 · 취소 · 버리기) · Ctrl+S 저장 · 로그아웃에서 지움. 앱을 열 때 `offerDraft()`(loadAccount · 오프라인 열기)가 "되살리기 / 버리기"를 묻고(버리면 토스트에 되돌리기), 되살리면 `openDraft(rec)`(actions.js)가 그 note 편집 화면을 임시 저장본으로 연다 — note가 없으면 새 note(`isNew`). `ask()`에 `cancel` 글자 옵션 추가(share-view.js).
- **검색어 강조** (`view/search-hits.js`): 보기 화면을 그린 뒤 용지 글자에 `<mark class="hit">`(화면용, 저장 · 출력 무관 — 출력은 #printRoot를 따로 그림). 새로 연 note는 처음 찾은 장으로(캐러셀 `S.carIdx` → `scrollToHit()` 세로), 이미 열린 note를 목록에서 다시 누르면 `jumpToHit()`(actions.js select), 검색 칸을 고치면 `refreshHits()`(강조만). 굵게 등으로 나뉜 글자에 걸친 검색어는 칠하지 못함.
- **빈 줄 안내 글은 없앰** (2026-12-08): 빈 줄에 "`#` 제목 · ``` 코드 칸 · F5 지금 시각"을 옅게 띄우는 React 조각을 만들었다가 사용자가 "미리보기 없애줘"라고 해서 지웠다. 다시 만들지 말 것.
- **커서 줄 회색 바탕** (`notes-ui/CurrentLine.tsx`, 2026-12-08 사용자 요청 "노션처럼 그 줄에 포커스가 있을 때 회색 바탕"): 편집 본문에 초점 + 커서가 한 점이면 커서가 있는 블록(본문 바로 아래 문단 · 제목, 목록이면 그 li)에 옅은 회색. 코드 칸 · 표 · 구분선 · 드래그 선택 중에는 없음. 편집 본문(#edBody)에 class · 요소를 달지 않고(편집 기록 · 저장에 섞임) 그 바깥 **`#editPaper` 맨 끝에 position: absolute 상자**를 DOM으로 직접 붙인다(React portal 아님 — 편집 화면이 다시 그려지면 같이 지워져도 다음에 새로 붙임) + `mix-blend-mode: multiply`(sheet.css `.current-line`). 그래서 스크롤하면 글자와 함께 움직인다 — 예전에는 body에 fixed로 띄우고 스크롤 이벤트로 따라가게 해서 스크롤할 때 상자가 흔들렸다(사용자 지적). 좌표는 용지 CSS px(화면 px ÷ 용지 zoom). 캐러셀 편집에서 두 장에 걸친 블록은 조각마다 상자. 상자는 글자 영역(content box)만. 위치는 그리기 전에 맞춘다: `#main`의 MutationObserver(상자 자신의 변화는 무시) · selectionchange에서 바로 잼(예전 setTimeout 16ms는 `# `으로 제목이 될 때 상자가 한 박자 늦게 튐).
- **Ctrl+A = 지금 줄만 선택 → 한 번 더 = 전체** (`editor/select-block.js` `selectBlock()`, 2026-12-09 사용자 요청 "노션 스타일"): 편집 본문에서 Ctrl+A(`e.code` KeyA, global-events.js)를 누르면 커서가 있는 블록(본문 바로 아래 문단 · 제목 · 코드 칸, 목록이면 그 li — 아래 단계 목록은 뺌, 표면 그 칸)의 글자만 선택. 이미 그 블록이 다 선택됐거나 · 빈 줄이거나 · 여러 블록에 걸친 선택이면 브라우저 기본 전체 선택. 코드 칸은 끝 표시 "
"을 빼고 선택. 선택이 생기면 회색 바탕은 사라진다(커서가 한 점일 때만 그림).
- **여러 기기 저장 충돌** (`notes/conflict.js` + 서버 `routes/notes.ts` sync): 화면이 upsert마다 `base`(= sync.notes의 noteKey 7번째 값 = 마지막으로 서버와 맞춘 updatedAt, 새 note는 없음)를 보내고, 서버는 저장된 updatedAt ≠ base이고 제목 · 본문이 다르면 덮어쓰지 않고 응답 `conflicts`에 서버 내용을 돌려준다. 화면은 그 note를 `sync.hold`(묻는 동안 안 보냄, 상태 "저장 대기 · 충돌 확인")에 넣고 묻는다: **둘 다 남기기**(기본 · Esc — 서버 내용을 새 note "… (다른 기기)"로, 빈 문서도 title에 붙여 구분) / **내 것으로 덮어쓰기**. 둘 다 `sync.force`(base = 서버 updatedAt) + `sync.snapshot`(덮어쓰기 전 서버 내용을 버전 기록에 꼭 남김) 후 다시 저장. 편집 화면은 건드리지 않는다. 오프라인에서 고친 것을 합칠 때(`mergeOffline`)도 양쪽 다 바뀌었으면 예전처럼 시각으로 고르지 않고 base를 걸어 충돌로 묻는다. 다른 기기의 변경을 자동으로 불러오지는 않는다(창에 다시 들어올 때 새로 받기는 아직 없음).
- **F5 = 지금 시각 넣기** (`insertNow()`, 모양 `2026-12-02 15:15`): 편집 중일 때만 가로채서 커서 위치(본문 · 제목 · 창 입력 칸)에 넣는다. 편집 중이 아니거나 Ctrl+F5면 브라우저 새로 고침 그대로.
- **빠른 제목** (`autoHeading()`): 일반 문단 맨 앞에서 `# `/`## `/`### ` → 제목 1·2·3(h2·h3·h4). 바로 다음 Backspace면 `undoAutoHeading()`이 글자로 되돌린다. 문단 ↔ 제목은 `swapBlock()`이 새 요소로 직접 바꾼다(`execCommand('formatBlock')`은 바로 위가 코드 칸이면 커서를 코드 칸 안에 둬서 쓰지 않음). 제목 **끝**에서 Enter = 일반 빈 문단(`headingEnter()`, 내어쓰기만 이어 감 — 2026-12-08 사용자가 "제목 서식이 복사됨"을 버그로 봄), 제목 중간 Enter는 브라우저 그대로. 다른 마크다운 규칙(굵게 등)은 사용자가 "우선 제목만"이라고 해서 아직 없음. **제목 위 여백(padding-top)은 없앰**(2026-12-08 사용자 요청 — 제목이 되는 순간 글자가 아래로 튐, sheet.css h2 · h3 · h4. 앞 문단의 아래 여백 3.2mm만 남음. 이미 있는 문서도 쪽 나눔이 조금 달라질 수 있음).
- **코드 칸** (`editor/code-block.js`, 2026-12-08 사용자 요청): 빈 문단에 ```` ``` ````(뒤에 `bash`/`sh`/`shell`/`zsh` → Bash, `ts`/`typescript`/`tsx` → TypeScript, 그 밖 · 없음 = 색 없는 코드 칸)만 쓰고 Enter → `<pre data-lang="bash|ts">`. 모두 **beforeinput**에서 가로챈다(`codeBeforeInput()`, events.js — keydown은 한글 조합 Enter 때문에 쓰지 않음): 코드 칸 안 Enter · Shift+Enter = 글자 "\n", 마지막 빈 줄에서 Enter = 빈 줄 지우고 아래 새 문단으로 나감, 빈 코드 칸 맨 앞 Backspace = 일반 문단, 내용 있는 코드 칸 맨 앞 Backspace는 막음(앞 문단과 섞임 방지). 붙여넣기는 글자 그대로(`pasteIntoCode()`, paste.js). Tab = 공백 2칸(global-events.js, 예전부터). 언어를 바꾸는 막대는 없음(다시 ```` ```ts ````로 만들기).
  - **복사 버튼** (`notes-ui/CodeCopy.tsx`, 2026-12-08 사용자 요청): 마우스를 올린 `.paper-flow pre`(보기 · 편집 · 버전 기록 · 휴지통 미리보기) 오른쪽 위에 [복사]. 알림판 자리 없이 NotesSlots에 항상 붙어 있고 document mouseover로 코드 칸을 찾는다. **코드 칸 DOM은 건드리지 않는다**(편집 기록 · 저장에 섞이므로) → body에 position: fixed로 띄우고 스크롤 · 크기 바뀜을 따라감, 스크롤 상자 밖이면 숨김. 장을 넘어 나뉜 조각은 `data-code`(paginate.js `piece()`가 원래 코드 전체를 넣음)를 복사, 편집 중에는 끝 표시 "\n"을 뺀다. `navigator.clipboard`가 막히면(앱 안 미리보기 창이 그랬음) 숨긴 textarea + execCommand('copy')로 하고 편집 본문 초점 · 커서를 되돌린다. 1.5초 "✓ 복사됨".
  - 색칠: `lib/highlight.js` 정규식 토큰(`tk-c` 주석 · `tk-s` 문자열 · `tk-n` 숫자 · `tk-k` 키워드 · `tk-t` 타입 · `tk-f` 함수/명령 · `tk-v` $변수 · `tk-o` --옵션 · `tk-d` @데코레이터), 색은 sheet.css(글자색만 — 굵기가 바뀌면 쪽 나눔이 달라짐), 언어 이름은 `pre[data-lang]::before`(오른쪽 위). 색 span은 **저장하지 않는다**: sanitize.js가 PRE 안을 글자만 남기고 `data-lang`(bash · ts, 붙여넣은 `class="language-…"`도)만 둔다. 보기 · 출력 · 미리보기는 `paginate()`가 measure에서 칠하고(나눈 조각 `piece()`도), 편집은 `prepCodeBlocks()`(편집 시작, screens.js) + 친 뒤 0.25초 쉬면 그 코드 칸만 다시 칠하고 커서를 글자 위치로 되돌림(`codeInput()`, 한글 조합 중에는 미룸).
  - 편집 중 코드 칸 글자는 항상 "\n"으로 끝난다(**끝 표시**: pre-wrap은 마지막 "\n" 뒤 빈 줄을 그리지 않아 끝에서 Enter 친 줄에 커서를 둘 수 없음). sanitize.js가 저장할 때 끝의 "\n"을 지운다 → 편집을 열고 그냥 닫아도 "바뀜"이 아니다.
- **내어쓰기 = Shift+Tab** (`hangIndent()`, 한글과 같은 키): 커서의 가로 위치에 문단의 둘째 줄부터 맞춘다. `padding-left: Xmm; text-indent: -Xmm` 짝으로 저장(`setHang()`/`hangOf()`, sanitizer가 이 짝만 남김). 문단 맨 앞에서 누르면 해제. 문단 · 제목만 (목록은 기존 outdent, 표 · 코드 · 인용 제외). Enter로 다음 문단에 이어지고(한글과 같음), `# ` 빠른 제목으로 바꿔도 유지.
- **편집 기록** (`hist`, `histPush()`/`histLater()`/`histGo()`): 브라우저 기본 실행 취소 대신 본문 HTML + 커서 경로를 직접 쌓는다 (최대 200단계 · 3천만 자). Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z(`e.code`로 봐서 한글 입력 중에도), 막대 버튼, 오른쪽 클릭 메뉴(beforeinput history*)를 모두 가로챈다. 글자는 0.6초 쉼 · 2초 · Enter마다 한 단계, `afterEdit()`를 부르는 모든 동작은 바로 한 단계. **코드로 DOM을 바꾸는 새 기능은 `histFlush()` 후 바꾸고 `afterEdit()`를 부를 것.** 제목 칸(#edTitle)은 브라우저 기본 실행 취소.
- **쪽 보기** — 보기 화면 `pageView`와 편집 화면 `editView`는 **같은 값**(localStorage `knotes.pageView`, `side`(캐러셀, 기본) | `down`). 예전에는 따로 골랐는데 "아래로 보기에서 Enter → 캐러셀 편집"을 사용자가 버그로 봐서 2026-12-03에 묶었다(보기 아래로 = 편집 한 장으로, 어느 화면에서 바꿔도 둘 다 바뀜, 예전 키 `knotes.editView`는 지움). 막대의 두 칸 버튼 `viewBtn(kind)` → `.view-seg[data-kind]` `data-act="pageView" data-v` → `setPageView(kind, v)`. 보기: [캐러셀 | 아래로], 편집: [캐러셀 | 한 장으로](예전 방식). 사용자가 "캐러셀 같은 느낌", "보기 캐러셀은 지금 장에 테두리", "예전 한 장 편집도 고를 수 있게, 기본은 캐러셀"을 원함:
  - **캐러셀**: `carIdx` = 가운데 장. `carGo(i, smooth, top)`가 desk를 가로로 스크롤(desk는 `overflow-x: hidden`, 스크롤바 없음)해서 그 장을 가운데로, `carMark()`가 `.cur`(보기 화면은 주황 테두리, 옆 장은 흐리게 · 94%) · 점 · 화살표 · "A4 · 2 / 4쪽"을 맞춘다. `fit()`이 양옆에 옆 장이 56px(휴대폰 18px) 보이게 확대를 정하고 `--side-pad` · `--side-gap`을 둔다.
  - 넘기기: 양옆 화살표 · 아래쪽 점(`carNav()`, `data-car`), 흐린 옆 장 클릭, 트랙패드 가로 밀기(wheel deltaX, 한 번에 한 장), 터치 밀기(pointer, desk `touch-action: pan-y`), 보기 화면 ← →(`carStep()`). 같은 note를 다시 그리면 보던 장 유지(`carNote`). 캐러셀로 보던 장에서 편집을 시작하면 그 장 맨 앞에 커서(`startEdit()` → `focusEditorAt()`, 한 장으로 편집은 그 장의 점선 아래), 편집을 끝내면 마지막으로 보던 장으로 돌아온다. 아래로 보기도 같다: 화면 위쪽 1/3에 걸친 장(`downPageNow()`)에서 편집을 시작하고(캐러셀 편집이면 `carIdx`를 그 장으로 먼저 맞춰야 커서 자리를 찾는다 — 화면 밖 장은 caretRangeFromPoint가 안 됨), 끝내면 `endEdit()`이 `editPageNow()`로 기억한 장(`downReturn`)으로 스크롤한다. 같은 note를 다시 그리면 스크롤 위치 유지.
  - 편집 화면 `side`(휴대폰은 항상 down, `sideEdit()`): `#editWrap.side`에서 `.paper-flow`를 CSS 다단(한 단 = A4 본문 한 장, 높이 고정)으로 흘리고, 뒤의 `#edSheets`에 단 수만큼 빈 A4 용지(머리글 · 바닥글 · 쪽 번호 포함)를 `renderSheets()`로 그린다(`layoutSide()`). 커서가 있는 장을 가운데로(`followCaret()`, selectionchange). 글자가 한 덩어리라 옆 장 흐리게는 글자 위 덮개 `#edMasks`(pointer-events none)로 한다.
  - 화면과 출력의 쪽 나눔을 맞추려고 `paginate()`가 장마다 `start`(맨 위 블록 번호 k · tag · 목록/표 행 번호 sub)를 돌려주고, `layoutSide()`가 그 블록(또는 li/tr)에 `data-pgbreak`(CSS `break-before: column`)를 단다. sanitizer가 요소를 새로 만들기 때문에 저장되지 않는다. 블록 수가 다르면 표시 없이 브라우저가 나눈다.
  - 다단 안에서 글자 없는 용지 빈 곳을 누르면 그 장의 가장 가까운 줄로 커서(main mousedown). 장을 넘어 나뉜 표의 표 막대는 커서가 있는 조각 위에 뜬다.
  - 편집 `down`(한 장으로): 예전 방식(긴 용지 한 장 + 다음 장 시작 위치에 주황 점선 `#markers`). A4 폭이면 점선은 paginate의 y로 긋고, 좁은 화면(≤760px, 용지 폭이 A4가 아니라 글이 다시 흐름)은 그 장의 첫 블록 · li · tr(`pageStartEl()`) 바로 위에 긋는다(창 크기가 바뀌면 다시 그림). 예전에는 좁은 화면에서 점선을 숨겨서 쪽 구분 · 보던 장 편집이 안 됐다. 보던 장에서 편집을 시작하면 장을 넘어 이어지는 목록 · 표는 그 장의 첫 항목 · 첫 행으로 커서. 편집을 끝낼 때 지금 장 = 커서가 보이면 커서의 장, 안 보이면 화면 위쪽 1/3의 장, 맨 아래까지 내렸으면 마지막 장. 보기 `down`: 장을 아래로 쌓기.
- **화면 크기(확대/축소)** `page/zoom.js` (2026-12-04 사용자 요청: "편집창 크기만 조정" → 화면 확대/축소만, 오른쪽 아래 버튼): `.workspace` 오른쪽 아래 `[− 100% +]`(`zoomCtl()`가 빈 자리 `#zoomSlot`을 두고 React `ZoomControl.tsx`가 그림, 보기 · 편집 화면). `S.zoom`(null = 화면에 맞춤, 0.5~2, localStorage `knotes.zoom`) → `fit()`이 용지 zoom을 정하고 `S.zoomNow` · `syncZoomCtl()`(알림판 zoom 자리, 값이 같으면 알리지 않음)로 버튼 표시. 단계 50/67/75/80/90/100/110/125/150/175/200%, 숫자 누르면 맞춤, 용지 위 Ctrl+휠(트랙패드 오므리기 포함, rAF로 묶음). 아래로 보기 · 한 장으로 편집은 200%까지(옆 스크롤, 화면 가운데 보던 곳 유지), 캐러셀은 화면 폭까지(`cap`, 넘으면 + 꺼짐 — 휴대폰 캐러셀은 맞춤 크기가 거의 최대). 휴대폰 편집은 숨김. 출력 · 쪽 나눔 · 공유 화면 · 창 미리보기(fitInto)에는 영향 없음, 휴지통 미리보기에는 같은 배율이 적용된다.
- **바닥글 자동** = `footLabel(n)`: 제목, 빈 문서(layout `blank`, 새 note 기본값)는 **첫 줄**(`firstText`).
- **왼쪽 아래**: `.side-row`에 휴지통 `#trashBtn` + 파일 보관함 `#cloudBtn`(config.files일 때만), 그 아래 계정 버튼 `#acctBtn`(메뉴: 프로필 이미지, 이름, 비밀번호, 가져오기/내보내기, 로그아웃 등).
- **파일 보관함** `openCloud()` → `CloudDialog.tsx`: 끌어다 놓기(창 어디든)/고르기(여러 개, XHR로 진행률, 한 번에 하나씩), 내려받기 링크, 삭제는 두 번 누름(3초), 사용량 막대. 올리기는 cloud-files.js가 맡아 창을 닫아도 계속, 로그아웃 시 `resetCloud()`로 중단.
- **프로필 이미지 창** `AvatarDialog.tsx`: 끌어다 놓기·붙여넣기 → 자르기(이동·확대·회전, 미리보기, 캔버스에 직접 그림) → 256px JPEG data URL → `saveAvatarImage()`(avatar.js)가 update-user로 보냄 → 서버가 `/av/<id>`로 바꿔 돌려줌. 시험할 때 admin 이미지를 바꾸지 않도록 저장 요청은 가로채서 실패시켰다.
- **오프라인**: notes는 IndexedDB(`knotes`/`kv`, 키 `u:<userId>`), 서비스 워커가 화면(`/`)은 network-first(no-cache)로 받으면서 그 HTML에 적힌 `/assets/*.js|css`도 캐시에 넣고 안 쓰는 예전 파일은 지운다(`cacheShell()`), `/assets/`는 cache-first, `/img/`·`/av/`는 cache-first(`knotes-img`). `sw.js`를 바꾸면 `SHELL` 숫자를 올린다(지금 v4).
- UI 용어: 메모를 **"note / notes"**(영어 단어)로 표기한다 (예: "새 note", "notes 4개"). 바꾸지 말 것. 예외: 위쪽 navbar 링크만 "NOTES"(2026-12-04 사용자 요청).
- 사용법 도움말 표는 `renderHelp()` 안에 있다. 기능을 바꾸면 같이 고친다.

## 10. 지금까지의 작업 기록

| PR / 커밋 | 내용 |
|---|---|
| 006536f | v1.0.0 첫 커밋 |
| 60972bd | 운영 D1 · workers.dev 설정 |
| 3ca9828 | 쪽 설정, 프로필 이미지, note/notes 용어 |
| PR #3 (acb3d16) | 이미지 저장 · 크기조절, 휴지통, 버전 기록, 공유 링크 · PDF, 표 편집, 머리글/바닥글/쪽 번호, 오프라인 편집, 비밀번호 재설정 메일, 프로필 이미지 끌어다 놓기 · 자르기, 도구 막대 재설계, 바닥글 자동=제목/첫 줄 |
| PR #4 (7d07760) | `.claude/launch.json`을 Git에 포함 |
| PR #5 (ce8c90b) | 파일 보관함 + 이미지 · 프로필 이미지 · 파일을 R2 → **KV**로 이전, 마이그레이션 0003 |
| PR #6 | CLAUDE.md 인수인계 문서 |
| PR #7 (e3eff41) | F5 = 지금 시각 넣기 |
| PR #8 (bd12e1d) | 마크다운 편집 제거 · 빠른 제목 · 내어쓰기 · 표 머리글 열 · 편집 기록(Ctrl+Z) · 문단 스타일 고르기 제거 · 여백/줄 간격 위치 이동 · 머리글/바닥글 창 정리 |
| PR #9 | 첫 화면 = 로그인, 쪽 보기(보기 [캐러셀 / 아래로] · 편집 [캐러셀 / 한 장으로], 기본 캐러셀), 보던 장에서 편집 시작 · 돌아오기, 좁은 화면 한 장으로 편집 점선 |
| PR #10 | 편집 방식이 보기 방식을 따름 (아래로 보기 → 한 장으로 편집, 하나의 설정 `knotes.pageView`) |
| PR #11 `feature/vite-split` (1) | 프론트 1단계: Vite로 빌드 · 화면 코드를 모듈 48개로 나눔(동작 그대로) · 위쪽 navbar + `/market` 자리 · 서비스 워커가 빌드 파일 캐시 |
| PR #11 `feature/vite-split` (2) | 프론트 2단계: React 19 + React Router(App.tsx · TopNav · pages/), notes는 `<Activity>` + bridge.js로 감싸기, router.js 삭제, web/tsconfig.json, 프론트 파일마다 설명 주석, 오프라인 표시 버그 수정(보낼 변경이 없으면 연결 확인 후 지움), `/market` 모아보기 화면(키워드 탭 · 숨긴 글 · NEW · 자동 새로 고침 · 카드/목록 · 원문 링크, 새 글 기준 서버 저장, 가짜 API, 공식 로고), navbar NOTES · 중고거래 +N 배지, ④ 시작: 버전 기록 · 공유 링크 창 · 휴지통 화면 React로(notes-ui/, 알림판 react-slots.js), 써 보며 찾은 버그 수정(휴지통 화면에서 오른쪽 클릭 삭제 시 목록 안 바뀜 · 다른 페이지로 갈 때 창 닫기(hideNotes) · 버전 기록 미리보기가 창 크기를 안 따름 · 좁은 화면 .tb-title 한 글자씩 줄바꿈), 좁은 화면 막대 넘침 수정(⋯ 더보기 메뉴, container query 860px, 휴지통 막대 짧은 글자, 목록 화면 minmax(0, 1fr)), 화면 확대/축소(page/zoom.js, 오른쪽 아래 [− 100% +] · Ctrl+휠), ④ 계속: 파일 보관함 · 프로필 이미지 · 머리글/바닥글 창 · 화면 크기 버튼 · ⋯ 메뉴 React로(예전 HTML 창 #modal 삭제, 알림판 zoom · menu 자리), 계정 메뉴 · 로그인 화면 React로(알림판 auth 자리, #auth · #acctMenu 삭제) |

| PR #12 | 글자 크기 · 줄 간격을 키보드로 직접 입력 (Enter · Esc · ↑ ↓, ▾ 목록 유지), 줄 간격 범위 1.0~3.0, 여백 · 줄 간격 · 글자 크기 칸 새 디자인(알약 칸, 세 칸 모두 − / +), 새 note 줄 간격 기본값 1.7 → 1.3 |

| PR #13 | 붙여넣기가 붙여넣는 줄의 서식을 따름 (글만 있으면 글자만, 표 · 이미지는 구조만 남기고 크기 · 색 지움) |

| PR #14 | 중고거래 멈춤 (2026-12-09에 중고거래 코드 전부 삭제) |

| PR #15 | 제목 끝 Enter → 일반 문단(`headingEnter()`), 빠른 제목이 formatBlock 대신 요소를 직접 바꿈(`swapBlock()`, 코드 칸 아래에서 커서가 코드 칸으로 튀던 문제), ``` 코드 칸 + Bash · TypeScript 색칠(`lib/highlight.js`, `editor/code-block.js`), 코드 칸 복사 버튼(`notes-ui/CodeCopy.tsx`), 편집 중 임시 저장 · 되살리기, 검색어 강조 · 찾은 장으로, 여러 기기 저장 충돌 경고(서버 sync에 base · conflicts), 커서 줄 회색 바탕(`notes-ui/CurrentLine.tsx`), 제목 위 여백 없앰 |

| PR #16 | Ctrl+A = 커서가 있는 줄(블록)만 선택 → 한 번 더 전체 (`editor/select-block.js`, 노션식) |

| PR #17 | 중고거래 페이지 전부 삭제(MarketPage · pages/market/ · features.ts · market.css · public/logos/ · navbar 배지 · 서버 PAGES '/market'), TanStack Query 제거 |
| PR #1 · #2 (Dependabot) | GitHub Actions `actions/checkout` · `actions/setup-node` v4 → v7 |
| PR #18 | CLAUDE.md 배포 기록 |

PR #17(중고거래 삭제) · Dependabot #1 · #2까지 2026-12-09 운영에 배포됨.
프론트 전환 계획(사용자와 합의, 2026-12-04): ① Vite로 파일 나누기(완료) → ② React 19 + React Router 도입, notes 화면은 감싸서 `/`(완료, PR #11) → ④ notes의 창 · 목록을 차례로 React로(시작함). (③ `/market` 중고거래 페이지는 2026-12-09 사용자 요청으로 **전부 삭제** — 당근 · 번개장터 약관이 크롤러 수집을 금지하고 중고나라도 정보 복제를 금지해서 자동 수집이 어려웠다. 다시 만들자고 하면 이 점부터 말할 것.) 편집기는 직접 만든 지금 코드를 유지(Tiptap · Lexical 쓰지 않음), CSS도 지금 그대로(Tailwind는 쓴다면 초기화 끄고 새 화면에만).

## 11. 남은 일 · 보류 목록 (사용자가 시키면, 2026-12-09 정리)

**B. 진행 중인 계획**
- ④ React로 옮기기 다음 후보: note 목록(알림 붙은 저장소 도입). 창 · 휴지통 · 화면 크기 버튼 · ⋯ 메뉴 · 계정 메뉴 · 로그인 화면은 끝남.

**C. 사용자가 고르기만 하면 되는 것**
- CSP의 `script-src 'unsafe-inline'` 빼기 (빌드 후 인라인 스크립트 없음, `_headers`와 `src/index.ts` 두 곳).
- `npm install` 때 esbuild · workerd 설치 스크립트 차단 경고 — 허용할지.
- 오프라인으로 시작한 뒤 연결되면 서버의 최신 데이터를 다시 불러오지 않음(로컬 변경을 보내기만 함) — 확인 · 고칠지.

**D. 사용자가 직접 해야 하는 것** (값 입력 · 대시보드 · 결제)
- **RESEND_API_KEY**: 넣으면 비밀번호 찾기가 켜진다 (`npx wrangler secret put RESEND_API_KEY`, 값은 사용자가 입력). 다른 사람에게 보내려면 Resend 도메인 인증 + `MAIL_FROM` 변경.
- **워커 주소 변경**: ① 계정 서브도메인 변경(대시보드) ② `wrangler.jsonc`의 `name` 변경 → 새 워커라 `BETTER_AUTH_SECRET` 등을 다시 넣고 예전 워커 삭제 ③ 내 도메인 연결(+ `BETTER_AUTH_URL` 고정). 주소가 바뀌면 다시 로그인, 예전 공유 링크 깨짐, 오프라인 저장본 새로 받음.
- **GitHub 자동 배포**: `CLOUDFLARE_API_TOKEN` Secret을 넣으면 main push 때 자동 배포.
- **Claude 세션 기록 옮기기**: `C:\Users\SAMSUNG\.claude\projects\C--Users-SAMSUNG-Desktop-notes\`(약 28MB). 사용자가 "우선 놔두라"고 함. 이메일 · 로컬 테스트 계정 정보가 있으니 공개 장소에 올리지 말 것.

**E. 아이디어** (사용자가 "있으면 좋을 기능은 만들지 말라"고 함 → 먼저 묻고 시킨 것만)
- 나머지 마크다운식 빠른 입력(`**굵게**`, `> 인용`, `---`, 마크다운 붙여넣기) — 사용자가 "우선 제목만"이라고 함.
- 고르기 목록에 기본값 표시 ("1.3 (기본)" 등) — 도구 막대가 1440px에서도 두 줄이 될 수 있어 보류.
- 글꼴 고르기, 목차 자동 생성, 문서 템플릿, 찾기·바꾸기, 정렬 단축키, 회원 탈퇴(KV 파일도 삭제), 이메일 인증.

## 12. 알아 둘 함정

- 캐러셀 편집의 `data-pgbreak`: 브라우저가 Enter로 새 문단 · 목록 항목을 만들 때 **속성을 복사**한다 → 새 줄이 다음 장으로 튀었다 돌아오는 문제가 있었다. 그래서 `schedulePreview()`는 블록 수(`blockCount()`: 맨 위 블록 + li + tr)가 바뀌면 기다리지 않고 바로 `updatePreview()`로 다시 표시한다.
- KV는 eventually consistent: 올린 직후 먼 지역 기기에서 잠깐 404일 수 있다.
- 이미지 응답 ETag = id → `If-None-Match` 맞으면 KV를 읽지 않고 304 (하루 읽기 한도 절약). 이미지 · 프로필은 바뀌면 새 id.
- admin 계정의 기존 프로필 이미지는 예전 방식(data URL을 user.image에 직접 저장) — 다음에 바꿀 때 KV로 옮겨진다. 화면은 두 방식 모두 표시.
- `_headers`의 no-cache 설정과 서비스 워커의 `cache: 'no-cache'` 덕분에 배포 후 새 화면이 바로 나온다. 이미 열린 탭은 새로 고침 한 번 필요할 수 있다.
- CSP: `connect-src 'self'`, `img-src 'self' data: https:`. 외부 스크립트 없음. (빌드 후 인라인 스크립트가 없어져서 `script-src`의 `'unsafe-inline'`은 뺄 수 있다 — 아직 그대로, `_headers`와 `src/index.ts`의 `PAGE_SECURITY_HEADERS` 두 곳)
- Cloudflare 정적 파일 응답에 `Vary: Origin`이 붙는다. `<script type="module" crossorigin>`은 Origin을 보내므로 서비스 워커의 `cache.match`에 **`ignoreVary: true`** 가 없으면 캐시에 있어도 못 찾아 오프라인에서 화면이 안 뜬다(이번에 build 미리보기에서 발견해 고침).
- 빌드하면 `web/.wrangler/deploy/config.json`이 생기지만 `wrangler deploy`는 프로젝트 루트에서 `wrangler.jsonc`를 읽는다(서버는 wrangler가 예전처럼 묶고, 화면은 `dist/client`). `.wrangler/`는 Git 제외.
- `npm install` 때 npm 11이 esbuild · workerd의 설치 스크립트를 막았다는 경고를 낸다(`npm install-scripts ls`). 지금은 없어도 잘 돈다. 허용 여부는 사용자 결정.
- Workers 무료 플랜: 요청 본문 100MB, 메모리 128MB → 파일 보관함 25MB는 메모리에 받아서 KV에 넣는다.
- 바인딩을 바꾸면 `npm run cf-typegen`으로 `worker-configuration.d.ts`를 다시 만든다 (선택 비밀값 타입은 `src/env.d.ts`).

## 13. 계정 · PC가 바뀌었을 때 (새 세션 첫 확인)

### 13-1. 무엇이 어디에 묶여 있나
| 계정 | 묶여 있는 것 | 바뀌면 |
|---|---|---|
| **Claude** (2026-12-09 바뀜) | 대화 기록 · 메모리(`C:\Users\SAMSUNG\.claude\projects\C--Users-SAMSUNG-Desktop-notes\`) | 이 파일(저장소에 있음)만 믿는다. 예전 대화는 이어지지 않는다. 할 일은 11장, 규칙은 2장 |
| **GitHub** `foriinrangelen` | 비공개 저장소 `foriinrangelen/notes`, PR · CI. 이 PC의 `gh`가 keyring으로 로그인돼 있었다 | 다른 GitHub 계정이면 저장소 주인이 협업자로 초대해야 push · PR 가능. `gh auth login`은 사용자가 직접 |
| **Cloudflare** (서브도메인 `kyyyy8629`) | 워커 `notes`, D1 `notes-db`, KV `notes-blobs`, 비밀값 `BETTER_AUTH_SECRET`. 이 PC의 wrangler가 OAuth로 로그인돼 있었다 | 다른 Cloudflare 계정이면 배포 불가 + 운영 데이터가 옛 계정에 남는다 → 옮기기는 큰 작업(D1 export/import, KV 복사, 비밀값 다시 넣기, 주소 바뀜 — 11장 D "워커 주소 변경"). 사용자와 먼저 상의 |

계정 정보(이메일, 비밀번호, 토큰)는 이 파일 · 채팅 · 커밋에 적지 않는다. 로그인은 사용자가 직접 한다.

### 13-2. 첫 세션에서 할 일 (읽기만, 바꾸지 않음)
```powershell
git status; git branch -a; git log --oneline -5   # main 깨끗한지, 남은 브랜치 (2026-12-09 기준: main 하나, 열린 PR 없음)
gh auth status                                   # GitHub 로그인 · 계정 이름
npx wrangler whoami                              # Cloudflare 로그인 (계정 이름만 보고, 이메일은 채팅에 옮기지 않기)
Test-Path .dev.vars; Test-Path .wrangler/state    # 로컬 비밀값 · 로컬 DB가 있는지
curl.exe -s https://notes.kyyyy8629.workers.dev/api/config   # 운영 살아 있나 → {"passwordReset":false,"images":true,"files":true}
```
- 로그인이 안 돼 있으면 사용자에게 `gh auth login` / `npx wrangler login`을 **직접** 하라고 안내한다(대신 하지 않음).
- 그다음 preview_start `{name: "knowledge-notes"}`로 미리보기를 켜서 화면이 뜨는지 본다(6-1, 포트 함정 포함).

### 13-3. 같은 PC면 그대로 있는 것 / 새 PC면 다시 만들 것
- **같은 PC(이 Windows 사용자)**: 폴더 `C:\Users\SAMSUNG\Desktop\notes`, `node_modules`, `.dev.vars`, 로컬 D1 · KV(`.wrangler/state`, admin · 임시 계정과 그 notes), `.test-account`, gh · wrangler 로그인 모두 그대로다.
- **새 PC**: `gh repo clone foriinrangelen/notes` → `npm install` → `Copy-Item .dev.vars.example .dev.vars`(로컬용 `BETTER_AUTH_SECRET`은 새 무작위 값이면 됨, 운영 값과 달라도 됨) → `npm run db:migrate:local` → `npm run seed:local`(tester 계정 + 예시 notes). 로컬 admin 계정 · 로컬 notes는 옮겨지지 않는다(운영 데이터와 무관). 배포하려면 `npx wrangler login`(사용자).

### 13-4. 2026-12-09 계정 바꿀 때의 상태
- main = 운영 배포본(PR #17 · Dependabot #1 · #2까지 배포, PR #18 · 이 문서 갱신은 문서만이라 배포 불필요). 열린 브랜치 · PR 없음, 진행 중인 코드 작업 없음.
- 마지막 대화 내용: Ctrl+A 줄 선택 추가 · 배포, 중고거래 페이지 삭제(약관 때문 — 9장 · 10장), 구조 설명(1장 "구조 한눈에").
- 다음 할 일 후보는 11장(B: note 목록 React로, C: 사용자 결정만 남은 것들). 사용자가 시키기 전에는 시작하지 않는다.
