# Keyframe · 모션 그래픽 생성기

만들고 싶은 모션그래픽을 말로 적으면, 824개 실제 모션 중 가장 비슷한 것을 출발점으로 찾고 그 프롬프트를 내 요청대로 고쳐 주는 웹앱이에요. 결과 프롬프트를 복사해 Claude에 붙여 넣으면 원하는 영상이 나와요.

- **웹 주소판**: https://woobin-1018.github.io/keyframe/ — GitHub Pages에 올린 화면이 Supabase를 서버로 써요. Google 로그인은 Supabase Auth, 출발점 찾기·프롬프트 고쳐 쓰기·영상 만들기·크레딧은 Supabase Edge Function(`supabase/functions/keyframe/index.ts`)이 맡아서, 모든 기능을 웹 주소에서 그대로 쓸 수 있어요. 영상 만들기는 함수 제한 시간 때문에 2분 안에 끝나야 해요.
- **전체 기능**: 내려받아 내 컴퓨터에서 실행해요. AI 기능에는 각자 발급받은 Claude API 키와 Google 로그인용 클라이언트 ID가 필요해요 (아래 [내 컴퓨터에서 실행](#내-컴퓨터에서-실행) 참고).

- 데이터: 824개 항목(제목·태그·프롬프트·제작자·원본 링크).
  - [Prompt Motion](https://prompt-motion.com/) 244개
  - [motif](https://createmotion.io/) 580개: 프롬프트가 공개된 모션 904개 중 이미 있는 것과 같은 프롬프트로 만든 것, 제목에 욕설이 있거나 감탄만 있는 것, 원본 게시물이 지워져 영상이 안 나오는 것을 뺀 나머지
  - 영상과 썸네일은 원본 서버 주소를 그대로 씁니다. 영상·프롬프트의 권리는 각 제작자에게 있고, 항목마다 제작자와 원본 X·Reddit 게시물을 연결해 두었어요.
  - 한국어 제목·한 줄 요약·프롬프트 번역은 Claude Haiku 5.5로 한 번 만들어 `data/ko.json`에 저장해 두었어요. motif 제목은 X 게시물 첫 줄이라 무슨 모션인지 알기 어려워서, 화면에는 "보름달 아래 픽셀 마법사의 주문 시전"처럼 내용을 말하는 제목을 보여 주고 원래 제목은 원본 게시물 링크에 남겨 뒀어요.
  - X 영상 서버는 다른 사이트에서 온 요청을 막아서, X 영상만 `api/video.js`를 거쳐 받아요(파일을 저장하지 않고 그대로 흘려보내요). Prompt Motion 영상은 반대로 사이트 주소가 있어야 재생되므로 직접 받아요.
- 만들기 1단계 — 출발점 찾기: `api/search.js`가 Claude Opus 5.5(`claude-opus-5-5`, `CLAUDE_MODEL`로 바꿀 수 있음)로 요청과 가장 비슷한 실제 모션을 골라요. 824개 요약 목록(약 5만 5천 토큰)을 함께 보내는데, 목록은 캐시해 두어서 이어지는 검색은 입력 비용이 크게 줄어요.
- 만들기 2단계 — 프롬프트 고쳐 쓰기: `api/generate.js`가 같은 모델로 출발점 프롬프트를 요청에 맞게 다시 써요.
- 이어서 고치기: 결과 화면 아래 칸에 "5초 더 길게"처럼 한 줄을 더 적으면, 같은 모델이 지금 프롬프트에서 그 부분만 고쳐 새 버전(v2, v3…)을 만들어요. 버전마다 8 크레딧이고, 버전 단추로 앞뒤를 오갈 수 있어요.
- 고친 곳 비교 보기: 결과 화면의 '원본과 비교'·'이전 버전과 비교' 탭에서 바뀐 낱말을 표시해요(지운 것은 빨간 줄, 새로 쓴 것은 강조). 줄 단위로 맞춘 뒤 바뀐 줄끼리 낱말 단위로 비교하고, 같은 부분이 길게 이어지면 접어 둬요. 홈의 비교 예시도 같은 방식이에요.
- 바로 영상 만들기: 만들기 2단계에서 정한 프롬프트를 Claude Sonnet 5.5(`claude-sonnet-5-5`)에 보내 브라우저에서 바로 도는 HTML 애니메이션을 받아 그 자리에서 재생해요 (`api/render.js`). 보통 1분 안팎, 긴 설계서는 몇 분 걸려서 받는 대로 흘려보내 진행 상황(구상 중 → 코드 몇 자)을 보여 주고, 끝나면 처음부터·크게 보기·HTML 내려받기를 할 수 있어요. 1번에 20 크레딧. 2,000자 이하 프롬프트는 Sonnet 5.5가 더 꼼꼼히(effort medium), 그보다 긴 설계서는 제한 시간 안에 끝나게 가볍게(effort low) 만들어요 (`RENDER_MEDIUM_MAX_CHARS`로 기준 변경). 시험해 보니 1,000자 프롬프트를 low로 19초·약 $0.03이 들었어요. 만든 페이지는 바깥과 통신하지 못하게 막은 칸(iframe sandbox + 보안 정책) 안에서만 돌고, 계정별로 이 브라우저에 최근 6개까지 남고, 로그아웃하면 보이지 않아요.
- 내 API 키로 영상 만들기(개발 초기 기능): 만들기 2단계의 '내 API 키로 만들기'에서 내 Claude API 키를 넣고 확인을 누르면, 키가 쓸 수 있는 모델을 조회해 '인증 완료'를 보여 줘요 (`api/key-check.js`, 토큰 비용 없음). 인증되면 사이트 크레딧 대신 그 키로 만들고, 모델(Sonnet·Opus·Haiku 5.5)과 노력 정도(자동·낮음·보통·높음)를 고를 수 있어요. 키는 브라우저에만 저장되고(기억하기를 끄면 창을 닫을 때 지워짐, 로그아웃하면 지워짐), 서버는 요청을 보낼 때만 쓰고 저장하거나 기록하지 않아요 (`lib/user-key.js`).
- 정책: 홈 맨 아래와 로그인 창에서 이용약관·개인정보 처리방침·운영 정책을 볼 수 있어요.
- 메뉴: 홈 · 만들기 · 둘러보기 · 내 기록 · 보관함. 만들기는 프롬프트를 넣고 바로 영상으로 만드는 화면이에요. 프롬프트는 홈 입력창이나 둘러보기의 ‘내 것으로 바꾸기’로 만들고, 결과 화면의 ‘다음: 영상 만들기’를 누르면 그 프롬프트를 들고 만들기로 넘어가요. 프롬프트 칸은 늘 빈 칸으로 시작하고(미리 채우지 않음), 만든 영상은 계정별로 저장돼서 로그아웃하면 보이지 않아요.
- 둘러보기: 카테고리·환경·비율·글자로 거르기는 브라우저에서 바로 동작해요. 썸네일에 마우스를 올리면 영상이 재생돼요.
- 로그인: Google 계정으로 로그인한 사람만 프롬프트를 만들 수 있어요. 서버가 Google 공식 라이브러리(`google-auth-library`)로 로그인 토큰을 확인하고, 서명한 쿠키로 로그인 상태를 기억해요 (`lib/auth.js`, `api/auth/*`).
- 크레딧: 계정마다 하루 150 크레딧. 출발점 찾기 2, 프롬프트 고쳐 쓰기·이어서 고치기 8 → 프롬프트 1개에 10 크레딧, 바로 영상 만들기 20. AI가 결과를 못 내면 돌려줘요. 한 사람이 1분에 8번 넘게 부르면 잠깐 막고, 바로 영상 만들기는 한 사람당 한 번에 하나만 돌아가요 (`lib/limit.js`).
- 빠른 첫 화면: 처음에는 카드에 필요한 것만 담은 `data/cards.json`(압축 시 약 130KB)으로 화면을 그리고, 프롬프트 본문(`motions.json`)과 번역(`ko.json`, 합쳐 압축 시 약 900KB)은 화면이 뜬 뒤에 받아요.
- 내 기록·보관함: 만든 프롬프트는 로그인한 계정별로, 찜한 모션은 그냥 이 브라우저(localStorage)에 저장돼요. 기록은 로그인했을 때만 보여요.
- 화면 구성: 홈(요청 적기·최근 기록·원본 vs 수정본 예시·추천 모션) → 결과 화면, 그리고 둘러보기·내 기록·보관함. PC에서는 왼쪽 아이콘 줄, 휴대폰에서는 아래 탭으로 옮겨 다녀요. 주소가 화면마다 달라서(`#/home`, `#/result`, `#/browse`, `#/history`, `#/saved`, 모션 상세는 `#/m/모션id`) 뒤로 가기와 링크 공유가 돼요.

## 폴더 구조

| 경로 | 내용 |
|---|---|
| `index.html`, `styles.css`, `app.js`, `favicon.svg` | 화면, 탭 아이콘 |
| `api/search.js` | 출발점 찾기 서버 함수 |
| `api/generate.js` | 프롬프트 고쳐 쓰기 서버 함수 |
| `api/auth/` | Google 로그인·내 정보·로그아웃 |
| `api/render.js` | 바로 영상 만들기 (프롬프트 → HTML 애니메이션, 내 API 키도 받음) |
| `api/key-check.js` | 내 API 키 확인 (모델 목록 조회) |
| `api/video.js` | X 영상 중계 (목록에 있는 영상만, 중간 저장소에 일주일 보관) |
| `lib/render-system.js` | 바로 영상 만들기에 쓰는 지시문 |
| `shared.js` | 화면과 스크립트가 같이 쓰는 값 (설치가 필요한 도구 목록) |
| `lib/auth.js` | 로그인 토큰 확인, 로그인 쿠키 |
| `lib/user-key.js` | 내 API 키 모양 검사, 고를 수 있는 모델·노력 정도 |
| `lib/limit.js` | 계정별 하루 크레딧, 연속 요청 제한 |
| `data/motions.json` | 모든 항목 |
| `data/cards.json` | 첫 화면용 가벼운 목록 (`npm run index`가 만듦) |
| `data/search-index.json` | 출발점 찾기용 요약 목록 |
| `data/video-check.json` | 마지막 영상 점검 결과 (`npm run check:videos`) |
| `data/comparisons.json` | 원본 vs 수정본 비교 예시 (직접 추가) |
| `examples/` | 수정본 결과 HTML |
| `scripts/` | 수집(`scrape.mjs`: Prompt Motion, `scrape-motif.mjs`: motif)·제목 정리(`clean-titles.mjs`)·목록 만들기·개발 서버 |

## 내 컴퓨터에서 실행

[Node.js](https://nodejs.org/) 18 이상이 필요해요.

1. 이 저장소를 내려받기: `git clone` 하거나 GitHub의 Code → Download ZIP
2. 폴더 안에 `.env.local` 파일을 만들고 아래처럼 적기 (각 값은 아래 설명대로 발급)

   ```
   ANTHROPIC_API_KEY=sk-ant-...
   GOOGLE_CLIENT_ID=1234567890-xxxx.apps.googleusercontent.com
   SESSION_SECRET=아무렇게나-길게-적은-글자
   ```

3. `npm install`
4. `npm run dev` → 브라우저에서 http://localhost:5173

- `ANTHROPIC_API_KEY`: [Claude Console](https://platform.claude.com/)에서 발급.
- `GOOGLE_CLIENT_ID`: 아래 [Google 로그인 설정](#google-로그인-설정) 참고.
- `SESSION_SECRET`: 로그인 쿠키에 서명하는 비밀 글자. 32자 이상 아무 글자나 적으면 돼요 (예: PowerShell에서 `[guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()` 결과). 없으면 서버를 다시 켤 때마다 다시 로그인해야 해요.

키가 없어도 둘러보기, 원본 프롬프트 복사, 비교 예시는 동작해요. 만들기(출발점 찾기·프롬프트 고쳐 쓰기)만 로그인과 키가 필요해요.

`.env.local`은 `.gitignore`에 들어 있어 저장소에 올라가지 않아요. 키를 코드나 다른 파일에 적지 마세요.

## Google 로그인 설정

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 하나 만들어요.
2. **API 및 서비스 → OAuth 동의 화면**에서 앱 이름(Keyframe)과 지원 이메일을 적고, 사용자 유형은 **외부**, 상태는 **테스트**로 둬요. 테스트 상태에서는 **테스트 사용자**에 넣은 Google 계정만 로그인할 수 있어요.
3. **API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**, 애플리케이션 유형은 **웹 애플리케이션**.
4. **승인된 JavaScript 원본**에 `http://localhost`와 `http://localhost:5173` 두 개를 넣어요 (다른 포트를 쓰면 그 주소도).
5. 만들어진 **클라이언트 ID**(`...apps.googleusercontent.com`)를 `.env.local`의 `GOOGLE_CLIENT_ID=`에 적고 서버를 다시 켜요.

클라이언트 ID는 브라우저의 로그인 버튼에 쓰이는 공개 값이라 비밀이 아니에요. 함께 나오는 **클라이언트 보안 비밀번호(secret)는 이 앱에서 쓰지 않으니** 어디에도 적지 마세요.

## 데이터 새로 받기

```
npm run scrape
npm run scrape:motif
npm run clean
npm run translate
npm run retitle
npm run index
```

`scrape:motif`는 이미 있는 항목(같은 id·같은 X 게시물·같은 프롬프트)을 건너뛰고 새 것만 뒤에 덧붙여요. 서버에 부담을 주지 않도록 한 페이지씩 쉬어 가며 받아서 10분쯤 걸려요. 제목 규칙(`scripts/title-rules.mjs`: 욕설, 내용 없는 감탄)에 걸리는 것도 받을 때 건너뛰어요. 규칙을 바꿨다면 `npm run clean`으로 이미 받은 목록도 정리해요. 새 항목은 `npm run translate`(요약·번역)와 `npm run retitle`(한국어 제목)로 한국어 정보를 채워요. 둘 다 이미 만든 항목은 건너뛰고 API 키가 필요해요. 그다음 `npm run index`로 검색 목록과 첫 화면용 목록을 다시 만들고 개발 서버를 다시 켜요.

### 영상 점검

원작자가 글을 지우면 X·Reddit 영상이 사라져요. `npm run check:videos`는 모든 영상의 앞부분 1KB만 받아 보고 불러올 수 없는 것을 `data/video-check.json`에 적어요(3~5분). `npm run check:videos -- --fix`로 실행하면 그 항목들을 목록에서 빼고 목록을 다시 만들어요. 점검 전에 사라진 영상은 상세 창에서 썸네일과 함께 "원본 영상을 불러오지 못했어요" 안내와 원본 글 링크가 나와요.

### 원작자 삭제 요청

`.env.local`에 `CONTACT_EMAIL=받을주소`를 적으면 상세 창·소개 창·홈 아래에 '삭제 요청' 링크가 생겨요(항목 id가 제목에 들어간 메일 쓰기 창이 열려요). 요청이 오면 `data/motions.json`에서 그 항목을 지우고 `npm run index`를 실행하세요. 주소를 적지 않으면 링크는 숨겨져요.

## 원본 vs 수정본 비교 예시 추가하기

1. 원본 프롬프트를 고쳐 Claude에 넣고, 나온 HTML을 `examples/이름.html`로 저장해요. 비교 화면에서 원본과 함께 처음부터 재생되도록 파일 끝에 `window.player = { play(), stop() }`를 두고, 주소에 `?still`이 붙으면 대표 장면 한 장만 그려 두세요 (`examples/logo-reveal.html` 참고).
2. `scripts/build-comparisons.mjs`의 목록에 항목을 추가하고 `node scripts/build-comparisons.mjs`를 실행해요. 아래 모양으로 `data/comparisons.json`이 만들어져요.

```json
[
  {
    "baseId": "twoclipping-5cba86",
    "title": "UI 모핑을 네온 색으로",
    "change": "흑백 대신 네온 그린 한 가지 색, 템포 120 → 90 BPM",
    "modifiedPrompt": "고친 프롬프트 전문",
    "result": "examples/twoclipping-neon.html"
  }
]
```

`baseId`는 원본 항목 주소의 `#` 뒤 부분이에요. 항목이 하나라도 있으면 '예시' 구역이 나타나요.

## 크레딧

API 키 비용이 실수로 많이 나가지 않게 `lib/limit.js`가 로그인한 계정마다 하루 크레딧을 셉니다. 한국 시간 자정에 다시 채워지고, 개발 서버를 다시 켜도 다시 채워져요.

| 구분 | 크레딧 | 바꾸는 환경 변수 (`.env.local`에 적기) |
|---|---|---|
| 하루에 받는 크레딧 | 150 | `CREDITS_PER_DAY` |
| 출발점 찾기 1번 | 2 | `CREDIT_COST_SEARCH` |
| 프롬프트 고쳐 쓰기·이어서 고치기 1번 | 8 | `CREDIT_COST_GENERATE` |
| 바로 영상 만들기 1번 | 20 | `CREDIT_COST_RENDER` |

프롬프트 1개를 만들면 10 크레딧(Opus 기준)이 들어서, 하루 150 크레딧이면 15개를 만들 수 있어요. 사이트 전체로도 하루 호출 수 상한(`LIMIT_SEARCH_TOTAL_PER_DAY` 50, `LIMIT_GENERATE_TOTAL_PER_DAY` 300, `LIMIT_RENDER_TOTAL_PER_DAY` 30)이 있고, 한 사람이 1분에 `BURST_PER_MINUTE`(8)번 넘게 부르면 크레딧을 쓰지 않고 잠깐 거절해요.

바로 영상 만들기 화면만 비용 없이 시험하려면 `.env.local`에 `RENDER_MOCK=renders/파일.html`을 적어요. AI를 부르지 않고 그 파일을 천천히 흘려보내요. 배포할 때는 Vercel 함수 제한 시간 안(`vercel.json`의 300초, 서버가 285초에 스스로 멈추고 크레딧을 돌려줌)에 끝나도록 Sonnet 5.5를 낮은 effort로 불러요.

- 더 확실한 안전장치로 [Claude Console](https://platform.claude.com/) → Billing에서 월 사용 한도(spend limit)를 정해 두면 좋아요.
- 이 코드는 Vercel 서버 함수 형식으로 짜여 있어 (`vercel.json`), 나중에 공개 사이트로 배포할 수도 있어요. 그때는 크레딧이 서버를 다시 켜도 유지되도록 Upstash Redis 연결(`lib/limit.js` 주석 참고)을 쓰고, Google Cloud의 승인된 JavaScript 원본에 사이트 주소를 추가하세요.
