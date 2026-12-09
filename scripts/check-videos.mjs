// 목록의 영상 주소가 아직 살아 있는지 확인한다. 원작자가 글을 지우면 X·레딧 영상이 사라지기 때문.
// 실행: npm run check:videos            → data/video-check.json에 결과만 남긴다
//       npm run check:videos -- --fix   → 죽은 영상 항목을 motions.json·ko.json에서 빼고, npm run index로 목록을 다시 만든다
// 영상 앞부분 1KB만 받아 본다 (전체를 받지 않음).
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url);
const FIX = process.argv.includes('--fix');
const motions = JSON.parse(await readFile(new URL('data/motions.json', ROOT), 'utf8'));

async function check(m) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(m.video, { headers: { Range: 'bytes=0-1023', 'User-Agent': 'Mozilla/5.0 (video link check)' }, signal: AbortSignal.timeout(20000) });
      await res.body?.cancel();
      const type = res.headers.get('content-type') || '';
      if ((res.status === 200 || res.status === 206) && /video|octet-stream|mp2t/.test(type)) return { ok: true };
      // 404·403·410은 지워진 것으로 본다. 그 밖(5xx 등)은 잠깐의 문제일 수 있어 한 번 더 본다.
      if ([403, 404, 410].includes(res.status) || attempt === 2) return { ok: false, status: res.status, type };
    } catch (err) {
      if (attempt === 2) return { ok: false, status: 0, error: err.name };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

const dead = [];
let done = 0;
const queue = motions.filter((m) => m.video);
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let m; (m = queue.shift());) {
    const r = await check(m);
    if (!r.ok) dead.push({ id: m.id, title: m.title, video: m.video, ...r });
    if (++done % 100 === 0) console.log(`${done}개 확인…`);
  }
}));

await writeFile(new URL('data/video-check.json', ROOT), JSON.stringify({ checked: new Date().toISOString(), total: done, dead }, null, 2));
console.log(`영상 ${done}개 중 ${dead.length}개를 불러올 수 없어요.`);
for (const d of dead) console.log(` - ${d.id} (${d.status || d.error}) ${d.title}`);

if (FIX && dead.length) {
  const gone = new Set(dead.map((d) => d.id));
  await writeFile(new URL('data/motions.json', ROOT), JSON.stringify(motions.filter((m) => !gone.has(m.id)), null, 2));
  try {
    const ko = JSON.parse(await readFile(new URL('data/ko.json', ROOT), 'utf8'));
    for (const id of gone) delete ko[id];
    await writeFile(new URL('data/ko.json', ROOT), JSON.stringify(ko));
  } catch {}
  execFileSync(process.execPath, ['scripts/build-index.mjs'], { cwd: ROOT, stdio: 'inherit' });
  console.log(`${gone.size}개를 목록에서 뺐어요.`);
}
