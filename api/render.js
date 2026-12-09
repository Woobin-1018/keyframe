// Vercel 서버 함수: '바로 영상 만들기'. 완성된 프롬프트를 Claude Sonnet 5.5에 보내
// 브라우저에서 바로 재생되는 HTML 애니메이션 한 파일을 받아 온다.
//
// 몇 분 걸리는 작업이라 결과를 한 번에 주지 않고, 받는 대로 한 줄씩(JSON 한 줄 = 사건 하나) 흘려보낸다.
//   {"t":"start"}  {"t":"think"}  {"t":"text","d":"..."}  {"t":"done","html":"..."}  {"t":"error","error":"..."}
// 크레딧은 시작할 때 쓰고, AI가 결과를 못 내면 돌려준다. 보던 사람이 창을 닫거나 '그만'을 누르면 돌려주지 않는다.
import Anthropic from '@anthropic-ai/sdk';
import { readFile } from 'node:fs/promises';
import { getUser } from '../lib/auth.js';
import { spendCredits, refundCredits, lockRender, unlockRender, checkBurst } from '../lib/limit.js';
import { RENDER_SYSTEM } from '../lib/render-system.js';
import { USER_MODELS, USER_EFFORTS, readUserKey, userClient, userKeyError } from '../lib/user-key.js';

const DEFAULT_MODEL = 'claude-sonnet-5-5';

const client = new Anthropic();
const MAX_PROMPT = 15000;
// Vercel 함수 제한 시간(vercel.json의 maxDuration)보다 조금 먼저 스스로 멈추고 크레딧을 돌려준다
const MAX_SECONDS = Number(process.env.RENDER_MAX_SECONDS) || 285;
// 시험용: 파일 경로를 넣으면 AI를 부르지 않고 그 HTML을 천천히 흘려보낸다 (화면만 시험할 때, 비용 없음)
const MOCK = process.env.RENDER_MOCK || '';
// 짧은 프롬프트는 더 꼼꼼히(effort medium), 긴 설계서는 제한 시간 안에 끝나게 가볍게(low) 만든다.
// 시험: 1,000자 프롬프트를 low로 19초·약 $0.03. 긴 색상환 설계서는 medium으로 6분·$0.50이 걸려 제한 시간을 넘었다.
const MEDIUM_MAX_CHARS = Number(process.env.RENDER_MEDIUM_MAX_CHARS) || 2000;
const effortFor = (prompt) => (prompt.length <= MEDIUM_MAX_CHARS ? 'medium' : 'low');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST만 받아요.' });
  }
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: 'Google 계정으로 로그인하면 영상을 만들 수 있어요.', login: true });

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) return res.status(400).json({ error: '영상으로 만들 프롬프트가 없어요.' });
  if (prompt.length > MAX_PROMPT) return res.status(400).json({ error: `프롬프트가 너무 길어요 (${MAX_PROMPT.toLocaleString()}자까지).` });
  // 내 API 키로 만들기: 사이트 크레딧을 쓰지 않고, 모델과 노력 정도를 직접 고른다. 비용은 그 키의 계정에 청구된다.
  const own = readUserKey(req.body);
  if (own.error) return res.status(400).json({ error: own.error });
  const model = own.key ? req.body.model : DEFAULT_MODEL;
  const effortPick = own.key ? req.body.effort : 'auto';
  if (!USER_MODELS.includes(model) || !USER_EFFORTS.includes(effortPick)) return res.status(400).json({ error: '모델이나 노력 정도 값이 올바르지 않아요.' });
  const effort = effortPick === 'auto' ? effortFor(prompt) : effortPick;
  if (!MOCK && !own.key && !process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: '영상을 만들려면 서버에 ANTHROPIC_API_KEY를 설정하거나, 내 API 키를 넣어 주세요.' });
  }

  if (!(await lockRender(user))) return res.status(409).json({ error: '이미 만들고 있는 영상이 있어요. 끝난 뒤에 다시 시도해 주세요.' });
  let paid;
  if (own.key) {
    if (!(await checkBurst(user))) {
      await unlockRender(user);
      return res.status(429).json({ error: '너무 빨리 여러 번 요청했어요. 1분쯤 뒤에 다시 시도해 주세요.' });
    }
    paid = { ok: true, cost: 0, credits: null };
  } else {
    paid = await spendCredits(user, 'render');
    if (!paid.ok) {
      await unlockRender(user);
      return res.status(429).json({ error: paid.error, credits: paid.credits });
    }
  }
  const api = own.key ? userClient(own.key) : client;

  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  let closed = false;
  const send = (o) => { if (!closed) res.write(`${JSON.stringify(o)}\n`); };
  const ctrl = new AbortController();
  res.on('close', () => { if (!res.writableFinished) { closed = true; ctrl.abort(); } });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, MAX_SECONDS * 1000);
  // 생각하는 동안에는 보낼 글자가 없어서, 연결이 끊긴 것으로 보이지 않게 가끔 신호를 보낸다
  const ping = setInterval(() => send({ t: 'ping' }), 10000);
  send({ t: 'start', cost: paid.cost, credits: paid.credits, model, effort, own: !!own.key });

  let ok = false;
  try {
    let html;
    if (MOCK) {
      const text = await readFile(MOCK, 'utf8');
      send({ t: 'think' });
      await sleep(1500);
      for (let i = 0; i < text.length && !ctrl.signal.aborted; i += 600) { send({ t: 'text', d: text.slice(i, i + 600) }); await sleep(60); }
      if (ctrl.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      html = text;
    } else {
      const started = Date.now();
      const stream = api.messages.stream({
        model,
        max_tokens: 40000,
        output_config: { effort },
        system: RENDER_SYSTEM,
        messages: [{ role: 'user', content: prompt }],
      }, { signal: ctrl.signal });
      stream.on('streamEvent', (ev) => { if (ev.type === 'content_block_start' && ev.content_block.type === 'thinking') send({ t: 'think' }); });
      stream.on('text', (d) => send({ t: 'text', d }));
      const msg = await stream.finalMessage();
      const u = msg.usage;
      // 내 키로 만든 것은 비용이 그 사람 계정에 나가므로 금액은 적지 않는다 (키 값은 어디에도 적지 않는다)
      if (own.key) console.log(`[render] 내 키 ${model} ${effort} ${prompt.length}자 ${Math.round((Date.now() - started) / 1000)}s stop=${msg.stop_reason}`);
      else console.log(`[render] ${effort} ${prompt.length}자 ${Math.round((Date.now() - started) / 1000)}s stop=${msg.stop_reason} in=${u.input_tokens} out=${u.output_tokens} ≈$${((u.input_tokens * 2 + u.output_tokens * 10) / 1e6).toFixed(3)}`);
      if (msg.stop_reason === 'refusal') throw new Error('이 프롬프트로는 영상을 만들 수 없어요.');
      if (msg.stop_reason === 'max_tokens') throw new Error('영상 코드가 너무 길어 끝까지 만들지 못했어요. 프롬프트를 조금 줄여 다시 시도해 보세요.');
      const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      html = text.match(/<!DOCTYPE html>[\s\S]*<\/html>/i)?.[0];
    }
    if (!html) throw new Error('AI가 HTML 파일을 끝까지 쓰지 않았어요. 다시 시도해 주세요.');
    send({ t: 'done', html });
    ok = true;
  } catch (error) {
    let message = error.message;
    if (timedOut) message = `${Math.round(MAX_SECONDS / 60)}분 안에 끝나지 않아 멈췄어요. ${own.key ? '노력 정도를 낮추거나 ' : ''}프롬프트를 짧게 줄여 다시 시도해 보세요.`;
    else if (own.key && userKeyError(error)) message = userKeyError(error);
    else if (error instanceof Anthropic.RateLimitError) message = '요청이 많아요. 잠시 후 다시 시도해 주세요.';
    else if (error instanceof Anthropic.AuthenticationError) message = '서버의 API 키가 올바르지 않아요.';
    else if (error instanceof Anthropic.APIError) message = `AI 오류 (${error.status})`;
    else if (!/[가-힣]/.test(message || '')) { console.error('[render]', error); message = '영상을 만드는 중 문제가 생겼어요.'; }
    send({ t: 'error', error: message });
  } finally {
    clearTimeout(timer);
    clearInterval(ping);
    await unlockRender(user);
    // 끝까지 못 만들었으면 크레딧을 돌려준다 (보던 사람이 스스로 멈춘 경우는 제외)
    if (!ok && !closed && !own.key) send({ t: 'refund', credits: await refundCredits(user, 'render') });
    if (!closed) res.end();
  }
}
