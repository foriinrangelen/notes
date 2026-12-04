// Vite 설정: 화면(web/, React + 기존 notes 코드)을 빌드하고, 개발 중에는 서버(src/index.ts, Worker)도 같은 주소에서 함께 띄운다.
//  - npm run dev   → http://localhost:8787 (화면 + /api, 고치면 바로 반영)
//  - npm run build → dist/ (화면 파일 + Worker). 배포는 npm run deploy
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('./web'),
  publicDir: here('./web/public'), // sw.js, _headers: 이름 그대로 복사
  build: { outDir: here('./dist'), emptyOutDir: true },
  server: { port: 8787, strictPort: true },
  preview: { port: 8787, strictPort: true },
  plugins: [
    react(), // .tsx(JSX) 변환 + 개발 중 고치면 React 화면만 바로 바꿔 끼우기
    cloudflare({
      configPath: here('./wrangler.jsonc'),
      // 로컬 D1 · KV는 예전처럼 프로젝트의 .wrangler/state에 둔다 (npm run db:migrate:local과 같은 곳)
      persistState: { path: here('./.wrangler/state') },
    }),
  ],
});
