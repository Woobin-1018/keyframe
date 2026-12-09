// X(video.twimg.com) 영상 중계.
// X 영상 서버는 다른 사이트 주소(Referer)가 붙은 요청을 막고, prompt-motion 영상 서버는 반대로 주소가 없으면
// 안내 영상을 대신 보낸다. 브라우저의 <video>는 요청마다 이 설정을 바꿀 수 없어서, X 영상만 이 서버를 거쳐 받는다.
// 파일을 저장하지 않고 받은 그대로 흘려보낸다. 영상 넘기기(Range 요청)도 그대로 전달한다.
// 남의 영상을 아무거나 중계하는 통로가 되지 않게, 우리 목록(data/motions.json)에 있는 영상 주소만 받는다.
// 브라우저와 Vercel 중간 저장소(CDN)가 하루~일주일 동안 다시 쓰게 해서 같은 영상을 여러 번 받지 않는다.
import { Readable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ALLOWED = new Set(['video.twimg.com']);
const KNOWN = new Set(JSON.parse(readFileSync(join(process.cwd(), 'data', 'motions.json'), 'utf8')).map((m) => m.video).filter(Boolean));
const PASS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag'];

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  let target;
  try {
    target = new URL(new URL(req.url, 'http://localhost').searchParams.get('u') || '');
  } catch {
    return res.status(400).end();
  }
  if (target.protocol !== 'https:' || !ALLOWED.has(target.hostname) || !KNOWN.has(target.href)) return res.status(400).end();

  const ctrl = new AbortController();
  res.on('close', () => ctrl.abort()); // 보던 사람이 마우스를 떼면 받던 것도 멈춘다
  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: req.headers.range ? { Range: req.headers.range } : {},
      signal: ctrl.signal,
    });
    res.statusCode = upstream.status;
    for (const h of PASS) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    res.setHeader('Cache-Control', upstream.ok ? 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400' : 'no-store');
    if (!upstream.body || req.method === 'HEAD') return res.end();
    Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
  } catch (err) {
    if (err.name !== 'AbortError') console.error('[video]', err.message);
    if (!res.headersSent) res.status(502).end();
    else res.destroy();
  }
}
