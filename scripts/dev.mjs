// 내 컴퓨터에서 시험하는 개발 서버. Vercel처럼 정적 파일을 내주고 /api/search, /api/generate, /api/auth/*를 실행한다.
// API 키·Google 클라이언트 ID 같은 설정은 .env.local 파일에서 읽는다 (이 파일은 저장소에 올라가지 않음).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
process.chdir(ROOT);

if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const API = {
  '/api/search': (await import('../api/search.js')).default,
  '/api/generate': (await import('../api/generate.js')).default,
  '/api/video': (await import('../api/video.js')).default,
  '/api/render': (await import('../api/render.js')).default,
  '/api/key-check': (await import('../api/key-check.js')).default,
  '/api/auth/google': (await import('../api/auth/google.js')).default,
  '/api/auth/me': (await import('../api/auth/me.js')).default,
  '/api/auth/logout': (await import('../api/auth/logout.js')).default,
};
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
};
const PORT = Number(process.env.PORT) || 5173;

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const api = API[url.pathname];
  if (api) {
    let body = '';
    for await (const chunk of req) body += chunk;
    try { req.body = body ? JSON.parse(body) : {}; } catch { req.body = {}; }
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); return res; };
    return api(req, res);
  }
  const path = normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)).replace(/^([/\\])+/, '');
  if (path.startsWith('..') || /^(node_modules|scripts|api|lib)[/\\]|^\.env/.test(path)) { res.statusCode = 404; return res.end(); }
  try {
    const data = await readFile(join(ROOT, path));
    res.setHeader('Content-Type', TYPES[extname(path)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache'); // 파일을 고치면 새로 고침만으로 바로 반영되게
    // Google 로그인 팝업이 결과를 이 창으로 돌려보낼 수 있게 (없으면 콘솔에 COOP 경고가 뜬다)
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    // 영상은 필요한 부분만 나눠 받을 수 있게 (Range). 없으면 파일 전체를 받은 뒤에야 매끄럽게 재생된다.
    res.setHeader('Accept-Ranges', 'bytes');
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      const size = data.length;
      let start = range[1] ? +range[1] : size - +range[2];
      let end = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
      if (start < 0) start = 0;
      if (start >= size || start > end) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${size}`); return res.end(); }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      return res.end(data.subarray(start, end + 1));
    }
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end('Not found');
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
