// 항목마다 "무슨 모션인지" 알 수 있는 짧은 한국어 제목을 Claude Haiku 5.5로 만들어 data/ko.json의 title에 넣는다.
// motif 항목 제목은 X 게시물 첫 줄이라("Opus 5.6 is seriously wild…") 제목만 보고는 내용을 알 수 없어서다.
// 원래 제목은 motions.json에 그대로 남고, 화면에서는 원본 게시물 링크에 붙는다.
// 이미 제목을 만든 항목은 건너뛰므로 중간에 멈춰도 다시 실행하면 이어서 한다.
// 실행: npm run retitle  (.env.local에 ANTHROPIC_API_KEY 필요)  →  그다음 npm run index
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
if (existsSync(new URL('.env.local', ROOT))) {
  for (const line of readFileSync(new URL('.env.local', ROOT), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('.env.local에 ANTHROPIC_API_KEY=... 줄을 넣고 다시 실행해 주세요.');
  process.exit(1);
}

const OUT = new URL('data/ko.json', ROOT);
const CONCURRENCY = 4;
const LIMIT = Number(process.env.LIMIT) || Infinity; // 몇 개만 먼저 보고 싶을 때: LIMIT=10
const client = new Anthropic();

const motions = JSON.parse(await readFile(new URL('data/motions.json', ROOT), 'utf8'));
let ko = {};
try { ko = JSON.parse(await readFile(OUT, 'utf8')); } catch {}

const Schema = z.object({ title: z.string() });

const SYSTEM = `You write titles for a Korean library of motion-graphics videos made with Claude.

Given a video's original post title, a one-line Korean summary and its prompt, return:
- title: a Korean noun phrase of 6 to 16 characters that says what the video shows: the concrete subject and what moves, like "버섯 아이의 숲속 등불 여행", "앱 아이콘 로고 등장", "막대그래프가 자라는 매출 차트", "네그로니 칵테일 레시피".
  Rules:
  - Name the subject concretely. A product or brand name is fine when the video is about it.
  - No vague adjectives (역동적, 강렬한, 세련된, 멋진, 화려한), no duration ("15초"), no praise or hype.
  - Mention the AI model (Opus, Claude, Fable) only when the video is an ad for that model itself.
  - Use 영상, 모션그래픽 or 애니메이션 only when nothing else says what it is.
  - No emoji, quotation marks or ending punctuation.`;

const cost = { in: 0, out: 0 };
async function retitle(m) {
  const body = (m.type === 'prompt' ? m.prompt : m.skill?.description || '').slice(0, 1200);
  const response = await client.messages.parse({
    model: 'claude-haiku-5-5',
    max_tokens: 400,
    output_config: { effort: 'low', format: zodOutputFormat(Schema) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Original title: ${m.title}\nSummary: ${ko[m.id]?.summary || ''}\n\nPrompt:\n${body}` }],
  });
  cost.in += response.usage.input_tokens;
  cost.out += response.usage.output_tokens;
  if (response.stop_reason === 'refusal' || !response.parsed_output) throw new Error(`응답 없음 (${response.stop_reason})`);
  return response.parsed_output.title.trim().replace(/[."'“”]+$/g, '');
}
// 모델 이름(Opus·Sonnet·Fable·Haiku)이 들어간 제목은 한 번 더 만들어 본다. 그래도 들어가면 그대로 둔다.
// 한자·일본 글자가 섞인 제목(变形, 剪纸 같은)은 될 때까지 최대 3번 다시 만든다.
const MODEL = /opus|sonnet|fable|haiku/i;
const NOT_KO = /[぀-ヿ一-鿿]/;
async function retitleChecked(m) {
  let t = await retitle(m);
  if (MODEL.test(t)) t = await retitle(m);
  for (let i = 0; i < 3 && NOT_KO.test(t); i++) t = await retitle(m);
  if (NOT_KO.test(t)) throw new Error(`한자가 섞인 제목: ${t}`);
  return t;
}

const SOURCE = process.env.SOURCE; // 한 출처만: SOURCE=motif
const todo = motions
  .filter((m) => ko[m.id] && !ko[m.id].title && (!SOURCE || (m.source || 'prompt-motion') === SOURCE))
  .slice(0, LIMIT);
console.log(`제목을 만들 항목 ${todo.length}개 / 전체 ${motions.length}개`);
let done = 0;
const failed = [];
const samples = [];

async function worker() {
  while (todo.length) {
    const m = todo.shift();
    try {
      ko[m.id].title = await retitleChecked(m);
      if (samples.length < 15) samples.push(`${m.title.slice(0, 50)}  →  ${ko[m.id].title}`);
    } catch (e) {
      failed.push(`${m.id}: ${e.message}`);
    }
    done++;
    if (done % 25 === 0) {
      await writeFile(OUT, JSON.stringify(ko));
      console.log(`${done}개 완료`);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
await writeFile(OUT, JSON.stringify(ko));

const dollars = (cost.in * 0.10 + cost.out * 0.50) / 1e6;
console.log(samples.join('\n'));
console.log(`완료 ${done - failed.length}개, 실패 ${failed.length}개, 이번 실행 비용 약 $${dollars.toFixed(3)}`);
if (failed.length) console.log(failed.join('\n'));
