/**
 * wrangler types가 만들지 않는 선택 비밀값의 타입.
 * (.dev.vars에 없으면 worker-configuration.d.ts에 들어가지 않기 때문에 여기서 알려 준다)
 */
interface Env {
  /** 비밀번호 재설정 메일 발송용 Resend API 키. 없으면 메일 발송 기능이 꺼진다 (로컬에서는 로그에 링크를 찍음) */
  RESEND_API_KEY?: string;
}
