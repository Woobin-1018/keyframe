// data/motions.json에서 AI 검색용 요약 목록(data/search-index.json)을 만든다.
// 항목마다 짧게 줄여서 Haiku에 보내는 토큰 수를 줄인다.
import { readFile, writeFile } from 'node:fs/promises';

const motions = JSON.parse(await readFile(new URL('../data/motions.json', import.meta.url), 'utf8'));
// 한국어 설명형 제목(npm run retitle)이 있으면 그것을 제목으로 쓴다
let ko = {};
try { ko = JSON.parse(await readFile(new URL('../data/ko.json', import.meta.url), 'utf8')); } catch {}

const clean = (s) => (s || '')
  .replace(/<\/?[a-z_-]+>/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// 프롬프트 앞의 <inputs>(사용자에게 물어볼 것)와 <start> 안내는 영상 내용과 상관없어서 뺀다.
const describe = (p) => clean((p || '').replace(/<(inputs|start)>[\s\S]*?<\/\1>/gi, ' ')) || clean(p);

const lines = motions.map((m, i) => {
  const body = m.type === 'prompt' ? describe(m.prompt) : clean(m.skill?.description);
  const tags = m.tags.map((t) => t.name).join(', ');
  return `${i}. ${ko[m.id]?.title || m.title} | ${tags} | ${m.stack} | ${body.slice(0, 220)}`;
});

const index = { count: motions.length, ids: motions.map((m) => m.id), catalog: lines.join('\n') };
await writeFile(new URL('../data/search-index.json', import.meta.url), JSON.stringify(index));
console.log(`검색 목록 ${motions.length}개, ${index.catalog.length}자`);

// 첫 화면용 가벼운 목록(data/cards.json): 카드·검색·분류에 필요한 것만 남기고 프롬프트 본문은 뺀다.
// 본문(motions.json)과 번역(ko.json)은 화면이 뜬 뒤에 브라우저가 따로 받는다.
const { setupTools } = await import('../shared.js');
const cards = motions.map(({ prompt, ...m }) => ({
  ...m,
  kt: ko[m.id]?.title || undefined,
  pl: (prompt || '').length || undefined,
  tools: m.type === 'prompt' && setupTools({ prompt, stack: m.stack }).length ? setupTools({ prompt, stack: m.stack }) : undefined,
}));
await writeFile(new URL('../data/cards.json', import.meta.url), JSON.stringify(cards));
console.log(`카드 목록 ${cards.length}개, ${Math.round(JSON.stringify(cards).length / 1024)}KB`);
