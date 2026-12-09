// 로그아웃: 로그인 쿠키를 지운다.
import { clearSession } from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST만 받아요.' });
  }
  clearSession(res);
  return res.status(200).json({ ok: true });
}
