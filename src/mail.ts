/**
 * ============================================================================
 *  메일 보내기 (비밀번호 재설정 메일)
 * ============================================================================
 *
 *  Resend(https://resend.com)의 HTTP API로 보낸다. Workers에서 fetch 한 번이면 돼서 라이브러리가 필요 없다.
 *    - API 키: 비밀값 RESEND_API_KEY  (배포: npx wrangler secret put RESEND_API_KEY / 로컬: .dev.vars)
 *    - 보내는 사람: wrangler.jsonc의 MAIL_FROM
 *      Resend 기본 주소(onboarding@resend.dev)는 "Resend 계정 주인 이메일"로만 보낼 수 있다.
 *      다른 사람에게 보내려면 Resend에서 내 도메인을 인증하고 MAIL_FROM을 그 도메인 주소로 바꾼다.
 *
 *  API 키가 없으면
 *    - 로컬(http://localhost)  : 메일 대신 서버 로그(npm run dev 터미널)에 링크를 찍는다 → 개발할 때 바로 테스트 가능
 *    - 운영                    : 보내지 않고 경고만 남긴다 (/api/config가 passwordReset:false를 알려서 화면에 버튼이 안 보임)
 * ============================================================================
 */

export type Mail = { to: string; subject: string; html: string; text: string };

/** 로컬 개발 주소인지 (여기서만 링크를 로그에 찍는다. 운영 로그에 재설정 토큰을 남기지 않기 위해) */
export const isLocalUrl = (url: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(url);

/** 메일 발송이 가능한 상태인지 (API 키가 있거나, 로컬이라 로그로 대신할 수 있거나) */
export const canSendMail = (env: Env, origin: string) => !!env.RESEND_API_KEY || isLocalUrl(origin);

export async function sendMail(env: Env, origin: string, mail: Mail): Promise<void> {
  if (!env.RESEND_API_KEY) {
    if (isLocalUrl(origin)) console.log(`\n[메일 대신 로그] 받는 사람: ${mail.to}\n제목: ${mail.subject}\n${mail.text}\n`);
    else console.warn('RESEND_API_KEY가 없어 메일을 보내지 않았습니다.');
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
  });
  // 실패해도 사용자에게는 같은 안내를 보여 준다(가입 여부를 알 수 없게). 원인은 로그로 확인: npx wrangler tail
  if (!res.ok) console.error('메일 발송 실패', res.status, (await res.text()).slice(0, 300));
}

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** 비밀번호 재설정 메일 내용 */
export function resetPasswordMail(to: string, name: string, url: string): Mail {
  const safeName = escHtml(name || '');
  return {
    to,
    subject: '[Notes] 비밀번호 재설정 안내',
    text: `${name}님, 아래 링크를 열어 새 비밀번호를 정하세요. 링크는 1시간 동안만 쓸 수 있습니다.\n\n${url}\n\n비밀번호 재설정을 요청하지 않았다면 이 메일을 무시하세요. 비밀번호는 바뀌지 않습니다.`,
    html: `<div style="font-family:-apple-system,'Segoe UI','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1d1f23">
  <h1 style="font-size:20px;margin:0 0 16px">비밀번호 재설정</h1>
  <p style="margin:0 0 16px;line-height:1.6">${safeName}님, 아래 버튼을 눌러 새 비밀번호를 정하세요. 링크는 <strong>1시간</strong> 동안만 쓸 수 있습니다.</p>
  <p style="margin:0 0 24px"><a href="${escHtml(url)}" style="display:inline-block;background:#0051c3;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600">새 비밀번호 정하기</a></p>
  <p style="margin:0;font-size:13px;color:#6a7079;line-height:1.6">비밀번호 재설정을 요청하지 않았다면 이 메일을 무시하세요. 비밀번호는 바뀌지 않습니다.</p>
</div>`,
  };
}
