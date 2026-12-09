// Vercel 서버 함수: 사용자가 말로 적은 요청에 맞게, 출발점이 되는 원본 프롬프트를 Claude Opus 5.5가 고쳐 쓴다.
// 결과는 "내 프롬프트" — 사용자가 복사해 Claude에 붙여 넣으면 원하는 모션그래픽이 나온다.
// API 키(ANTHROPIC_API_KEY)는 서버에만 있고 브라우저로는 절대 나가지 않는다.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spendCredits, refundCredits } from '../lib/limit.js';
import { getUser } from '../lib/auth.js';

const motions = JSON.parse(readFileSync(join(process.cwd(), 'data', 'motions.json'), 'utf8'));
const byId = new Map(motions.map((m) => [m.id, m]));
const client = new Anthropic();
// 기본은 Claude Opus 5.5. .env.local의 CLAUDE_MODEL로 바꿀 수 있다 (예: claude-haiku-5-5).
const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const MAX_QUERY = 300;
const MAX_FOLLOW = 200;
const MAX_CURRENT = 15000;

const ResultSchema = z.object({
  title: z.string(),
  changes: z.array(z.string()),
  prompt: z.string(),
});

const SYSTEM = `You turn an existing motion-graphics prompt into a new prompt for what the user wants to make.

You get a BASE PROMPT (a prompt someone gave Claude to make a real motion-graphics video) and the user's REQUEST, usually in Korean.

Write a new prompt that, pasted alone into a new Claude chat, makes the motion graphic the user asked for:
- Keep what made the base work: its structure, scene flow, pacing, motion techniques, level of detail, quality bar, and technical setup (tools, output format, resolution) — unless the request changes them.
- Replace the subject to match the request: product or brand, on-screen text, colors, mood, duration, aspect ratio. Remove the base's own brand names, product names and personal details; never keep them unless the user asks.
- Where the request is vague, choose concrete values (exact on-screen words, hex colors, seconds) that fit it, so Claude does not have to ask.
- Write the prompt in English, the language Claude follows most precisely, but keep any on-screen text the user wants in Korean in Korean.
- Match the base's length and format: a short base gets a short prompt (a few sentences, at most about 1,000 characters), a detailed spec gets a detailed spec.
- Do not add tools, libraries, file formats, frame rates or export steps that the base does not mention. A base without them is meant for a Claude chat that builds the animation as one HTML page, and the new prompt must stay that way.
- If you write a timeline, check it yourself: scenes in order, no overlapping time ranges, the last one ending at the stated duration. These rules are for you; do not copy them into the prompt.

Also give:
- title: a short Korean name for the user's motion graphic (under 20 characters).
- changes: 2 to 5 short Korean lines (해요체) saying what you changed from the base, so the user can check it.

FOLLOW-UP EDITS: sometimes you also get the CURRENT PROMPT (what you wrote last time) and a FOLLOW-UP, a short extra request.
Then edit the current prompt, not the base: change only what the follow-up asks for (and whatever must change with it, such as timings), keep every other line as it is, and keep its language and format.
For a follow-up, title is the motion graphic's name (keep it unless the follow-up changes the subject), and changes lists only what this follow-up changed.`;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST만 받아요.' });
  }
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: 'Google 계정으로 로그인하면 프롬프트를 만들 수 있어요.', login: true });

  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const base = byId.get(req.body?.id);
  if (!query) return res.status(400).json({ error: '만들고 싶은 모션그래픽을 적어 주세요.' });
  if (query.length > MAX_QUERY) return res.status(400).json({ error: `${MAX_QUERY}자 이내로 적어 주세요.` });
  if (!base || base.type !== 'prompt' || !base.prompt) return res.status(400).json({ error: '출발점으로 쓸 수 없는 모션이에요.' });
  // 이어서 고치기: 지난번에 만든 프롬프트(current)에 짧은 추가 요청(follow)을 반영한다
  const follow = typeof req.body?.follow === 'string' ? req.body.follow.trim() : '';
  const current = typeof req.body?.current === 'string' ? req.body.current.trim() : '';
  if (follow.length > MAX_FOLLOW) return res.status(400).json({ error: `추가 요청은 ${MAX_FOLLOW}자 이내로 적어 주세요.` });
  if (follow && !current) return res.status(400).json({ error: '고칠 프롬프트가 없어요.' });
  if (current.length > MAX_CURRENT) return res.status(400).json({ error: '프롬프트가 너무 길어요.' });

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: '프롬프트를 만들려면 서버에 ANTHROPIC_API_KEY를 설정해야 해요.' });
  }

  const paid = await spendCredits(user, 'generate');
  if (!paid.ok) return res.status(429).json({ error: paid.error, credits: paid.credits });
  // AI가 결과를 못 낸 경우에는 쓴 크레딧을 돌려준다
  const fail = async (status, error) => res.status(status).json({ error, credits: await refundCredits(user, 'generate') });

  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 12000,
      output_config: { effort: 'low', format: zodOutputFormat(ResultSchema) },
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: `<base_prompt title="${base.title.replace(/"/g, "'")}">\n${base.prompt}\n</base_prompt>\n\n<request>\n${query}\n</request>`
          + (follow ? `\n\n<current_prompt>\n${current}\n</current_prompt>\n\n<follow_up>\n${follow}\n</follow_up>` : ''),
      }],
    });
    const u = response.usage;
    console.log(`[generate] base=${base.id}${follow ? ' follow' : ''} in=${u.input_tokens} out=${u.output_tokens}`);

    if (response.stop_reason === 'refusal') return fail(200, '이 요청으로는 프롬프트를 만들 수 없어요.');
    if (response.stop_reason === 'max_tokens') return fail(502, '프롬프트가 너무 길어 끝까지 쓰지 못했어요. 다른 출발점을 골라 보세요.');
    const out = response.parsed_output;
    if (!out?.prompt) return fail(502, 'AI 응답을 읽지 못했어요. 다시 시도해 주세요.');

    return res.status(200).json({ title: out.title, changes: out.changes.slice(0, 5), prompt: out.prompt, cost: paid.cost, credits: paid.credits });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return fail(500, '서버의 API 키가 올바르지 않아요.');
    } else if (error instanceof Anthropic.RateLimitError) {
      return fail(429, '요청이 많아요. 잠시 후 다시 시도해 주세요.');
    } else if (error instanceof Anthropic.APIError) {
      return fail(502, `AI 오류 (${error.status})`);
    }
    console.error(error);
    return fail(500, '프롬프트를 만드는 중 문제가 생겼어요.');
  }
}
