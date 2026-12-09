// prompt-motion.com의 항목(영상 + 프롬프트/스킬)을 모아 data/motions.json으로 저장한다.
// 서버에 부담을 주지 않도록 한 번에 하나씩, 요청 사이에 잠깐 쉰다.
import { load } from 'cheerio';
import { writeFile, readFile } from 'node:fs/promises';

const BASE = 'https://prompt-motion.com';
const OUT = new URL('../data/motions.json', import.meta.url);
const DELAY_MS = 500;
const HEADERS = { 'User-Agent': 'motion-prompt-wiki-student-project/1.0' };
const NON_ENTRY = /^\/(about|templates|customize|blog|tags|pro|sponsor|submit|privacy|terms)(\/|$)/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res.text();
    if (attempt === 3 || res.status < 500) throw new Error(`${res.status} ${url}`);
    await sleep(2000 * attempt);
  }
}

async function entryPaths() {
  const xml = await get(`${BASE}/sitemap.xml`);
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => new URL(m[1]).pathname)
    .filter((p) => p !== '/' && !NON_ENTRY.test(p) && /^\/[^/]+-[0-9a-f]{6,}$/.test(p));
  return [...new Set(paths)];
}

function parseEntry(path, html) {
  const $ = load(html);
  const main = $('main');
  let ld = {};
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const j = JSON.parse($(el).text());
      if (j['@type'] === 'VideoObject') ld = j;
    } catch {}
  });

  const meta = {};
  main.find('dt').each((_, dt) => {
    meta[$(dt).text().trim().toLowerCase()] = $(dt).next('dd').text().trim();
  });

  const tags = main
    .find('a[href^="/tags/"]')
    .map((_, a) => ({ slug: $(a).attr('href').replace('/tags/', ''), name: $(a).text().trim() }))
    .get();

  const promptEl = main.find('div.whitespace-pre-wrap').first();
  const prompt = promptEl.length ? promptEl.text().trim() : null;

  const links = main.find('a[href^="http"]').map((_, a) => $(a).attr('href')).get();
  const xPost = links.find((h) => /x\.com\/[^/]+\/status\//.test(h)) || null;
  const repo = links.find((h) => !/x\.com/.test(h)) || null;

  // 스킬 항목: 설명 문단과 설치 명령
  let skill = null;
  if (!prompt) {
    const description = main.find('p').map((_, p) => $(p).text().trim()).get().find((t) => t.length > 40) || '';
    const install = main.find('code').map((_, c) => $(c).text().trim()).get().find((t) => /skills? add|install|git clone|npx/.test(t)) || '';
    skill = { description, install, repo };
  }

  return {
    id: path.slice(1),
    title: main.find('h1').first().text().trim() || ld.name || '',
    type: prompt ? 'prompt' : 'skill',
    tags,
    creator: {
      name: ld.creator?.name || '',
      handle: (ld.creator?.url || '').replace('https://x.com/', ''),
      url: ld.creator?.url || '',
    },
    sourceUrl: `${BASE}${path}`,
    xPost,
    video: ld.contentUrl || null,
    poster: (Array.isArray(ld.thumbnailUrl) ? ld.thumbnailUrl[0] : ld.thumbnailUrl) || null,
    width: ld.width || null,
    height: ld.height || null,
    model: meta.model || '',
    stack: meta.stack || '',
    posted: ld.uploadDate || '',
    prompt,
    skill,
  };
}

const paths = await entryPaths();
console.log(`항목 ${paths.length}개`);

// 중간에 끊겨도 이어서 받을 수 있게 기존 결과를 재사용한다.
let existing = {};
try {
  for (const m of JSON.parse(await readFile(OUT, 'utf8'))) existing[m.id] = m;
} catch {}

const results = [];
const failed = [];
for (const [i, path] of paths.entries()) {
  const id = path.slice(1);
  if (existing[id]) { results.push(existing[id]); continue; }
  try {
    results.push(parseEntry(path, await get(`${BASE}${path}`)));
    if ((i + 1) % 20 === 0) {
      console.log(`${i + 1}/${paths.length}`);
      await writeFile(OUT, JSON.stringify(results, null, 2));
    }
  } catch (e) {
    failed.push(`${path}: ${e.message}`);
  }
  await sleep(DELAY_MS);
}

await writeFile(OUT, JSON.stringify(results, null, 2));
console.log(`저장 ${results.length}개, 실패 ${failed.length}개`);
if (failed.length) console.log(failed.join('\n'));
