// 시험용: 모션 프롬프트를 Claude Sonnet 5.5에 보내 브라우저에서 바로 도는 HTML 애니메이션 한 파일을 만든다.
// 사이트 안 '바로 만들기' 기능을 넣기 전에 결과 품질과 비용을 보려는 것.
// 실행: node scripts/try-render.mjs <모션id> [<모션id> ...]   →  renders/<모션id>.html
import Anthropic from '@anthropic-ai/sdk';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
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

const ids = process.argv.slice(2);
if (!ids.length) { console.error('모션 id를 적어 주세요'); process.exit(1); }

const client = new Anthropic();
const motions = JSON.parse(await readFile(new URL('data/motions.json', ROOT), 'utf8'));
await mkdir(new URL('renders/', ROOT), { recursive: true });

import { RENDER_SYSTEM as SYSTEM } from '../lib/render-system.js';

const log = [];
for (const id of ids) {
  const m = motions.find((x) => x.id === id);
  if (!m?.prompt) { console.error(`${id}: 프롬프트가 없어요`); continue; }
  const started = Date.now();
  // 받는 도중 연결이 끊기면(ECONNRESET 등) 처음부터 다시 요청한다. 최대 3번.
  let msg;
  for (let attempt = 1; attempt <= 3 && !msg; attempt++) {
    try {
      const stream = client.messages.stream({
        model: 'claude-sonnet-5-5',
        max_tokens: 64000,
        output_config: { effort: process.env.EFFORT || 'medium' },
        system: SYSTEM,
        messages: [{ role: 'user', content: m.prompt }],
      });
      msg = await stream.finalMessage();
    } catch (e) {
      if (e instanceof Anthropic.APIError && e.status && e.status < 500 && e.status !== 429) throw e;
      console.error(`${id}: ${attempt}번째 시도 실패 (${e.cause?.code || e.message}), 다시 시도해요`);
    }
  }
  if (!msg) { console.error(`${id}: 3번 모두 실패`); continue; }
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const html = (text.match(/<!DOCTYPE html>[\s\S]*<\/html>/i) || [text])[0];
  const dollars = (msg.usage.input_tokens * 2 + msg.usage.output_tokens * 10) / 1e6;
  const secs = Math.round((Date.now() - started) / 1000);
  await writeFile(new URL(`renders/${id}${process.env.SUFFIX || ''}.html`, ROOT), html);
  const row = { id, secs, stop: msg.stop_reason, in: msg.usage.input_tokens, out: msg.usage.output_tokens, chars: html.length, dollars: +dollars.toFixed(3) };
  log.push(row);
  console.log(JSON.stringify(row));
  await writeFile(new URL('renders/log.json', ROOT), JSON.stringify(log, null, 2));
}
