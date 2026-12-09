// 이미 받은 목록(data/motions.json)에서 title-rules.mjs 규칙에 걸리는 항목을 빼고,
// data/ko.json에서도 같은 항목의 번역을 지운다. 비교 예시에 쓰는 항목은 빼지 않는다.
// 실행: npm run clean  →  그다음 npm run index
import { readFile, writeFile } from 'node:fs/promises';
import { unfitTitle } from './title-rules.mjs';

const read = async (p, fallback) => { try { return JSON.parse(await readFile(new URL(p, import.meta.url), 'utf8')); } catch { return fallback; } };
const motions = await read('../data/motions.json', []);
const ko = await read('../data/ko.json', {});
const keep = new Set((await read('../data/comparisons.json', [])).map((c) => c.baseId));

const removed = [];
const kept = motions.filter((m) => {
  const why = !keep.has(m.id) && unfitTitle(m.title);
  if (why) { removed.push(`${why} | ${m.id} | ${m.title}`); delete ko[m.id]; }
  return !why;
});

await writeFile(new URL('../data/motions.json', import.meta.url), JSON.stringify(kept, null, 2));
await writeFile(new URL('../data/ko.json', import.meta.url), JSON.stringify(ko));
console.log(removed.join('\n'));
console.log(`뺀 항목 ${removed.length}개, 남은 항목 ${kept.length}개`);
