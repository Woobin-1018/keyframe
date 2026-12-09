// '내 API 키로 영상 만들기'에서 쓰는 공통 규칙.
// 키는 요청을 보낼 때만 쓰고 서버 어디에도 저장하거나 기록(console.log)하지 않는다.
import Anthropic from '@anthropic-ai/sdk';

// 고를 수 있는 모델과 노력 정도. 화면(app.js)의 선택지와 같아야 한다.
export const USER_MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'];
export const USER_EFFORTS = ['auto', 'low', 'medium', 'high'];

// 받은 값이 키처럼 생겼는지만 본다 (진짜인지는 Anthropic에 물어봐야 안다)
export function readUserKey(body) {
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  if (!key) return { key: '' };
  if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key)) return { error: 'API 키 모양이 아니에요. sk-ant-로 시작하는 키를 그대로 붙여 넣어 주세요.' };
  return { key };
}

export const userClient = (key) => new Anthropic({ apiKey: key, maxRetries: 1 });

// 내 키로 부를 때 생긴 오류를 알아듣기 쉬운 말로 (키 값은 절대 넣지 않는다)
export function userKeyError(error) {
  if (error instanceof Anthropic.AuthenticationError) return '입력한 API 키가 올바르지 않거나 사용이 중지된 키예요.';
  if (error instanceof Anthropic.PermissionDeniedError) return '이 API 키로는 고른 모델을 쓸 수 없어요.';
  if (error instanceof Anthropic.NotFoundError) return '이 API 키로는 고른 모델을 찾을 수 없어요. 다른 모델을 골라 보세요.';
  if (error instanceof Anthropic.RateLimitError) return '내 API 키의 사용 한도에 걸렸어요. 잠시 후 다시 시도해 주세요.';
  if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) return '내 Anthropic 계정의 크레딧 잔액이 모자라요. 콘솔에서 충전한 뒤 다시 시도해 주세요.';
  if (error instanceof Anthropic.APIError) return `AI 오류 (${error.status})`;
  return null;
}
