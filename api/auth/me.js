// 지금 로그인한 사람과 남은 크레딧. 로그인 버튼에 쓸 Google 클라이언트 ID도 함께 준다 (공개해도 되는 값).
import { getUser, googleClientId } from '../../lib/auth.js';
import { peekCredits, CREDITS } from '../../lib/limit.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const user = getUser(req);
  return res.status(200).json({
    clientId: googleClientId(),
    user,
    credits: user ? await peekCredits(user) : null,
    cost: CREDITS.cost,
    perDay: CREDITS.perDay,
    // 원작자 삭제 요청을 받을 주소. 설정돼 있을 때만 화면에 '삭제 요청' 링크가 보인다.
    contact: process.env.CONTACT_EMAIL || 'kevinjo1018@hufs.ac.kr',
  });
}
