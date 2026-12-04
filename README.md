# notes

A4 용지 단위로 정리하고, 화면에 보이는 그대로 출력하는 메모 앱입니다.

- 서식 편집(워드처럼): `#` + 스페이스로 제목, Shift+Tab 내어쓰기(한글과 같음), 표 머리글 행 · 열, 자동 쪽 나눔, 쪽 보기(캐러셀 기본 · ← → 넘김 / 아래로, 편집은 보기 방식을 따라 캐러셀 / 한 장으로), 출력·PDF 저장
- 머리글·바닥글·쪽 번호, 여백·줄 간격, 표 열 너비 조절, 이미지 크기 조절
- 메모 고정·드래그 정렬·그룹(폴더), 휴지통(30일 보관)
- 버전 기록(예전 내용 미리 보기·되돌리기), 읽기 전용 공유 링크
- 본문 이미지·프로필 이미지는 KV에 따로 저장, 오프라인에서도 열고 편집 (연결되면 자동 저장)
- 파일 보관함: 아무 파일이나 올려 두고 다른 기기에서 내려받기 (KV, 파일 하나 25MB · 모두 700MB)
- 아이디 로그인, 비밀번호 찾기(메일), 프로필 이미지(끌어다 놓기·자르기), 메모는 계정에 저장되어 어느 기기에서든 같은 내용

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 런타임·배포 | Cloudflare Workers (정적 파일 + API를 Worker 하나로) |
| 서버 | TypeScript, [Hono](https://hono.dev) |
| 인증 | [Better Auth](https://better-auth.com) (username 플러그인, PBKDF2 해시) |
| DB | Cloudflare D1 + [Drizzle ORM](https://orm.drizzle.team) |
| 파일 | Cloudflare Workers KV (본문 이미지, 프로필 이미지, 파일 보관함 — 무료 플랜, 결제 수단 불필요) |
| 메일 | [Resend](https://resend.com) (비밀번호 재설정) |
| 예약 작업 | Cron Trigger (매일 정리) |
| 화면 | Vite + React 19 + React Router (바깥 틀 · 새 페이지). notes 화면(편집기 · 목록 · 창)은 기존 순수 JavaScript 모듈을 React가 감싸서 그대로 쓴다 (`web/`) |

## 폴더 구조

```
notes/
├─ web/                      화면 (Vite가 빌드해서 dist/client로)
│  ├─ index.html             화면 뼈대 (HTML): #root(React) + notes 화면(.app)
│  ├─ src/main.tsx           시작점: notes 코드(app/index.js) 실행 → React 그리기
│  ├─ src/App.tsx            navbar + 주소별 페이지 (/ = notes, /market = 중고거래)
│  ├─ src/components/        React 공용 부품 (TopNav)
│  ├─ src/pages/             React 페이지 (NotesPage = notes 화면 감싸기, MarketPage)
│  ├─ src/app/               notes 앱 (편집기 · 쪽 나눔 · 목록 · 창 …, 기능별 파일. 파일마다 맨 위에 설명)
│  ├─ src/app/bridge.js      React ↔ notes 코드 연결 (보이기 · 숨기기 · 지금 페이지 알리기)
│  ├─ src/styles/            CSS (base · layout · sheet · nav · responsive · print)
│  └─ public/                sw.js(서비스 워커), _headers(보안 헤더) — 이름 그대로 복사됨
├─ vite.config.js            빌드 · 개발 서버 설정 (React 플러그인 + Cloudflare 플러그인)
├─ src/                      서버 (Cloudflare Worker)
│  ├─ index.ts               진입점: 라우팅, CSRF 방지, 로그인 확인
│  ├─ auth/index.ts          Better Auth 설정
│  ├─ auth/password.ts       비밀번호 해시 (PBKDF2)
│  ├─ routes/notes.ts        메모 API (/api/data, /api/sync, 버전 기록, 공유 링크)
│  ├─ routes/images.ts       본문 이미지 (KV)
│  ├─ routes/files.ts        파일 보관함 (KV)
│  ├─ routes/public.ts       로그인 없이 쓰는 API
│  ├─ jobs/cleanup.ts        매일 정리 작업
│  ├─ mail.ts                메일 보내기 (Resend)
│  ├─ db/schema.ts           DB 테이블 정의 (Drizzle)
│  └─ types.ts               공통 타입
├─ migrations/               DB 마이그레이션 SQL (drizzle-kit이 생성)
├─ .github/                  CI·자동 배포·Dependabot·PR 템플릿
├─ wrangler.jsonc            Cloudflare 설정
├─ drizzle.config.ts         마이그레이션 생성 설정
├─ DEPLOY.md                 배포·운영 가이드
└─ package.json
```

## 시작하기 (로컬 개발)

Node.js 22 이상이 필요합니다.

```bash
npm install
cp .dev.vars.example .dev.vars   # Windows PowerShell: Copy-Item .dev.vars.example .dev.vars
#   .dev.vars 안의 BETTER_AUTH_SECRET을 아무 긴 무작위 문자열로 바꾼다
npm run db:migrate:local         # 로컬 DB에 테이블 만들기
npm run dev                      # http://localhost:8787
```

## 명령어

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 로컬 서버 실행 (화면 + API, 고치면 바로 반영, 로컬 D1 사용) |
| `npm run build` | 화면을 `dist/`로 빌드 |
| `npm run preview` | 빌드한 결과(배포될 것과 같은 파일)를 로컬에서 실행 |
| `npm run check` | 타입 검사 + 빌드 + 업로드 없는 배포 점검 |
| `npm run db:generate -- --name 이름` | `src/db/schema.ts` 변경을 마이그레이션 SQL로 생성 |
| `npm run db:migrate:local` | 로컬 DB에 마이그레이션 적용 |
| `npm run deploy` | 타입 검사 → 빌드 → 운영 DB 마이그레이션 → 배포 |
| `npm run cf-typegen` | `wrangler.jsonc`를 바꾼 뒤 env 타입 다시 만들기 |

## API

| 주소 | 설명 |
|---|---|
| `POST /api/auth/sign-up/email` | 가입 `{ email, password, name, username, rememberMe }` |
| `POST /api/auth/sign-in/username` | 로그인 `{ username, password, rememberMe }` |
| `POST /api/auth/sign-out` | 로그아웃 |
| `GET /api/auth/get-session` | 현재 로그인 정보 (없으면 `null`) |
| `GET /api/data` | 내 메모·그룹 전체 (로그인 필요) |
| `POST /api/sync` | 바뀐 메모 저장 (로그인 + `X-Requested-With: knotes` 헤더 필요) |
| `GET /api/notes/:id/versions` · `/versions/:vid` | 버전 기록 목록 · 내용 |
| `GET` · `POST` · `DELETE /api/notes/:id/share` | 공유 링크 상태 · 만들기 · 끊기 |
| `POST /api/images` | 이미지 올리기 (본문에 이미지 파일, 5MB 이하) → `{ url: "/img/<id>" }` |
| `GET /img/:id` · `/av/:id` | 본문 이미지 · 프로필 이미지 (로그인 불필요, 추측할 수 없는 주소) |
| `GET /api/files` | 파일 보관함 목록 · 사용량 (로그인 필요) |
| `POST /api/files` | 파일 올리기 (본문에 파일 내용, 이름은 `X-File-Name` 헤더에 URL 인코딩, 25MB 이하) |
| `GET` · `DELETE /api/files/:id` | 내려받기 · 삭제 |
| `GET /api/config` | 켜진 기능 `{ passwordReset, images, files }` |
| `POST /api/password-reset` | 비밀번호 재설정 메일 요청 `{ login: 아이디 또는 이메일 }` |
| `POST /api/auth/reset-password` | 새 비밀번호 `{ newPassword, token }` |
| `GET /api/public/share/:token` | 공유 링크로 연 메모 (읽기 전용). 화면 주소는 `/s/:token` |

## 작업 흐름 (GitHub)

1. `main`에서 브랜치를 만들어 작업한다 (`git switch -c feature/무엇`)
2. push 후 Pull Request를 연다 → **CI**가 타입 검사·배포 점검·마이그레이션 누락을 확인
3. `main`에 병합하면 **Deploy**가 운영 DB 마이그레이션 후 Cloudflare에 배포
4. 버전을 낼 때는 태그를 붙인다 (`git tag v1.1.0 && git push origin v1.1.0`)

배포 준비(Cloudflare 계정, D1, 비밀값, GitHub Secrets)는 [DEPLOY.md](DEPLOY.md)를 참고하세요.

## 보안 메모

- 비밀번호: PBKDF2-SHA256 + 사용자별 salt (반복 횟수는 `wrangler.jsonc`의 `PASSWORD_ITERATIONS`)
- 세션 쿠키: `HttpOnly`, `SameSite=Lax`, https에서 `Secure`
- 로그인·가입 시도 제한 (DB 기록), 다른 출처의 POST 차단
- 비밀값(`BETTER_AUTH_SECRET`, `RESEND_API_KEY`)은 저장소에 넣지 않습니다 — 로컬은 `.dev.vars`, 운영은 `wrangler secret`
- 공유 링크·이미지 주소는 추측할 수 없는 무작위 문자열. 공유 화면은 `Referrer-Policy: no-referrer`, `noindex`
- 올린 이미지는 파일 앞부분으로 형식을 확인하고 `nosniff`로 내보냅니다. 사용자당 500MB·5000개 제한
- 로그아웃하면 이 기기에 저장해 둔 메모(IndexedDB)와 이미지 캐시를 지웁니다
