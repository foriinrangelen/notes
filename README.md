# notes

A4 용지 단위로 정리하고, 화면에 보이는 그대로 출력하는 메모 앱입니다.

- 서식 편집(워드처럼) / 마크다운 편집 전환, 자동 쪽 나눔, 출력·PDF 저장
- 메모 고정·드래그 정렬·그룹(폴더)
- 아이디 로그인, 메모는 계정에 저장되어 어느 기기에서든 같은 내용

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 런타임·배포 | Cloudflare Workers (정적 파일 + API를 Worker 하나로) |
| 서버 | TypeScript, [Hono](https://hono.dev) |
| 인증 | [Better Auth](https://better-auth.com) (username 플러그인, PBKDF2 해시) |
| DB | Cloudflare D1 + [Drizzle ORM](https://orm.drizzle.team) |
| 화면 | `knowledge-notes/index.html` 단일 파일 (추후 React로 전환 예정) |

## 폴더 구조

```
notes/
├─ knowledge-notes/          화면 (정적 파일)
│  ├─ index.html             앱 전체 (HTML·CSS·JS)
│  └─ _headers               보안 헤더
├─ src/                      서버 (Cloudflare Worker)
│  ├─ index.ts               진입점: 라우팅, CSRF 방지, 로그인 확인
│  ├─ auth/index.ts          Better Auth 설정
│  ├─ auth/password.ts       비밀번호 해시 (PBKDF2)
│  ├─ routes/notes.ts        메모 API (/api/data, /api/sync)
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
| `npm run dev` | 로컬 서버 실행 (로컬 D1 사용) |
| `npm run check` | 타입 검사 + 업로드 없는 배포 점검 |
| `npm run db:generate -- --name 이름` | `src/db/schema.ts` 변경을 마이그레이션 SQL로 생성 |
| `npm run db:migrate:local` | 로컬 DB에 마이그레이션 적용 |
| `npm run deploy` | 타입 검사 → 운영 DB 마이그레이션 → 배포 |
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
- 비밀값(`BETTER_AUTH_SECRET`)은 저장소에 넣지 않습니다 — 로컬은 `.dev.vars`, 운영은 `wrangler secret`
