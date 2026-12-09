// Vercel 서버 함수: 사용자가 설명한 모션그래픽과 비슷한 항목을 Claude Opus 5.5로 찾는다.
// API 키(ANTHROPIC_API_KEY)는 서버에만 있고 브라우저로는 절대 나가지 않는다.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spendCredits, refundCredits } from '../lib/limit.js';
import { getUser } from '../lib/auth.js';

// vercel.json의 includeFiles로 data 폴더가 함수와 함께 올라간다.
const index = JSON.parse(readFileSync(join(process.cwd(), 'data', 'search-index.json'), 'utf8'));
const client = new Anthropic();
// 기본은 Claude Opus 5.5. .env.local의 CLAUDE_MODEL로 바꿀 수 있다 (예: claude-haiku-5-5).
const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const MAX_QUERY = 300;
const MAX_RESULTS = 12;

const ResultSchema = z.object({
  results: z.array(z.object({
    index: z.number().int(),
    reason: z.string(),
  })),
});

// 목록은 매번 같으므로 캐시해서 두 번째 검색부터 입력 비용을 줄인다.
const SYSTEM = [
  {
    type: 'text',
    text: `You help people find motion graphics in a library. Each line of the catalog is: number. title | tags | tools | start of the prompt.

The user describes the motion graphic they want, usually in Korean. Pick up to ${MAX_RESULTS} catalog entries that best match it, most relevant first. Match on what the video shows (subject, style, motion, format), not just shared words. Partial matches count: when no entry fits every detail, return the closest ones. Return an empty list only when the request has nothing to do with motion graphics.

For each pick, give the catalog number and a one-sentence reason in Korean (해요체, under 40 characters) saying why it fits.

Catalog:
${index.catalog}`,
    cache_control: { type: 'ephemeral' },
  },
];

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST만 받아요.' });
  }
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: 'Google 계정으로 로그인하면 프롬프트를 만들 수 있어요.', login: true });

  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  if (!query) return res.status(400).json({ error: '찾고 싶은 모션그래픽을 적어 주세요.' });
  if (query.length > MAX_QUERY) return res.status(400).json({ error: `${MAX_QUERY}자 이내로 적어 주세요.` });

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'AI 검색을 쓰려면 서버에 ANTHROPIC_API_KEY를 설정해야 해요.' });
  }

  const paid = await spendCredits(user, 'search');
  if (!paid.ok) return res.status(429).json({ error: paid.error, credits: paid.credits });
  // AI가 결과를 못 낸 경우에는 쓴 크레딧을 돌려준다
  const fail = async (status, error) => res.status(status).json({ error, credits: await refundCredits(user, 'search') });

  try {
    // 보통은 빠르고 저렴한 low로 찾고, 결과가 비면 한 번만 medium으로 다시 찾는다.
    let results = [];
    for (const effort of ['low', 'medium']) {
      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: 4000,
        output_config: { effort, format: zodOutputFormat(ResultSchema) },
        system: SYSTEM,
        messages: [{ role: 'user', content: query }],
      });
      const u = response.usage;
      console.log(`[search] effort=${effort} in=${u.input_tokens} cacheRead=${u.cache_read_input_tokens} cacheWrite=${u.cache_creation_input_tokens} out=${u.output_tokens}`);

      if (response.stop_reason === 'refusal') {
        return res.status(200).json({ results: [], note: '이 요청으로는 찾을 수 없어요.', credits: await refundCredits(user, 'search') });
      }
      const parsed = response.parsed_output;
      if (!parsed) return fail(502, 'AI 응답을 읽지 못했어요. 다시 시도해 주세요.');

      const seen = new Set();
      results = parsed.results
        .filter((r) => r.index >= 0 && r.index < index.ids.length && !seen.has(r.index) && seen.add(r.index))
        .slice(0, MAX_RESULTS)
        .map((r) => ({ id: index.ids[r.index], reason: r.reason }));
      if (results.length) break;
    }

    return res.status(200).json({ results, cost: paid.cost, credits: paid.credits });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return fail(500, '서버의 API 키가 올바르지 않아요.');
    } else if (error instanceof Anthropic.RateLimitError) {
      return fail(429, '요청이 많아요. 잠시 후 다시 시도해 주세요.');
    } else if (error instanceof Anthropic.APIError) {
      return fail(502, `AI 검색 오류 (${error.status})`);
    }
    console.error(error);
    return fail(500, 'AI 검색 중 문제가 생겼어요.');
  }
}
