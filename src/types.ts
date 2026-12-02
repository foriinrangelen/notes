/**
 * Hono 앱 전체에서 함께 쓰는 타입
 *
 *  - Bindings : Cloudflare가 넣어 주는 값 (c.env.DB, c.env.ASSETS, 환경 변수, 비밀값)
 *               Env 타입은 `npm run cf-typegen`이 wrangler.jsonc를 읽어 worker-configuration.d.ts에 만든다.
 *  - Variables: 요청 하나를 처리하는 동안 미들웨어끼리 주고받는 값 (c.set / c.get)
 *      auth    : 요청마다 만든 Better Auth 인스턴스 (src/index.ts)
 *      user    : 로그인한 사용자 (requireUser 미들웨어가 넣음)
 *      session : 그 사용자의 세션 정보
 */
import type { Auth } from './auth';

/** Better Auth의 getSession() 결과 (로그인했을 때의 모양) */
type Session = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;

export type AppEnv = {
  Bindings: Env;
  Variables: {
    auth: Auth;
    user: Session['user'];
    session: Session['session'];
  };
};
