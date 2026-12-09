// 목록에 넣지 않을 제목 규칙. motif 항목 제목은 X·Reddit 게시물 첫 줄이라 욕설이나 내용 없는 감탄만 있는 경우가 있다.
// scrape-motif.mjs가 새 항목을 받을 때, clean-titles.mjs가 이미 받은 목록을 정리할 때 같이 쓴다.

// 욕설·약물 (가린 글자 f*ck, sh*t, **** 포함)
const PROFANE = /\bf[\*u]?c?k|\bfck|sh[i\*]t\b|(?<![.\w])wtf\b|\bdamn\b|\*{3,}|drug/i;

// 무엇을 만든 영상인지 알 수 없는 감탄·인사만 있는 제목
const HYPE = [
  /^this is (insane|wild|getting ridiculous)\b/i,
  /^claude opus is insane!?$/i,
  /^my god,? opus/i,
  /^man 5\.5 is mindblowing/i,
  /^i want to show you guys something/i,
  /^challenge accepted$/i,
  /^this guy is a gen/i,
  /^i couldn'?t resist/i,
  /^hey builders/i,
  /^이야/,
  /^\d+\/\d+\s*\W*$/,           // "1/7 🎬🔥"
  /^(claude )?opus 5\.5\.?$/i,   // 모델 이름만
];

export function unfitTitle(title = '') {
  const t = title.trim();
  if (PROFANE.test(t)) return '욕설·부적절';
  if (HYPE.some((re) => re.test(t))) return '내용 없는 감탄';
  return '';
}
