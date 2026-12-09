// 원본 vs 수정 비교 예시(data/comparisons.json)를 만든다.
// 수정한 프롬프트 = 원본 프롬프트 + 아래 '바꿀 점' 문단. 결과물은 수정한 프롬프트로 Claude(Opus 5.5)가 만든 examples/*.html.
// 실행: node scripts/build-comparisons.mjs
import { readFile, writeFile } from 'node:fs/promises';

const motions = JSON.parse(await readFile(new URL('../data/motions.json', import.meta.url), 'utf8'));
const byId = new Map(motions.map((m) => [m.id, m]));

const EXAMPLES = [
  {
    baseId: 'tdinh-me-815acb',
    title: '남의 로고 대신 우리 로고로',
    change: '연출(점 → 선 → 로우폴리 조각 → 앱 아이콘 → 글자 타이핑)은 그대로 두고, 드러나는 로고만 Keyframe으로 바꿨어요.',
    edits: [
      '드러나는 로고: TypingMind 대신 "Keyframe" 로고. 키프레임 마름모 마크를 같은 방식(점·선 와이어프레임 → 로우폴리 조각)으로 조립하고, 둥근 사각형 아이콘 안에 넣은 뒤 마름모 양옆으로 파란 타임라인 선을 뻗게 하고, 옆에 "Keyframe"을 타이핑, 아래 작은 글씨 "모션그래픽 프롬프트 생성기"',
      '색: 원본처럼 짙은 남색 배경은 유지, 조각은 파랑~보라(#7C93FF 계열) 그라데이션',
      '길이: 12초, 마지막에 사라졌다가 처음부터 반복',
    ],
    result: 'examples/logo-reveal.html',
  },
  {
    baseId: 'lukasersil-0ed38e',
    title: '포트폴리오 릴을 동아리 소개 영상으로',
    change: '장면 흐름은 원본 그대로 두고, 주인공을 "HUFS MOTION LAB"으로, 색을 남색·금색·크림색으로 바꿨어요.',
    edits: [
      '화면 속 문구: "HUFS MOTION LAB", 마지막 카드에 "한국외대 모션 실험실 · 2026"',
      '색: 원본의 검정·빨강·파랑·노랑 대신 남색(#0B1A3A)·파랑(#3157D0)·금색(#E8B547)·크림색(#F4EFE3)만 사용',
      '영상 길이: 13초. 빛줄기 → 줄무늬 키네틱 타이포 → 도형과 패턴 → 3D 도형 → 유체 → 파티클 소용돌이 → MOTION → 마지막 카드 순서',
    ],
    result: 'examples/hufs-showreel.html',
  },
  {
    baseId: 'dale-vaz-cc612a',
    title: '증권 터미널 대신 우리 서비스 대시보드로',
    change: '카메라 연출(점 → 빛줄기 → 창 → 차트·픽셀까지 줌 → 우주 → 가로 휴대폰)과 색감은 그대로 두고, 화면 속 내용만 Keyframe 숫자로 바꿨어요.',
    edits: [
      '보여 줄 제품: Sahi Trading Terminal 대신 "Keyframe 터미널". 원본의 검은 바탕, 가는 격자, 고정폭 숫자, 청록·연어색 캔들, 빛 번짐은 그대로',
      '창 구성: Charts → "제품 UI · 검색 지수" 캔들 차트, Watchlist → 관심 카테고리(제품 UI 225, 도형 217, 키네틱 타이포 131 … 실제 개수), Option Chain → 카테고리를 가운데 둔 "인기 모션 체인"(복사·찜 | 카테고리 | 고쳐 쓰기·길이), Positions → 최근 만든 프롬프트 기록과 하루 생성 곡선',
      '휴대폰 화면: 왼쪽 차트, 오른쪽 인기 모션 체인, 아래에 "프롬프트를 복사했어요" 알림',
      '마지막 문구: 작은 글씨 "한 화면에서 찾는 모션그래픽", 큰 글씨 "Keyframe"',
      '영상 길이: 16초, 검은 화면으로 사라졌다가 처음의 점부터 반복',
    ],
    result: 'examples/dashboard-reveal.html',
  },
];

// 원본 프롬프트를 고치지 않고 그대로 Claude Sonnet 5.5에 보내 다시 만든 것 (scripts/try-render.mjs).
// 결과 HTML을 Chrome에서 녹화한 영상(examples/*.mp4)을 보여 준다.
const REMAKES = [
  {
    baseId: 'x-2102476258948927543',
    title: '픽셀 마법사를 그대로 다시 만들기',
    change: '원본 프롬프트를 한 글자도 고치지 않고 Claude Sonnet 5.5에 보내 만든 HTML 애니메이션이에요. 만드는 데 약 5분 걸렸어요.',
    result: 'examples/pixel-wizard-sonnet.mp4',
  },
  {
    baseId: 'prompt-2104114329322704965',
    title: '색상환 설명 영상을 그대로 다시 만들기',
    change: '원본 프롬프트를 그대로 Claude Sonnet 5.5에 보내 만든 HTML 애니메이션이에요. 여덟 가지 색 조화가 차례로 나와요. 만드는 데 약 3분 걸렸어요.',
    result: 'examples/color-wheel-sonnet.mp4',
  },
];

const out = [
  ...EXAMPLES.map(({ edits, ...c }) => {
    const base = byId.get(c.baseId);
    if (!base) throw new Error(`없는 항목: ${c.baseId}`);
    const modifiedPrompt = `${base.prompt}\n\n---\n위 프롬프트에서 다음만 바꿔 주세요:\n${edits.map((e) => `- ${e}`).join('\n')}\n나머지 연출(움직임, 장면 흐름, 완성도)은 원본 프롬프트를 그대로 따라 주세요. HTML 파일 하나로 만들어 주세요.`;
    return { ...c, modifiedPrompt, madeWith: 'Claude Opus 5.5' };
  }),
  ...REMAKES.map((c) => {
    const base = byId.get(c.baseId);
    if (!base) throw new Error(`없는 항목: ${c.baseId}`);
    return { ...c, same: true, modifiedPrompt: base.prompt, madeWith: 'Claude Sonnet 5.5' };
  }),
];

await writeFile(new URL('../data/comparisons.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(`비교 예시 ${out.length}개 저장`);
