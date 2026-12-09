// 제출용 한 파일(HTML) 만들기: 화면·스타일·스크립트·데이터를 한 파일에 넣는다.
// 사용: node scripts/build-single.mjs [저장할 경로]
// 이 파일은 서버 없이 열리므로 웹 주소판처럼 둘러보기·자세히 보기·보관함만 동작하고,
// 프롬프트·영상 만들기는 실행 방법 안내를 띄운다. 비교 예시 파일은 웹 주소에서 받는다.
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');
const out = process.argv[2] || new URL('../../Keyframe 모션 그래픽 생성기_조우빈.html', import.meta.url);

const [html, css, app, shared, icon] = await Promise.all(['index.html', 'styles.css', 'app.js', 'shared.js', 'favicon.svg'].map(read));
const DATA = ['cards', 'motions', 'ko', 'comparisons'];
const data = await Promise.all(DATA.map((n) => read(`data/${n}.json`)));

// app.js가 불러 쓰는 shared.js를 앞에 붙여 모듈 하나로 만든다
const js = `${shared.replace(/^export /gm, '')}\n${app.replace(/^import \{[^}]*\} from '\.\/shared\.js';\n/m, '')}`;
if (/^import /m.test(js)) throw new Error('합치지 못한 import가 남았어요');
const noClose = (s) => s.replace(/<\/(script|style)/gi, '<\\/$1');

// data/*.json 요청은 파일 안에 넣어 둔 내용으로 돌려준다
const shim = `(() => { const f = window.fetch.bind(window); window.fetch = (u, o) => { const m = typeof u === 'string' && u.match(/^data\\/([\\w-]+)\\.json$/); const el = m && document.getElementById('kf-data-' + m[1]); return el ? Promise.resolve(new Response(el.textContent, { headers: { 'Content-Type': 'application/json' } })) : f(u, o); }; })();`;

const swap = (s, a, b) => { if (!s.includes(a)) throw new Error(`못 찾음: ${a}`); return s.replace(a, () => b); };
let page = html;
page = swap(page, '<link rel="icon" href="favicon.svg" type="image/svg+xml">', `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon.trim())}" type="image/svg+xml">`);
page = swap(page, '<link rel="stylesheet" href="styles.css">', `<style>\n${noClose(css)}\n</style>`);
page = swap(page, '<script src="app.js" type="module"></script>', [
  ...DATA.map((n, i) => `<script type="application/json" id="kf-data-${n}">${data[i].trim().replace(/<\//g, '<\\/')}</script>`),
  `<script>${shim}</script>`,
  `<script type="module">\n${noClose(js)}\n</script>`,
].join('\n  '));
page = swap(page, '<head>', '<head>\n  <!-- Keyframe 제출용 한 파일 · 웹 주소 https://woobin-1018.github.io/keyframe/ · 코드 https://github.com/Woobin-1018/keyframe -->');

await writeFile(out, page);
console.log(`저장: ${out instanceof URL ? decodeURIComponent(out.pathname) : out} (${Math.round(Buffer.byteLength(page) / 1024)}KB)`);
