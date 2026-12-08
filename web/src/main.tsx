/* ============================================================================
 *  화면 코드 시작점 (index.html이 이 파일 하나를 불러온다)
 * ============================================================================
 *  1) 기존 notes 코드(src/app/)를 먼저 실행한다.
 *     index.html에 이미 있는 화면 요소에 이벤트를 걸고, 로그인 확인 · notes 불러오기를 시작한다.
 *     import는 적힌 순서대로 실행되므로 반드시 React보다 위에 둔다.
 *  2) React로 바깥 틀(navbar, 페이지 이동, 새 페이지들)을 그린다 → src/App.tsx
 * ========================================================================== */
import './app/index.js';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const root = document.getElementById('root');
if (!root) throw new Error('index.html에 <div id="root">가 없습니다.');

// StrictMode: 개발 중에만 컴포넌트를 두 번씩 그려서 실수를 찾아 준다 (배포 빌드에서는 영향 없음)
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
