// 브라우저(app.js)와 데이터 만드는 스크립트(scripts/build-index.mjs)가 같이 쓰는 값.

// 프롬프트에 이 도구 이름이 나오면 claude.ai 채팅만으로는 안 되고 설치가 필요한 출발점으로 본다
export const SETUP_TOOLS = [
  ['Remotion', /remotion/i], ['HyperFrames', /hyper-?frames/i], ['Playwright', /playwright/i],
  ['ffmpeg', /ffmpeg/i], ['Python', /\bpython\b|\bpip install\b/i], ['Node.js', /\bnpm (install|i|run)\b|\bnpx\s/i],
];
export const setupTools = (m) => SETUP_TOOLS.filter(([, re]) => re.test(`${m.prompt || ''}\n${m.stack || ''}`)).map(([name]) => name);
