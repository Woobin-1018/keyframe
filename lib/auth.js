// Google 로그인과 로그인 상태(쿠키) 관리.
//
// 흐름
// 1) 브라우저가 Google 로그인 버튼으로 받은 ID 토큰을 /api/auth/google로 보낸다.
// 2) 서버가 Google 공식 라이브러리로 토큰을 검증한다 (우리 GOOGLE_CLIENT_ID용으로 Google이 서명했는지, 만료되지 않았는지).
// 3) 검증되면 서버가 서명한 쿠키(mw_session)를 준다. 이후 요청은 이 쿠키로 누구인지 안다.
//
// 쿠키는 HttpOnly(자바스크립트로 못 읽음)이고, 내용을 바꾸면 서명이 안 맞아 무시된다.
// 서명 키는 .env.local의 SESSION_SECRET. 없으면 서버를 켤 때마다 새로 만들어져, 서버를 다시 켜면 다시 로그인해야 한다.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';

const COOKIE = 'mw_session';
const MAX_AGE = 7 * 24 * 3600; // 7일
const SECRET = process.env.SESSION_SECRET || randomBytes(32).toString('hex');

export const googleClientId = () => process.env.GOOGLE_CLIENT_ID || '';
let client = null;

/** Google ID 토큰을 검증하고 사용자 정보를 돌려준다. 실패하면 예외. */
export async function verifyGoogle(credential) {
  const clientId = googleClientId();
  if (!clientId) throw Object.assign(new Error('Google 로그인이 설정되지 않았어요.'), { status: 503 });
  client ||= new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
  const p = ticket.getPayload();
  if (!p?.sub) throw new Error('토큰에 사용자 정보가 없어요.');
  if (p.email && p.email_verified === false) throw new Error('이메일 인증이 안 된 Google 계정이에요.');
  return { sub: p.sub, name: p.name || p.email || 'Google 사용자', email: p.email || '', picture: p.picture || '' };
}

const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (data) => createHmac('sha256', SECRET).update(data).digest('base64url');

function cookieHeader(value, maxAge) {
  // Secure는 https에서만 붙인다 (내 컴퓨터의 http://localhost에서도 로그인되게)
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function setSession(res, user) {
  const data = b64(JSON.stringify({ ...user, exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  res.setHeader('Set-Cookie', cookieHeader(`${data}.${sign(data)}`, MAX_AGE));
}

export function clearSession(res) {
  res.setHeader('Set-Cookie', cookieHeader('', 0));
}

/** 요청의 쿠키에서 로그인한 사용자를 꺼낸다. 없거나 위조·만료면 null. */
export function getUser(req) {
  const raw = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  if (!raw) return null;
  const [data, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!data || !sig) return null;
  const want = Buffer.from(sign(data)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const user = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!user.sub || user.exp < Date.now() / 1000) return null;
    return { sub: user.sub, name: user.name, email: user.email, picture: user.picture };
  } catch {
    return null;
  }
}
