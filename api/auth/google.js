// Google 로그인: 브라우저가 받은 ID 토큰을 검증하고 로그인 쿠키를 준다.
import { verifyGoogle, setSession } from '../../lib/auth.js';
import { peekCredits, CREDITS } from '../../lib/limit.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST만 받아요.' });
  }
  const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
  if (!credential) return res.status(400).json({ error: 'Google 로그인 정보가 없어요.' });
  try {
    const user = await verifyGoogle(credential);
    setSession(res, user);
    return res.status(200).json({ user, credits: await peekCredits(user), cost: CREDITS.cost });
  } catch (err) {
    console.error('[auth]', err.message);
    return res.status(err.status || 401).json({ error: err.status ? err.message : 'Google 로그인을 확인하지 못했어요. 다시 시도해 주세요.' });
  }
}
