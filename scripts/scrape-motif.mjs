// motif(createmotion.io)에서 "프롬프트가 공개된" 모션을 모아 data/motions.json 뒤에 덧붙인다.
// - motif는 X·Reddit 게시물을 모아 제작자와 원본 글을 밝혀 두는 공개 아카이브다. 영상·프롬프트의 권리는 각 제작자에게 있다.
// - 이미 있는 항목(같은 id나 같은 X 게시물)은 건너뛴다. 이미 모은 항목도 건너뛰므로 중간에 멈춰도 다시 실행하면 이어서 한다.
// - 서버에 부담을 주지 않도록 한 번에 하나씩, 요청 사이에 잠깐 쉰다.
// 실행: npm run scrape:motif
import { load } from 'cheerio';
import { readFile, writeFile } from 'node:fs/promises';
import { unfitTitle } from './title-rules.mjs';

const BASE = 'https://createmotion.io';
const OUT = new URL('../data/motions.json', import.meta.url);
const DELAY_MS = 600;
const HEADERS = { 'User-Agent': 'motion-prompt-wiki-student-project/1.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res.text();
    if (attempt === 3 || res.status < 500) throw new Error(`${res.status} ${url}`);
    await sleep(2000 * attempt);
  }
}

// motif 분류·도구 → Keyframe 태그
const TAGS = {
  'product-ui': ['product-ui', 'Product UI'],
  'launch-videos': ['product-ui', 'Product UI'],
  typography: ['kinetic-type', 'Kinetic type'],
  'data-visualization': ['charts', 'Charts'],
  'explainers-education': ['diagrams', 'Diagrams'],
  particles: ['particles', 'Particles'],
  'music-videos': ['music', 'Music'],
  '3d-generative': ['3d', '3D'],
  'short-film': ['film', 'Short film'],
};
const TOOLS = {
  remotion: 'Remotion', hyperframes: 'HyperFrames', 'three-js': 'Three.js', threejs: 'Three.js', blender: 'Blender',
  gsap: 'GSAP', svg: 'SVG', canvas: 'Canvas', 'webgl-shaders': 'WebGL', ffmpeg: 'FFmpeg',
};

function parse(path, html) {
  const $ = load(html);
  const graph = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try { const j = JSON.parse($(el).text()); graph.push(...(j['@graph'] || [j])); } catch {}
  });
  const v = graph.find((x) => x['@type'] === 'VideoObject');
  const page = graph.find((x) => x['@type'] === 'WebPage');
  if (!v?.contentUrl || !/\.mp4(\?|$)/.test(v.contentUrl)) return null; // 바로 재생할 수 있는 mp4만

  const prompt = $('.prompt-box pre').map((_, el) => $(el).text().trim()).get().filter(Boolean).join('\n\n');
  if (!prompt) return null;

  const explore = [...new Set($('main a[href^="/explore/"]').map((_, el) => $(el).attr('href').split('/')[2]).get())];
  const tags = [];
  for (const s of explore) {
    const t = TAGS[s];
    if (t && !tags.some((x) => x.slug === t[0])) tags.push({ slug: t[0], name: t[1] });
  }
  if (!tags.length) tags.push({ slug: 'shapes', name: 'Shapes' }); // 분류가 '모션 디자인'뿐이면

  // "14s 1:1 1440×1440 HTML5 Canvas + FFmpeg motion by zero, ..." 에서 도구 부분
  const stackFromDesc = (page?.description || '').match(/:\s*\d+s\s+\S+\s+\d+×\d+\s+(.+?)\s+motion by /)?.[1] || '';
  const stack = stackFromDesc || explore.map((s) => TOOLS[s]).filter(Boolean).join(' + ');

  const modelText = $('main a[href^="/explore/claude-"], main a[href^="/explore/fable"], main a[href^="/explore/opus"], main a[href^="/explore/sonnet"]').first().text().trim();
  const creatorUrl = v.creator?.url || '';
  const handle = creatorUrl.match(/(?:x\.com|twitter\.com)\/([^/?#]+)/)?.[1] || creatorUrl.match(/reddit\.com\/u(?:ser)?\/([^/?#]+)/)?.[1] || '';

  return {
    id: path.split('/')[2],
    title: v.name,
    type: 'prompt',
    tags,
    creator: { name: v.creator?.name || handle, handle, url: creatorUrl },
    sourceUrl: `${BASE}${path}`,
    source: 'motif',
    xPost: v.isBasedOn || '',
    video: v.contentUrl,
    poster: (Array.isArray(v.thumbnailUrl) ? v.thumbnailUrl[0] : v.thumbnailUrl) || '',
    width: v.width || 1920,
    height: v.height || 1080,
    model: modelText || '',
    stack,
    posted: (v.uploadDate || '').slice(0, 10),
    prompt,
    skill: null,
  };
}

const motions = JSON.parse(await readFile(OUT, 'utf8'));
const haveId = new Set(motions.map((m) => m.id));
const statusId = (u) => (u || '').match(/status\/(\d+)/)?.[1];
const havePost = new Set(motions.map((m) => statusId(m.xPost)).filter(Boolean));
// 같은 프롬프트로 만든 영상이 여러 개면 하나만 둔다 (검색 출발점으로는 같은 항목이라서)
const norm = (p) => (p || '').toLowerCase().replace(/\s+/g, ' ').trim();
const havePrompt = new Set(motions.map((m) => norm(m.prompt)).filter(Boolean));

const xml = await get(`${BASE}/sitemap.xml`);
const paths = [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname).filter((p) => /^\/motions\/[^/]+\/$/.test(p)))];
const todo = paths.filter((p) => !haveId.has(p.split('/')[2]));
if (process.env.LIMIT) todo.splice(Number(process.env.LIMIT));
console.log(`motif 모션 ${paths.length}개 중 새로 볼 것 ${todo.length}개`);

let added = 0, skipped = 0, failed = 0;
for (const [i, p] of todo.entries()) {
  try {
    const m = parse(p, await get(`${BASE}${p}`));
    const sid = statusId(m?.xPost);
    // 욕설·내용 없는 감탄 제목(title-rules.mjs)도 넣지 않는다
    if (!m || (sid && havePost.has(sid)) || havePrompt.has(norm(m.prompt)) || unfitTitle(m.title)) skipped++;
    else {
      motions.push(m); haveId.add(m.id); if (sid) havePost.add(sid); havePrompt.add(norm(m.prompt)); added++;
    }
  } catch (err) {
    failed++;
    console.warn(`  실패 ${p}: ${err.message}`);
  }
  if ((i + 1) % 50 === 0) {
    await writeFile(OUT, JSON.stringify(motions, null, 2));
    console.log(`  ${i + 1}/${todo.length} · 추가 ${added} · 건너뜀 ${skipped} · 실패 ${failed}`);
  }
  await sleep(DELAY_MS);
}
await writeFile(OUT, JSON.stringify(motions, null, 2));
console.log(`끝: 추가 ${added} · 건너뜀 ${skipped} · 실패 ${failed} · 전체 ${motions.length}개`);
