// Keyframe 웹 주소판(GitHub Pages)의 서버: Supabase Edge Function 'keyframe'.
// 내 컴퓨터에서 돌리는 api/*.js와 같은 일을 한다 — 로그인 확인, 크레딧, 출발점 찾기·프롬프트 고쳐 쓰기·영상 만들기.
// 요청: POST { action: 'me' | 'search' | 'generate' | 'render' | 'key-check', ... }  (Authorization: Bearer <Supabase 로그인 토큰>)
// Claude API 키는 Supabase 비밀값(Cluade_API_KEY 또는 ANTHROPIC_API_KEY)에만 있고 브라우저로 나가지 않는다.
import Anthropic from 'npm:@anthropic-ai/sdk@1.18.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.18.0/helpers/zod';
import { z } from 'npm:zod@4.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const WEB = 'https://woobin-1018.github.io/keyframe/';
const API_KEY = Deno.env.get('ANTHROPIC_API_KEY') || Deno.env.get('Cluade_API_KEY') || '';
const MODEL = 'claude-opus-5-5';
const RENDER_MODEL = 'claude-sonnet-5-5';
const PER_DAY = 150;
const COST = { search: 2, generate: 8, render: 20 } as const;
const USER_MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'];
const USER_EFFORTS = ['auto', 'low', 'medium', 'high'];
// Supabase 함수는 약 150초에 끊기므로 그보다 먼저 멈추고 크레딧을 돌려준다
const RENDER_MAX_SECONDS = 140;

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const client = new Anthropic({ apiKey: API_KEY });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

// ---------- 데이터 (웹 주소에서 한 번 받아 둔다) ----------
let indexP: Promise<{ ids: string[]; catalog: string }> | null = null;
let motionsP: Promise<Map<string, any>> | null = null;
const getIndex = () => (indexP ||= fetch(`${WEB}data/search-index.json`).then((r) => r.json()));
const getMotions = () => (motionsP ||= fetch(`${WEB}data/motions.json`).then((r) => r.json()).then((a: any[]) => new Map(a.map((m) => [m.id, m]))));

// ---------- 로그인한 사람 ----------
type User = { id: string; sub: string; name: string; email: string; picture: string; meta: Record<string, any> };
async function getUser(req: Request): Promise<User | null> {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;
  const u = data.user, m = u.user_metadata || {};
  return { id: u.id, sub: u.id, name: m.full_name || m.name || u.email || 'Google 사용자', email: u.email || '', picture: m.avatar_url || m.picture || '', meta: u.app_metadata || {} };
}

// ---------- 크레딧: 계정마다 하루 150, 한국 시간 자정에 다시 채움 (계정의 app_metadata에 기록) ----------
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const spentOf = (u: User) => (u.meta.kf_day === today() ? Number(u.meta.kf_spent) || 0 : 0);
const creditsOf = (u: User) => ({ remaining: Math.max(0, PER_DAY - spentOf(u)), max: PER_DAY });
async function setSpent(u: User, spent: number) {
  u.meta = { ...u.meta, kf_day: today(), kf_spent: spent };
  await admin.auth.admin.updateUserById(u.id, { app_metadata: { kf_day: today(), kf_spent: spent } });
}
async function spend(u: User, kind: keyof typeof COST) {
  const cost = COST[kind], spent = spentOf(u);
  if (spent + cost > PER_DAY) return { ok: false as const, error: `오늘 크레딧을 다 썼어요. 한국 시간 자정에 다시 ${PER_DAY} 크레딧이 채워져요.`, credits: creditsOf(u) };
  await setSpent(u, spent + cost);
  return { ok: true as const, cost, credits: creditsOf(u) };
}
async function refund(u: User, kind: keyof typeof COST) {
  await setSpent(u, Math.max(0, spentOf(u) - COST[kind]));
  return creditsOf(u);
}

const errText = (e: unknown, what: string) => {
  if (e instanceof Anthropic.AuthenticationError) return '서버의 API 키가 올바르지 않아요.';
  if (e instanceof Anthropic.RateLimitError) return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
  if (e instanceof Anthropic.APIError) return `AI 오류 (${e.status})`;
  console.error(what, e);
  return `${what} 중 문제가 생겼어요.`;
};

// ---------- 출발점 찾기 ----------
const SearchSchema = z.object({ results: z.array(z.object({ index: z.number().int(), reason: z.string() })) });
async function search(u: User, body: any) {
  const query = typeof body?.query === 'string' ? body.query.trim() : '';
  if (!query) return json(400, { error: '찾고 싶은 모션그래픽을 적어 주세요.' });
  if (query.length > 300) return json(400, { error: '300자 이내로 적어 주세요.' });
  const index = await getIndex();
  const paid = await spend(u, 'search');
  if (!paid.ok) return json(429, { error: paid.error, credits: paid.credits });
  try {
    const system = [{
      type: 'text' as const,
      text: `You help people find motion graphics in a library. Each line of the catalog is: number. title | tags | tools | start of the prompt.

The user describes the motion graphic they want, usually in Korean. Pick up to 12 catalog entries that best match it, most relevant first. Match on what the video shows (subject, style, motion, format), not just shared words. Partial matches count: when no entry fits every detail, return the closest ones. Return an empty list only when the request has nothing to do with motion graphics.

For each pick, give the catalog number and a one-sentence reason in Korean (해요체, under 40 characters) saying why it fits.

Catalog:
${index.catalog}`,
      cache_control: { type: 'ephemeral' as const },
    }];
    let results: { id: string; reason: string }[] = [];
    for (const effort of ['low', 'medium'] as const) {
      const r = await client.messages.parse({ model: MODEL, max_tokens: 4000, output_config: { effort, format: zodOutputFormat(SearchSchema) }, system, messages: [{ role: 'user', content: query }] });
      if (r.stop_reason === 'refusal') return json(200, { results: [], note: '이 요청으로는 찾을 수 없어요.', credits: await refund(u, 'search') });
      const p = r.parsed_output;
      if (!p) return json(502, { error: 'AI 응답을 읽지 못했어요. 다시 시도해 주세요.', credits: await refund(u, 'search') });
      const seen = new Set<number>();
      results = p.results.filter((x) => x.index >= 0 && x.index < index.ids.length && !seen.has(x.index) && seen.add(x.index)).slice(0, 12).map((x) => ({ id: index.ids[x.index], reason: x.reason }));
      if (results.length) break;
    }
    return json(200, { results, cost: paid.cost, credits: paid.credits });
  } catch (e) {
    return json(502, { error: errText(e, 'AI 검색'), credits: await refund(u, 'search') });
  }
}

// ---------- 프롬프트 고쳐 쓰기 ----------
const GenSchema = z.object({ title: z.string(), changes: z.array(z.string()), prompt: z.string() });
const GEN_SYSTEM = `You turn an existing motion-graphics prompt into a new prompt for what the user wants to make.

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
async function generate(u: User, body: any) {
  const query = typeof body?.query === 'string' ? body.query.trim() : '';
  const base = (await getMotions()).get(body?.id);
  if (!query) return json(400, { error: '만들고 싶은 모션그래픽을 적어 주세요.' });
  if (query.length > 300) return json(400, { error: '300자 이내로 적어 주세요.' });
  if (!base || base.type !== 'prompt' || !base.prompt) return json(400, { error: '출발점으로 쓸 수 없는 모션이에요.' });
  const follow = typeof body?.follow === 'string' ? body.follow.trim() : '';
  const current = typeof body?.current === 'string' ? body.current.trim() : '';
  if (follow.length > 200) return json(400, { error: '추가 요청은 200자 이내로 적어 주세요.' });
  if (follow && !current) return json(400, { error: '고칠 프롬프트가 없어요.' });
  if (current.length > 15000) return json(400, { error: '프롬프트가 너무 길어요.' });
  const paid = await spend(u, 'generate');
  if (!paid.ok) return json(429, { error: paid.error, credits: paid.credits });
  const fail = async (status: number, error: string) => json(status, { error, credits: await refund(u, 'generate') });
  try {
    const r = await client.messages.parse({
      model: MODEL, max_tokens: 12000, output_config: { effort: 'low', format: zodOutputFormat(GenSchema) }, system: GEN_SYSTEM,
      messages: [{ role: 'user', content: `<base_prompt title="${String(base.title).replace(/"/g, "'")}">\n${base.prompt}\n</base_prompt>\n\n<request>\n${query}\n</request>`
        + (follow ? `\n\n<current_prompt>\n${current}\n</current_prompt>\n\n<follow_up>\n${follow}\n</follow_up>` : '') }],
    });
    if (r.stop_reason === 'refusal') return fail(200, '이 요청으로는 프롬프트를 만들 수 없어요.');
    if (r.stop_reason === 'max_tokens') return fail(502, '프롬프트가 너무 길어 끝까지 쓰지 못했어요. 다른 출발점을 골라 보세요.');
    const out = r.parsed_output;
    if (!out?.prompt) return fail(502, 'AI 응답을 읽지 못했어요. 다시 시도해 주세요.');
    return json(200, { title: out.title, changes: out.changes.slice(0, 5), prompt: out.prompt, cost: paid.cost, credits: paid.credits });
  } catch (e) {
    return fail(502, errText(e, '프롬프트 만들기'));
  }
}

// ---------- 영상 만들기 (받는 대로 한 줄씩 흘려보냄) ----------
const RENDER_SYSTEM = `You are a senior motion designer who builds motion graphics as code.

Turn the user's prompt into ONE self-contained HTML file that plays the motion in a browser.
- Output only the HTML document, starting with <!DOCTYPE html>. No explanation, no Markdown fences.
- Vanilla HTML, CSS, SVG, Canvas 2D or WebGL. No external files, libraries, fonts or network requests of any kind.
- It starts playing by itself as soon as it loads and loops forever. Never wait for a click.
- Fill the browser window: keep the prompt's aspect ratio (16:9 if it names none), centred, letterboxed on black, crisp at any size.
- If the prompt asks the user for inputs, pick good values yourself and go.
- If the prompt asks for sound, add it with the Web Audio API, but start it only after the first click or key press (browsers block autoplay audio); the visuals must not depend on it.
- If the prompt names tools that need installing (Remotion, ffmpeg, Python and so on) or export steps, ignore them and build the same motion directly in the page.
- Follow the prompt's timing, scenes, colours and text closely. Aim for polished, professional motion: eased timing, overlap, nothing static for long.
- Make it look like a high-end studio piece, not a diagram: layered depth (foreground, midground, background), soft glows and gradients, subtle grain or texture, considered typography with clear hierarchy, and smooth camera moves between scenes.
- Draw every frame on ONE canvas (any text and UI included) so the whole piece can be screen-recorded from that canvas. Keep the frame cost low enough for a steady 60 fps.
- Before you answer, check the code for leftovers: shapes that never get cleared, lines or bars that cross the frame by mistake, text that overlaps or runs off the frame, and jumps where a scene loops.`;
const readUserKey = (body: any) => {
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  if (!key) return { key: '' };
  if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key)) return { error: 'API 키 모양이 아니에요. sk-ant-로 시작하는 키를 그대로 붙여 넣어 주세요.' };
  return { key };
};
const userKeyError = (e: unknown) => {
  if (e instanceof Anthropic.AuthenticationError) return '입력한 API 키가 올바르지 않거나 사용이 중지된 키예요.';
  if (e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) return '이 API 키로는 고른 모델을 쓸 수 없어요.';
  if (e instanceof Anthropic.RateLimitError) return '내 API 키의 사용 한도에 걸렸어요. 잠시 후 다시 시도해 주세요.';
  if (e instanceof Anthropic.APIError) return `AI 오류 (${e.status})`;
  return null;
};
async function render(u: User, body: any, req: Request) {
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) return json(400, { error: '영상으로 만들 프롬프트가 없어요.' });
  if (prompt.length > 15000) return json(400, { error: '프롬프트가 너무 길어요 (15,000자까지).' });
  const own = readUserKey(body);
  if ('error' in own) return json(400, { error: own.error });
  const model = own.key ? body.model : RENDER_MODEL;
  const pick = own.key ? body.effort : 'auto';
  if (!USER_MODELS.includes(model) || !USER_EFFORTS.includes(pick)) return json(400, { error: '모델이나 노력 정도 값이 올바르지 않아요.' });
  // 제한 시간이 짧아서 자동일 때는 가볍게(low) 만든다
  const effort = pick === 'auto' ? 'low' : pick;
  let paid: { cost: number; credits: unknown };
  if (own.key) paid = { cost: 0, credits: null };
  else {
    const p = await spend(u, 'render');
    if (!p.ok) return json(429, { error: p.error, credits: p.credits });
    paid = p;
  }
  const api = own.key ? new Anthropic({ apiKey: own.key, maxRetries: 1 }) : client;
  const enc = new TextEncoder();
  const ctrl = new AbortController();
  req.signal.addEventListener('abort', () => ctrl.abort());
  const stream = new ReadableStream({
    async start(c) {
      let closed = false, ok = false, timedOut = false;
      const send = (o: unknown) => { if (!closed) try { c.enqueue(enc.encode(`${JSON.stringify(o)}\n`)); } catch { closed = true; } };
      const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, RENDER_MAX_SECONDS * 1000);
      const ping = setInterval(() => send({ t: 'ping' }), 10000);
      send({ t: 'start', cost: paid.cost, credits: paid.credits, model, effort, own: !!own.key });
      try {
        const s = api.messages.stream({ model, max_tokens: 32000, output_config: { effort }, system: RENDER_SYSTEM, messages: [{ role: 'user', content: prompt }] }, { signal: ctrl.signal });
        s.on('streamEvent', (ev: any) => { if (ev.type === 'content_block_start' && ev.content_block.type === 'thinking') send({ t: 'think' }); });
        s.on('text', (d: string) => send({ t: 'text', d }));
        const msg = await s.finalMessage();
        if (msg.stop_reason === 'refusal') throw new Error('이 프롬프트로는 영상을 만들 수 없어요.');
        if (msg.stop_reason === 'max_tokens') throw new Error('영상 코드가 너무 길어 끝까지 만들지 못했어요. 프롬프트를 조금 줄여 다시 시도해 보세요.');
        const text = msg.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
        const html = text.match(/<!DOCTYPE html>[\s\S]*<\/html>/i)?.[0];
        if (!html) throw new Error('AI가 HTML 파일을 끝까지 쓰지 않았어요. 다시 시도해 주세요.');
        send({ t: 'done', html });
        ok = true;
      } catch (e: any) {
        let m = e?.message || '';
        if (timedOut) m = '웹 주소판은 2분 안에 끝나야 해서 멈췄어요. 프롬프트를 짧게 줄여 다시 시도해 보세요.';
        else if (own.key && userKeyError(e)) m = userKeyError(e)!;
        else if (!/[가-힣]/.test(m)) m = errText(e, '영상 만들기');
        send({ t: 'error', error: m });
      } finally {
        clearTimeout(timer);
        clearInterval(ping);
        if (!ok && !req.signal.aborted && !own.key) send({ t: 'refund', credits: await refund(u, 'render') });
        if (!closed) try { c.close(); } catch { /* 이미 닫힘 */ }
      }
    },
    cancel() { ctrl.abort(); },
  });
  return new Response(stream, { status: 200, headers: { ...CORS, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// ---------- 내 API 키 확인 ----------
async function keyCheck(body: any) {
  const own = readUserKey(body);
  if ('error' in own) return json(400, { ok: false, error: own.error });
  if (!own.key) return json(400, { ok: false, error: 'API 키를 넣어 주세요.' });
  try {
    const ids: string[] = [];
    for await (const m of new Anthropic({ apiKey: own.key, maxRetries: 1 }).models.list({ limit: 100 })) ids.push(m.id);
    const models = USER_MODELS.filter((id) => ids.includes(id));
    if (!models.length) return json(200, { ok: false, error: '키는 맞지만 이 사이트에서 고를 수 있는 모델(Sonnet·Opus·Haiku 5.5)을 쓸 수 없는 키예요.' });
    return json(200, { ok: true, models });
  } catch (e) {
    return json(200, { ok: false, error: userKeyError(e) || '키를 확인하는 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'POST만 받아요.' });
  const body = await req.json().catch(() => ({}));
  const u = await getUser(req);
  if (body?.action === 'me') {
    return json(200, { user: u && { sub: u.sub, name: u.name, email: u.email, picture: u.picture }, credits: u ? creditsOf(u) : null, cost: COST, perDay: PER_DAY });
  }
  if (!u) return json(401, { error: 'Google 계정으로 로그인하면 쓸 수 있어요.', login: true });
  if (!API_KEY && body?.action !== 'key-check' && !(body?.action === 'render' && body?.key)) return json(503, { error: '서버에 Claude API 키가 설정되지 않았어요.' });
  switch (body?.action) {
    case 'search': return search(u, body);
    case 'generate': return generate(u, body);
    case 'render': return render(u, body, req);
    case 'key-check': return keyCheck(body);
    default: return json(400, { error: '알 수 없는 요청이에요.' });
  }
});
