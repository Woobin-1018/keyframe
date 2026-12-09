// Keyframe(모션 그래픽 생성기) 화면 동작.
// 만들기: /api/search로 가장 비슷한 실제 모션(출발점)을 찾고, /api/generate로 그 프롬프트를 요청대로 고쳐 쓴다.
// 데이터: 처음에는 가벼운 data/cards.json(카드에 필요한 것만)으로 화면을 그리고,
//   프롬프트 본문이 든 data/motions.json과 data/ko.json(한국어 요약·번역)은 뒤이어 받아 채운다(needFull).
//   data/comparisons.json(원본 vs 수정, 없으면 숨김)
import { setupTools } from './shared.js';

// 웹 주소판(GitHub Pages처럼 서버 없는 곳): 로그인·AI 기능 없이 둘러보기·보관함만 쓴다
const FILE = location.protocol === 'file:'; // 제출용 한 파일(HTML)로 열었을 때
// 웹 주소판(github.io): 내 컴퓨터 서버 대신 Supabase(로그인 + 서버 함수 keyframe)를 쓴다. 시험: 주소에 ?cloud
const CLOUD = !FILE && (/\.github\.io$/.test(location.hostname) || new URLSearchParams(location.search).has('cloud'));
// 서버 없이 둘러보기만: 제출용 한 파일, 또는 시험용 ?static
const STATIC = FILE || (!CLOUD && new URLSearchParams(location.search).has('static'));
const SB = { url: 'https://xcixnpvpbavvldklqynf.supabase.co', key: 'sb_publishable_fIyGL4O7ABjGQJaFPaolAA_WJ0VPtCo' };
const FN = `${SB.url}/functions/v1/keyframe`;
let sbP = null;
const sb = () => (sbP ||= import('https://esm.sh/@supabase/supabase-js@2').then(({ createClient }) => createClient(SB.url, SB.key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } })));
const sbToken = async () => (await (await sb()).auth.getSession()).data.session?.access_token || '';
// 서버 함수 부르기: /api/search → { action: 'search', ... }
async function cloudFetch(action, body = {}, signal) {
  const token = await sbToken();
  return fetch(FN, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', apikey: SB.key, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ action, ...body }) });
}
const apiFetch = (url, body, signal) => (CLOUD
  ? cloudFetch(url.replace(/^\/api\//, ''), body, signal)
  : fetch(url, { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
const REPO = 'https://github.com/Woobin-1018/keyframe';
const WEB = 'https://woobin-1018.github.io/keyframe/';
const ASSET = FILE ? WEB : ''; // 한 파일판은 예시 파일을 웹 주소에서 받는다
// X 영상 서버는 다른 사이트 주소(리퍼러)가 붙은 요청을 막으므로, 서버 없이 틀 때는 리퍼러를 보내지 않는다
if (STATIC || CLOUD) document.head.append(Object.assign(document.createElement('meta'), { name: 'referrer', content: 'no-referrer' }));
const PAGE = 24;
const TAG_KO = {
  'product-ui': '제품 UI', phone: '휴대폰', charts: '차트', diagrams: '도표', 'kinetic-type': '키네틱 타이포',
  shapes: '도형', particles: '파티클', characters: '캐릭터', photos: '사진', music: '음악', code: '코드',
  '3d': '3D', film: '단편 영상',
};
// 항목을 모아 온 곳 (원본 페이지 링크 이름)
const SOURCE_NAME = { motif: 'motif' };
const sourceName = (m) => SOURCE_NAME[m.source] || 'Prompt Motion';
const nAll = () => (state.all?.length || 0).toLocaleString('ko-KR');
const tagName = (t) => TAG_KO[t.slug] || t.name;
const RATIO_KO = { wide: '가로', tall: '세로', square: '정사각' };

// ---------- 아이콘 (선 굵기 2, 24칸) ----------
const ICONS = {
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  external: '<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 4h8.5A1.5 1.5 0 0 1 15 5.5V6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  film: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9h17M3.5 15h17M8 4.5v4.5M16 4.5v4.5M8 15v4.5M16 15v4.5"/><path d="m10.5 10.6 3 1.4-3 1.4z" fill="currentColor"/>',
  wand: '<path d="m4 20 11-11M13.5 6.5l4 4"/><path d="M17 3v3M15.5 4.5h3M20 8v2.5M18.8 9.2h2.5M9 3.5v2M8 4.5h2"/>',
  key: '<circle cx="8" cy="15" r="3.8"/><path d="m10.8 12.3 8.2-8.2M16 7l2.5 2.5M13.5 9.5 15.5 11.5"/>',
  spinner: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5"/>',
  chat: '<path d="M4.5 6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-5.5 4z"/>',
  terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m7 9.5 3 2.5-3 2.5M12.5 15h4.5"/>',
  spin: '<path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"/>',
  sparkle: '<path d="M11 3.5 12.9 9l5.6 2-5.6 2L11 18.5 9.1 13l-5.6-2 5.6-2z"/><path d="M18.5 15.5v4M16.5 17.5h4"/>',
  split: '<rect x="3.5" y="5" width="7.5" height="14" rx="1.5"/><rect x="13" y="5" width="7.5" height="14" rx="1.5"/>',
  redo: '<path d="M19 8.5A7.5 7.5 0 1 0 19.5 14"/><path d="M19.5 4v4.5H15"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5V9H8"/><path d="M12 7.5V12l3 2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2A3.3 3.3 0 0 0 12 7.8c-1.7 0-3 1-3 2.2 0 3 6 1.6 6 4.4 0 1.2-1.3 2.2-3 2.2a3.4 3.4 0 0 1-2.9-1.4M12 6v1.8M12 16.6v1.8"/>',
  logout: '<path d="M14 4.5h3.5A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 16.5 5.5 12 10 7.5M5.5 12H15"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  // 로고: 타임라인 위 키프레임(마름모)
  keyframe: '<path d="M2.5 12h3.5M18 12h3.5" opacity=".55"/><path d="M12 5.2 18.8 12 12 18.8 5.2 12z" fill="currentColor" stroke="none"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>',
  expand: '<path d="M4.5 9.5v-5h5M19.5 9.5v-5h-5M4.5 14.5v5h5M19.5 14.5v5h-5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7M6.5 7l1 12a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-12"/>',
};
const icon = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const paintIcons = (root = document) => root.querySelectorAll('[data-i]').forEach((el) => {
  if (el.dataset.painted) return;
  el.dataset.painted = '1';
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.i, +el.dataset.s || 18));
});

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const grid = $('#grid');
const statusEl = $('#status');
const moreBtn = $('#more');
const findInput = $('#q');
const makeForm = $('#make-form');
const req = $('#req');
const goBtn = $('#go');
const resultEl = $('#result');
const dialog = $('#detail');
const box = $('#detail-body');

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`mw:${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`mw:${k}`, JSON.stringify(v)); } catch {} },
};
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = matchMedia('(hover: hover)').matches;

const state = {
  all: [], byId: new Map(),
  tag: null, need: '', ratio: 'all', view: 'all', query: '', shown: PAGE,
  favs: new Set(store.get('favs', [])),
  recent: store.get('recent', []),
  nav: [], current: null, ptab: 'en',
  // 화면 전환: 지금 화면, 상세 창을 열며 주소를 쌓았는지, 상세 창을 닫은 뒤 갈 화면
  route: null, detailPushed: false, afterClose: null, scroll: {},
  // 내가 만든 프롬프트 기록: 로그인한 계정별로 이 브라우저에 저장 (최근 것이 앞). 로그아웃하면 비운다.
  history: [],
  // 로그인: Google 클라이언트 ID(서버 설정), 로그인한 사람, 남은 크레딧, 한 번에 드는 크레딧
  auth: { ready: false, clientId: '', user: null, credits: null, cost: { search: 2, generate: 8 }, perDay: 150, contact: 'kevinjo1018@hufs.ac.kr' },
  // 만들기: 요청, 출발점 후보, 지금 출발점, 고정한 출발점, 결과, 진행 단계
  make: { query: '', picks: [], base: null, lock: null, out: null, stage: null, error: '', limited: false, busy: false, cache: new Map() },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => n.toLocaleString('ko-KR');

function toast(msg) {
  const t = $('#toast');
  t.innerHTML = `<i>${icon('check', 13)}</i>${esc(msg)}`;
  t.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('on'), 2000);
}

async function copy(text, label = '복사했어요') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast(label);
}

const smooth = () => (reduceMotion ? 'auto' : 'smooth');

// ---------- 항목마다 미리 계산해 두는 값 ----------
function ratioOf(m) {
  if (!m.width || !m.height) return 'wide';
  const r = m.width / m.height;
  return r > 1.2 ? 'wide' : r < 0.85 ? 'tall' : 'square';
}
// cards.json 항목에는 프롬프트 본문 대신 길이(pl)와 필요한 도구(tools)만 들어 있다
function lengthOf(m) {
  const n = m.prompt != null ? m.prompt.length : m.pl || 0;
  return { n, label: n < 300 ? '짧음' : n >= 2000 ? '설계서' : '보통' };
}
function setupOf(m) {
  if (m.type === 'skill') return { kind: 'skill', tools: [] };
  const tools = m.prompt != null ? setupTools(m) : m.tools || [];
  return { kind: tools.length ? 'setup' : 'easy', tools };
}
const hayOf = (m) => [m.origTitle || m.title, m.title, m.creator.name, m.creator.handle, m.stack, ...m.tags.flatMap((t) => [t.name, tagName(t)]),
  m.prompt || '', m.skill?.description || '', m.ko?.summary || '', m.ko?.translation || ''].join(' ').toLowerCase();
// X 영상은 다른 사이트에서 바로 틀 수 없어서 우리 서버(api/video.js)를 거쳐 받는다 (웹 주소판은 리퍼러 없이 바로)
const playable = (url) => (!STATIC && !CLOUD && /^https:\/\/video\.twimg\.com\//.test(url || '') ? `/api/video?u=${encodeURIComponent(url)}` : url);
function prepare(m, ko) {
  const k = ko[m.id] || null;
  const p = {
    ...m,
    title: k?.title || m.kt || m.title,
    origTitle: m.title,
    video: playable(m.video),
    ko: k,
    _ratio: ratioOf(m),
    _len: lengthOf(m),
    _setup: setupOf(m),
    _cat: m.tags.map(tagName).join(' · '),
  };
  p._hay = hayOf(p);
  return p;
}
const canBase = (m) => m?.type === 'prompt' && (m.prompt != null ? !!m.prompt : m.pl > 0);

// 프롬프트 본문·번역을 뒤이어 받아 이미 만든 항목에 채운다. 한 번만 받는다.
let fullP = null;
function needFull() {
  if (state.fullReady) return Promise.resolve();
  fullP ||= Promise.all([
    fetch('data/motions.json').then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
    getJSON('data/ko.json', {}),
  ]).then(([motions, ko]) => {
    for (const f of motions) {
      const m = state.byId.get(f.id);
      if (!m) continue;
      m.prompt = f.prompt;
      m.skill = f.skill;
      m.ko = ko[f.id] || null;
      m._len = lengthOf(m);
      m._setup = setupOf(m);
      m._hay = hayOf(m);
    }
    state.fullReady = true;
    if (state.query) render(); // 프롬프트 본문까지 검색되게 다시 거른다
  }).catch((err) => { fullP = null; throw err; });
  return fullP;
}

// ---------- 썸네일: 마우스를 올리면 그때 영상을 불러와 재생 (미리 받지 않아 원본 서버 부담을 줄임) ----------
// [data-hp] 안의 .ph[data-v]가 대상. 카드, 비슷한 모션, 출발점, 다른 출발점 모두 같은 방식.
const phHTML = (m) => `<div class="ph${m._ratio !== 'wide' ? ' fit' : ''}"${m.video ? ` data-v="${esc(m.video)}"` : ''}>${m.poster ? `<img src="${esc(m.poster)}" alt="" loading="lazy" decoding="async">` : ''}`;

function playIn(host) {
  const ph = $('.ph[data-v]', host);
  if (!ph) return;
  let v = $('video', ph);
  if (!v) {
    v = Object.assign(document.createElement('video'), { src: ph.dataset.v, muted: true, loop: true, playsInline: true, preload: 'auto' });
    v.addEventListener('playing', () => { v.classList.add('playing'); ph.classList.add('on'); });
    v.addEventListener('error', () => v.remove(), { once: true });
    const img = $('img', ph);
    img ? img.after(v) : ph.prepend(v);
  }
  v.play().catch(() => {});
}
function stopIn(host) {
  // 멈추면 영상을 숨기고 처음으로 되감아 원래 썸네일이 다시 보이게 한다
  const v = $('.ph video', host);
  if (!v) return;
  v.pause();
  v.classList.remove('playing');
  v.closest('.ph')?.classList.remove('on');
  try { v.currentTime = 0; } catch {}
}
document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch') return;
  const host = e.target.closest('[data-hp]');
  if (host && !host.contains(e.relatedTarget)) playIn(host);
});
document.addEventListener('pointerout', (e) => {
  const host = e.target.closest('[data-hp]');
  if (host && !host.contains(e.relatedTarget)) stopIn(host);
});
// 마우스가 없는 휴대폰: 화면에 거의 다 들어온 썸네일을 재생
const touchIO = !canHover && !reduceMotion && 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => entries.forEach((en) => (en.isIntersecting ? playIn(en.target) : stopIn(en.target))), { threshold: 0.85 })
  : null;
function watchTouch(root) {
  if (!touchIO) return;
  $$('[data-hp]', root).forEach((el) => { if (!el.dataset.io) { el.dataset.io = '1'; touchIO.observe(el); } });
}

// ---------- 둘러보기 목록 ----------
function baseList() {
  let list;
  if (state.view === 'favs') list = state.all.filter((m) => state.favs.has(m.id));
  else if (state.view === 'recent') list = state.recent.map((id) => state.byId.get(id)).filter(Boolean);
  else list = state.all;
  const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) list = list.filter((m) => words.every((w) => m._hay.includes(w)));
  return list;
}
function currentList() {
  let list = baseList();
  if (state.tag) list = list.filter((m) => m.tags.some((t) => t.slug === state.tag));
  if (state.need) list = list.filter((m) => m._setup.kind === state.need);
  if (state.ratio !== 'all') list = list.filter((m) => m._ratio === state.ratio);
  return list;
}

function cardHTML(m) {
  const top = m.type === 'skill' ? '스킬' : m._ratio !== 'wide' ? RATIO_KO[m._ratio] : '';
  const bottom = m._setup.kind === 'setup' ? `${m._setup.tools[0]} 필요` : '';
  const fav = state.favs.has(m.id);
  return `
    <article class="card" data-id="${esc(m.id)}" data-hp>
      <button class="cbtn" aria-label="${esc(m.title)} 자세히 보기">
        ${phHTML(m)}
          ${top ? `<span class="pill t">${top}</span>` : ''}
          ${bottom ? `<span class="pill b">${esc(bottom)}</span>` : ''}
        </div>
        <div class="cb" title="${esc(m.title)}"><b>${esc(m.title)}</b><small>${esc(m._cat || '기타')} · @${esc(m.creator.handle)}</small></div>
      </button>
      <button class="hv${fav ? ' on' : ''}" aria-pressed="${fav}" aria-label="${fav ? '보관함에서 빼기' : '보관함에 담기'}">${icon('heart', 18)}</button>
    </article>`;
}

function render() {
  const list = currentList();
  $('#lib-count').textContent = fmt(list.length);
  grid.innerHTML = list.length ? list.slice(0, state.shown).map(cardHTML).join('') : emptyHTML();
  moreBtn.hidden = list.length <= state.shown;
  moreBtn.textContent = `더 보기 · ${fmt(list.length - Math.min(state.shown, list.length))}개 남음`;
  bindImageErrors(grid);
  watchTouch(grid);
}

function emptyHTML() {
  let b, p, btn = '';
  if (state.view === 'favs' && !state.favs.size) { b = '아직 담은 모션이 없어요'; p = '카드 오른쪽 위 하트를 누르면 여기에 모여요.'; }
  else if (state.view === 'recent' && !state.recent.length) { b = '아직 본 모션이 없어요'; p = '카드를 눌러 자세히 보면 여기에 남아요.'; }
  else if (state.query) { b = `“${esc(state.query)}”가 들어간 모션이 없어요`; p = '찾는 모습을 말로 설명하면 만들기에서 가장 비슷한 모션을 찾아 드려요.'; btn = '<button class="btn line" data-reset>조건 모두 풀기</button> <a class="btn line" href="#/home">만들기로 가기</a>'; }
  else { b = '조건에 맞는 모션이 없어요'; p = '카테고리나 환경, 비율 조건을 풀어 보세요.'; btn = '<button class="btn line" data-reset>조건 모두 풀기</button>'; }
  return `<div class="empty"><div class="ei">${icon('search', 22)}</div><b>${b}</b><p>${p}</p>${btn}</div>`;
}

function showError(msg) {
  statusEl.innerHTML = `<span>${esc(msg)}</span>`;
  statusEl.hidden = false;
}

// 포스터 이미지가 깨지면 빈 칸 대신 안내 문구를 보여 준다.
function bindImageErrors(root = document) {
  $$('.ph img', root).forEach((img) => {
    if (img.dataset.bound) return;
    img.dataset.bound = '1';
    img.addEventListener('error', () => { img.closest('.ph').classList.add('broken'); img.remove(); }, { once: true });
  });
}

// ---------- 카테고리·보기·필터 ----------
addEventListener('scroll', () => openMore(false), { passive: true });
addEventListener('resize', () => openMore(false));
// 카테고리: 많은 순으로 위 5개만 줄에 두고, 나머지는 '더 보기' 메뉴에
const TOP_TAGS = 5;
let moreTags = [];
// 머리 막대의 backdrop-filter가 fixed 위치를 막대 기준으로 바꾸므로, 메뉴는 body 바로 아래에 둔다
document.body.append($('#tag-more'));
function renderCategories() {
  const counts = new Map();
  for (const m of state.all) for (const t of m.tags) counts.set(t.slug, { t, n: (counts.get(t.slug)?.n || 0) + 1 });
  const sorted = [...counts.values()].sort((a, b) => b.n - a.n);
  const chip = ({ t, n }) => `<button class="ct2" data-tag="${esc(t.slug)}">${esc(tagName(t))}<em>${n}</em></button>`;
  moreTags = sorted.slice(TOP_TAGS);
  $('#tag-tabs').innerHTML = `<button class="ct2 on" data-tag="">전체<em>${state.all.length}</em></button>` +
    sorted.slice(0, TOP_TAGS).map(chip).join('') +
    (moreTags.length ? `<button class="ct2 more" type="button" id="more-btn" aria-haspopup="menu" aria-expanded="false"><span>더 보기</span>${icon('down', 14)}</button>` : '');
  $('#tag-more').innerHTML = moreTags.map(({ t, n }) => `<button type="button" role="menuitemradio" data-tag="${esc(t.slug)}">${esc(tagName(t))}<em>${n}</em></button>`).join('');
}
function openMore(open) {
  const pop = $('#tag-more'), btn = $('#more-btn');
  if (!btn) return;
  if (open) {
    const r = btn.getBoundingClientRect();
    pop.hidden = false;
    pop.style.top = `${r.bottom + 6}px`;
    pop.style.left = `${Math.min(r.left, innerWidth - pop.offsetWidth - 12)}px`;
  } else pop.hidden = true;
  btn.setAttribute('aria-expanded', String(open));
}
function syncNav() {
  $$('#tag-tabs [data-tag]').forEach((b) => b.classList.toggle('on', (b.dataset.tag || null) === state.tag));
  // 메뉴 안 카테고리를 고르면 '더 보기' 자리에 그 이름이 보인다
  const picked = moreTags.find(({ t }) => t.slug === state.tag);
  $$('#tag-more [data-tag]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tag === state.tag)));
  const mb = $('#more-btn');
  if (mb) {
    mb.classList.toggle('on', !!picked);
    $('span', mb).textContent = picked ? tagName(picked.t) : '더 보기';
  }
  $$('#view [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === state.view));
  $$('.n-favs').forEach((el) => { el.textContent = state.favs.size; });
}
function setTag(slug) {
  state.tag = slug || null;
  state.shown = PAGE;
  syncNav();
  render();
  $('#tag-tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (scrollY > 0) scrollTo({ top: 0, behavior: smooth() });
}
function setView(view) {
  state.view = view;
  state.shown = PAGE;
  syncNav();
  render();
}
function resetFilters() {
  state.tag = null; state.need = ''; state.ratio = 'all'; state.query = ''; state.view = 'all';
  $('#need').value = ''; $('#ratio').value = 'all'; findInput.value = '';
  syncNav();
  render();
}

function toggleFav(id) {
  const on = !state.favs.has(id);
  on ? state.favs.add(id) : state.favs.delete(id);
  store.set('favs', [...state.favs]);
  syncNav();
  $$(`[data-fav="${CSS.escape(id)}"], .card[data-id="${CSS.escape(id)}"] .hv`).forEach((b) => {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', on ? '보관함에서 빼기' : '보관함에 담기');
  });
  toast(on ? '보관함에 담았어요' : '보관함에서 뺐어요');
  if (state.view === 'favs' && !dialog.open) render();
}

grid.addEventListener('click', (e) => {
  if (e.target.closest('[data-reset]')) return resetFilters();
  const card = e.target.closest('.card');
  if (!card) return;
  if (e.target.closest('.hv')) return toggleFav(card.dataset.id);
  if (e.target.closest('.cbtn')) openDetail(card.dataset.id, { list: currentList() });
});
document.addEventListener('click', (e) => {
  if (e.target.closest('#more-btn')) return openMore($('#tag-more').hidden);
  const tag = e.target.closest('#tag-tabs [data-tag], #tag-more [data-tag]');
  if (!e.target.closest('#tag-more')) openMore(false);
  if (tag) { openMore(false); return setTag(tag.dataset.tag); }
  const view = e.target.closest('#view [data-view]');
  if (view) return setView(view.dataset.view);
  if (e.target.closest('.theme')) return toggleTheme();
  if (e.target.closest('[data-about]')) return $('#about').showModal();
  if (e.target.closest('[data-about-close]')) return $('#about').close();
  if (e.target.closest('[data-login]')) return openLogin();
  // 내 기록: 열기·복사·지우기 (기록 화면과 요청 칸 아래 목록 모두)
  const hopen = e.target.closest('[data-hopen]');
  if (hopen) return openHistory(hopen.dataset.hopen);
  const hcopy = e.target.closest('[data-hcopy]');
  if (hcopy) { const h = state.history.find((x) => x.key === hcopy.dataset.hcopy); return h && copy(h.prompt, '내 프롬프트를 복사했어요'); }
  const hdel = e.target.closest('[data-hdel]');
  if (hdel) return removeHistory(hdel.dataset.hdel);
  // 홈의 '추천 모션' 카드
  const hp = e.target.closest('#home-picks [data-open]');
  if (hp) return openDetail(hp.dataset.open, { list: $$('#home-picks [data-open]').map((b) => state.byId.get(b.dataset.open)).filter(Boolean) });
});
$('[data-edit]').addEventListener('click', () => { goRoute('home'); req.focus({ preventScroll: true }); req.select(); });
$$('[data-new]').forEach((b) => b.addEventListener('click', () => {
  if (state.make.busy) return;
  req.value = ''; updateCount();
  state.make.lock = null; renderLock();
  goRoute('home');
  scrollTo({ top: 0, behavior: smooth() });
  req.focus({ preventScroll: true });
}));
$('#about').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#need').addEventListener('change', (e) => { state.need = e.target.value; state.shown = PAGE; render(); });
$('#ratio').addEventListener('change', (e) => { state.ratio = e.target.value; state.shown = PAGE; render(); });
let findTimer;
findInput.addEventListener('input', () => {
  clearTimeout(findTimer);
  findTimer = setTimeout(() => { state.query = findInput.value.trim(); state.shown = PAGE; render(); }, 120);
});
moreBtn.addEventListener('click', () => { state.shown += PAGE; render(); });

// ---------- 테마 ----------
function paintTheme() {
  const light = document.documentElement.dataset.theme === 'light';
  $$('.theme').forEach((b) => {
    b.innerHTML = icon(light ? 'moon' : 'sun', 18);
    b.setAttribute('aria-label', light ? '어두운 화면으로 바꾸기' : '밝은 화면으로 바꾸기');
  });
}
function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  store.set('theme', next);
  paintTheme();
}

// ---------- 만들기 ----------
async function postJSON(url, body) {
  const res = await apiFetch(url, body);
  const data = await res.json().catch(() => ({}));
  if (data.credits) setCredits(data.credits);
  if (res.status === 401 && data.login) { signedOut(); openLogin(); }
  if (!res.ok || data.error) throw Object.assign(new Error(data.error || `서버 오류 (${res.status})`), { status: res.status });
  return data;
}

// ---------- 로그인 (Google) · 크레딧 ----------
const loginDlg = $('#login');
const acctDlg = $('#acct');
const makeCost = () => state.auth.cost.search + state.auth.cost.generate;
const histKey = () => `history:${state.auth.user?.sub}`;

async function loadAuth() {
  if (CLOUD) {
    try {
      const c = await sb();
      // Google 로그인에서 돌아온 경우: 받은 코드로 로그인을 마치고, 주소를 원래 보던 화면으로 되돌린다
      if (new URLSearchParams(location.search).has('code')) {
        await c.auth.getSession();
        let back = '';
        try { back = sessionStorage.getItem('kf:back') || ''; sessionStorage.removeItem('kf:back'); } catch {}
        history.replaceState(null, '', location.pathname + (back || location.hash || '#/home'));
        route();
      }
      const res = await cloudFetch('me');
      if (res.ok) Object.assign(state.auth, await res.json());
    } catch {}
    state.auth.ready = true;
    paintContact();
    loadHistory();
    paintAuth();
    return;
  }
  if (STATIC) {
    state.auth.ready = true;
    paintContact();
    loadHistory();
    paintAuth();
    return;
  }
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    if (res.ok) Object.assign(state.auth, await res.json());
  } catch {}
  state.auth.ready = true;
  paintContact();
  loadHistory();
  paintAuth();
}
// 원작자 삭제 요청: 서버의 CONTACT_EMAIL, 없으면 개발자 주소로 메일을 쓴다
function takedownHref(m) {
  const subject = `[Keyframe] 삭제 요청${m ? ` · ${m.id}` : ''}`;
  const body = `${m ? `항목: ${m.origTitle}\n주소: ${FILE ? WEB : location.href.split('#')[0]}#/m/${m.id}\n\n` : ''}원작자임을 확인할 수 있는 링크(본인 X 계정 등)를 함께 적어 주세요.`;
  return `mailto:${state.auth.contact}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
function paintContact() {
  $$('[data-contact]').forEach((el) => {
    el.innerHTML = state.auth.contact ? ` <a href="${esc(takedownHref(null))}">삭제 요청 보내기</a>` : '';
  });
}
function loadHistory() {
  state.history = state.auth.user
    ? store.get(histKey(), []).filter((h) => h?.prompt && state.byId.has(h.baseId))
    : [];
  loadStudio();
  renderHomeRecent();
  if (state.route === 'history') renderHistory();
  if (state.route === 'studio' && job?.status !== 'run') renderStudio();
  if (state.route === 'result' && !state.make.query) renderResult();
}
function setCredits(c) {
  if (c?.remaining == null) return;
  state.auth.credits = c;
  paintAuth();
}
function signedOut() {
  state.auth.user = null;
  state.auth.credits = null;
  loadHistory();
  paintAuth();
}

// 로그인 상태를 화면 곳곳에 반영: 왼쪽 줄 계정 버튼, 요청 칸, 크레딧
function paintAuth() {
  const { user, credits } = state.auth;
  const btn = $('#acct-btn');
  if (user) {
    btn.innerHTML = user.picture
      ? `<img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer">`
      : `<span class="ini">${esc((user.name || '?').slice(0, 1))}</span>`;
    btn.setAttribute('aria-label', `내 계정 · ${user.name}`);
    btn.title = credits?.remaining != null ? `${user.name} · 크레딧 ${credits.remaining}` : user.name;
  } else {
    btn.innerHTML = icon('user', 20);
    btn.setAttribute('aria-label', '로그인');
    btn.title = '로그인';
  }
  btn.classList.toggle('in', !!user);
  // 요청 칸: 로그인해야 적을 수 있다
  req.readOnly = !user;
  req.placeholder = user
    ? '예: 우리 동아리 로고가 조각조각 모이면서 나타나는 5초 인트로. 남색 배경에 금색 글자'
    : STATIC ? '프롬프트 만들기는 내 컴퓨터에서 실행하면 쓸 수 있어요 (웹 주소판은 둘러보기 전용)' : 'Google 계정으로 로그인하면 만들고 싶은 모션을 적을 수 있어요';
  makeForm.classList.toggle('locked', !user);
  if (!state.make.busy) paintGo();
  const chip = $('#credit');
  chip.hidden = !user || credits?.remaining == null;
  if (!chip.hidden) {
    chip.innerHTML = `${icon('coin', 15)}<b>${fmt(credits.remaining)}</b> 크레딧`;
    chip.classList.toggle('low', credits.remaining < makeCost());
    chip.title = `프롬프트 1개 만들기에 ${makeCost()} 크레딧 · 매일 0시에 ${credits.max} 크레딧으로 다시 채워져요`;
  }
  // 남은 크레딧: 만들기 화면 머리에 늘 보여 준다
  const has = !!user && credits?.remaining != null;
  const low = has && credits.remaining < makeCost();
  const tip = has ? `남은 크레딧 ${credits.remaining} / ${credits.max} · 매일 0시에 다시 채워져요` : '';
  for (const el of $$('[data-cmeter]')) {
    el.hidden = !has;
    if (!has) continue;
    const pct = Math.max(0, Math.min(100, Math.round(credits.remaining / credits.max * 100)));
    el.innerHTML = `${icon('coin', 14)}<span>남은 크레딧</span><b>${fmt(credits.remaining)}</b><small>/ ${fmt(credits.max)}</small><i class="cmbar"><i style="width:${pct}%"></i></i>`;
    el.classList.toggle('low', low);
    el.title = tip;
  }
  if (acctDlg.open) paintAcct();
  if (state.route === 'history') renderHistory();
  // 프롬프트 탭 첫 화면의 '로그인하면…' 안내와 크레딧 문구도 로그인 상태에 맞춘다
  if (state.route === 'result' && !state.make.query) renderResult();
}
function paintGo() {
  const user = state.auth.user;
  $('span', goBtn).textContent = user ? '프롬프트 만들기' : STATIC ? '실행 방법 보기' : 'Google로 로그인';
  $('i', goBtn).innerHTML = icon(user ? 'arrow' : 'user', 17);
}

function paintAcct() {
  const { user, credits, cost } = state.auth;
  if (!user) return acctDlg.close();
  const pct = credits?.remaining != null ? Math.round(credits.remaining / credits.max * 100) : 0;
  $('#acct-body').innerHTML = `
    <div class="who">${user.picture ? `<img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="ini">${esc(user.name.slice(0, 1))}</span>`}
      <div><b>${esc(user.name)}</b><small>${esc(user.email)}</small></div></div>
    <div class="cbox">
      <div class="crow"><span>${icon('coin', 16)}남은 크레딧</span><b>${credits?.remaining != null ? `${fmt(credits.remaining)} <small>/ ${fmt(credits.max)}</small>` : '-'}</b></div>
      <div class="cbarline"><i style="width:${pct}%"></i></div>
      <ul class="cost">
        <li><span>출발점 찾기</span><b>${cost.search} 크레딧</b></li>
        <li><span>프롬프트 고쳐 쓰기</span><b>${cost.generate} 크레딧</b></li>
        <li><span>프롬프트 1개 만들기</span><b>${makeCost()} 크레딧</b></li>
      </ul>
      <p>매일 0시(한국 시간)에 ${fmt(credits?.max || state.auth.perDay)} 크레딧으로 다시 채워져요. AI가 결과를 못 내면 쓴 크레딧은 돌려드려요.</p>
    </div>
    <button class="btn line wide" type="button" data-keyopen>${icon('key', 16)}내 API 키로 영상 만들기${ukey.ok ? '<small>인증 완료</small>' : ''}</button>
    <button class="btn line wide" type="button" data-logout>${icon('logout', 16)}로그아웃</button>`;
}

// ---------- 내 Claude API 키: 영상 만들기를 내 키·내가 고른 모델과 노력 정도로 ----------
// 키는 이 브라우저에만 둔다. '기억하기'를 켜면 localStorage, 끄면 sessionStorage(창을 닫으면 사라짐).
const UKEY = 'mw:ukey';
const MODEL_NAME = { 'claude-sonnet-5-5': 'Sonnet 5.5', 'claude-opus-5-5': 'Opus 5.5', 'claude-haiku-5-5': 'Haiku 5.5' };
const EFFORT_NAME = { auto: '자동', low: '낮음', medium: '보통', high: '높음' };
const ukey = (() => {
  const set = store.get('rset', {});
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(UKEY) || sessionStorage.getItem(UKEY) || 'null'); } catch {}
  return {
    key: saved?.key || '', ok: !!saved?.ok, models: saved?.models || [],
    model: MODEL_NAME[set.model] ? set.model : 'claude-sonnet-5-5',
    effort: EFFORT_NAME[set.effort] ? set.effort : 'auto',
    remember: !!set.remember,
  };
})();
function saveUkey() {
  store.set('rset', { model: ukey.model, effort: ukey.effort, remember: ukey.remember });
  try {
    localStorage.removeItem(UKEY); sessionStorage.removeItem(UKEY);
    if (ukey.key) (ukey.remember ? localStorage : sessionStorage).setItem(UKEY, JSON.stringify({ key: ukey.key, ok: ukey.ok, models: ukey.models }));
  } catch {}
}
function clearUkey() {
  Object.assign(ukey, { key: '', ok: false, models: [] });
  saveUkey();
}
const usingOwnKey = () => ukey.ok && !!ukey.key;
const keyDlg = $('#keydlg');
const tail = (k) => `…${k.slice(-4)}`;
function paintKeyState(msg, kind) {
  const el = $('#kstate');
  if (msg) { el.className = `kstate ${kind || ''}`; el.innerHTML = msg; return; }
  if (usingOwnKey()) { el.className = 'kstate ok'; el.innerHTML = `${icon('check', 15)}인증 완료 · ${esc(tail(ukey.key))} 키로 영상을 만들어요`; }
  else if (ukey.key) { el.className = 'kstate'; el.textContent = '확인을 눌러 키를 인증해 주세요.'; }
  else { el.className = 'kstate'; el.textContent = '키를 넣지 않으면 사이트 크레딧으로 Sonnet 5.5가 만들어요.'; }
}
function paintKeyDlg() {
  $('#kinput').value = ukey.key;
  $('#kremember').checked = ukey.remember;
  $('#kmodel').value = ukey.model;
  $('#keffort').value = ukey.effort;
  // 인증 전에는 모델·노력을 못 고른다. 인증되면 그 키로 쓸 수 있는 모델만 열어 둔다.
  $$('#kmodel option').forEach((o) => { o.disabled = usingOwnKey() && ukey.models.length > 0 && !ukey.models.includes(o.value); });
  $('#kmodel').disabled = $('#keffort').disabled = !usingOwnKey();
  $('#kclear').hidden = !ukey.key;
  paintKeyState();
}
function openKeyDlg() {
  if (!state.auth.user) return openLogin();
  if (acctDlg.open) acctDlg.close();
  paintKeyDlg();
  keyDlg.showModal();
}
$('#kform').addEventListener('submit', async (e) => {
  e.preventDefault();
  const key = $('#kinput').value.trim();
  if (!key) return paintKeyState('API 키를 넣어 주세요.', 'bad');
  const btn = $('#kcheck');
  btn.disabled = true;
  paintKeyState(`${icon('spinner', 15)}Anthropic에 확인하는 중이에요…`, 'wait');
  try {
    const res = await apiFetch('/api/key-check', { key });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.login) { signedOut(); keyDlg.close(); return openLogin(); }
    if (!data.ok) {
      Object.assign(ukey, { key: '', ok: false, models: [] });
      saveUkey();
      paintKeyDlg();
      $('#kinput').value = key; // 고쳐 쓸 수 있게 칸에는 남겨 둔다 (저장은 안 함)
      return paintKeyState(esc(data.error || `확인하지 못했어요 (${res.status})`), 'bad');
    }
    Object.assign(ukey, { key, ok: true, models: data.models || [] });
    if (ukey.models.length && !ukey.models.includes(ukey.model)) ukey.model = ukey.models[0];
    saveUkey();
    paintKeyDlg();
    toast('API 키 인증이 완료됐어요');
    repaintRender();
  } catch {
    paintKeyState('연결이 끊겨 확인하지 못했어요. 다시 시도해 주세요.', 'bad');
  } finally {
    btn.disabled = false;
  }
});
// 칸의 키를 바꾸면 다시 인증해야 한다
$('#kinput').addEventListener('input', () => {
  if (ukey.key && $('#kinput').value.trim() !== ukey.key) { clearUkey(); paintKeyDlg(); $('#kinput').focus(); }
});
$('#kmodel').addEventListener('change', (e) => { ukey.model = e.target.value; saveUkey(); repaintRender(); });
$('#keffort').addEventListener('change', (e) => { ukey.effort = e.target.value; saveUkey(); repaintRender(); });
$('#kremember').addEventListener('change', (e) => { ukey.remember = e.target.checked; saveUkey(); });
$('#kclear').addEventListener('click', () => {
  clearUkey();
  paintKeyDlg();
  toast('API 키를 지웠어요. 이제 사이트 크레딧으로 만들어요');
  repaintRender();
});
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-keyopen]')) openKeyDlg();
});

// ---------- 이용약관 · 개인정보 처리방침 · 운영 정책 ----------
const policyDlg = $('#policy');
function openPolicy(tab) {
  $$('[data-ptab]', policyDlg).forEach((b) => { const on = b.dataset.ptab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $$('[data-pdoc]', policyDlg).forEach((d) => { d.hidden = d.dataset.pdoc !== tab; });
  $$('[data-per-day]', policyDlg).forEach((el) => { el.textContent = fmt(state.auth.perDay); });
  if (!policyDlg.open) policyDlg.showModal();
  policyDlg.scrollTop = 0;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-policy]');
  if (a) { e.preventDefault(); openPolicy(a.dataset.policy); }
  const t = e.target.closest('[data-ptab]');
  if (t) openPolicy(t.dataset.ptab);
});
// 창 바깥(어두운 배경)을 눌렀을 때만 닫는다. 창 안의 여백을 눌러도 닫히지 않게 위치로 판단한다.
[keyDlg, policyDlg].forEach((d) => d.addEventListener('click', (e) => {
  if (e.target.closest('[data-dclose]')) return d.close();
  if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
}));

// Google 로그인 버튼 스크립트는 로그인 창을 처음 열 때만 불러온다
let gisLoading = null;
function loadGIS() {
  gisLoading ||= new Promise((ok, fail) => {
    const sc = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true });
    sc.onload = () => {
      google.accounts.id.initialize({ client_id: state.auth.clientId, callback: onGoogle, ux_mode: 'popup', auto_select: false });
      ok();
    };
    sc.onerror = () => { gisLoading = null; fail(new Error('Google 로그인 스크립트를 불러오지 못했어요.')); };
    document.head.append(sc);
  });
  return gisLoading;
}
async function openLogin() {
  if (state.auth.user) return;
  // 파일로 연 화면: Google 로그인 창이 열리지 않으니 웹 주소로 보낸다
  if (FILE) {
    $('#login-t').lastChild.textContent = '파일에서는 로그인할 수 없어요';
    $('#login-t').nextElementSibling.textContent = '내 컴퓨터에서 파일로 연 화면에서는 Google 보안 규칙 때문에 로그인 창이 열리지 않아요. 웹 주소로 열면 같은 화면을 인터넷에서 이어서 볼 수 있어요.';
    loginDlg.querySelector('.gwrap').hidden = true;
    loginDlg.querySelector('.fine').hidden = true;
    if (!loginDlg.querySelector('.dacts')) loginDlg.querySelector('.gwrap').insertAdjacentHTML('afterend', '<div class="dacts"><button class="btn line" type="button" data-dclose>닫기</button><a class="btn pri" data-toweb>웹 주소로 열기</a></div>');
    loginDlg.querySelector('[data-toweb]').href = WEB + location.hash;
    if (!loginDlg.open) loginDlg.showModal();
    return;
  }
  if (CLOUD) {
    $('#login-per').textContent = fmt(state.auth.perDay);
    $('#gwait').hidden = true;
    $('#gbtn').innerHTML = `<button class="btn pri" type="button" data-sblogin>${icon('user', 16)}Google로 계속하기</button>`;
    if (!loginDlg.open) loginDlg.showModal();
    return;
  }
  if (STATIC) {
    $('#login-t').lastChild.textContent = '웹 주소판 안내';
    $('#login-t').nextElementSibling.textContent = '웹 주소판에서는 모션 둘러보기·자세히 보기·보관함을 쓸 수 있어요. 프롬프트 만들기와 영상 만들기는 Claude API 키가 필요한 서버 기능이라, 내 컴퓨터에서 실행하면 쓸 수 있어요.';
    $('#gbtn').innerHTML = '';
    $('#gwait').hidden = false;
    $('#gwait').innerHTML = `<a class="btn pri sm" href="${REPO}#내-컴퓨터에서-실행" target="_blank" rel="noopener">실행 방법 보기 (GitHub)</a>`;
    loginDlg.querySelector('.fine').hidden = true;
    if (!loginDlg.open) loginDlg.showModal();
    return;
  }
  $('#login-per').textContent = fmt(state.auth.perDay);
  const wait = $('#gwait'), gbtn = $('#gbtn');
  if (!loginDlg.open) loginDlg.showModal();
  // 처음 불러올 때 서버가 아직 안 켜져 있었을 수 있으니, 설정값이 없으면 한 번 더 물어본다
  if (!state.auth.ready || !state.auth.clientId) await loadAuth();
  if (!state.auth.clientId) {
    gbtn.innerHTML = '';
    wait.hidden = false;
    wait.innerHTML = 'Google 로그인이 아직 설정되지 않았어요.<br>README의 <b>Google 로그인 설정</b>대로 <code>.env.local</code>에 <code>GOOGLE_CLIENT_ID</code>를 적고 서버를 다시 켜 주세요.';
    return;
  }
  wait.hidden = false;
  wait.textContent = '로그인 버튼을 불러오는 중…';
  try {
    await loadGIS();
    gbtn.innerHTML = '';
    google.accounts.id.renderButton(gbtn, {
      type: 'standard', theme: document.documentElement.dataset.theme === 'light' ? 'outline' : 'filled_black',
      size: 'medium', shape: 'pill', text: 'continue_with', logo_alignment: 'left', locale: 'ko', width: 240,
    });
    wait.hidden = true;
  } catch (err) {
    wait.textContent = err.message;
  }
}
// 웹 주소판: Supabase로 Google 로그인 (로그인 뒤 같은 주소로 돌아온다)
document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-sblogin]')) return;
  try { sessionStorage.setItem('kf:back', location.hash); } catch {}
  const { error } = await (await sb()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) toast(error.message);
});
async function onGoogle(resp) {
  try {
    const data = await postJSON('/api/auth/google', { credential: resp.credential });
    Object.assign(state.auth, { user: data.user, credits: data.credits, cost: data.cost || state.auth.cost });
    loadHistory();
    paintAuth();
    loginDlg.close();
    toast(`${data.user.name}님, 반가워요`);
    if (state.route === 'home') req.focus({ preventScroll: true });
  } catch (err) {
    toast(err.message);
  }
}
async function logout() {
  if (CLOUD) { try { await (await sb()).auth.signOut(); } catch {} }
  else try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {}
  try { window.google?.accounts.id.disableAutoSelect(); } catch {}
  clearUkey(); // 다음 사람이 내 API 키로 만들지 않게
  // 앞 사람의 화면 상태가 하나도 남지 않게 페이지를 새로 불러온다. 안내는 새로 불러온 뒤에 띄운다.
  try { sessionStorage.setItem('mw:toast', '로그아웃했어요'); } catch {}
  const r = parseHash().route;
  if (r === 'result' || r === 'studio' || r === 'history') history.replaceState(null, '', '#/home');
  location.reload();
}
$('#acct-btn').addEventListener('click', () => {
  if (!state.auth.user) return openLogin();
  paintAcct();
  acctDlg.showModal();
});
$('#credit').addEventListener('click', () => { paintAcct(); acctDlg.showModal(); });
document.addEventListener('click', (e) => { if (e.target.closest('[data-copen]') && state.auth.user) { paintAcct(); acctDlg.showModal(); } });
[loginDlg, acctDlg].forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d || e.target.closest('[data-dclose]')) d.close();
  if (e.target.closest('[data-logout]')) logout();
}));
// 로그인 전에는 요청 칸·예시 요청을 누르면 로그인 창
req.addEventListener('click', () => { if (!state.auth.user) openLogin(); });

const updateCount = () => { $('#req-n').textContent = req.value.length; };
req.addEventListener('input', updateCount);
req.addEventListener('keydown', (e) => {
  // Enter로 만들기, Shift+Enter는 줄바꿈 (한글 입력 중에는 무시)
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); makeForm.requestSubmit(); }
});
$('#ideas').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (!state.auth.user) return openLogin();
  req.value = b.textContent.trim();
  updateCount();
  makeForm.requestSubmit();
});
makeForm.addEventListener('submit', (e) => { e.preventDefault(); runMake(req.value.trim()); });

function renderLock() {
  const lock = $('#lock');
  const m = state.byId.get(state.make.lock);
  lock.hidden = !m;
  if (!m) { lock.innerHTML = ''; return; }
  lock.innerHTML = `${m.poster ? `<img src="${esc(m.poster)}" alt="">` : ''}<span>출발점으로 고정했어요<b>${esc(m.title)}</b></span>
    <button type="button" class="ib" data-unlock aria-label="출발점 고정 풀기">${icon('close', 16)}</button>`;
}
$('#lock').addEventListener('click', (e) => { if (e.target.closest('[data-unlock]')) { state.make.lock = null; renderLock(); req.focus(); } });

function setBusy(on) {
  state.make.busy = on;
  goBtn.disabled = on;
  if (on) { $('span', goBtn).textContent = '만드는 중…'; $('i', goBtn).innerHTML = icon('spin', 17); } else paintGo();
  $$('.alt', resultEl).forEach((b) => { b.disabled = on; });
}

async function runMake(q) {
  if (!state.auth.user) return openLogin();
  if (!q) { req.focus(); return; }
  if (state.make.busy) return;
  const mk = state.make;
  mk.query = q; mk.out = null; mk.error = ''; mk.base = null; mk.stage = 'find';
  setBusy(true);
  renderResult();
  goRoute('result');
  try {
    if (mk.lock) {
      const base = state.byId.get(mk.lock);
      mk.picks = [{ id: base.id, reason: '직접 고른 출발점이에요.' },
        ...similarTo(base).filter(canBase).slice(0, 4).map((x) => ({ id: x.id, reason: '같은 분류의 비슷한 모션이에요.' }))];
    } else {
      const data = await postJSON('/api/search', { query: q });
      mk.picks = data.results.filter((r) => canBase(state.byId.get(r.id))).slice(0, 5);
      if (!mk.picks.length) throw new Error('비슷한 모션을 찾지 못했어요. 장면이나 분위기를 조금 더 구체적으로 적어 보세요.');
    }
    await makeWith(mk.picks[0].id);
  } catch (err) {
    mk.stage = 'error';
    mk.error = err.message;
    mk.limited = err.status === 429;
    renderResult();
  } finally {
    setBusy(false);
  }
}

async function makeWith(id) {
  const mk = state.make;
  mk.base = id; mk.out = null; mk.error = ''; mk.stage = 'write';
  renderResult();
  const key = `${mk.query}\n${id}`;
  try {
    mk.out = mk.cache.get(key) || await postJSON('/api/generate', { query: mk.query, id });
    mk.cache.set(key, mk.out);
    mk.versions = [mk.out]; mk.v = 0; mk.view = 'prompt';
    mk.stage = 'done';
    saveHistory({ query: mk.query, baseId: id, title: mk.out.title, changes: mk.out.changes, prompt: mk.out.prompt, versions: mk.versions });
  } catch (err) {
    mk.stage = 'error';
    mk.error = err.message;
    mk.limited = err.status === 429;
  }
  renderResult();
}

function stepsHTML(stage) {
  const order = ['find', 'write', 'done'];
  const at = stage === 'error' ? -1 : order.indexOf(stage);
  return `<div class="steps">${['출발점 찾기', '프롬프트 고쳐 쓰기', '완성'].map((label, i) =>
    `<span class="${i < at || stage === 'done' ? 'done' : i === at ? 'now' : ''}">${i < at || stage === 'done' ? icon('check', 12) : ''}${label}</span>`).join('')}</div>`;
}

// ---------- 홈 ----------
// 첫 화면 뒤에 천천히 흐르는 실제 모션들. 줄마다 두 칸은 영상이 실제로 재생된다.
// 영상은 용량이 작은(1~3MB) 가로 영상만 골랐다. 휴대폰·데이터 절약 모드에서는 포스터만 보인다.
// 소리 없고 어둡게 깔리는 배경이라 '움직임 줄이기' 설정에서도 영상은 재생한다(벽이 흘러가는 움직임만 멈춘다).
const REEL_VIDEOS = ['notdwd-c2037d', 'himanshutwtxs-5f4b43', 'tdinh-me-815acb', 'thayto-dev-44b911', 'alex-prompter-1ea044', 'rossaxbt-94583b'];
function renderReel() {
  const live = !matchMedia('(max-width: 760px)').matches && !navigator.connection?.saveData;
  const vids = live ? REEL_VIDEOS.map((id) => state.byId.get(id)).filter((m) => m?.video && m.poster) : [];
  const skip = new Set(vids.map((m) => m.id));
  const pool = state.all.filter((m) => m.poster && m._ratio === 'wide' && !skip.has(m.id));
  const rows = [0, 1, 2].map((r) => {
    const row = pool.filter((_, i) => i % 3 === r).slice(0, 10);
    // 벽이 멈춰 있어도 보이게 입력창 양옆(2·6번째 칸)에 영상을 끼운다
    [vids[r * 2], vids[r * 2 + 1]].forEach((m, k) => m && row.splice(k ? 5 : 1, 0, m));
    return row;
  });
  // 뒤쪽 복사본의 영상 자리는 같은 크기의 포스터로 둔다(두 절반의 폭이 같아야 이음새가 안 보인다)
  const tile = (m, play) => !skip.has(m.id) ? `<img src="${esc(m.poster)}" alt="" decoding="async">`
    : play ? `<video class="rv" src="${esc(playable(m.video))}" poster="${esc(m.poster)}" muted loop playsinline autoplay preload="auto" disablepictureinpicture></video>`
    : `<img class="rv" src="${esc(m.poster)}" alt="" decoding="async">`;
  // 두 번 이어 붙여 끊김 없이 돈다. 뒤쪽 복사본은 포스터만(같은 영상을 두 번 받지 않게).
  $('#reel').innerHTML = rows.map((row) => `<div class="reel-row">${row.map((m) => tile(m, true)).join('')}${row.map((m) => tile(m, false)).join('')}</div>`).join('');
}
// 홈이 아닐 때·창이 가려졌을 때는 배경 영상을 멈춘다
function syncReel() {
  const on = state.route === 'home' && !document.hidden;
  $$('#reel video').forEach((v) => { if (on) v.play().catch(() => {}); else v.pause(); });
}
document.addEventListener('visibilitychange', syncReel);
// 홈: 많은 순 카테고리 6개. 대표 포스터 3장을 겹쳐 보여 주고, 누르면 둘러보기에서 그 카테고리로
function renderHomeCats() {
  const groups = new Map();
  for (const m of state.all) for (const t of m.tags) {
    const g = groups.get(t.slug) || { t, list: [] };
    g.list.push(m);
    groups.set(t.slug, g);
  }
  const top = [...groups.values()].sort((a, b) => b.list.length - a.list.length).slice(0, 6);
  const el = $('#home-cats-list');
  el.innerHTML = top.map(({ t, list }) => {
    const pics = list.filter((m) => m.poster && m._ratio === 'wide').slice(0, 3);
    return `<button class="hcat" type="button" data-cat="${esc(t.slug)}">
      <span class="hcat-art">${pics.map((m) => `<img src="${esc(m.poster)}" alt="" loading="lazy" decoding="async">`).join('')}</span>
      <span class="hcat-tx"><b>${esc(tagName(t))}</b><small>${fmt(list.length)}개</small></span></button>`;
  }).join('');
  $$('img', el).forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
  $('#home-cats').hidden = !top.length;
}
$('#home-cats-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  findInput.value = ''; // 카테고리만으로 보이게 앞서 적은 검색어는 비운다
  state.query = '';
  goRoute('browse');
  setTag(b.dataset.cat);
});
// 홈 위 검색: 적고 Enter → 둘러보기에서 그 글자로 거른 목록
$('#home-find').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#home-q').value.trim();
  findInput.value = q;
  state.query = q;
  state.shown = PAGE;
  $('#home-q').value = '';
  goRoute('browse');
  render();
});
// 홈 아래: 골라 보는 컬렉션. 탭마다 8개씩
const SHELVES = [
  { key: 'easy', name: '설치 없이 바로', pick: (m) => canBase(m) && m._setup.kind === 'easy' && m._ratio === 'wide' },
  { key: 'new', name: '새로 올라온', pick: (m) => m._ratio === 'wide' },
  { key: 'tall', name: '세로 영상', pick: (m) => m._ratio === 'tall' },
  { key: 'long', name: '설계서급 프롬프트', pick: (m) => m._len.label === '설계서' && m._ratio === 'wide' },
];
let shelf = 'easy';
function renderHomePicks() {
  $('#shelf-tabs').innerHTML = SHELVES.map((s) => `<button type="button" role="tab" data-shelf="${s.key}" aria-selected="${s.key === shelf}" class="${s.key === shelf ? 'on' : ''}">${s.name}</button>`).join('');
  const s = SHELVES.find((x) => x.key === shelf);
  const picks = state.all.filter((m) => m.poster && s.pick(m)).slice(0, 8);
  const el = $('#home-picks');
  el.classList.toggle('tall', shelf === 'tall');
  el.innerHTML = picks.map((m) => `<button class="rc" data-hp data-open="${esc(m.id)}" title="${esc(m.title)}">${phHTML(m)}</div><b>${esc(m.title)}</b><small>${esc(m._cat || '기타')} · @${esc(m.creator.handle)}</small></button>`).join('');
  bindImageErrors(el);
  watchTouch(el);
}
$('#shelf-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-shelf]');
  if (!b || b.dataset.shelf === shelf) return;
  shelf = b.dataset.shelf;
  renderHomePicks();
});
// 첫 화면 아래 숫자 띠: 모션·카테고리·제작자·출처 수. 화면에 들어오면 0부터 올라간다
function renderHomeStats() {
  const cats = new Set(state.all.flatMap((m) => m.tags.map((t) => t.slug))).size;
  const makers = new Set(state.all.map((m) => m.creator.handle)).size;
  const items = [
    [state.all.length, '개', '실제 모션그래픽', '영상과 원본 프롬프트를 함께 모았어요'],
    [cats, '개', '카테고리', '데이터 시각화부터 로고 인트로까지'],
    [makers, '명', '제작자', '모두 원본 게시물로 연결돼요'],
    [4, '단계', '요청에서 영상까지', '적기 · 찾기 · 고치기 · 보기'],
  ];
  const el = $('#home-stats');
  el.innerHTML = `<div class="hstats-in">${items.map(([n, u, b, s]) => `<div class="hst"><strong><span data-count="${n}">${fmt(n)}</span><em>${u}</em></strong><b>${b}</b><small>${s}</small></div>`).join('')}</div>`;
  if (reduceMotion || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((ents) => {
    if (!ents.some((x) => x.isIntersecting)) return;
    io.disconnect();
    $$('[data-count]', el).forEach((n) => {
      const to = +n.dataset.count;
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 1100);
        n.textContent = fmt(Math.round(to * (1 - (1 - p) ** 3)));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: 0.4 });
  io.observe(el);
}
// 모션을 가장 많이 공유한 제작자 12명. 누르면 둘러보기에서 그 사람 것만
function renderHomeMakers() {
  const by = new Map();
  for (const m of state.all) {
    const c = by.get(m.creator.handle) || { c: m.creator, list: [] };
    c.list.push(m);
    by.set(m.creator.handle, c);
  }
  const top = [...by.values()].filter((x) => x.c.handle).sort((a, b) => b.list.length - a.list.length).slice(0, 12);
  const el = $('#home-makers-list');
  el.innerHTML = top.map(({ c, list }, i) => {
    const pic = list.find((m) => m.poster);
    return `<button class="maker" type="button" data-maker="${esc(c.handle)}">
      <span class="maker-art">${pic ? `<img src="${esc(pic.poster)}" alt="" loading="lazy" decoding="async">` : ''}<i>${i + 1}</i></span>
      <span class="maker-tx"><b>${esc(c.name || c.handle)}</b><small>@${esc(c.handle)} · ${fmt(list.length)}개</small></span></button>`;
  }).join('');
  $$('img', el).forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
  $('#home-makers').hidden = !top.length;
}
$('#home-makers-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-maker]');
  if (!b) return;
  findInput.value = b.dataset.maker;
  state.query = b.dataset.maker;
  state.shown = PAGE;
  goRoute('browse');
  render();
});
// '요청 적으러 가기': 맨 위 입력창으로
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-totop]')) return;
  scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  setTimeout(() => req.focus({ preventScroll: true }), reduceMotion ? 0 : 450);
});
// 홈 아래: 최근 만든 프롬프트 (있을 때만)
function renderHomeRecent() {
  const items = state.history.slice(0, 4);
  $('#home-recent').hidden = !items.length;
  const el = $('#home-recent-list');
  el.innerHTML = items.map((h) => {
    const base = state.byId.get(h.baseId);
    return `<button class="hrc" type="button" data-hopen="${esc(h.key)}" title="${esc(h.title)}">${base ? `${phHTML(base)}</div>` : '<div class="ph"></div>'}<span><b>${esc(h.title)}</b><small>${esc(h.query)}</small></span></button>`;
  }).join('');
  bindImageErrors(el);
}

function renderResult() {
  const mk = state.make;
  $('[data-views="result"] .vact-b').hidden = !mk.query;
  if (!mk.query) {
    // 만든 프롬프트가 없으면 이 화면은 쓰지 않는다 ('만들기'는 영상 만들기 화면으로 바로 간다)
    resultEl.innerHTML = '';
    return;
  }
  const base = state.byId.get(mk.base);
  const pick = mk.picks.find((p) => p.id === mk.base);
  const alts = mk.picks.filter((p) => p.id !== mk.base).map((p) => ({ ...p, m: state.byId.get(p.id) })).filter((p) => p.m);
  resultEl.hidden = false;

  const left = base ? `
      <button class="rmedia" data-hp data-open="${esc(base.id)}" aria-label="출발점 ${esc(base.title)} 자세히 보기">${phHTML(base)}<span class="pill t">원본</span></div></button>
      <div class="rmeta"><b>${esc(base.title)}</b><span>@${esc(base.creator.handle)} · ${esc(base._cat || '기타')}</span></div>
      ${pick?.reason ? `<p class="why">${esc(pick.reason)}</p>` : ''}
      ${alts.length ? `<div class="plabel sm">다른 출발점으로 다시 만들기<small>${state.auth.cost.generate} 크레딧</small></div>
        <div class="altrow">${alts.map((a) => `<button class="alt" data-hp data-base="${esc(a.id)}" title="${esc(a.reason)}"${mk.busy ? ' disabled' : ''}>${phHTML(a.m)}</div><span><b>${esc(a.m.title)}</b><small>${esc(a.reason)}</small></span></button>`).join('')}</div>` : ''}`
    : `<div class="skl"><i style="height:auto;aspect-ratio:16/9;width:100%"></i><i></i><i></i><p>${nAll()}개 중에서 가장 비슷한 실제 모션을 찾는 중이에요…</p></div>`;

  let right;
  if (mk.stage === 'error') {
    right = `<div class="rerr">${esc(mk.error)}<br>${mk.limited
      ? '<a class="btn line" href="#/browse">둘러보기에서 원본 고르기</a>'
      : `<button class="btn line" data-retry>${icon('redo', 15)}다시 시도</button>`}</div>`;
  } else if (mk.stage !== 'done' || !mk.out) {
    right = `<div class="skl"><i></i><i></i><i></i><i></i><i></i><i></i><p>${base ? '고른 출발점의 프롬프트를 요청에 맞게 고쳐 쓰는 중이에요…' : '출발점을 찾으면 바로 고쳐 쓸게요.'}</p></div>`;
  } else {
    const s = base._setup;
    const vers = mk.versions?.length ? mk.versions : [mk.out];
    const views = [['prompt', '프롬프트'], ['base', '원본과 비교'], ...(mk.v > 0 ? [['prev', '이전 버전과 비교']] : [])];
    const view = views.some(([k]) => k === mk.view) ? mk.view : 'prompt';
    let body = `<div class="ptext">${esc(mk.out.prompt)}</div>`;
    if (view !== 'prompt') {
      const from = view === 'base' ? base.prompt : vers[mk.v - 1].prompt;
      const d = from ? diffHTML(from, mk.out.prompt) : null;
      body = d
        ? `<p class="dstat"><span class="add">+${fmt(d.added)}단어</span><span class="del">−${fmt(d.removed)}단어</span>${view === 'base' ? '원본 프롬프트에서' : `v${mk.v}에서`} 바뀐 곳을 표시했어요. 같은 부분은 접어 두었어요.</p><div class="ptext diff">${d.html}</div>`
        : `<div class="skl"><i></i><i></i><i></i><p>원본 프롬프트를 불러오는 중이에요…</p></div>`;
    }
    right = `
      ${vers.length > 1 ? `<div class="vers" aria-label="버전">${vers.map((x, i) => `<button type="button" class="${i === mk.v ? 'on' : ''}" data-ver="${i}" title="${esc(x.follow ? `추가 요청: ${x.follow}` : '처음 만든 프롬프트')}">v${i + 1}</button>`).join('')}</div>` : ''}
      ${mk.out.follow ? `<p class="follow">${icon('redo', 14)}“${esc(mk.out.follow)}”</p>` : ''}
      <ul class="chg">${mk.out.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <div class="rtabs">${views.map(([k, l]) => `<button type="button" class="${view === k ? 'on' : ''}" data-rview="${k}">${l}</button>`).join('')}</div>
      ${body}
      <form class="refine" data-refine>
        <label class="sr-only" for="refine-q">이어서 고치기</label>
        <input id="refine-q" name="f" maxlength="200" autocomplete="off" placeholder="${mk.refining ? '고치는 중이에요…' : '이어서 고치기 · 예) 5초 더 길게, 배경을 흰색으로'}"${mk.busy ? ' disabled' : ''}>
        <button class="btn line" type="submit"${mk.busy ? ' disabled' : ''}>${mk.refining ? icon('spin', 15) : icon('redo', 15)}고치기<small>${state.auth.cost.generate}</small></button>
      </form>
      ${s.kind === 'setup'
        ? `<p class="needline setup">${icon('terminal', 16)}${esc(s.tools.join(', '))} 설치가 필요한 출발점이라 Claude Code에서 써야 해요.</p>`
        : `<p class="needline">${icon('chat', 16)}설치 없이 claude.ai 채팅에 붙여 넣으면 돼요.</p>`}
      <div class="prow">
        <button class="btn pri grow" type="button" data-tostudio>${icon('film', 16)}다음: 영상 만들기</button>
        <button class="btn line" data-rgo>${icon('copy', 16)}복사하고 Claude 열기</button>
        <button class="btn line" data-rcopy>복사만</button>
      </div>
      ${state.auth.credits?.remaining != null ? `<p class="pnote">남은 크레딧 ${fmt(state.auth.credits.remaining)} / ${fmt(state.auth.credits.max)} · 프롬프트 1개 만들기에 ${makeCost()} 크레딧이 들어요. 이미 만든 결과는 다시 열어도 크레딧이 들지 않아요.</p>` : ''}`;
  }

  resultEl.innerHTML = `
    <div class="rhead">
      <div>
        <p class="kicker">내 프롬프트</p>
        <h2>${esc(mk.out?.title || (mk.stage === 'error' ? '만들지 못했어요' : '만드는 중이에요'))}</h2>
        <p class="rq">“${esc(mk.query)}”</p>
        ${stepsHTML(mk.stage)}
      </div>
      ${mk.stage === 'done' && mk.out ? `<div class="rnext">
        <button class="sgo" type="button" data-tostudio>${icon('film', 16)}다음: 영상 만들기${icon('arrow', 16)}</button>
        <small>${renderFor(mk.out.prompt).status === 'done' ? '이 프롬프트로 만든 영상이 있어요' : `프롬프트가 정해졌어요 · 영상은 ${usingOwnKey() ? '내 키로' : `${state.auth.cost.render ?? 20} 크레딧`}`}</small>
      </div>` : ''}
    </div>
    ${mk.stage === 'error' && !base ? `<div class="panel">${right}</div>` : `<div class="rgrid">
      <div class="panel"><div class="plabel">${icon('grid', 15)}출발점 · 가장 비슷한 실제 모션</div>${left}</div>
      <div class="panel rout"><div class="plabel">${icon('wand', 15)}내 요청대로 고친 프롬프트</div>${right}</div>
    </div>`}`;
  bindImageErrors(resultEl);
  watchTouch(resultEl);
  mountRender(resultEl);
}

// ---------- 바로 영상 만들기: 프롬프트를 Sonnet 5.5가 HTML 애니메이션으로 만들어 이 화면에서 재생 ----------
// 만든 결과는 이 브라우저에 최근 6개까지 남긴다 (프롬프트 내용으로 찾음).
const RENDER_KEEP = 6;
const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
// 만든 영상과 만들기 화면의 프롬프트는 계정별로 따로 둔다: 로그아웃하면(또는 다른 사람이 로그인하면) 보이지 않는다
const mine = (k) => `${k}@${state.auth.user?.sub}`;
function savedRender(prompt) { return state.auth.user ? store.get(mine(`render:${hashOf(prompt)}`), null) : null; }
function keepRender(prompt, html, title = '') {
  if (!state.auth.user) return;
  const key = hashOf(prompt);
  const keys = [key, ...store.get(mine('renders'), []).filter((k) => k !== key)];
  keys.slice(RENDER_KEEP).forEach((k) => { try { localStorage.removeItem(`mw:${mine(`render:${k}`)}`); localStorage.removeItem(`mw:${mine(`rmeta:${k}`)}`); } catch {} });
  store.set(mine('renders'), keys.slice(0, RENDER_KEEP));
  store.set(mine(`render:${key}`), html);
  // '최근 만든 영상' 목록에서 다시 열 수 있게 제목과 프롬프트를 함께 남긴다
  store.set(mine(`rmeta:${key}`), { title, prompt, at: Date.now() });
}
// 만든 페이지가 바깥으로 아무것도 보내거나 받지 못하게 막는다 (iframe sandbox와 함께 이중으로)
const RENDER_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:">`;
const sealed = (html) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => h + RENDER_CSP) : RENDER_CSP + html);
// 지금 보이는 프롬프트에 해당하는 상태: 만드는 중이면 그것, 아니면 저장된 결과
// 지금 만들고 있는 영상 (한 사람당 한 번에 하나). '프롬프트' 탭 3번 칸과 '영상' 탭이 함께 쓴다.
let job = null;
function renderFor(prompt) {
  const r = job;
  const html = savedRender(prompt);
  // 다시 만들기가 실패해도 전에 만든 결과는 그대로 보여 준다
  if (r && r.prompt === prompt) return r.status === 'error' && html ? { prompt, status: 'done', html, error: r.error } : r;
  return html ? { prompt, status: 'done', html } : { prompt, status: 'idle' };
}
const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// 어떤 키·모델로 만드는지와 '내 API 키' 버튼 (두 곳 모두 같은 모양)
function renderModeHTML() {
  const own = usingOwnKey();
  const mode = own ? `내 키 · ${MODEL_NAME[ukey.model]} · 노력 ${EFFORT_NAME[ukey.effort]}` : `Claude Sonnet 5.5 · ${state.auth.cost.render ?? 20} 크레딧`;
  return `<small>${mode}</small><button class="kbtn${own ? ' on' : ''}" type="button" data-keyopen>${icon(own ? 'check' : 'key', 14)}${own ? '내 API 키 사용 중' : '내 API 키로 만들기'}</button>`;
}
// 칸마다 어떤 프롬프트를 영상으로 만드는지
function renderSource(box) {
  if (box.dataset.rbox === 'result') return state.make.out ? { prompt: state.make.out.prompt, title: state.make.out.title } : null;
  const prompt = studio.text.trim();
  return prompt ? { prompt, title: studio.title || studioTitle(prompt) } : null;
}
function mountRender(root = document) {
  $$('[data-rbox]', root).forEach((box) => {
    const f = $('[data-rframe]', box);
    const src = renderSource(box);
    if (!f || !src) return;
    const r = renderFor(src.prompt);
    if (r.html) f.srcdoc = sealed(r.html);
  });
}
// 진행 표시만 고친다 (화면 전체를 다시 그리면 입력 중인 글이 사라져서)
function paintRenderProgress() {
  const r = job;
  if (!r || r.status !== 'run') return;
  $$('[data-rphase]').forEach((ph) => { ph.textContent = r.phase === 'write' ? `코드를 쓰는 중이에요 · ${fmt(r.chars)}자` : '장면을 구상하는 중이에요'; });
  $$('[data-rtime]').forEach((tm) => { tm.textContent = mmss(Date.now() - r.started); });
}
// 만드는 상태가 바뀌면 두 곳을 다시 그린다
function repaintRender() {
  renderResult();
  // 다 만든 뒤에는 '최근 만든 영상' 목록도 바뀌니 영상 탭 전체를 다시 그린다
  if (state.route === 'studio' && job?.status !== 'run') renderStudio();
  else paintStudioRight();
}
async function runRender(prompt, title, from) {
  if (!state.auth.user) return openLogin();
  if (job?.status === 'run') return toast('이미 만들고 있는 영상이 있어요. 끝난 뒤에 다시 시도해 주세요');
  const r = { prompt, title, from, status: 'run', phase: 'wait', chars: 0, started: Date.now(), ctrl: new AbortController(), own: usingOwnKey() };
  job = r;
  repaintRender();
  const tick = setInterval(paintRenderProgress, 1000);
  try {
    const res = await apiFetch('/api/render', r.own ? { prompt: r.prompt, key: ukey.key, model: ukey.model, effort: ukey.effort } : { prompt: r.prompt }, r.ctrl.signal);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.credits) setCredits(data.credits);
      if (res.status === 401 && data.login) { signedOut(); openLogin(); }
      throw new Error(data.error || `서버 오류 (${res.status})`);
    }
    // 한 줄에 사건 하나(JSON)씩 흘러온다
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      for (let i; (i = buf.indexOf('\n')) >= 0;) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        const ev = JSON.parse(line);
        if (ev.t === 'start' || ev.t === 'refund') { if (ev.credits) setCredits(ev.credits); }
        else if (ev.t === 'think') r.phase = 'think';
        else if (ev.t === 'text') { r.phase = 'write'; r.chars += ev.d.length; }
        else if (ev.t === 'done') { r.html = ev.html; r.status = 'done'; }
        else if (ev.t === 'error') {
          r.error = ev.error;
          if (r.own && /API 키가 올바르지/.test(ev.error)) { ukey.ok = false; saveUkey(); } // 막힌 키는 다시 인증하게
        }
      }
      paintRenderProgress();
    }
    if (r.status !== 'done') throw new Error(r.error || '연결이 끊겨 결과를 받지 못했어요. 다시 시도해 주세요.');
    keepRender(r.prompt, r.html, r.title);
    if (state.route !== r.from) toast(`‘${r.title}’ 영상이 완성됐어요`);
  } catch (err) {
    // 그만두면 전에 만들어 둔 결과가 있으면 그것을 다시 보여 준다
    if (err.name === 'AbortError') { r.status = 'idle'; if (job === r) job = null; toast(r.own ? '그만뒀어요' : '그만뒀어요. 이미 쓴 크레딧은 돌아오지 않아요'); }
    else { r.status = 'error'; r.error = err.message; }
  } finally {
    clearInterval(tick);
    if (job === r || job === null) repaintRender();
  }
}
// 두 곳의 영상 칸 버튼: 만들기 · 그만두기 · 처음부터 · 크게 보기 · 내려받기
document.addEventListener('click', (e) => {
  const box = e.target.closest('[data-rbox]');
  if (!box) return;
  if (e.target.closest('[data-rstop]')) return job?.ctrl?.abort();
  const src = renderSource(box);
  if (!src) return;
  if (e.target.closest('[data-render]')) return runRender(src.prompt, src.title, box.dataset.rbox);
  const frame = $('[data-rframe]', box);
  if (frame && e.target.closest('[data-rreplay]')) { frame.srcdoc = frame.srcdoc; return; }
  if (frame && e.target.closest('[data-rfull]')) { frame.requestFullscreen?.().catch(() => {}); return; }
  if (e.target.closest('[data-rsave]')) {
    const r = renderFor(src.prompt);
    if (!r.html) return;
    const name = (src.title || 'motion').replace(/[\\/:*?"<>|]/g, '');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([r.html], { type: 'text/html' })), download: `${name}.html` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
});

// ---------- 만들기 2단계: 정한 프롬프트를 바로 영상으로 ----------
const studioEl = $('#studio');
const STUDIO_MAX = 15000;
// 프롬프트 칸은 늘 빈 칸으로 시작한다. 사용자가 직접 넣거나 '다음: 영상 만들기'·가져오기로 가져올 때만 채운다 (저장해 두었다가 미리 채우지 않음).
const studio = { text: '', title: '' };
function saveStudio() {}
// 예전에는 영상과 프롬프트를 계정 구분 없이 저장했다. 처음 로그인한 사람의 것으로 옮기고 공용 자리는 지운다.
function moveSharedRenders() {
  try {
    const old = store.get('renders', null);
    if (Array.isArray(old)) {
      const keys = [...store.get(mine('renders'), [])];
      for (const k of old) {
        const html = store.get(`render:${k}`, null);
        if (html && !keys.includes(k)) { store.set(mine(`render:${k}`), html); keys.push(k); }
        const meta = store.get(`rmeta:${k}`, null);
        if (meta) store.set(mine(`rmeta:${k}`), meta);
        localStorage.removeItem(`mw:render:${k}`);
        localStorage.removeItem(`mw:rmeta:${k}`);
      }
      store.set(mine('renders'), keys.slice(0, RENDER_KEEP));
      localStorage.removeItem('mw:renders');
    }
    // 예전에 저장해 두던 프롬프트 칸 글은 지운다
    localStorage.removeItem('mw:studio');
    localStorage.removeItem(`mw:${mine('studio')}`);
  } catch {}
}
function loadStudio() {
  if (job?.status === 'run') return;
  if (state.auth.user) moveSharedRenders();
  studio.text = '';
  studio.title = '';
}
const studioTitle = (p) => {
  const line = p.split('\n').map((s) => s.trim()).find(Boolean) || '';
  return line.length > 40 ? `${line.slice(0, 40)}…` : line || '내 영상';
};
const fmtWhen = (t) => (t ? new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
// 오른쪽 화면: 빈 화면 → 만들기 버튼 → 진행 → 재생. 버튼 속성(data-render 등)은 프롬프트 탭과 같아 같은 처리기를 쓴다.
function studioScreenHTML(prompt) {
  if (!prompt) {
    return `<div class="sscreen empty"><span class="sscr-ic">${icon('film', 22)}</span><b>왼쪽에 프롬프트를 넣어 주세요</b><p>가진 프롬프트를 붙여 넣거나, 둘러보기에서 모션을 골라 ‘내 것으로 바꾸기’로 만들어 오세요.</p><a class="btn line sm" href="#/browse">${icon('grid', 14)}둘러보기</a></div>`;
  }
  const r = renderFor(prompt);
  const cost = usingOwnKey() ? '내 키' : `${state.auth.cost.render ?? 20} 크레딧`;
  if (r.status === 'run') {
    return `<div class="sscreen run">
        <span class="sring"></span>
        <b data-rphase>${r.phase === 'write' ? `코드를 쓰는 중이에요 · ${fmt(r.chars)}자` : '장면을 구상하는 중이에요'}</b>
        <span class="stime" data-rtime>${mmss(Date.now() - r.started)}</span>
        <div class="rbar"><i></i></div>
        <p>보통 1분 안팎이에요. 다른 화면을 봐도 계속 만들어요.</p>
        <button class="btn line sm" type="button" data-rstop>그만두기</button>
      </div>`;
  }
  if (r.status === 'done') {
    return `<div class="sscreen done"><iframe data-rframe title="만든 모션그래픽" sandbox="allow-scripts" allow="fullscreen"></iframe></div>`;
  }
  return `<div class="sscreen ready">
      ${r.status === 'error' ? `<p class="serr">${esc(r.error)}</p>` : `<span class="sscr-ic">${icon('play', 22)}</span>`}
      <button class="sgo" type="button" data-render>${icon('sparkle', 16)}${r.status === 'error' ? '다시 시도' : '영상 만들기'}<small>${cost}</small></button>
      <p>Claude가 프롬프트를 읽고 바로 재생되는 애니메이션을 만들어요.</p>
    </div>`;
}
function studioRightHTML() {
  const prompt = studio.text.trim();
  const r = prompt ? renderFor(prompt) : null;
  const done = r?.status === 'done';
  const cost = usingOwnKey() ? '내 키' : `${state.auth.cost.render ?? 20} 크레딧`;
  return `<section class="scard2 sview" data-rbox="studio">
      <header class="shd"><span class="shd-t">${icon('film', 15)}미리보기</span><span class="smode">${renderModeHTML()}</span></header>
      ${done && r.error ? `<p class="serr sm">${esc(r.error)}</p>` : ''}
      ${studioScreenHTML(prompt)}
      ${done ? `<div class="sacts">
          <button class="btn line sm" type="button" data-rreplay>${icon('redo', 14)}처음부터</button>
          <button class="btn line sm" type="button" data-rfull>${icon('expand', 14)}크게</button>
          <button class="btn line sm" type="button" data-rsave>${icon('download', 14)}HTML</button>
          <button class="btn pri sm" type="button" data-render>${icon('sparkle', 14)}다시 만들기<small>${cost}</small></button>
        </div>` : ''}
    </section>`;
}
function paintStudioRight() {
  const old = $('[data-rbox="studio"]', studioEl);
  if (!old) return;
  old.outerHTML = studioRightHTML();
  mountRender(studioEl);
  const run = job?.status === 'run';
  const t = $('#stext');
  if (t) t.readOnly = run;
  $('[data-snote]', studioEl).hidden = !run;
}
function renderStudio() {
  const mk = state.make;
  // 가져오기 목록에서 지운 것은 계정별로 기억해 다시 보이지 않게 한다 (내 기록에서는 지우지 않음)
  const hidden = new Set(state.auth.user ? store.get(mine('spickhide'), []) : []);
  const picks = [
    ...(mk.out && !hidden.has(`p:${hashOf(mk.out.prompt)}`) ? [{ k: 'current', hide: `p:${hashOf(mk.out.prompt)}`, label: `방금 만든 프롬프트 · ${mk.out.title}`, ic: 'wand' }] : []),
    ...state.history.filter((h) => h.prompt !== mk.out?.prompt && !hidden.has(`p:${hashOf(h.prompt)}`)).slice(0, 3).map((h) => ({ k: `h:${h.key}`, hide: `p:${hashOf(h.prompt)}`, label: h.title, ic: 'history' })),
  ];
  const keys = state.auth.user ? store.get(mine('renders'), []) : [];
  // 예전에 만든 영상은 제목·프롬프트를 따로 안 남겼으니, 내 기록에서 같은 프롬프트를 찾아 채운다
  const fromHist = new Map(state.history.map((h) => [hashOf(h.prompt), { title: h.title, prompt: h.prompt, at: h.at }]));
  const made = keys.map((k) => ({ k, meta: store.get(mine(`rmeta:${k}`), null) || fromHist.get(k) || null })).filter((x) => x.meta?.prompt && savedRender(x.meta.prompt));
  const run = job?.status === 'run';
  studioEl.innerHTML = `<div class="sgrid">
      <section class="scard2 sedit">
        <header class="shd">
          <span class="shd-t">${icon('wand', 15)}프롬프트</span>
          <small class="scount" data-scount>${fmt(studio.text.length)} / ${fmt(STUDIO_MAX)}자</small>
          <button class="ib sclr" type="button" data-sclear aria-label="프롬프트 비우기" title="비우기">${icon('trash', 15)}</button>
        </header>
        ${picks.length ? `<div class="spicks"><span>가져오기</span>${picks.map((p) => `<span class="schip"><button type="button" data-sfrom="${esc(p.k)}">${icon(p.ic, 13)}<b>${esc(p.label)}</b></button><button class="schip-x" type="button" data-shide="${esc(p.hide)}" aria-label="가져오기에서 지우기" title="가져오기에서 지우기">${icon('close', 12)}</button></span>`).join('')}</div>` : ''}
        <label class="sr-only" for="stext">영상으로 만들 프롬프트</label>
        <textarea id="stext" maxlength="${STUDIO_MAX}" spellcheck="false" placeholder="Claude에 넣을 모션그래픽 프롬프트를 붙여 넣으세요.&#10;&#10;예: Create a 10-second motion graphic of a bar chart where each bar grows upward one after another…"${run ? ' readonly' : ''}>${esc(studio.text)}</textarea>
        <p class="snote" data-snote${run ? '' : ' hidden'}>영상을 만드는 동안에는 프롬프트를 고칠 수 없어요.</p>
        <footer class="sft">
          <a class="slink" href="#/browse">${icon('grid', 14)}원본 프롬프트 찾기</a>
        </footer>
      </section>
      <div class="sside">
        ${studioRightHTML()}
        ${made.length ? `<section class="sgal">
          <div class="sgal-h"><b>최근 만든 영상</b><small>이 브라우저에 ${fmt(made.length)}개</small></div>
          <div class="sgal-list">${made.map(({ k, meta }) => `<button class="scard${meta.prompt === studio.text.trim() ? ' on' : ''}" type="button" data-sopen="${esc(k)}" title="${esc(meta.title || studioTitle(meta.prompt))}"><span class="scard-ic">${icon('play', 13)}</span><span><b>${esc(meta.title || studioTitle(meta.prompt))}</b><small>${esc(fmtWhen(meta.at))}</small></span></button>`).join('')}</div>
        </section>` : ''}
      </div>
    </div>`;
  mountRender(studioEl);
}
function setStudioText(text, title = '') {
  if (job?.status === 'run') return toast('영상을 만드는 중이라 프롬프트를 바꿀 수 없어요');
  studio.text = text.slice(0, STUDIO_MAX);
  studio.title = title;
  saveStudio();
  renderStudio();
}
// 내 프롬프트 → 영상 만들기: 방금 만든 프롬프트를 들고 넘어간다
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-tostudio]')) return;
  e.preventDefault();
  const mk = state.make;
  const next = mk.stage === 'done' && mk.out ? mk.out : null;
  if (next && job?.status !== 'run' && studio.text.trim() !== next.prompt.trim()) setStudioText(next.prompt, next.title);
  goRoute('studio');
  scrollTo({ top: 0 });
});
studioEl.addEventListener('input', (e) => {
  if (e.target.id !== 'stext') return;
  studio.text = e.target.value;
  studio.title = '';
  $('[data-scount]', studioEl).textContent = `${fmt(studio.text.length)} / ${fmt(STUDIO_MAX)}자`;
  clearTimeout(studioEl._t);
  studioEl._t = setTimeout(() => { saveStudio(); paintStudioRight(); }, 250);
});
studioEl.addEventListener('click', (e) => {
  const from = e.target.closest('[data-sfrom]');
  if (from) {
    const k = from.dataset.sfrom;
    if (k === 'current' && state.make.out) return setStudioText(state.make.out.prompt, state.make.out.title);
    const h = state.history.find((x) => `h:${x.key}` === k);
    if (h) return setStudioText(h.prompt, h.title);
  }
  const hide = e.target.closest('[data-shide]');
  if (hide) {
    if (!state.auth.user) return;
    store.set(mine('spickhide'), [...new Set([hide.dataset.shide, ...store.get(mine('spickhide'), [])])].slice(0, 200));
    return renderStudio();
  }
  if (e.target.closest('[data-sclear]')) { setStudioText(''); $('#stext')?.focus(); return; }
  const open = e.target.closest('[data-sopen]');
  if (open) {
    const k = open.dataset.sopen;
    const h = state.history.find((x) => hashOf(x.prompt) === k);
    const meta = store.get(mine(`rmeta:${k}`), null) || (h && { title: h.title, prompt: h.prompt });
    if (meta?.prompt) { setStudioText(meta.prompt, meta.title); scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }
  }
});

// ---------- 이어서 고치기: 지금 프롬프트에 짧은 추가 요청을 반영해 새 버전을 만든다 ----------
async function runRefine(follow) {
  const mk = state.make;
  if (!state.auth.user) return openLogin();
  if (!follow || mk.busy || !mk.out) return;
  mk.refining = follow;
  setBusy(true);
  renderResult();
  try {
    const out = await postJSON('/api/generate', { query: mk.query, id: mk.base, follow, current: mk.out.prompt });
    const vers = mk.versions?.length ? mk.versions : [mk.out];
    mk.versions = [...vers, { title: out.title, changes: out.changes, prompt: out.prompt, follow }];
    mk.v = mk.versions.length - 1;
    mk.out = mk.versions[mk.v];
    mk.view = 'prev'; // 방금 무엇이 바뀌었는지 바로 보이게
    saveHistory({ query: mk.query, baseId: mk.base, title: mk.out.title, changes: mk.versions[0].changes, prompt: mk.out.prompt, versions: mk.versions });
  } catch (err) {
    toast(err.message);
  } finally {
    mk.refining = null;
    setBusy(false);
    renderResult();
    if (mk.view === 'prev') $('.rtabs', resultEl)?.scrollIntoView({ block: 'nearest', behavior: smooth() });
  }
}

// ---------- 고친 곳 비교: 줄 단위로 맞춘 뒤, 바뀐 줄끼리는 낱말 단위로 비교한다 ----------
// 최장 공통 부분열(LCS). 너무 크면(두 길이의 곱이 300만 넘으면) null.
function lcs(a, b) {
  const n = a.length, m = b.length;
  if (n * m > 3e6) return null;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { ops.push(['=', a[i]]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push(['-', a[i++]]);
    else ops.push(['+', b[j++]]);
  }
  while (i < n) ops.push(['-', a[i++]]);
  while (j < m) ops.push(['+', b[j++]]);
  return ops;
}
function diffHTML(oldText, newText) {
  let added = 0, removed = 0;
  const words = (s) => s.split(/(\s+)/).filter(Boolean);
  const count = (s) => s.split(/\s+/).filter(Boolean).length;
  const wordDiff = (o, n) => {
    const ops = lcs(words(o), words(n));
    if (!ops) { removed += count(o); added += count(n); return `${o ? `<del>${esc(o)}</del>\n` : ''}${n ? `<ins>${esc(n)}</ins>` : ''}`; }
    // 바뀐 낱말이 띄엄띄엄 이어지면(사이에 공백이나 a·the 같은 짧은 낱말만 있으면) 한 덩어리로 묶어
    // "지운 문장 → 새 문장"으로 읽히게 한다
    const ws = (w) => !w.trim();
    const changeAhead = (k) => {
      for (let j = k + 1; j < ops.length; j++) {
        if (ops[j][0] !== '=') return true;
        if (!ws(ops[j][1]) && ops[j][1].length > 3) return false;
      }
      return false;
    };
    let html = '', d = '', a = '';
    const flush = () => {
      if (!d && !a) return;
      const tail = (a || d).match(/\s*$/)[0];
      if (d.trim()) html += `<del>${esc(d.trimEnd())}</del>${a.trim() ? ' ' : ''}`;
      if (a.trim()) html += `<ins>${esc(a.trimEnd())}</ins>`;
      html += tail;
      d = ''; a = '';
    };
    ops.forEach(([k, w], i) => {
      if (k === '=') {
        if ((d || a) && (ws(w) || w.length <= 3) && changeAhead(i)) { d += w; a += w; return; }
        flush();
        html += esc(w);
      } else if (k === '-') { d += w; if (!ws(w)) removed++; }
      else { a += w; if (!ws(w)) added++; }
    });
    flush();
    return html;
  };
  const lines = lcs(oldText.split('\n'), newText.split('\n')) || [...oldText.split('\n').map((l) => ['-', l]), ...newText.split('\n').map((l) => ['+', l])];
  // 연달아 지워진 줄과 들어간 줄을 한 묶음으로 낱말 비교
  const out = [];
  for (let i = 0; i < lines.length;) {
    if (lines[i][0] === '=') { out.push({ same: true, html: esc(lines[i][1]) }); i++; continue; }
    const del = [], ins = [];
    while (i < lines.length && lines[i][0] !== '=') (lines[i][0] === '-' ? del : ins).push(lines[i++][1]);
    out.push({ same: false, html: wordDiff(del.join('\n'), ins.join('\n')) });
  }
  // 바뀌지 않은 줄이 길게 이어지면 앞뒤 2줄만 남기고 접는다
  const html = [];
  for (let i = 0; i < out.length;) {
    if (!out[i].same) { html.push(out[i++].html); continue; }
    let j = i;
    while (j < out.length && out[j].same) j++;
    const run = out.slice(i, j);
    const head = i === 0 ? 0 : 2, tail = j === out.length ? 0 : 2;
    if (run.length > head + tail + 2) {
      html.push(...run.slice(0, head).map((x) => x.html), `<span class="fold">… 같은 내용 ${fmt(run.length - head - tail)}줄 …</span>`, ...run.slice(run.length - tail).map((x) => x.html));
    } else html.push(...run.map((x) => x.html));
    i = j;
  }
  return { html: html.join('\n'), added, removed };
}

resultEl.addEventListener('click', (e) => {
  const mk = state.make;
  if (e.target.closest('[data-retry]')) { return mk.base ? (setBusy(true), makeWith(mk.base).finally(() => setBusy(false))) : runMake(mk.query); }
  const alt = e.target.closest('[data-base]');
  if (alt && !state.auth.user) return openLogin();
  if (alt && !mk.busy) { setBusy(true); makeWith(alt.dataset.base).finally(() => setBusy(false)); return; }
  const open = e.target.closest('[data-open]');
  if (open) return openDetail(open.dataset.open, { list: mk.picks.map((p) => state.byId.get(p.id)).filter(Boolean) });
  if (!mk.out) return;
  if (e.target.closest('[data-rgo]')) {
    copy(mk.out.prompt, '복사했어요. Claude 새 대화에 붙여 넣으세요');
    window.open('https://claude.ai/new', '_blank', 'noopener');
  }
  if (e.target.closest('[data-rcopy]')) copy(mk.out.prompt, '내 프롬프트를 복사했어요');
  const ver = e.target.closest('[data-ver]');
  if (ver && !mk.busy) { mk.v = +ver.dataset.ver; mk.out = mk.versions[mk.v]; if (mk.view === 'prev' && !mk.v) mk.view = 'prompt'; return renderResult(); }
  const rv = e.target.closest('[data-rview]');
  if (rv) { mk.view = rv.dataset.rview; if (mk.view === 'base') needFull().then(() => state.route === 'result' && renderResult()); return renderResult(); }
  // 3번 칸(영상) 버튼은 영상 탭과 함께 쓰는 곳에서 처리한다 (runRender 근처)
});
resultEl.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-refine]');
  if (!f) return;
  e.preventDefault();
  runRefine(f.elements.f.value.trim());
});

// ---------- 자세히 보기 ----------
function similarTo(m) {
  const mine = new Set(m.tags.map((t) => t.slug));
  return state.all
    .filter((x) => x.id !== m.id)
    .map((x) => ({ x, s: x.tags.filter((t) => mine.has(t.slug)).length * 2 + (x.stack && x.stack === m.stack ? 1 : 0) }))
    .filter((r) => r.s >= 2)
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
    .map((r) => r.x);
}

function needHTML(m) {
  const s = m._setup;
  const [cls, ic, text] =
    s.kind === 'easy' ? ['', 'chat', 'claude.ai 채팅에 붙여 넣으면 바로 움직여요']
    : s.kind === 'skill' ? ['setup', 'terminal', 'Claude Code에서 설치 명령을 실행한 뒤 영상을 설명하면 돼요']
    : ['setup', 'terminal', `${s.tools.join(', ')} 설치가 필요해요 · Claude Code에서 쓰세요`];
  return `<div class="needline ${cls}">${icon(ic, 16)}<span>${esc(text)}</span></div>`;
}

// 오른쪽 아래에 늘 보이는 주요 버튼 (스크롤하지 않아도 되게)
function footHTML(m) {
  if (m.type === 'skill') {
    return `<button class="btn pri" data-copy>${icon('copy', 16)}설치 명령 복사</button>
      ${m.skill?.repo ? `<a class="btn line" href="${esc(m.skill.repo)}" target="_blank" rel="noopener">저장소 ${icon('external', 15)}</a>` : ''}`;
  }
  return canBase(m)
    ? `<button class="btn acc grow" data-make>내 것으로 바꾸기</button>`
    : `<button class="btn line" data-copy>${icon('copy', 16)}프롬프트 복사</button>`;
}

function promptBox(m) {
  if (m.type === 'skill') {
    return `
      <div class="box">
        ${m.skill?.install ? `<div class="bh"><b>설치 명령</b></div><div class="ptext one">${esc(m.skill.install)}</div>` : ''}
        <div class="bh" style="margin-top:14px"><b>스킬 설명</b></div>
        <div class="ptext ko">${esc(m.ko?.translation || m.skill?.description || '')}</div>
      </div>`;
  }
  const tabs = [['en', '원문'], ...(m.ko?.translation ? [['ko', '한국어']] : [])];
  return `
    <div class="box pbox">
      <div class="ptools">
        ${tabs.length > 1 ? `<div class="ptabs" role="tablist" aria-label="프롬프트 언어">${tabs.map(([k, l]) => `<button role="tab" data-ptab="${k}" aria-selected="${state.ptab === k}" class="${state.ptab === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : '<b>프롬프트</b>'}
        <small>${fmt(m._len.n)}자 · ${m._len.label}</small>
        <button class="btn sm pri pcopy" data-pcopy>${icon('copy', 15)}<span>${copyLabel(m)}</span></button>
      </div>
      <div id="ptab-body">${ptabBody(m)}</div>
    </div>`;
}

const showKo = (m) => state.ptab === 'ko' && !!m.ko?.translation;
const copyLabel = (m) => (showKo(m) ? '번역 복사' : '복사');
function ptabBody(m) {
  const ko = showKo(m);
  return `<div class="ptext${ko ? ' ko' : ''}" tabindex="0">${esc(ko ? m.ko.translation : m.prompt)}</div>`;
}

function openDetail(id, opts = {}) {
  const m = state.byId.get(id);
  if (!m) return;
  // 프롬프트 본문을 아직 못 받았으면 받은 뒤에 연다 (보통 첫 화면이 뜬 뒤 1~2초 안에 끝나 있다)
  if (!state.fullReady) {
    document.body.style.cursor = 'progress';
    needFull().then(() => openDetail(id, opts), () => toast('프롬프트를 불러오지 못했어요. 새로 고침해 주세요'))
      .finally(() => { document.body.style.cursor = ''; });
    return;
  }
  const { list, push = true } = opts;
  if (list) state.nav = list.map((x) => x.id);
  if (!state.nav.includes(id)) state.nav = state.all.map((x) => x.id);
  if (state.current !== id) state.ptab = 'en';
  state.current = id;
  const pos = state.nav.indexOf(id);

  state.recent = [id, ...state.recent.filter((x) => x !== id)].slice(0, 12);
  store.set('recent', state.recent);
  syncNav();

  const fav = state.favs.has(id);
  const sim = similarTo(m);
  box.innerHTML = `
    <div class="mL">
      <div class="mv">${m.video ? `<video src="${esc(m.video)}" poster="${esc(m.poster || '')}" controls ${reduceMotion ? '' : 'autoplay'} muted loop playsinline></video>` : '<p class="fail">영상이 없어요.</p>'}</div>
      <div class="msim">
        <div class="bh"><b>${sim.length ? '비슷한 모션' : ''}</b><span class="mhint">← → 이전·다음</span></div>
        ${sim.length ? `<div class="rrow">${sim.map((x) => `<button class="rc" data-hp data-open="${esc(x.id)}">${phHTML(x)}</div><b>${esc(x.title)}</b></button>`).join('')}</div>` : ''}
      </div>
    </div>
    <div class="mR">
      <div class="mtop">
        <span class="ix">${fmt(pos + 1)} / ${fmt(state.nav.length)}</span>
        <button class="ib" data-link aria-label="링크 복사" title="링크 복사">${icon('link', 18)}</button>
        <button class="ib${fav ? ' on' : ''}" data-fav="${esc(id)}" aria-pressed="${fav}" aria-label="${fav ? '보관함에서 빼기' : '보관함에 담기'}">${icon('heart', 18)}</button>
        <button class="ib" data-close aria-label="닫기">${icon('close', 18)}</button>
      </div>
      <div class="mb">
        <div class="mtt">
          <div class="eyebrow">${esc(m._cat || '기타')}${m.type === 'skill' ? ' · 스킬' : ''}</div>
          <h3>${esc(m.title)}</h3>
          ${m.ko?.summary ? `<p>${esc(m.ko.summary)}</p>` : ''}
        </div>
        <div class="src">만든 사람 <a href="${esc(m.creator.url)}" target="_blank" rel="noopener">${esc(m.creator.name || m.creator.handle)}</a>
          ${state.auth.contact ? `· <a href="${esc(takedownHref(m))}">삭제 요청</a> ` : ''}· 원본 ${m.xPost ? `<a href="${esc(m.xPost)}" target="_blank" rel="noopener" title="${esc(m.origTitle)}">${/reddit.com/.test(m.xPost) ? 'Reddit' : 'X'} 게시물</a> · ` : ''}<a href="${esc(m.sourceUrl)}" target="_blank" rel="noopener">${esc(sourceName(m))}</a></div>
        <div class="meta">${[m.model, RATIO_KO[m._ratio] + (m.width ? ` ${m.width}×${m.height}` : ''), m.stack, m.posted].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</div>
        ${needHTML(m)}
        ${promptBox(m)}
      </div>
      <div class="mfoot">${footHTML(m)}</div>
      </div>
    </div>`;

  // 원본 영상이 지워졌거나 막혔으면 흐린 썸네일 위에 안내를 띄운다 (빈 검은 화면 대신)
  const v = $('.mv video', box);
  v?.addEventListener('error', () => {
    if (!v.parentElement) return; // 그사이 다른 항목으로 넘어갔으면 할 일 없음
    const src = m.xPost || m.sourceUrl;
    v.parentElement.innerHTML = `${m.poster ? `<img src="${esc(m.poster)}" alt="">` : ''}<p class="fail gone">원본 영상을 불러오지 못했어요. 원작자가 지웠을 수 있어요.<a href="${esc(src)}" target="_blank" rel="noopener">원본 글 보기 ${icon('external', 13)}</a></p>`;
  }, { once: true });
  bindImageErrors(box);
  $('.mb', box).scrollTop = 0;
  $('.nav2.p').disabled = pos <= 0;
  $('.nav2.n').disabled = pos >= state.nav.length - 1;

  const wasOpen = dialog.open;
  if (!wasOpen) dialog.showModal();
  $('[data-close]', box).focus({ preventScroll: true });
  // 주소: #/m/모션id. 처음 열 때만 기록을 쌓아 '뒤로'로 닫히게 하고, 창 안에서 넘길 때는 바꾸기만 한다.
  const url = `#/m/${id}`;
  if (push && !wasOpen) { history.pushState(null, '', url); state.detailPushed = true; }
  else { history.replaceState(null, '', url); if (!wasOpen) state.detailPushed = false; }
}

// 상세 창의 '이 모션을 내 것으로 바꾸기': 출발점을 고정하고 만들기 화면의 요청 칸으로
function startFrom(id) {
  state.make.lock = id;
  renderLock();
  state.afterClose = 'home';
  dialog.close();
  // 창 닫힘 처리를 기다리지 않고 곧바로 홈 맨 위의 요청 칸으로 옮긴다
  // (홈 아래쪽에서 열었으면 그 자리에 머무는 문제가 있었다)
  if (parseHash().detail) history.replaceState(null, '', '#/home');
  else if (location.hash !== '#/home') history.pushState(null, '', '#/home');
  show('home');
  state.scroll.home = 0;
  scrollTo({ top: 0, behavior: smooth() });
  setTimeout(() => req.focus({ preventScroll: true }), 0);
  toast('바꾸고 싶은 점을 적어 주세요');
}

dialog.addEventListener('click', (e) => {
  if (e.target === dialog) return dialog.close();
  const step = e.target.closest('[data-step]');
  if (step) return stepDetail(+step.dataset.step);
  const m = state.byId.get(state.current);
  if (!m) return;
  if (e.target.closest('[data-close]')) return dialog.close();
  if (e.target.closest('[data-make]')) return startFrom(m.id);
  if (e.target.closest('[data-copy]')) {
    return m.type === 'skill'
      ? copy(m.skill?.install || m.skill?.repo || '', '설치 명령을 복사했어요')
      : copy(m.prompt, '원본 프롬프트를 복사했어요');
  }
  if (e.target.closest('[data-pcopy]')) {
    return showKo(m) ? copy(m.ko.translation, '번역을 복사했어요') : copy(m.prompt, '프롬프트를 복사했어요');
  }
  if (e.target.closest('[data-fav]')) return toggleFav(m.id);
  if (e.target.closest('[data-link]')) return copy(FILE ? WEB + location.hash : location.href, '링크를 복사했어요');
  const open = e.target.closest('[data-open]');
  if (open) return openDetail(open.dataset.open, { push: false });
  const tab = e.target.closest('[data-ptab]');
  if (tab) {
    state.ptab = tab.dataset.ptab;
    $$('[data-ptab]', box).forEach((b) => { b.classList.toggle('on', b === tab); b.setAttribute('aria-selected', b === tab); });
    $('#ptab-body', box).innerHTML = ptabBody(m);
    $('[data-pcopy] span', box).textContent = copyLabel(m);
  }
});

function stepDetail(step) {
  const i = state.nav.indexOf(state.current) + step;
  if (i >= 0 && i < state.nav.length) openDetail(state.nav[i], { push: false });
}

dialog.addEventListener('close', () => {
  $('video', dialog)?.pause();
  box.innerHTML = '';
  state.current = null;
  const target = state.afterClose;
  state.afterClose = null;
  // 주소가 아직 상세 창(#/m/..)이면 원래 화면 주소로 돌린다. 열 때 쌓은 기록이면 '뒤로'와 같게.
  if (parseHash().detail) {
    if (state.detailPushed && !target) history.back();
    else { history.replaceState(null, '', `#/${target || state.route || 'home'}`); show(target || state.route || 'home'); }
  } else if (target) goRoute(target);
  state.detailPushed = false;
  // 창이 닫히며 포커스가 원래 카드로 돌아간 뒤에 요청 칸으로 옮긴다
  // 홈 아래쪽(최근 본 것·카테고리 등)에서 열었어도 요청 칸이 보이게 맨 위로 올린다
  if (target === 'home') setTimeout(() => { state.scroll.home = 0; scrollTo({ top: 0, behavior: smooth() }); req.focus({ preventScroll: true }); }, 0);
  if (state.view === 'favs' || state.view === 'recent') render();
});

// ---------- 단축키: / 요청 적기, ←→ 이전·다음, Esc 닫기 ----------
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#tag-more').hidden) { openMore(false); $('#more-btn')?.focus(); return; }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (dialog.open) {
    if (typing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepDetail(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); stepDetail(1); }
    return;
  }
  if ($('#about').open) return;
  if (e.key === '/' && !typing) { e.preventDefault(); goRoute('home'); req.focus({ preventScroll: true }); }
  if (e.key === 'Escape' && typing) document.activeElement.blur();
});

// ---------- 원본 vs 수정본: 나란히 처음부터 재생 ----------
function playPair(pair) {
  if (pair.classList.contains('playing')) return;
  pair.classList.add('playing');
  $('.cmp-play', pair).innerHTML = `${icon('stop', 14)}멈추기`;
  const v = $('video', pair);
  const f = $('iframe', pair);
  const r = $('video.res', pair); // 결과가 녹화 영상인 예시
  const startAfter = () => {
    if (r) { r.currentTime = 0; r.play().catch(() => {}); return; }
    try { f.contentWindow.player?.play(); } catch { f.src = f.src.replace('?still', ''); } // 다른 주소의 예시는 다시 불러 처음부터
  };
  // 원본 영상이 실제로 움직이기 시작할 때 수정본도 같이 시작 (못 불러오면 1.5초 뒤 시작)
  clearTimeout(pair._t);
  pair._t = setTimeout(startAfter, 1500);
  v.addEventListener('playing', () => { clearTimeout(pair._t); startAfter(); v.classList.add('playing'); }, { once: true });
  v.currentTime = 0;
  v.play().catch(() => {});
}
function stopPair(pair) {
  if (!pair.classList.contains('playing')) return;
  pair.classList.remove('playing');
  $('.cmp-play', pair).innerHTML = `${icon('play', 14)}나란히 재생`;
  clearTimeout(pair._t);
  const v = $('video', pair);
  v.pause();
  v.classList.remove('playing');
  $('video.res', pair)?.pause();
  const f = $('iframe', pair);
  try { f?.contentWindow.player?.stop(); } catch { if (!f.src.includes('?still')) f.src += '?still'; }
}

async function loadComparisons() {
  let items = await getJSON('data/comparisons.json', []);
  items = items.filter((c) => state.byId.has(c.baseId));
  const list = $('#compare-list');
  if (!items.length) return; // 비교 예시가 없으면 홈의 예시 구역을 숨긴 채로 둔다
  list.innerHTML = items.map((c, i) => {
    const base = state.byId.get(c.baseId);
    return `
      <article class="cmp-card" id="cmp-${i}" role="tabpanel" aria-labelledby="cmp-tab-${i}"${i ? ' hidden' : ''}>
        <div class="cmp-head">
          <div>
            <div class="eyebrow">원본 · @${esc(base.creator.handle)} → ${c.same ? '같은 프롬프트로 다시 만든 것' : '수정본'} · ${esc(c.madeWith || 'Claude')}로 제작</div>
            <h3>${esc(c.title)}</h3>
            <p>${esc(c.change)}</p>
          </div>
          <div class="cmp-act">
            <button class="btn pri" data-cmp="${i}">${icon('copy', 15)}${c.same ? '프롬프트 복사' : '수정한 프롬프트 복사'}</button>
            <button class="btn line" data-open="${esc(base.id)}">원본 보기</button>
          </div>
        </div>
        <div class="cmp-pair">
          <figure class="cmp-side">
            <div class="cmp-media">
              <img src="${esc(base.poster || '')}" alt="" loading="lazy">
              <video src="${esc(base.video)}" muted loop playsinline preload="none"></video>
            </div>
            <figcaption><span class="tag">원본</span>${esc(base.title)}</figcaption>
          </figure>
          <figure class="cmp-side">
            <div class="cmp-media">${/\.mp4$/.test(c.result)
              ? `<video class="res" src="${esc(ASSET + c.result)}#t=3" muted loop playsinline preload="metadata"></video>`
              : `<iframe src="${esc(ASSET + c.result)}?still" title="${esc(c.title)} 수정본" loading="lazy" tabindex="-1"></iframe>`}</div>
            <figcaption><span class="tag ac">${c.same ? '다시 만든 것' : '수정본'}</span>${esc(c.title)}</figcaption>
          </figure>
          <button class="cmp-play" type="button">${icon('play', 14)}나란히 재생</button>
        </div>
        ${c.same ? '' : `<details class="cmp-more"><summary>원본 프롬프트에서 고친 곳 ${icon('down', 15)}</summary>
          <pre class="cmp-diff ptext diff">${diffHTML(base.prompt || '', c.modifiedPrompt).html}</pre></details>`}
      </article>`;
  }).join('');
  const tabs = $('#compare-tabs');
  tabs.hidden = items.length < 2;
  tabs.innerHTML = items.map((c, i) => `<button type="button" role="tab" id="cmp-tab-${i}" aria-controls="cmp-${i}" aria-selected="${!i}" data-cmp-tab="${i}" title="${esc(c.title)}">예시 ${i + 1}</button>`).join('');
  tabs.addEventListener('click', (e) => {
    const t = e.target.closest('[data-cmp-tab]');
    if (!t) return;
    $$('.cmp-pair.playing', list).forEach(stopPair);
    $$('[data-cmp-tab]', tabs).forEach((b) => b.setAttribute('aria-selected', String(b === t)));
    $$('.cmp-card', list).forEach((card, i) => { card.hidden = String(i) !== t.dataset.cmpTab; });
  });
  $('#home-examples').hidden = false;
  $$('.cmp-pair', list).forEach((pair) => {
    pair.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') playPair(pair); });
    pair.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') stopPair(pair); });
  });
  list.addEventListener('click', (e) => {
    const pb = e.target.closest('.cmp-play');
    if (pb) { const pair = pb.closest('.cmp-pair'); return pair.classList.contains('playing') ? stopPair(pair) : playPair(pair); }
    const cp = e.target.closest('[data-cmp]');
    if (cp) copy(items[+cp.dataset.cmp].modifiedPrompt, items[+cp.dataset.cmp].same ? '프롬프트를 복사했어요' : '수정한 프롬프트를 복사했어요');
    const op = e.target.closest('[data-open]');
    if (op) openDetail(op.dataset.open);
  });
}

// ---------- 내 기록: 만든 프롬프트를 이 브라우저에 남긴다 ----------
const MAX_HISTORY = 60;
function saveHistory(entry) {
  // 같은 요청·같은 출발점이면 새로 쌓지 않고 맨 앞으로 올린다
  const rest = state.history.filter((h) => !(h.query === entry.query && h.baseId === entry.baseId));
  if (!state.auth.user) return;
  state.history = [{ key: Date.now().toString(36), at: Date.now(), ...entry }, ...rest].slice(0, MAX_HISTORY);
  store.set(histKey(), state.history);
  renderHomeRecent();
  if (state.route === 'history') renderHistory();
}
function removeHistory(key) {
  state.history = state.history.filter((h) => h.key !== key);
  store.set(histKey(), state.history);
  renderHomeRecent();
  renderHistory();
  toast('기록에서 지웠어요');
}
const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const daysAgo = (t) => {
  const d = new Date(t), today = new Date();
  return Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
};
const dayGroup = (t) => {
  const n = daysAgo(t);
  return n <= 0 ? '오늘' : n === 1 ? '어제' : n < 7 ? '이번 주' : new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long' });
};
// 오늘·어제는 시각만, 그 전은 날짜와 시각
const timeLabel = (t) => (daysAgo(t) <= 1 ? new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : when(t));

function renderHistory() {
  const list = $('#hist-list');
  $('#hist-count').textContent = state.history.length ? fmt(state.history.length) : '';
  $('#hist-clear').hidden = !state.history.length;
  if (!state.auth.user) {
    list.innerHTML = `<div class="empty"><div class="ei">${icon('user', 22)}</div><b>${STATIC ? '내 기록은 내 컴퓨터에서 실행할 때 볼 수 있어요' : '로그인하면 내 기록을 볼 수 있어요'}</b><p>Google 계정으로 로그인하고 만든 프롬프트가 계정별로 여기에 남아요.</p><button class="btn pri" type="button" data-login>${STATIC ? '실행 방법 보기' : 'Google로 로그인'}</button></div>`;
    return;
  }
  if (!state.history.length) {
    list.innerHTML = `<div class="empty"><div class="ei">${icon('history', 22)}</div><b>아직 만든 프롬프트가 없어요</b><p>만들기에서 프롬프트를 만들면 여기에 차례로 남아요.</p><a class="btn line" href="#/home">만들러 가기</a></div>`;
    return;
  }
  // 날짜별로 묶어 카드로 보여 준다: 오늘 · 어제 · 이번 주 · 그 전(월별)
  const groups = [];
  for (const h of state.history) {
    const label = dayGroup(h.at);
    const g = groups.at(-1);
    if (g && g.label === label) g.items.push(h); else groups.push({ label, items: [h] });
  }
  list.innerHTML = groups.map((g) => `
    <section class="hgroup">
      <h2>${esc(g.label)}<em>${fmt(g.items.length)}</em></h2>
      <div class="hcards">${g.items.map((h) => {
        const base = state.byId.get(h.baseId);
        const n = Array.isArray(h.changes) ? h.changes.length : 0;
        return `
        <article class="hcard" data-hp>
          <button class="hc-media" type="button" data-hopen="${esc(h.key)}" tabindex="-1" aria-hidden="true">${base ? `${phHTML(base)}</div>` : '<div class="ph"></div>'}</button>
          <div class="hc-body">
            <button class="hc-title" type="button" data-hopen="${esc(h.key)}" title="${esc(h.title)}"><b>${esc(h.title)}</b></button>
            <p class="hc-q">“${esc(h.query)}”</p>
            <div class="hc-tags">${base ? `<span title="${esc(base.title)}">출발점 · ${esc(base.title)}</span>` : ''}${n ? `<span>${fmt(n)}곳 바꿈</span>` : ''}${h.versions?.length > 1 ? `<span>v${h.versions.length}까지 고침</span>` : ''}${savedRender(h.prompt) ? '<span class="on">영상 있음</span>' : ''}</div>
          </div>
          <div class="hc-foot">
            <small>${esc(timeLabel(h.at))}</small>
            <button class="ib" type="button" data-hcopy="${esc(h.key)}" aria-label="프롬프트 복사" title="복사">${icon('copy', 17)}</button>
            <button class="ib" type="button" data-hdel="${esc(h.key)}" aria-label="기록에서 지우기" title="지우기">${icon('trash', 17)}</button>
          </div>
        </article>`;
      }).join('')}</div>
    </section>`).join('');
  bindImageErrors(list);
  watchTouch(list);
}
$('#hist-clear').addEventListener('click', () => {
  if (!confirm(`만든 프롬프트 기록 ${state.history.length}개를 모두 지울까요? 되돌릴 수 없어요.`)) return;
  state.history = [];
  store.set(histKey(), []);
  renderHomeRecent();
  renderHistory();
});

// 기록을 만들기 화면에 다시 펼친다 (AI를 다시 부르지 않음)
function openHistory(key) {
  const h = state.history.find((x) => x.key === key);
  if (!h || state.make.busy) return;
  const mk = state.make;
  const base = state.byId.get(h.baseId);
  mk.query = h.query; mk.base = h.baseId; mk.error = ''; mk.stage = 'done';
  mk.versions = h.versions?.length ? h.versions : [{ title: h.title, changes: h.changes || [], prompt: h.prompt }];
  mk.v = mk.versions.length - 1; mk.view = 'prompt';
  mk.out = mk.versions[mk.v];
  mk.picks = [{ id: h.baseId, reason: '' }, ...(base ? similarTo(base).filter(canBase).slice(0, 4).map((x) => ({ id: x.id, reason: '같은 분류의 비슷한 모션이에요.' })) : [])];
  mk.cache.set(`${h.query}\n${h.baseId}`, mk.versions[0]);
  req.value = h.query;
  updateCount();
  renderResult();
  goRoute('result');
}

// ---------- 화면 전환: #/home, #/result, #/browse, #/history, #/saved, 상세 창은 #/m/모션id (예전 #/examples는 홈으로) ----------
const ROUTES = { home: '홈', result: '내 프롬프트', studio: '만들기', browse: '둘러보기', history: '내 기록', saved: '보관함' };
// 만들기 메뉴는 영상 만들기(#/studio). 프롬프트 결과(#/result)도 같은 메뉴로 본다.
const NAV_OF = { result: 'studio' };
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('/m/')) return { detail: h.slice(3) };
  if (h.startsWith('/')) { const r = h.slice(1); return { route: ROUTES[r] ? r : 'home' }; }
  if (h && state.byId.has(h)) return { detail: h }; // 예전 주소(#모션id)도 열리게
  return { route: 'home' };
}
function show(r) {
  const prev = state.route;
  if (prev && prev !== r) state.scroll[prev] = scrollY;
  state.route = r;
  $$('.view').forEach((v) => { v.hidden = !v.dataset.views.split(' ').includes(r); });
  $$('a[data-route]').forEach((a) => {
    const on = a.dataset.route === (NAV_OF[r] || r);
    a.classList.toggle('on', on);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  if (r === 'browse' || r === 'saved') {
    const want = r === 'saved' ? (state.view === 'recent' ? 'recent' : 'favs') : 'all';
    if (state.view !== want) { state.view = want; state.shown = PAGE; }
    $('#lib-title').textContent = ROUTES[r];
    $('#view').hidden = r !== 'saved';
    syncNav();
    render();
  }
  if (r === 'history') renderHistory();
  if (r === 'studio') renderStudio();
  if (r !== 'home') $$('.cmp-pair.playing').forEach(stopPair);
  syncReel();
  document.title = r === 'home' ? 'Keyframe · 모션 그래픽 생성기' : `${ROUTES[r]} · Keyframe`;
  if (prev !== r) scrollTo(0, state.scroll[r] || 0);
}
function goRoute(r) {
  // 화면은 바로 바꾸고(곧바로 focus 할 수 있게) 주소는 뒤따라 바꾼다
  show(r);
  if (location.hash !== `#/${r}`) location.hash = `/${r}`;
}
function route() {
  const p = parseHash();
  if (p.detail) {
    if (!state.route) show('browse');
    if (state.byId.has(p.detail)) openDetail(p.detail, { push: false });
    else { history.replaceState(null, '', '#/browse'); show('browse'); }
    return;
  }
  if (dialog.open) dialog.close();
  // 만든 프롬프트가 없으면 '만들기'는 바로 영상 만들기 화면이다
  if (p.route === 'result' && !state.make.query) { history.replaceState(null, '', '#/studio'); return show('studio'); }
  show(p.route);
}
addEventListener('hashchange', route);

// ---------- 시작 ----------
async function getJSON(url, fallback) {
  try {
    const res = await fetch(url);
    return res.ok ? await res.json() : fallback;
  } catch { return fallback; }
}

async function init() {
  paintIcons();
  paintTheme();
  grid.innerHTML = Array.from({ length: 8 }, () => '<div class="card sk"><div class="ph"></div><div class="bar"></div></div>').join('');
  // 가벼운 카드 목록을 먼저. 없으면(예전 방식) 전체 데이터를 바로 받는다.
  let motions = await getJSON('data/cards.json', null);
  let ko = {};
  if (!motions) {
    [motions, ko] = await Promise.all([
      fetch('data/motions.json').then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      getJSON('data/ko.json', {}),
    ]);
    state.fullReady = true;
  }
  state.all = motions
    .sort((a, b) => (b.posted || '').localeCompare(a.posted || ''))
    .map((m) => prepare(m, ko));
  state.byId = new Map(state.all.map((m) => [m.id, m]));
  $$('[data-n-all]').forEach((el) => { el.textContent = nAll(); });
  state.recent = state.recent.filter((id) => state.byId.has(id));
  state.favs = new Set([...state.favs].filter((id) => state.byId.has(id)));
  // 예전(로그인 전) 방식의 저장값은 지운다: 계정 없이 남은 기록, 하루 횟수
  try { localStorage.removeItem('mw:history'); localStorage.removeItem('mw:quota'); } catch {}
  loadAuth();
  renderReel();
  renderHomeCats();
  $('#home-q').placeholder = `모션 ${nAll()}개에서 검색`;
  renderHomePicks();
  renderHomeStats();
  renderHomeMakers();
  renderCategories();
  syncNav();
  renderHomeRecent();
  renderResult();
  route();
  // 로그아웃처럼 새로고침 전에 남겨 둔 안내
  try {
    const t = sessionStorage.getItem('mw:toast');
    if (t) { sessionStorage.removeItem('mw:toast'); toast(t); }
  } catch {}
  // 첫 화면을 그린 뒤 한가할 때 나머지(프롬프트 본문·번역)를 받고, 그걸 쓰는 비교 예시를 그린다
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  later(() => needFull().then(loadComparisons, () => {}));
}

init().catch((err) => {
  showError(`목록을 불러오지 못했어요: ${err.message}`);
  grid.innerHTML = '';
});
