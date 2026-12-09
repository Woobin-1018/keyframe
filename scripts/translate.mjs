// 모든 항목의 한국어 한 줄 요약과 프롬프트 전체 번역을 Claude Haiku 5.5로 한 번 만들어 data/ko.json에 저장한다.
// 이미 만든 항목은 건너뛰므로 중간에 멈춰도 다시 실행하면 이어서 한다.
// 실행: npm run translate  (.env.local에 ANTHROPIC_API_KEY 필요)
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
const client = new Anthropic();

const motions = JSON.parse(await readFile(new URL('data/motions.json', ROOT), 'utf8'));
let ko = {};
try { ko = JSON.parse(await readFile(OUT, 'utf8')); } catch {}

const Schema = z.object({
  summary: z.string(),
  translation: z.string(),
});

const SYSTEM = `You translate motion-graphics prompts for a Korean prompt library.

Given an English prompt (or a skill description) for a motion video made with Claude, return:
- summary: one Korean sentence in 해요체, under 60 characters, saying what the video shows (subject, style, motion). Not how to build it.
- translation: the full text translated into natural Korean. Keep the original structure, line breaks and any XML-style tags such as <inputs> exactly as they are. Keep code, file names, numbers, colour codes, font names, library and tool names (Remotion, Playwright, ffmpeg, GSAP and so on) in English.`;

let cost = { in: 0, out: 0 };
async function translate(m) {
  const text = m.type === 'prompt' ? m.prompt : `${m.skill?.description || ''}\n\n${m.skill?.install || ''}`;
  const response = await client.messages.parse({
    model: 'claude-haiku-5-5',
    max_tokens: 16000,
    output_config: { effort: 'low', format: zodOutputFormat(Schema) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Title: ${m.title}\n\n${text}` }],
  });
  cost.in += response.usage.input_tokens;
  cost.out += response.usage.output_tokens;
  if (response.stop_reason === 'refusal' || !response.parsed_output) throw new Error(`응답 없음 (${response.stop_reason})`);
  return response.parsed_output;
}

const todo = motions.filter((m) => !ko[m.id]);
console.log(`번역할 항목 ${todo.length}개 / 전체 ${motions.length}개`);
let done = 0;
const failed = [];

async function worker() {
  while (todo.length) {
    const m = todo.shift();
    try {
      ko[m.id] = await translate(m);
    } catch (e) {
      failed.push(`${m.id}: ${e.message}`);
    }
    done++;
    if (done % 10 === 0) {
      await writeFile(OUT, JSON.stringify(ko));
      console.log(`${done}개 완료`);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
await writeFile(OUT, JSON.stringify(ko));

const dollars = (cost.in * 0.10 + cost.out * 0.50) / 1e6;
console.log(`저장 ${Object.keys(ko).length}개, 실패 ${failed.length}개, 이번 실행 비용 약 $${dollars.toFixed(3)}`);
if (failed.length) console.log(failed.join('\n'));
