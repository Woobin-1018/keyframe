// Vercel 서버 함수: 사용자가 넣은 Claude API 키가 진짜 쓸 수 있는 키인지 확인한다.
// 모델 목록 조회만 하므로 토큰 비용이 들지 않는다. 키는 확인에만 쓰고 저장·기록하지 않는다.
import { getUser } from '../lib/auth.js';
import { checkBurst } from '../lib/limit.js';
import { USER_MODELS, readUserKey, userClient, userKeyError } from '../lib/user-key.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST만 받아요.' });
  }
  res.setHeader('Cache-Control', 'no-store');
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: 'Google 계정으로 로그인한 뒤 키를 확인할 수 있어요.', login: true });

  const { key, error } = readUserKey(req.body);
  if (error) return res.status(400).json({ ok: false, error });
  if (!key) return res.status(400).json({ ok: false, error: 'API 키를 넣어 주세요.' });
  if (!(await checkBurst(user))) return res.status(429).json({ ok: false, error: '너무 빨리 여러 번 확인했어요. 1분쯤 뒤에 다시 시도해 주세요.' });

  try {
    const ids = [];
    for await (const m of userClient(key).models.list({ limit: 100 })) ids.push(m.id);
    const models = USER_MODELS.filter((id) => ids.includes(id));
    if (!models.length) return res.status(200).json({ ok: false, error: '키는 맞지만 이 사이트에서 고를 수 있는 모델(Sonnet·Opus·Haiku 5.5)을 쓸 수 없는 키예요.' });
    return res.status(200).json({ ok: true, models });
  } catch (err) {
    const message = userKeyError(err);
    if (!message) console.error('[key-check]', err.name); // 키가 섞일 수 있는 메시지 본문은 남기지 않는다
    return res.status(200).json({ ok: false, error: message || '키를 확인하는 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
  }
}
