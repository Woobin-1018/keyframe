// 크레딧: 로그인한 사람(Google 계정)마다 하루 크레딧을 주고, AI를 부를 때마다 깎는다.
// API 키 비용이 무한정 나가지 않게 막는 장치. 한국 시간 자정에 다시 채워진다.
//
//   출발점 찾기(/api/search)      2 크레딧  (Opus 1번)
//   프롬프트 고쳐 쓰기(/api/generate) 8 크레딧  (Opus 1번)
//   → 프롬프트 1개 만들기 = 10 크레딧, 하루 150 크레딧이면 15개 (이어서 고치기도 8 크레딧)
//   바로 영상 만들기(/api/render)  20 크레딧  (Sonnet 5.5 1번, 짧은 프롬프트 약 $0.03, 긴 설계서는 더)
//
// 값은 .env.local에서 바꿀 수 있다: CREDITS_PER_DAY, CREDIT_COST_SEARCH, CREDIT_COST_GENERATE, CREDIT_COST_RENDER
// 사이트 전체로도 하루 호출 수 상한을 둔다: LIMIT_SEARCH_TOTAL_PER_DAY, LIMIT_GENERATE_TOTAL_PER_DAY, LIMIT_RENDER_TOTAL_PER_DAY
// 짧은 시간에 몰아서 부르는 것도 막는다: 한 사람이 1분에 BURST_PER_MINUTE번까지 (기본 8)
//
// 저장 위치
// - Upstash Redis 주소·토큰이 환경 변수에 있으면 거기에 센다 (서버가 여러 개여도, 다시 켜져도 정확).
//   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN 또는 KV_REST_API_URL / KV_REST_API_TOKEN
// - 없으면 서버 메모리에 센다 (서버를 다시 켜면 모두 다시 채워짐).
import { createHash } from 'node:crypto';

const num = (name, fallback) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
export const CREDITS = {
  perDay: num('CREDITS_PER_DAY', 150),
  cost: { search: num('CREDIT_COST_SEARCH', 2), generate: num('CREDIT_COST_GENERATE', 8), render: num('CREDIT_COST_RENDER', 20) },
};
const TOTAL = {
  search: num('LIMIT_SEARCH_TOTAL_PER_DAY', 50), // Opus 첫 검색은 약 $0.42라 낮게 둔다
  generate: num('LIMIT_GENERATE_TOTAL_PER_DAY', 300),
  render: num('LIMIT_RENDER_TOTAL_PER_DAY', 30),
};
const BURST = num('BURST_PER_MINUTE', 8);
const KIND_NAME = { search: '출발점 찾기', generate: '프롬프트 고쳐 쓰기', render: '바로 영상 만들기' };

// 한국 시간 날짜 (예: 2026-12-08)
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 계정 id는 그대로 쓰지 않고 한 방향으로 바꾼 값만 키로 쓴다
const userKey = (user) => createHash('sha256').update(`${user.sub}|${process.env.LIMIT_SALT || 'motion-wiki'}`).digest('hex').slice(0, 24);

const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
async function redis(commands) {
  const res = await fetch(`${redisUrl.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${redisToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return (await res.json()).map((r) => r.result);
}

const memory = new Map();
let memoryDay = today();
function freshMemory() {
  const day = today();
  if (memoryDay !== day) { memory.clear(); memoryDay = day; }
}
// key를 by만큼 올리고 올린 뒤의 값을 돌려준다 (by가 음수면 내림)
async function add(key, by, ttl = 60 * 60 * 26) {
  if (redisUrl && redisToken) {
    const [v] = await redis([['INCRBY', key, by], ['EXPIRE', key, ttl]]);
    return Number(v);
  }
  freshMemory();
  const v = (memory.get(key) || 0) + by;
  memory.set(key, v);
  return v;
}
async function read(key) {
  if (redisUrl && redisToken) return Number((await redis([['GET', key]]))[0]) || 0;
  freshMemory();
  return memory.get(key) || 0;
}

const spentKey = (user) => `mw:credits:${today()}:${userKey(user)}`;

/** 오늘 남은 크레딧 { remaining, max } */
export async function peekCredits(user) {
  try {
    const spent = await read(spentKey(user));
    return { remaining: Math.max(0, CREDITS.perDay - spent), max: CREDITS.perDay };
  } catch (err) {
    console.error('[credits]', err.message);
    return { remaining: null, max: CREDITS.perDay };
  }
}

/**
 * kind('search' | 'generate') 한 번에 드는 크레딧을 쓴다.
 * 모자라면 { ok: false, error, credits }, 아니면 { ok: true, credits: { remaining, max } }.
 */
// 크레딧을 쓰지 않는 요청(내 API 키로 만들기, 키 확인)도 1분 몰아치기만은 막는다
export async function checkBurst(user) {
  try {
    const minute = Math.floor(Date.now() / 60000);
    return (await add(`mw:burst:${minute}:${userKey(user)}`, 1, 120)) <= BURST;
  } catch { return true; }
}

export async function spendCredits(user, kind) {
  const cost = CREDITS.cost[kind];
  const key = spentKey(user);
  try {
    // 1분 단위 칸마다 몇 번 불렀는지 센다. 넘으면 크레딧을 쓰지 않고 거절한다.
    const minute = Math.floor(Date.now() / 60000);
    const calls = await add(`mw:burst:${minute}:${userKey(user)}`, 1, 120);
    if (calls > BURST) {
      return { ok: false, error: '너무 빨리 여러 번 요청했어요. 1분쯤 뒤에 다시 시도해 주세요.', credits: await peekCredits(user) };
    }
    const spent = await add(key, cost);
    if (spent > CREDITS.perDay) {
      const back = await add(key, -cost); // 쓰지 않은 것으로 되돌린다
      return {
        ok: false,
        error: `크레딧이 모자라요. ${KIND_NAME[kind]}에 ${cost} 크레딧이 필요한데 ${Math.max(0, CREDITS.perDay - back)} 크레딧 남았어요. 내일 0시에 다시 ${CREDITS.perDay} 크레딧이 채워져요.`,
        credits: { remaining: Math.max(0, CREDITS.perDay - back), max: CREDITS.perDay },
      };
    }
    const all = await add(`mw:${kind}:${today()}:all`, 1);
    if (all > TOTAL[kind]) {
      await add(key, -cost);
      return { ok: false, error: '오늘 사이트 전체 사용량이 다 찼어요. 내일 다시 이용해 주세요. 둘러보기와 원본 프롬프트 복사는 계속 쓸 수 있어요.' };
    }
    return { ok: true, cost, credits: { remaining: CREDITS.perDay - spent, max: CREDITS.perDay } };
  } catch (err) {
    // 저장소가 잠깐 안 될 때 서비스 전체를 막지는 않는다
    console.error('[credits]', err.message);
    return { ok: true, cost, credits: { remaining: null, max: CREDITS.perDay } };
  }
}

/** 한 사람이 바로 영상 만들기를 동시에 두 개 돌리지 못하게 잠근다. 잠갔으면 true. 10분 뒤 저절로 풀린다. */
export async function lockRender(user) {
  const key = `mw:render-lock:${userKey(user)}`;
  try {
    if (redisUrl && redisToken) return (await redis([['SET', key, '1', 'NX', 'EX', 600]]))[0] === 'OK';
    const until = memory.get(key) || 0;
    if (until > Date.now()) return false;
    memory.set(key, Date.now() + 600e3);
    return true;
  } catch (err) {
    console.error('[credits]', err.message);
    return true;
  }
}
export async function unlockRender(user) {
  const key = `mw:render-lock:${userKey(user)}`;
  try {
    if (redisUrl && redisToken) await redis([['DEL', key]]);
    else memory.delete(key);
  } catch {}
}

/** AI 호출이 실패했을 때 쓴 크레딧을 돌려준다 */
export async function refundCredits(user, kind) {
  try {
    const left = CREDITS.perDay - await add(spentKey(user), -CREDITS.cost[kind]);
    return { remaining: Math.min(CREDITS.perDay, left), max: CREDITS.perDay };
  } catch (err) {
    console.error('[credits]', err.message);
    return null;
  }
}
