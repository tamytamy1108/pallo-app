/**
 * 화면 시나리오 (scripts/qa/run.mjs 가 돌려요). 한 시나리오 = 누가(who) · 어디서(path 또는 story) · 무엇을 누르고(steps) · 무엇을 봐야 하는지(expect).
 *
 * who: 개발용 사람 (lib/dev-profile) — guest 비회원 · trial 체험 예약 · pending 연동 확인 중 · rejected 연동 안 됨 ·
 *      linked 회원 · two-ms 멤버십 둘 · pro-member 프로+회원 · pro 프로 · supporter 서포터 스텝
 * story: Storybook 스토리 id (서버 응답을 그대로 채운 화면 — 실제 서버처럼 빠진 값이 있는 경우를 재현할 때)
 * steps: ['tap', 글자, { optional: true 면 없을 때 건너뜀 }] · ['tapId', testID] · ['scroll', dy] · ['wait', ms] · ['untilText', 글자] · ['dismiss'] · ['reload'] · ['go', 주소] · ['assertUrl', 정규식] · ['shot', 이름] · ['js', 식]
 * autoDismiss: false 면 열자마자 뜨는 공지 팝업을 닫지 않아요 (팝업 자체를 볼 때)
 * tutorials: true 면 처음 사용 · 멤버 가이드를 끝내지 않은 사람으로 열어요 (기본은 끝낸 사람 — 가이드 막이 화면을 덮어서 · run.mjs)
 * expect: ['noNestedButtons'] · ['sameSize', testID 앞부분, { dim:'wh', tol }] · ['topAligned', idA, idB] · ['visibleId', id, 개수] · ['text', 글자] · ['textExact', 글자] · ['noText', 글자]
 *         · ['noClipped', { allow: [정규식], within: testID 앞부분 }] · ['noTextMatch', 정규식, 이유] · ['url', 경로 정규식] · ['noClippedButtons'] · ['noOverflowX'] · ['noBrokenImages'] · ['noErrors'] · ['js', 식]
 * widths: 폰 폭 (360 작은 안드로이드 · 390 아이폰 기본 · 430 아이폰 Pro Max/Plus)
 */
import fs from 'node:fs';

const PHONES = [360, 390, 430];

/** 멤버 가이드 예시 화면 장 순서 (components/tutorial/member-guide SLIDES) */
const MEMBER_GUIDE_SLIDES = ['attend', 'invite', 'race', 'dress', 'note', 'team'];

/** 화면마다 늘 보는 것: 버튼 글자 안 잘림 · 화면 밖으로 안 삐짐 · 그림 다 뜸 · 버튼 안 버튼 없음 · 빨간 에러 없음 */
const BASIC = [['noClippedButtons'], ['noOverflowX'], ['noOutlineCross'], ['noPctSqueeze'], ['noLooseBubble'], ['noBrokenImages'], ['noNestedButtons'], ['noErrors']];

/** 속도 점검용 (2026-12-09) — 라운지 숨은 탭(투명 · 높이 0) 안에서 도는 캐릭터 깜빡임 수 */
const HIDDEN_BLINKS = `(() => {
  const inHidden = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.opacity === '0' && s.height === '0px' && s.overflow === 'hidden') return true; } return false; };
  const isBlink = (el) => { const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$')); let f = k ? el[k] : null; for (let i = 0; f && i < 14; i++, f = f.return) { const t = f.type; if (typeof t === 'function' && (t.displayName || t.name) === 'Blink') return true; } return false; };
  return document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target && inHidden(a.effect.target) && isBlink(a.effect.target)).length;
})()`;
/** 라운지 숨은 탭 칸 수 (미리 그려 둔 탭) */
const HIDDEN_SUBTABS = `[...document.querySelectorAll('div')].filter((d) => { const s = getComputedStyle(d); return s.opacity === '0' && s.height === '0px' && s.overflow === 'hidden' && s.position === 'absolute' && d.childElementCount > 0; }).length`;
/** 홈 라운지 미리보기의 가운데 카드 — 화면 가운데에 가장 가까운 카드 (양옆 카드는 옆으로 비켜 있어요) */
const PREVIEW_CARD = `(() => { const c = [...document.querySelectorAll('[aria-label*="게시물:"]')].map((el) => { const r = el.getBoundingClientRect(); return [Math.abs(r.left + r.width / 2 - innerWidth / 2), el.getAttribute('aria-label')]; }).sort((a, b) => a[0] - b[0])[0]; return c ? c[1] : null; })()`;
/** 3D 지도 그리기 고리(stage loop)가 프레임을 부탁한 수 · 그린 수를 세요 */
const COUNT_MAP_FRAMES = `(() => {
  if (!window.__qaRafWrapped) {
    const r = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => { if (cb && cb.name === 'loop') window.__loopRaf = (window.__loopRaf || 0) + 1; return r(cb); };
    for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) {
      const f = P.drawElements;
      P.drawElements = function (...a) { window.__draws = (window.__draws || 0) + 1; return f.apply(this, a); };
    }
    window.__qaRafWrapped = true;
  }
  window.__loopRaf = 0;
  window.__draws = 0;
  return true;
})()`;

export const SCENARIOS = [
  // ---- 멤버 가이드: 예시 화면이 빈 칸으로 남던 것 → 캡처 그림으로 (2026-12-09) ----
  {
    id: 'tutorial-member-guide-shots',
    title: '멤버 가이드 예시 화면 6장이 모두 그림으로 보여요 (빈 칸 없이 · 4배 캡처 그대로)',
    who: 'linked',
    path: '/home',
    tutorials: true,
    widths: PHONES,
    steps: [
      ['js', "for (const p of ['pallo@linked-', 'pallo-']) localStorage.setItem(p + 'mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE'] }))"],
      ['reload'],
      ['tap', '보러 가기'],
      // 장마다 예시 칸 안 그림이 읽혔고(가로 1000px 이상 = 4배 캡처) 칸 높이만큼 크게 보였는지 적어 두고, 끝에 한 번에 봐요
      ...MEMBER_GUIDE_SLIDES.flatMap((k, i) => [
        ...(i ? [['tap', '다음']] : []),
        ['wait', 900],
        ['js', `(window.qaShots = window.qaShots ?? []).push([...document.querySelectorAll('[aria-label^="예시 화면"] img')].some((i) => i.complete && i.naturalWidth >= 1000 && i.getBoundingClientRect().height >= 240))`],
        ['shot', `${i + 1}-${k}`],
      ]),
    ],
    expect: [['js', `(window.qaShots?.length === ${MEMBER_GUIDE_SLIDES.length} && window.qaShots.every(Boolean)) || '빈 예시 화면: ' + JSON.stringify(window.qaShots)`], ['noBrokenImages'], ['noOverflowX'], ['noErrors']],
  },
  // ---- 속도 (2026-12-09): 빨라져도 사라지는 것 · 달라 보이는 것 없이 ----
  {
    id: 'speed-lounge-subtabs',
    // 숨은 탭은 화면을 잠깐 안 만질 때 하나씩 미리 그려 둬요 · 숨은 탭 캐릭터는 안 깜빡이고, 눌러 보면 내용이 그대로 떠요
    title: '라운지: 숨은 탭을 쉴 때 미리 그려 두고, 숨은 탭 깜빡임은 쉬어요 — 눌러 보면 내용 그대로',
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ['wait', 9000],
      ['js', `(() => { const n = ${HIDDEN_SUBTABS}; if (n < 2) throw new Error('숨은 탭을 미리 안 그렸어요: ' + n); const b = ${HIDDEN_BLINKS}; if (b) throw new Error('숨은 탭에서 깜빡임 ' + b + '개가 돌아요'); return true; })()`],
      ['tap', '커뮤니티', { wait: 900 }],
      ['shot', 'com'],
      ['tap', '챌린지', { wait: 900 }],
      ['shot', 'chal'],
      ['tap', '번개 · 동아리', { wait: 900 }],
      ['shot', 'meet'],
    ],
    expect: [['js', `(() => { const b = ${HIDDEN_BLINKS}; return b ? '숨은 탭에서 깜빡임 ' + b + '개' : true; })()`], ...BASIC],
  },
  {
    id: 'speed-home-preview-offscreen',
    // 미리보기가 스크롤로 화면 밖이면 카드 넘기기를 쉬고, 보이면 2.5초마다 넘어가요
    title: '홈 라운지 미리보기: 화면 밖에선 쉬고, 보이면 넘어가요',
    who: 'linked',
    path: '/home',
    widths: [390],
    steps: [
      ['wait', 3500],
      ['js', `(() => { window.__pv = ${PREVIEW_CARD}; if (!window.__pv) throw new Error('미리보기 카드가 없어요'); return true; })()`],
      ['wait', 3200],
      ['js', `(() => { const now = ${PREVIEW_CARD}; if (now !== window.__pv) throw new Error('화면 밖인데 넘어갔어요'); return true; })()`],
      ['js', `(() => { document.querySelector('[aria-label*="게시물:"]').scrollIntoView({ block: 'center' }); return true; })()`],
      ['wait', 3600],
      ['shot', 'preview'],
    ],
    expect: [['js', `(() => (${PREVIEW_CARD} !== window.__pv ? true : '보이는데 카드가 안 넘어가요'))()`], ...BASIC],
  },
  {
    id: 'speed-library-map-pause',
    // 다른 탭에 가 있으면 숨은 3D 지도는 프레임을 부탁하지 않고, 돌아오면 다시 움직여요
    title: '라이브러리 3D 지도: 다른 탭에선 그리기를 쉬고, 돌아오면 다시 움직여요',
    who: 'linked',
    path: '/library?map=3d',
    widths: [390],
    steps: [
      ['wait', 7000],
      ['js', COUNT_MAP_FRAMES],
      ['wait', 1000],
      ['js', `(() => { if (!(window.__loopRaf > 0 && window.__draws > 0)) throw new Error('라이브러리에서 지도가 안 움직여요'); return true; })()`],
      ['tap', '홈', { wait: 1500 }],
      // 홈에 처음 오면 공지 팝업이 떠서 아래 탭 바를 가려요
      ['dismiss'],
      ['js', COUNT_MAP_FRAMES],
      ['wait', 1200],
      ['js', `(() => { if (window.__loopRaf || window.__draws) throw new Error('홈에 있는데 숨은 지도가 프레임을 돌려요: ' + window.__loopRaf); return true; })()`],
      ['tap', '라이브러리', { wait: 1500 }],
      ['js', COUNT_MAP_FRAMES],
      ['wait', 1200],
      ['shot', 'back'],
    ],
    expect: [['js', `(window.__loopRaf > 0 && window.__draws > 0) ? true : '돌아왔는데 지도가 멈춰 있어요'`], ...BASIC],
  },
  // ---- 라운지: 폰에서 찾은 것 (2026-12-07) ----
  {
    id: 'lounge-create-sheet',
    title: '라운지 + → 무엇을 만들까요? 칸 네 개가 모두 같은 크기',
    who: 'linked',
    path: '/lounge',
    widths: PHONES,
    steps: [['tap', '만들기'], ['wait', 900], ['shot', 'sheet']],
    expect: [['sameSize', 'create-tile-', { dim: 'wh' }], ['noClipped', { within: 'create-tile-' }], ...BASIC],
  },
  {
    id: 'lounge-create-sheet-tabs',
    title: '번개 · 동아리 / 챌린지 탭에서 + — 순서만 바뀌고 칸 크기는 같음',
    who: 'linked',
    path: '/lounge',
    widths: [430],
    steps: [['tap', '번개 · 동아리'], ['tap', '만들기'], ['wait', 900], ['shot', 'meet']],
    expect: [['sameSize', 'create-tile-', { dim: 'wh' }], ['noClipped', { within: 'create-tile-' }], ...BASIC],
  },
  {
    id: 'lounge-meet-map',
    title: '번개 · 동아리 지도: 지역 목록이 지도 위 끝에 붙어요 (가운데 떠 있지 않게)',
    who: 'linked',
    path: '/lounge',
    widths: PHONES,
    steps: [['tap', '번개 · 동아리'], ['wait', 1200], ['shot', 'map']],
    expect: [['topAligned', 'kmap-map', 'kmap-list'], ...BASIC],
  },
  {
    id: 'story-korea-map-few',
    title: '(스토리) 지역 두세 곳만 있을 때도 목록이 위에',
    story: 'meet-koreamap--all',
    widths: [390, 430],
    expect: [['topAligned', 'kmap-map', 'kmap-list'], ['noOverflowX']],
  },
  {
    id: 'story-challenge-server-poster',
    title: '(스토리 · 서버 응답 그대로) 포스터 글자가 다 보이고 (MY / CHAL / LENGE) 카드마다 연 사람 프로필이 왼쪽 아래에',
    story: 'challenge-challengetab--default',
    widths: PHONES,
    expect: [['noClipped', { allow: ['^30일 영어 일기 3줄$'] }], ['text', 'MOVE'], ['visibleId', 'ch-host-', 3], ...BASIC],
  },
  // 첫 스터디 전 D-N 카드 (2026-12-09): 날마다 같은 제목 한 줄 · 팔로 포즈만 바뀌어요(기본 · 기울이기 · 점프) — 어느 포즈도 버튼 · 카드 테에 안 닿고 글자 안 잘림
  ...[
    ['d-7', 'D-7'],
    ['d-3', 'D-3'],
    ['d-1', 'D-1'],
  ].map(([s, d]) => ({
    id: `story-upcoming-card-${s}`,
    title: `(스토리) 첫 스터디 전 카드 ${d}: 'Your debut is coming.' · 첫 출석 알약이 잘리지 않고 팔로가 카드 안에`,
    story: `home-upcomingcard--${s}`,
    widths: PHONES,
    expect: [['text', d], ['text', 'Your debut is coming.'], ['text', 'COMING SOON'], ['noClipped'], ...BASIC],
  })),
  {
    id: 'lounge-challenge-tab',
    title: '챌린지 탭: 카드 포스터 · 연 사람 프로필이 보이고 글자 안 잘림',
    who: 'linked',
    path: '/lounge',
    widths: PHONES,
    steps: [['tap', '챌린지'], ['wait', 1200], ['shot', 'top'], ['scroll', 500], ['shot', 'cards']],
    expect: [['visibleId', 'ch-poster-', 1], ['visibleId', 'ch-host-', 1], ...BASIC],
  },
];

// ---- 둘러보기 (사람 × 탭): 위에서 아래까지 넘기며 공통 검사 + 스크린샷 ----
const PEOPLE = ['guest', 'trial', 'pending', 'rejected', 'linked', 'two-ms', 'pro-member', 'pro', 'supporter'];
const SCROLL_SHOTS = [['shot', '1'], ['scroll', 700], ['shot', '2'], ['scroll', 700], ['shot', '3'], ['scroll', 700], ['shot', '4'], ['scroll', 900], ['shot', '5']];
const LOUNGE_TABS = ['추천', '커뮤니티', '챌린지', '번개 · 동아리'];
for (const who of PEOPLE) {
  SCENARIOS.push(
    { id: `sweep-home-${who}`, title: `둘러보기 · 홈 · ${who}`, who, path: '/home', widths: [390], steps: SCROLL_SHOTS, expect: [['listClipped'], ...BASIC], sweep: true },
    { id: `sweep-my-${who}`, title: `둘러보기 · 마이 · ${who}`, who, path: '/my', widths: [390], steps: SCROLL_SHOTS, expect: [['listClipped'], ...BASIC], sweep: true },
    ...LOUNGE_TABS.map((t, i) => ({ id: `sweep-lounge${i}-${who}`, title: `둘러보기 · 라운지 ${t} · ${who}`, who, path: '/lounge', widths: [390], steps: [['tap', t], ['wait', 1200], ...SCROLL_SHOTS.slice(0, 7)], expect: [['listClipped'], ...BASIC], sweep: true })),
  );
}

// ---- 둘러보기에서 찾은 것 (2026-12-07) ----
SCENARIOS.push(
  {
    id: 'story-club-thumb-word',
    title: '(스토리) 동아리 목록 썸네일 영문 단어가 칸에 맞게 줄어요 (HAEUNDAE · 웹은 adjustsFontSizeToFit 이 안 돼요)',
    story: 'meet-meettab--default',
    widths: [360, 430],
    expect: [['noClipped', { allow: ['[가-힣]'] }], ['noOverflowX']],
  },
  {
    id: 'story-challenge-count-narrow',
    title: "(스토리) 좁은 폰(360)에서 챌린지 카드 '128명 · 오늘 61명 인증' 이 … 없이 다 보여요",
    story: 'challenge-challengetab--default',
    widths: [360],
    expect: [['noClipped', { allow: ['^30일 영어 일기 3줄$'] }]],
  },
);
SCENARIOS.push({
  id: 'my-branch-partners',
  title: '마이 › 지점 안내 협업 업체 칸: 혜택 글이 … 없이 다 보여요 (원서 15% 할인 · 노트 1,000원 할인)',
  who: 'linked',
  path: '/my',
  widths: [360, 390, 430],
  steps: [['untilText', '협업 업체 · 멤버 혜택'], ['tap', '협업 업체 · 멤버 혜택', { wait: 600 }], ['shot', 'partners']],
  expect: [['noClippedButtons'], ['noOverflowX']],
});
SCENARIOS.push({
  id: 'story-meet-card-place',
  title: '(스토리) 번개 카드: 날짜 · 장소가 두 줄이라 좁은 폰에서도 장소가 … 없이 보이고 카드 높이가 모두 같아요',
  story: 'meet-meettab--default',
  widths: [360, 390, 430],
  expect: [['noClipped', { allow: ['[가-힣].{24,}'] }], ['sameSize', 'meet-card-'], ['noOverflowX']],
});

// ---- 행동 시나리오 (사람처럼 누르고 확인 · 2026-12-07 사용자 확인) ----
SCENARIOS.push(
  {
    id: 'flow-home-popup-once',
    title: "홈 공지 팝업: '오늘은 그만 보기' 누르면 다른 탭에 다녀와도 · 다시 열어도 오늘은 안 떠요",
    who: 'linked',
    path: '/home',
    autoDismiss: false,
    widths: [390],
    steps: [['untilText', '오늘은 그만 보기', 15000], ['tap', '오늘은 그만 보기'], ['go', '/lounge'], ['go', '/home'], ['wait', 5000], ['reload'], ['wait', 5000], ['shot', 'after']],
    expect: [['noText', '오늘은 그만 보기'], ...BASIC],
  },
  {
    id: 'flow-guest-create-guard',
    title: '비회원이 라운지 + 를 누르면 만들기 시트 대신 회원 안내가 떠요',
    who: 'guest',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '만들기'], ['wait', 1200], ['shot', 'guard']],
    expect: [['noText', '무엇을 만들까요?'], ['text', '글을 올리려면'], ...BASIC],
  },
  {
    id: 'flow-pending-create-guard',
    title: "연동 확인 중인 사람이 + 를 누르면 '지점 연동이 끝나야 해요' 알림",
    who: 'pending',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '만들기'], ['wait', 600], ['shot', 'toast']],
    expect: [['noText', '무엇을 만들까요?'], ['text', '지점 연동이 끝나야 해요']],
  },
  {
    id: 'flow-my-lock-guest',
    title: "비회원 마이: 랭킹 · 배지 아래는 '지점 회원이 되면 열려요' 로 잠겨요",
    who: 'guest',
    path: '/my',
    widths: [390],
    steps: [['untilText', '지점 회원이 되면 열려요'], ['shot', 'lock']],
    expect: [['text', '지점 회원이 되면 열려요'], ...BASIC],
  },
  {
    id: 'flow-my-open-linked',
    title: '회원 마이: 잠김 칸 없이 PRO\'S NOTE · 내 스터디가 보여요',
    who: 'linked',
    path: '/my',
    widths: [390],
    steps: [['untilText', '내 스터디'], ['shot', 'open']],
    expect: [['noText', '지점 회원이 되면 열려요'], ['text', '내 스터디'], ...BASIC],
  },
  {
    id: 'flow-my-pro-team',
    title: '프로 마이: 리딩 팀 탭이 있고 회원 마이와 같은 칸 모양이에요',
    who: 'pro',
    path: '/my',
    widths: [390],
    steps: [['untilText', '리딩 팀'], ['tap', '리딩 팀'], ['shot', 'team']],
    expect: [['text', '리딩 팀'], ...BASIC],
  },
  {
    id: 'flow-join-challenge',
    title: "챌린지 참여하기 → '참여했어요' 알림 → 참여 중으로 옮겨가요",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '챌린지'], ['wait', 1200], ['tap', '참여하기'], ['untilText', '참여했어요', 6000], ['shot', 'joined']],
    expect: [['text', '참여했어요'], ...BASIC],
  },
);

// ---- 정했는데 빠지거나 안 되는 것 (정한 기록: 메모리 · 디자인 기준 · 커밋) ----
const TABS = [['home', '/home'], ['my', '/my'], ['lounge', '/lounge']];
SCENARIOS.push(
  {
    id: 'agreed-hidden-launch',
    title: '출시 때 숨기기로 한 기능(스토리 · 해외 동행 · 나도 해외에 있어요)이 + 만들기에 다시 안 나와요',
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '만들기'], ['wait', 900]],
    expect: [['noText', '스토리 올리기'], ['noText', '동행 구하기'], ['noText', '나도 해외에 있어요'], ['visibleId', 'create-tile-', 4]],
  },
  {
    id: 'agreed-lounge-tabs',
    title: '라운지 탭은 추천 · 커뮤니티 · 챌린지 · 번개 · 동아리 넷 (해외 동행 탭 숨김)',
    who: 'linked',
    path: '/lounge',
    widths: [390],
    expect: [['text', '번개 · 동아리'], ['noTextMatch', '해외 동행', '출시 때 숨김']],
  },
  ...TABS.flatMap(([k, path]) => [
    {
      id: `agreed-word-soon-${k}`,
      title: `'커밍순' 하나로 — '곧 열려요' · '준비 중' 이 안 보여요 (${k})`,
      who: 'linked',
      path,
      widths: [390],
      steps: k === 'lounge' ? [['tap', '번개 · 동아리'], ['wait', 1200]] : [['scroll', 1400]],
      expect: [['noTextMatch', '곧 열려요|준비 중', '디자인 기준: 커밍순 하나']],
    },
    {
      id: `agreed-level-${k}`,
      title: `레벨은 Lv.N — 'Intermediate 2' 같은 말이 안 보여요 (${k})`,
      who: 'two-ms',
      path,
      widths: [390],
      steps: [['scroll', 1400]],
      expect: [['noTextMatch', '(Beginner|Intermediate|Advanced) ?\\d', '레벨은 Lv.2 처럼']],
    },
  ]),
  {
    id: 'agreed-challenge-host',
    title: '챌린지 카드 왼쪽 아래에 연 사람 프로필 (2026-12-04 정함 · 서버 목록 응답 2026-12-07)',
    story: 'challenge-challengetab--default',
    widths: [390],
    expect: [['visibleId', 'ch-host-', 3]],
  },
  {
    id: 'agreed-no-ai-in-notes',
    title: "회원이 보는 PRO'S NOTE 에 AI 표시가 없어요 (프로가 쓴 것으로 보여요)",
    who: 'linked',
    path: '/my',
    widths: [390],
    steps: [['untilText', "PRO'S NOTE"]],
    expect: [['noTextMatch', 'AI ?(초안|작성|생성|요약)', '회원에겐 AI 표시 없음']],
  },
);

// ---- 사람별 화면 (사람 × 탭): 그 사람에게 보여야 할 것 · 보이면 안 되는 것 (2026-12-07 화면에서 뽑음) ----
// has: 보여야 할 글 · not: 보이면 안 되는 글. 개발용 알약(DEV · 지점 처리 흉내)은 보지 않아요.
const NON_MEMBER_LOCK = '지점 회원이 되면 열려요';
/** 회원 홈엔 비회원 · 체험 · 연동 대기 · 반려 카드가 없어요 */
const MEMBER_HOME_NOT = ['회원 전용', 'BACKSTAGE', 'TRIAL', 'STANDBY', 'RETAKE'];
const PERSONA_SCREENS = {
  guest: {
    label: '비회원',
    home: { has: ['Welcome backstage.', '첫 퀘스트 무료로 하기', '체험 상담 신청', '연동 요청하기', '회원 전용'], not: ['Take the stage.', '출석'] },
    my: { has: ['비회원', NON_MEMBER_LOCK, '체험 신청하기', '이미 회원이에요 · 연동 요청'], not: ["PRO'S NOTE", '연기 · 팀 · 지점 변경'] },
    lounge: { has: ['체험 신청하기', '이미 회원이에요 · 연동 요청'], not: [] },
  },
  trial: {
    label: '체험 예약',
    home: { has: ['Your first take.', '예약 내용 보기', 'D-1', '회원 전용'], not: ['Take the stage.', 'Welcome backstage.'] },
    my: { has: ['체험 예약', '체험 예약 보기', NON_MEMBER_LOCK], not: ["PRO'S NOTE", '체험 신청하기'] },
    lounge: { has: ['체험 예약 보기'], not: ['체험 신청하기'] },
  },
  pending: {
    label: '연동 확인 중',
    home: { has: ['Almost on stage.', '승인 대기', '연동되면 출석이 열려요', '회원 전용'], not: ['Take the stage.', 'Welcome backstage.'] },
    my: { has: ['연동 확인 중', '연동 승인 대기중이에요', '승인되면 알림으로 알려 드려요'], not: ["PRO'S NOTE", '체험 신청하기'] },
    lounge: { has: ['연동 승인 대기중이에요', '승인되면 알림으로 알려 드려요'], not: ['체험 신청하기'] },
  },
  rejected: {
    label: '연동 안 됨',
    home: { has: ['연동 승인이 반려됐어요.', '지점에서 남긴 말', 'One more take.'], not: ['Take the stage.'] },
    my: { has: ['연동 안 됨', '다시 요청하기'], not: ["PRO'S NOTE"] },
    lounge: { has: ['다시 요청하기'], not: ['체험 신청하기'] },
  },
  linked: {
    label: '회원',
    // 수업 카드 머리글은 시간에 따라 바뀌어요 (Take the stage. · Your stage is ready. …) — 시간과 상관없는 표시로 봐요
    home: { has: ['DATE'], not: MEMBER_HOME_NOT },
    my: { has: ["PRO'S NOTE", '내 스터디', '연기 · 팀 · 지점 변경', 'PREMIUM'], not: [NON_MEMBER_LOCK, '리딩 팀', '서포터 스텝'] },
    lounge: { has: [], not: ['체험 신청하기', '다시 요청하기', '체험 예약 보기'] },
  },
  'two-ms': {
    label: '멤버십 둘',
    home: { has: ['DATE'], not: MEMBER_HOME_NOT },
    my: { has: ['지점마다 멤버십', '하남점', '잠실점', '연기 · 팀 · 지점 변경'], not: [NON_MEMBER_LOCK] },
    lounge: { has: [], not: ['체험 신청하기'] },
  },
  'pro-member': {
    label: '프로 + 회원',
    home: { has: ['지난 수업 노트를 아직 안 보냈어요'], not: ['회원 전용'] },
    my: { has: ['리딩 팀', "PRO'S NOTE"], not: [NON_MEMBER_LOCK, '연기 · 팀 · 지점 변경'] },
    lounge: { has: [], not: ['체험 신청하기'] },
  },
  pro: {
    label: '프로',
    home: { has: ['지난 수업 노트를 아직 안 보냈어요'], not: ['회원 전용'] },
    my: { has: ['리딩 팀'], not: [NON_MEMBER_LOCK, '연기 · 팀 · 지점 변경'] },
    lounge: { has: [], not: ['체험 신청하기'] },
  },
  supporter: {
    label: '서포터 스텝',
    home: { has: [], not: ['회원 전용', 'Welcome backstage.'] },
    my: { has: ['서포터 스텝', 'Lv.2', '연기 · 팀 · 지점 이동은 매니저에게 직접 말해 주세요'], not: [NON_MEMBER_LOCK, '연기 · 팀 · 지점 변경', '리딩 팀'] },
    lounge: { has: [], not: ['체험 신청하기'] },
  },
};
/** 탭이 다 그려졌다는 표시 (모든 사람에게 있는 글) */
const ANCHOR = { home: 'Notice', my: 'My page', lounge: '전체 지점' };
/** 짧아서 다른 글에 섞여 맞을 수 있는 것 ('D-1' ⊂ 'D-10') 은 딱 그 글로 */
const EXACT = new Set(['D-1', 'Lv.2', '비회원', '회원', '체험 예약', '하남점', '잠실점', 'DATE', 'READY']);
for (const [who, p] of Object.entries(PERSONA_SCREENS)) {
  for (const [tab, path] of [['home', '/home'], ['my', '/my'], ['lounge', '/lounge']]) {
    const { has, not } = p[tab];
    SCENARIOS.push({
      id: `persona-${who}-${tab}`,
      title: `${p.label} · ${tab === 'home' ? '홈' : tab === 'my' ? '마이' : '라운지'}: 이 사람에게 맞는 칸만 보여요`,
      who,
      path,
      // 연동 반려 팝업은 그 자체가 볼 거라 닫지 않아요
      autoDismiss: who === 'rejected' && tab === 'home' ? false : undefined,
      widths: [390],
      // 그 탭이 다 그려진 걸 먼저 확인해요 — 안 그려진 화면이면 '보이면 안 되는 칸 없음' 이 그냥 통과하니까
      steps: [['untilText', ANCHOR[tab]], ['wait', 1200], ['shot', 'top']],
      expect: [...has.map((t) => (EXACT.has(t) ? ['textExact', t] : ['text', t])), ...not.map((t) => ['noText', t]), ...BASIC],
    });
  }
}

const TRIAL_SHEET = [['text', '예약 바꾸기'], ['textExact', '회화 상담'], ['textExact', '19:30']];
// ---- 사람별 흐름 (누르면 맞는 곳으로) ----
SCENARIOS.push(
  {
    id: 'flow-guest-link-request',
    title: "비회원 마이 '이미 회원이에요 · 연동 요청' → 지점 연동 화면",
    who: 'guest',
    path: '/my',
    widths: [390],
    steps: [['tap', '이미 회원이에요 · 연동 요청', { wait: 2000 }], ['shot', 'link']],
    expect: [['url', '^/onboarding/link$'], ['noErrors']],
  },
  {
    id: 'flow-rejected-retry',
    title: "연동 안 됨 마이 '다시 요청하기' → 반려 사유 · 다시 요청 화면",
    who: 'rejected',
    path: '/my',
    widths: [390],
    steps: [['tap', '다시 요청하기', { wait: 2000 }], ['shot', 'retry']],
    expect: [['url', '^/link-rejected$'], ['noErrors']],
  },
  {
    id: 'flow-rejected-popup-close',
    // 서버는 '확인 안 한 반려'만 내려요 (api/use-branch-progress) — 확인하면 둘러보는 사람으로 돌아가 다시 연동 요청할 수 있어요
    title: "연동 안 됨 홈: 반려 팝업 '확인' → 반려 카드가 사라지고 둘러보기 카드 + '연동 요청하기' 로 돌아가요",
    who: 'rejected',
    path: '/home',
    autoDismiss: false,
    widths: [390],
    steps: [['untilText', '지점에서 남긴 말'], ['tap', '확인'], ['wait', 1200], ['dismiss'], ['shot', 'after']],
    expect: [['noText', '지점에서 남긴 말'], ['noText', 'One more take.'], ['text', 'Welcome backstage.'], ['text', '연동 요청하기'], ...BASIC],
  },
  {
    id: 'flow-rejected-popup-first',
    // 공지 팝업은 반려 팝업 · 가이드가 닫힌 뒤에 — 떠 있던 공지 팝업도 그동안은 내려 둬요 (두 창이 겹치지 않게 · 점검 2026-12-09 리뷰)
    title: '연동 안 됨 홈: 반려 팝업이 먼저 혼자 떠요 — 공지 팝업은 반려 팝업을 닫은 뒤에',
    who: 'rejected',
    path: '/home',
    autoDismiss: false,
    widths: [390],
    steps: [
      ['untilText', '지점에서 남긴 말'],
      ['wait', 2000],
      ['js', "(() => { if (__qa.hasText('오늘은 그만 보기')) throw new Error('공지 팝업이 반려 팝업과 같이 떴어요'); return true; })()"],
      ['tap', '확인'],
      ['untilText', '오늘은 그만 보기', 8000],
      ['shot', 'after'],
    ],
    expect: [['noText', '지점에서 남긴 말'], ...BASIC],
  },
  {
    id: 'flow-trial-booking-sheet',
    title: "체험 예약 마이 '체험 예약 보기' → 예약 내용 시트 (지점 · 시간)",
    who: 'trial',
    path: '/my',
    widths: [390],
    steps: [['tap', '체험 예약 보기', { wait: 1500 }], ['shot', 'sheet']],
    expect: [...TRIAL_SHEET, ...BASIC],
  },
  {
    id: 'flow-guest-join-challenge-guard',
    title: '비회원이 챌린지 참여하기를 누르면 참여되지 않고 회원 안내가 떠요',
    who: 'guest',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '챌린지'], ['wait', 1200], ['tap', '참여하기'], ['wait', 1200], ['shot', 'guard']],
    expect: [['noText', '참여했어요'], ['text', '챌린지에 참여하려면'], ...BASIC],
  },
  {
    id: 'flow-pending-join-challenge-guard',
    title: "연동 확인 중인 사람이 챌린지 참여하기 → '지점 연동이 끝나야 해요'",
    who: 'pending',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '챌린지'], ['wait', 1200], ['tap', '참여하기'], ['wait', 600]],
    expect: [['noText', '참여했어요'], ['text', '지점 연동이 끝나야 해요']],
  },
  {
    id: 'flow-member-save-challenge',
    title: "회원이 챌린지 하트(찜) → '찜했어요' 알림",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '챌린지'], ['wait', 1200], ['tap', '찜하기'], ['wait', 600], ['shot', 'saved']],
    expect: [['text', '찜했어요'], ...BASIC],
  },
  {
    id: 'flow-member-branch-filter',
    title: "회원이 '전체 지점 ▾' → 지점 고르기 시트가 열려요",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '지점 선택 · 전체 지점', { wait: 1200 }], ['shot', 'sheet']],
    expect: [['text', '어느 지점 글을 볼까요?'], ...BASIC],
  },
  {
    id: 'flow-two-ms-branch-tabs',
    title: '멤버십 둘 마이: 내 스터디 잠실점 탭을 누르면 잠실점 멤버십으로 바뀌어요',
    who: 'two-ms',
    path: '/my',
    widths: [390],
    steps: [['untilText', '지점마다 멤버십'], ['tap', '잠실점', { wait: 900 }], ['shot', 'jamsil']],
    // 하남점 PRO (2026.03.01 ~) → 잠실점 PLUS (2026.09.01 ~)
    expect: [['textExact', 'PLUS'], ['noText', '2026.03.01 ~ 2027.05.31'], ...BASIC],
  },
  ...['guest', 'linked', 'pro'].map((who) => ({
    id: `flow-tabbar-${who}`,
    title: `${PERSONA_SCREENS[who].label}: 아래 탭 다섯 개를 차례로 눌러도 화면이 다 떠요 (에러 없음)`,
    who,
    path: '/home',
    widths: [390],
    steps: [['tap', '라이브러리'], ['wait', 1500], ['assertUrl', '^/library$'], ['tap', '라운지'], ['wait', 1500], ['assertUrl', '^/lounge$'], ['tap', '이벤트'], ['wait', 1500], ['assertUrl', '^/event$'], ['tap', '마이'], ['wait', 1500], ['assertUrl', '^/my$'], ['tap', '홈'], ['wait', 1500]],
    expect: [['url', '^/home$'], ...BASIC],
  })),
);

// ---- 사람별 흐름 2 (누르면 맞는 화면으로 · 에러 없이) ----
SCENARIOS.push(
  ...['guest', 'pending', 'linked', 'supporter'].map((who) => ({
    id: `flow-settings-${who}`,
    title: `${PERSONA_SCREENS[who].label}: 마이 톱니 → 설정 화면 (설정은 누구나 열려요)`,
    who,
    path: '/my',
    widths: [390],
    steps: [['tap', '설정', { wait: 1800 }], ['shot', 'settings']],
    expect: [['url', '^/me/settings$'], ...BASIC],
  })),
  ...['guest', 'linked'].map((who) => ({
    id: `flow-bell-${who}`,
    title: `${PERSONA_SCREENS[who].label}: 홈 종 → 알림 화면`,
    who,
    path: '/home',
    widths: [390],
    steps: [['tap', '안 읽은 알림', { exact: false, wait: 1800 }], ['shot', 'noti']],
    expect: [['url', '^/notifications$'], ...BASIC],
  })),
  {
    id: 'flow-guest-first-lesson',
    title: "비회원 홈 '첫 퀘스트 무료로 하기' → 내 언어 상황 맵 첫 퀘스트가 열려요 (홈에 머물지 않음 · 2026-12-07 '1과 무료로 시작하기' 에서 바뀜)",
    who: 'guest',
    path: '/home',
    widths: [390],
    steps: [['tap', '첫 퀘스트 무료로 하기', { wait: 2500 }], ['shot', 'lesson']],
    expect: [['js', "location.pathname !== '/home' || '홈에서 안 넘어갔어요'"], ['noErrors']],
  },
  {
    id: 'flow-guest-home-link',
    title: "비회원 홈 '지점 회원이라면 연동 요청하기' → 지점 연동 화면",
    who: 'guest',
    path: '/home',
    widths: [390],
    steps: [['tap', '지점 회원이라면 연동 요청하기', { wait: 2000 }]],
    expect: [['url', '^/onboarding/link$'], ['noErrors']],
  },
  {
    id: 'flow-trial-home-booking',
    title: "체험 예약 홈 '예약 내용 보기' → 예약 시트 (지점 · 시간)",
    who: 'trial',
    path: '/home',
    widths: [390],
    steps: [['tap', '예약 내용 보기', { wait: 1500 }], ['shot', 'sheet']],
    expect: [...TRIAL_SHEET, ...BASIC],
  },
);
SCENARIOS.push(
  {
    id: 'flow-noti-row-tap',
    title: '알림: 안에 버튼이 있는 줄도 줄을 누르면 그 화면으로 가요 (버튼 안 버튼 에러 없음)',
    who: 'linked',
    path: '/notifications',
    widths: [390],
    steps: [['wait', 1500], ['tap', '소라님이 「1과 Cafe Complaint · 본학습」 퀘스트를 성공했어요!', { wait: 2000 }], ['shot', 'opened']],
    expect: [['js', "location.pathname !== '/notifications' || '알림 화면에 머물렀어요'"], ['noErrors']],
  },
);
SCENARIOS.push({
  id: 'flow-noti-like',
  title: "알림 '같이 갈래요?' 줄: 좋아요 버튼만 따로 눌려요 (줄이 같이 눌리지 않고 · 버튼 안 버튼 없이)",
  who: 'linked',
  path: '/notifications',
  widths: [390],
  // 좋아요 · 좋아요 취소는 누를 때마다 바뀌어서 testID 로 눌러요
  steps: [['wait', 1500], ['tapId', 'noti-like', { wait: 900 }], ['shot', 'liked']],
  expect: [['url', '^/notifications$'], ...BASIC],
});

// ---- 분류 칩 · 지역 (2026-12-07 사용자 결정: 미리 받기 + 처음 받는 건 회색 카드 · 다른 분류 목록을 보여 주지 않음) ----
// 서버 답을 3초 늦춰요: 탭을 열고 바로 누르면 아직 미리 받기 전 → 회색 칸, 기다렸다 누르면 미리 받아 둔 것 → 바로 그 분류 목록
// 숨은 칸(투명하게 붙여 둔 라이브러리 탭 · 안 고른 라운지 탭 — 조상이 opacity 0)의 빙글빙글은 안 보여서 빼요 (2026-12-09: 처음 사용 가이드 막이 없어진 뒤 미리 열린 라이브러리 탭 것이 잡혔어요)
const NO_SPINNER = ['js', "![...document.querySelectorAll('[role=progressbar]')].some((e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.top < innerHeight && r.bottom > 0 && r.right > 0 && r.left < innerWidth)) return false; for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false; } return true; }) || '빙글빙글(빈 칸)이 보여요'"];
const SLOW = '/lounge?mockDelay=3000';
SCENARIOS.push(
  {
    id: 'flow-chip-challenge-skeleton',
    // 서버를 아주 느리게(10초) — 첫 목록은 왔지만 미리 받기는 아직 안 끝난 때 누르기
    title: "미리 받기가 끝나기 전에 '운동' 칩: 받는 동안 회색 카드 (빙글빙글 · 다른 분류 목록 없이)",
    who: 'linked',
    path: '/lounge?mockDelay=10000',
    widths: [390],
    steps: [['untilText', '번개 · 동아리', 60000], ['tap', '챌린지', { exact: false, wait: 500 }], ['untilText', '지금 핫한 챌린지', 40000], ['tap', '운동', { wait: 300 }], ['shot', 'skeleton']],
    expect: [NO_SPINNER, ['visibleId', 'skeleton-challenge'], ['noText', '하루 단어 10개']],
  },
  {
    id: 'flow-chip-challenge-prefetched',
    title: "챌린지 탭을 열고 조금 뒤 '운동' 칩: 미리 받아 둬서 바로 운동 목록 (회색 칸도 없이)",
    who: 'linked',
    path: SLOW,
    widths: [390],
    steps: [['tap', '챌린지', { exact: false, wait: 8000 }], ['tap', '운동', { wait: 300 }], ['shot', 'instant']],
    expect: [NO_SPINNER, ['visibleId', 'skeleton-challenge', 0], ['text', '주 3회 홈트'], ['noText', '하루 단어 10개']],
  },
  {
    id: 'flow-chip-club-skeleton',
    title: "미리 받지 않는 정렬('멤버 많은 순')을 누르면 받는 동안 회색 줄 (앞 목록 · 빙글빙글 없이)",
    who: 'linked',
    path: SLOW,
    widths: [390],
    steps: [['tap', '번개 · 동아리', { exact: false, wait: 4000 }], ['tap', '멤버 많은 순', { wait: 200 }], ['shot', 'skeleton']],
    expect: [NO_SPINNER, ['visibleId', 'skeleton-clubs']],
  },
  {
    id: 'flow-chip-club-prefetched',
    title: "번개 · 동아리를 열고 조금 뒤 '러닝 · 운동': 미리 받아 둬서 바로 러닝 동아리",
    who: 'linked',
    path: SLOW,
    widths: [390],
    steps: [['tap', '번개 · 동아리', { exact: false, wait: 8000 }], ['tap', '러닝 · 운동', { wait: 300 }], ['shot', 'instant']],
    expect: [NO_SPINNER, ['visibleId', 'skeleton-clubs', 0], ['text', '해운대 러닝 & 영어'], ['noText', '영화 대사 따라 하기']],
  },
  {
    id: 'flow-region-prefetched',
    title: '지역(서울)을 고르면 미리 받아 둔 서울 번개 · 동아리가 바로 (지도는 그대로)',
    who: 'linked',
    path: SLOW,
    widths: [390],
    steps: [['tap', '번개 · 동아리', { exact: false, wait: 8000 }], ['tap', '서울', { wait: 300 }], ['shot', 'instant']],
    expect: [NO_SPINNER, ['visibleId', 'skeleton-meet', 0], ['visibleId', 'kmap-map'], ['text', '서울 번개']],
  },
);
// ---- 처음 받는 동안 회색 칸 (2026-12-09 속도 점검): 빙글빙글 · '0개' · 다른 분류 목록 대신 내용 모양 그대로 ----
SCENARIOS.push(
  {
    id: 'flow-event-category-skeleton',
    title: "이벤트 탭 분류('파티')를 바꾸면 받는 동안 배너 · 줄 회색 칸 (앞 분류 목록 · '다가오는 이벤트 0' 없이)",
    who: 'linked',
    path: '/event?mockDelay=4000',
    widths: [390],
    steps: [['untilText', '제주 영어 캠프 1박 2일', 60000], ['tap', '파티', { wait: 300 }], ['shot', 'skeleton']],
    expect: [NO_SPINNER, ['visibleId', 'skeleton-event-banner'], ['visibleId', 'skeleton-event-rows'], ['noText', '제주 영어 캠프 1박 2일'], ['noText', '다가오는 이벤트 0']],
  },
  {
    id: 'flow-lounge-feed-skeleton',
    title: '라운지 추천 글을 처음 받는 동안 글 카드 모양 회색 칸 (빙글빙글 없이)',
    who: 'linked',
    path: '/lounge?mockDelay=6000',
    widths: [390],
    steps: [['untilText', '커뮤니티', 60000], ['wait', 300], ['shot', 'skeleton']],
    expect: [NO_SPINNER, ['visibleId', 'skeleton-lounge-posts']],
  },
  {
    id: 'flow-my-skeleton',
    title: '마이 탭을 처음 받는 동안 스터디 카드 · 배지 줄 회색 칸 (받은 뒤 아래가 쑥 밀리지 않게)',
    who: 'linked',
    path: '/my?mockDelay=6000',
    widths: [390],
    steps: [['untilText', '연속 학습', 60000], ['wait', 300], ['shot', 'skeleton']],
    expect: [['visibleId', 'skeleton-my-study'], ['noOverflowX']],
  },
);
SCENARIOS.push({
  id: 'flow-club-thumb-word-fit',
  title: "동아리 '북클럽' 썸네일 BOOK 이 'BO…' 로 잘리지 않고 칸에 맞게 줄어요 (칸에 거의 딱 맞는 글 · FitText 반올림)",
  who: 'linked',
  path: '/lounge',
  widths: [360, 390, 430],
  steps: [['tap', '번개 · 동아리', { exact: false, wait: 2500 }], ['tap', '북클럽', { wait: 2500 }], ['shot', 'book']],
  // 한글 줄(소개 한 줄 등)은 원래 … 로 줄이는 모양이라 빼고, 썸네일 영문 단어만 봐요
  expect: [['noClipped', { allow: ['[가-힣]'] }], ['text', 'BOOK']],
});

// ---- 라이브러리 상황 맵 최종 점검 (2026-12-07): 영어 · 일본어 맵 8개 × 퀘스트 8개 × 단계 5개 × 초급 · 중급 · 고급 ----
// 글 · 칸 데이터는 src/components/library/__tests__/sitmap-scenarios.test.ts 가 전부 봐요. 여기는 화면에서 누르고 보이는지.
const SIT_MAPS = JSON.parse(fs.readFileSync(new URL('../../src/data/maps/situation-maps.json', import.meta.url), 'utf8')).filter((m) => !m.hidden && !m.locked && m.scenes.length);
const SIT_TIERS = ['초급', '중급', '고급'];
const SIT_STEPS = { mis: '미션 익히기', flow: '상황 롤플레이', bank: 'Word Bank', exq: '상황 퀴즈', talk: 'AI 미션 대화' };
/** 처음 연 사람처럼 (기기 저장 비우기 → 다시 열기 → 뜨는 팝업 닫기) */
const SIT_FRESH = [['js', 'localStorage.clear()'], ['reload'], ['dismiss']];
/** 라이브러리 → 상황 맵 → (일본어면 언어 바꾸기) → 맵 칩 */
const sitOpen = (m) => [
  ...SIT_FRESH,
  ['tap', '상황 맵', { wait: 1500 }],
  ...(m.lang === 'ja' ? [['tap', '공부하는 언어 영어', { wait: 700 }], ['tap', '일본어', { wait: 2500 }]] : []),
  ['tap', m.title, { wait: 3000 }],
];
const SIT_RAW = ['noTextMatch', '\\bundefined\\b|\\bNaN\\b|\\[object Object\\]', '덜 된 글'];
/** 아래 카드(퀘스트 · 초급 중급 고급)가 떠 있는 탭 바(아래 12 · 높이 62)에 가리지 않아요 */
const SIT_BAND_VISIBLE = ['js', "(() => { const c = document.querySelector('[data-testid=focus-card]'); if (!c) return '아래 카드가 없어요'; const r = c.getBoundingClientRect(); const bar = innerHeight - 12 - 62; return r.bottom + 4 <= bar || '아래 카드 끝 ' + Math.round(r.bottom) + ' 이 탭 바 위 끝 ' + bar + ' 에 가려요'; })()"];
const langKo = (m) => (m.lang === 'ja' ? '일본어' : '영어');

// 이름 알약으로 연 카드를 닫은 뒤 지도를 스크롤로 내렸다 올려도 카드가 다시 열리지 않아요
// (리뷰 2026-12-09 — 전엔 알약 요청이 남아서 지도가 다시 보일 때마다 닫은 카드가 또 열렸어요 · world-view askDone)
{
  const m = SIT_MAPS[0];
  const pillGone = (why) => ['js', `(() => { if (document.querySelector('[data-testid=sit-pill]')) throw new Error(${JSON.stringify(why)}); })()`];
  const pillBack = (why) => ['js', `(() => { if (!document.querySelector('[data-testid=sit-pill]')) throw new Error(${JSON.stringify(why)}); })()`];
  SCENARIOS.push({
    id: 'sitmap-pill-once',
    title: `${langKo(m)} ${m.title}: 이름 알약 → 카드 → 바다를 눌러 닫기 → 지도 아래로 내렸다 올려도 카드가 다시 안 열려요`,
    who: 'linked',
    path: '/library',
    widths: [390],
    steps: [
      ...sitOpen(m),
      ['tapId', 'sit-pill', { wait: 2000 }],
      pillGone('이름 알약을 눌러도 카드가 안 열렸어요'),
      // 알약을 누르면 그 정류장으로 다가가요 — 왼쪽 위는 바다 (누르면 처음 자리로 · 카드 닫힘)
      ['tapIn', 'lib-world', { fx: 0.12, fy: 0.1, wait: 1500 }],
      pillBack('지도 빈 곳(바다)을 눌러도 카드가 안 닫혔어요'),
      ['scroll', 900],
      ['wait', 1200],
      ['scroll', -900],
      ['wait', 1500],
      ['shot', 'after'],
    ],
    expect: [['visibleId', 'sit-pill'], SIT_RAW, ...BASIC],
  });
}

for (const m of SIT_MAPS) {
  SCENARIOS.push(
    {
      id: `sitmap-lib-${m.id}`,
      title: `라이브러리 상황 맵 · ${langKo(m)} ${m.title}: 지도 · 퀘스트 8개 이름 · 진도 머리줄`,
      who: 'linked',
      path: '/library',
      widths: PHONES,
      steps: [...sitOpen(m), ['shot', 'map'], ['scroll', 700], ['shot', 'list']],
      expect: [['text', `${m.title} 맵 · 퀘스트`], ...m.scenes.map((q) => ['text', q.title]), ['text', '새 퀘스트와 새 상황 맵은 계속 열려요'], SIT_RAW, ['listClipped'], ...BASIC],
    },
    {
      id: `sitmap-band-${m.id}`,
      title: `${langKo(m)} ${m.title}: 이름 알약 → 아래 카드(초급 · 중급 · 고급)가 탭 바에 가리지 않아요`,
      who: 'linked',
      path: '/library',
      widths: PHONES,
      steps: [...sitOpen(m), ['tapId', 'sit-pill', { wait: 2000 }], ['shot', 'band']],
      expect: [SIT_BAND_VISIBLE, ['text', '초급'], ['text', '중급'], ['text', '고급'], ['noClipped', { within: 'focus-card' }], SIT_RAW, ...BASIC],
    },
    {
      id: `sitmap-start-${m.id}`,
      title: `${langKo(m)} ${m.title}: 아래 카드 중급 → 시작 창 → 시작하기! → 그 퀘스트 화면으로`,
      who: 'linked',
      path: '/library',
      widths: [390],
      steps: [...sitOpen(m), ['tapId', 'sit-pill', { wait: 2000 }], ['tap', '중급', { wait: 1200 }], ['untilText', '시작하기!'], ['shot', 'popup'], ['tap', '시작하기!', { wait: 3500 }], ['assertUrl', `^/scene/${m.id}-\\d`], ['shot', 'quest']],
      expect: [['url', `^/scene/${m.id}-\\d`], SIT_RAW, ...BASIC],
    },
  );
  // 퀘스트 화면 (64개): 이름 · 단계 다섯 · 난이도 세 칸
  for (const q of m.scenes)
    SCENARIOS.push({
      id: `sitmap-hub-${q.contentId}`,
      title: `${langKo(m)} ${m.title} ${q.no}번 '${q.title}' 퀘스트 화면: 단계 다섯 · 초급 중급 고급`,
      who: 'linked',
      path: `/scene/${q.contentId}`,
      widths: [390],
      steps: [...SIT_FRESH, ['wait', 1500], ['shot', 'top'], ['scroll', 700], ['shot', 'steps']],
      expect: [['text', q.title], ...Object.values(SIT_STEPS).map((t) => ['text', t]), ...SIT_TIERS.map((t) => ['text', t]), SIT_RAW, ['listClipped'], ...BASIC],
    });
  // 단계 첫 화면 × 난이도 (맵마다 2번 퀘스트 — 1번은 회원 예시가 이미 끝낸 퀘스트)
  const q2 = m.scenes[1].contentId;
  for (const [step, name] of Object.entries(SIT_STEPS))
    SIT_TIERS.forEach((tier, ti) =>
      SCENARIOS.push({
        id: `sitmap-step-${m.id}-${step}-${ti + 1}`,
        title: `${langKo(m)} ${m.title} 2번 · ${name} · ${tier}: 첫 화면이 뜨고 덜 된 글 · 잘린 버튼 · 에러 없음`,
        who: 'linked',
        path: `/scene/${q2}`,
        widths: [390],
        steps: [...SIT_FRESH, ['wait', 1200], ['tap', tier, { wait: 900 }], ['go', `/scene/${q2}/${step}`], ['wait', 3500], ['shot', 'step']],
        expect: [['url', `^/scene/${q2}/${step}$`], SIT_RAW, ...BASIC],
      }),
    );
}
// 마이 '연속 학습' [이어서 공부하기] · 알림 [나도 이어서 하기]: 마지막으로 공부한 곳으로 (2026-12-09 사용자: 상황 맵이면 상황 맵이 보이게).
// 기기 진도를 심어요 (지금부터 몇 분 전): 마지막으로 연 과 단계 · 끝낸 퀘스트 단계 · 마지막으로 연 퀘스트. 라이브러리는 처음(영어 · 스터디 맵)부터
const seedStudy = ({ lesson = null, done = {}, opened = null }) => [
  'js',
  `(() => { const ago = (m) => Date.now() - m * 60e3; const lesson = ${JSON.stringify(lesson)}; const opened = ${JSON.stringify(opened)};
    const d = { done: Object.fromEntries(Object.entries(${JSON.stringify(done)}).map(([k, m]) => [k, ago(m)])), pos: {}, posOf: {}, best: {},
      last: lesson && { lv: lesson.lv, unit: lesson.unit, step: lesson.step, at: ago(lesson.ago) }, lastQuest: opened && { map: opened.map, at: ago(opened.ago) } };
    for (const p of ['pallo@linked-', 'pallo-']) { localStorage.setItem(p + 'progress', JSON.stringify({ v: 1, d })); localStorage.removeItem(p + 'library'); localStorage.setItem(p + 'mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] })); }
    return true; })()`,
];
// 일본어 카페 퀘스트를 1분 전에 열었어요 (못 끝냄) — 일본어 여행(일본어 첫 맵 · 라이브러리가 저절로 펼치는 맵)은 2시간 전에 끝냈고, 과는 1시간 전에 열었어요.
// 여행이 아니라 카페가 떠야 '마지막으로 공부한 곳'을 고른 거예요
const CONTINUE_MAP = SIT_MAPS.find((m) => m.id === 'ja-cafe');
const SEED_SIT_LAST = seedStudy({ lesson: { lv: 1, unit: 1, step: 'pat', ago: 60 }, done: { 'ja-travel:1:mis': 120 }, opened: { map: CONTINUE_MAP.id, ago: 1 } });
/** 라이브러리 언어가 그 맵 언어(일본어) — 영어 · 일본어 맵은 이름이 같아요 */
const langOn = (m) => ['js', `!!document.querySelector('[aria-label="공부하는 언어 ${langKo(m)}"]') || '라이브러리 언어가 ${langKo(m)}가 아니에요'`];
/** 라이브러리가 맨 위(지도)부터 보여요 — 언어 칩이 화면 위쪽에 */
const LIB_AT_TOP = ['js', "(() => { const c = document.querySelector('[aria-label^=\"공부하는 언어\"]'); if (!c) return '언어 칩이 없어요'; const t = c.getBoundingClientRect().top; return (t >= 0 && t < 200) || '라이브러리가 맨 위가 아니에요 (언어 칩 ' + Math.round(t) + ')'; })()"];
// '카페 맵 · 퀘스트' 머리줄은 상황 맵 탭에서 그 맵을 펼쳤을 때만 보여요 (스터디 맵 탭은 과 목록 · 웹은 탭의 aria-selected 를 안 그려요)
const sitExpect = (m) => [['url', '^/library$'], langOn(m), ['text', `${m.title} 맵 · 퀘스트`], LIB_AT_TOP, SIT_RAW, ...BASIC];
SCENARIOS.push(
  {
    id: 'flow-streak-continue-sitmap',
    title: `마이 '연속 학습' › 이어서 공부하기: 마지막으로 공부한 곳이 상황 맵(${langKo(CONTINUE_MAP)} ${CONTINUE_MAP.title} · 열기만 함)이면 라이브러리 상황 맵 탭에 그 맵 · 다른 맵을 골라 내려 두었던 라이브러리도 그 맵 맨 위부터`,
    who: 'linked',
    path: '/library',
    widths: [390],
    // 라이브러리에서 일본어 여행을 직접 골라 두고 아래로 내려요 — 첫 맵(저절로 고르는 맵)이 아니라 버튼이 카페를 골라야 통과해요
    steps: [
      SEED_SIT_LAST, ['reload'], ['dismiss'],
      ['tap', '상황 맵', { wait: 1500 }], ['tap', '공부하는 언어 영어', { wait: 700 }], ['tap', '일본어', { wait: 2500 }], ['tap', '여행', { wait: 2500 }],
      ['untilText', '여행 맵 · 퀘스트'], ['scroll', 900],
      ['tap', '마이', { wait: 2000 }], ['tap', '연속 학습', { wait: 1500 }], ['untilText', '이어서 공부하기'], ['shot', 'sheet'],
      ['tap', '이어서 공부하기', { wait: 3500 }], ['assertUrl', '^/library$'], ['shot', 'library'],
    ],
    expect: sitExpect(CONTINUE_MAP),
  },
  {
    id: 'flow-streak-continue-lesson',
    title: "마이 '연속 학습' › 이어서 공부하기: 과 단계를 더 늦게 했으면 그 과 단계 (예시 과가 아닌 Lv.2 3과 · 과가 열린 dev 빌드 — 스토어 빌드는 커밍순 과를 빼요)",
    who: 'linked',
    path: '/my',
    widths: [390],
    steps: [seedStudy({ lesson: { lv: 2, unit: 3, step: 'dlg', ago: 1 }, done: { 'ja-travel:1:mis': 60 } }), ['reload'], ['dismiss'], ['tap', '연속 학습', { wait: 1500 }], ['untilText', '이어서 공부하기'], ['tap', '이어서 공부하기', { wait: 3500 }], ['assertUrl', '^/lesson/dlg$'], ['shot', 'lesson']],
    expect: [['url', '^/lesson/dlg$'], ['js', "(() => { const q = new URLSearchParams(location.search); return (q.get('lv') === '2' && q.get('unit') === '3') || '다른 과가 열렸어요: ' + location.search; })()"], ['noErrors']],
  },
  {
    id: 'flow-streak-continue-opened-quest',
    title: "마이 '연속 학습' › 이어서 공부하기: 과보다 늦게 퀘스트 단계를 열기만 하고 나와도(영어 카페 2번) 그 상황 맵",
    who: 'linked',
    path: '/my',
    widths: [390],
    steps: [seedStudy({ lesson: { lv: 1, unit: 1, step: 'pat', ago: 1 } }), ['reload'], ['go', '/scene/cafe-2/mis'], ['wait', 4000], ['go', '/my'], ['wait', 2500], ['dismiss'], ['tap', '연속 학습', { wait: 1500 }], ['untilText', '이어서 공부하기'], ['tap', '이어서 공부하기', { wait: 3500 }], ['assertUrl', '^/library$'], ['shot', 'library']],
    expect: sitExpect(SIT_MAPS.find((m) => m.id === 'cafe')),
  },
  {
    id: 'flow-noti-continue-sitmap',
    title: `알림 '나도 이어서 하기': 마지막으로 공부한 곳이 상황 맵(${langKo(CONTINUE_MAP)} ${CONTINUE_MAP.title})이면 라이브러리 상황 맵 탭에 그 맵`,
    who: 'linked',
    path: '/notifications',
    widths: [390],
    // 버튼 글은 '나도 이어서 하기 ›' 라서 글 일부로 눌러요
    steps: [SEED_SIT_LAST, ['reload'], ['untilText', '나도 이어서 하기'], ['tap', '나도 이어서 하기', { exact: false, wait: 3500 }], ['assertUrl', '^/library$'], ['shot', 'library']],
    expect: sitExpect(CONTINUE_MAP),
  },
);
// AI 미션 대화에서 짧게 답하면 내 말 아래 피드백 칸('자연스럽게 말하기' 알약)이 칸 테두리 안에 있어요
// (칸이 알약보다 좁아져 알약이 삐져나왔어요 · 아이폰 사파리 2026-12-07) — 영어 · 일본어 맵마다 2번 퀘스트 × 초급 · 중급 · 고급
for (const lang of ['en', 'ja']) {
  const m = SIT_MAPS.find((x) => x.lang === lang);
  const q2 = m.scenes[1].contentId;
  SIT_TIERS.forEach((tier, ti) =>
    SCENARIOS.push({
      id: `sitmap-talkfb-${lang}-${ti + 1}`,
      title: `${langKo(m)} ${m.title} 2번 · AI 미션 대화 · ${tier}: 짧게 답하면 피드백 칸 알약이 칸 안에`,
      who: 'linked',
      path: `/scene/${q2}`,
      widths: PHONES,
      steps: [
        ...SIT_FRESH,
        ['wait', 1200],
        ['tap', tier, { wait: 900 }],
        ['go', `/scene/${q2}/talk`],
        ['wait', 3500],
        ['tap', '쓰기', { wait: 600 }],
        ['type', lang === 'ja' ? 'はい' : 'Two bag'],
        ['tap', '보내기', { wait: 1500 }],
        ['untilText', '자연스럽게 말하기', 20000],
        ['wait', 1200],
        ['shot', 'feedback'],
      ],
      expect: [['text', '자연스럽게 말하기'], SIT_RAW, ...BASIC],
    }),
  );
  // 긴 답: 말풍선 · 피드백 칸이 각자 대화 폭 90% 까지 (고치기 전엔 칸이 81% 에서 괜히 줄바꿈)
  SCENARIOS.push({
    id: `sitmap-talkfb-${lang}-long`,
    title: `${langKo(m)} ${m.title} 2번 · AI 미션 대화 · 중급: 길게 답해도 말풍선 안에서 줄바꿈 (일본어 요미가나 포함) · 양옆 간격 같게`,
    who: 'linked',
    path: `/scene/${q2}`,
    widths: [360, 390],
    steps: [
      ...SIT_FRESH,
      ['wait', 1200],
      ['tap', '중급', { wait: 900 }],
      ['go', `/scene/${q2}/talk`],
      ['wait', 3500],
      ['tap', '쓰기', { wait: 600 }],
      // 일본어는 띄어쓰기 없이 (사람들이 쓰는 대로) — 요미가나가 붙은 긴 답도 말풍선 안에서 꺾여요
      ['type', lang === 'ja' ? 'はい、スイカにチャージしたいです。千円お願いします。' : 'I would like to have the chicken and some water, please, and maybe a small salad too'],
      ['tap', '보내기', { wait: 1500 }],
      // 맞게 쓴 긴 답은 피드백 칸 없이 칭찬만 와요 — 다음 직원 말까지 기다려요
      ['wait', 7000],
      ['shot', 'reply'],
    ],
    expect: [SIT_RAW, ...BASIC],
  });
}
// 커밍순 칩 · 비회원 잠긴 퀘스트 (영어 · 일본어)
for (const lang of ['en', 'ja']) {
  const m = SIT_MAPS.find((x) => x.lang === lang);
  SCENARIOS.push(
    {
      id: `sitmap-soon-${lang}`,
      title: `${langKo(m)} 상황 맵: '새 맵 · 커밍순' 칩 → 안내`,
      who: 'linked',
      path: '/library',
      widths: [390],
      steps: [...sitOpen(m), ['tap', '새 맵 · 커밍순', { wait: 600 }], ['shot', 'toast']],
      expect: [['text', '다음 상황 맵을 준비하고 있어요'], ...BASIC],
    },
    {
      id: `sitmap-guest-${lang}`,
      title: `비회원 · ${langKo(m)} 여행: 1번만 열리고 2번을 누르면 회원 안내`,
      who: 'guest',
      path: '/library',
      widths: [390],
      steps: [...sitOpen(m), ['scroll', 700], ['tap', `${m.scenes[1].title}, 지점 회원 전용`, { wait: 1200 }], ['shot', 'gate']],
      expect: [['text', '퀘스트 2를 하려면'], ...BASIC],
    },
  );
}

// ---- 홈 출석 카드: 연기로 쉬는 중 (2026-12-07 · 서버가 연기 중엔 출석 · 사전 출석을 막아요 → 버튼 대신 쉬는 중 카드) ----
SCENARIOS.push(
  {
    id: 'story-home-deferred',
    title: "(스토리) 연기 중: 출석 버튼 대신 'Intermission.' · 복귀 12.22 · '복귀하면 출석이 열려요' (출석체크 하기 없음)",
    story: 'home-sessioncard--deferred',
    widths: PHONES,
    expect: [['text', 'Intermission.'], ['text', '12.22'], ['text', '복귀하면 출석이 열려요'], ['noText', '출석체크 하기'], ['noClipped'], ...BASIC],
  },
  {
    id: 'story-home-deferred-no-date',
    title: "(스토리) 연기 중 · 기간 모름: 복귀 칸 '-' · 글자 안 잘림",
    story: 'home-sessioncard--deferred-no-date',
    widths: [360, 390],
    expect: [['text', 'Intermission.'], ['noClipped'], ...BASIC],
  },
);

// ---- 캐릭터가 다 보이는지 (2026-12-07 · '캐릭터는 무조건 보여야 해요'): 화면에 보이는 캐릭터(av-char) · 서버 얼굴(av-face-server)마다 그림이 다 떴는지 ----
// 서버 몸 그림이 없거나 못 불러오면 앱 몸 그림으로 그려요 (components/character/body-art) — 빈 동그라미 · 빈 무대가 있으면 실패
const charsShown = (min = 1) => [
  'js',
  `(() => { const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
    const ok = (e) => [...e.querySelectorAll('img')].some((i) => i.complete && i.naturalWidth > 0);
    const all = [...document.querySelectorAll('[data-testid=av-char],[data-testid=av-face-server]')].filter(vis);
    const bad = all.filter((e) => !ok(e)).map((e) => e.dataset.testid + ' @' + Math.round(e.getBoundingClientRect().top));
    if (bad.length) return '그림 없는 캐릭터 ' + bad.length + '개: ' + bad.slice(0, 5).join(' · ');
    return all.length >= ${min} || '보이는 캐릭터가 ' + all.length + '개예요 (' + ${min} + '개 이상이어야 해요)'; })()`,
];
const CHAR_WAIT = ['wait', 2500];
const CHAR_SCREENS = [
  { id: 'my', title: '마이 무대 · 내 팔로로', path: '/my', steps: [] },
  { id: 'customize', title: '꾸미기 무대 · 팔로로 고르기', path: '/me/customize', steps: [] },
  { id: 'profile-hana', title: "다른 멤버 프로필 '하나'", path: `/me/profile/${encodeURIComponent('하나')}`, steps: [] },
  { id: 'profile-leo', title: "다른 멤버 프로필 'Leo'", path: '/me/profile/Leo', steps: [] },
  { id: 'profile-minjun', title: "다른 멤버 프로필 '민준'", path: `/me/profile/${encodeURIComponent('민준')}`, steps: [] },
  { id: 'lounge-top', title: '라운지 추천 · 글쓴이 얼굴', path: '/lounge', steps: [] },
  { id: 'lounge-scroll', title: '라운지 추천 · 아래로 넘긴 뒤 얼굴', path: '/lounge', steps: [['scroll', 1400], ['wait', 800]] },
  { id: 'lounge-community', title: '라운지 커뮤니티 · 글쓴이 얼굴', path: '/lounge', steps: [['tap', '커뮤니티'], ['wait', 1200]] },
  { id: 'lounge-challenge', title: '라운지 챌린지 · 연 사람 얼굴', path: '/lounge', steps: [['tap', '챌린지', { exact: false }], ['wait', 1200], ['scroll', 500]] },
  // 동아리 · 알림 얼굴은 서버 얼굴 그림(모임 멤버 · 보낸 사람)이라 캐릭터 칸이 없을 수 있어요 — 빈 그림만 봐요
  { id: 'club', title: '동아리 상세 · 멤버 얼굴', path: '/club/cl1', steps: [['scroll', 700]], min: 0 },
  { id: 'notifications', title: '알림 · 보낸 사람 얼굴', path: '/notifications', steps: [], min: 0 },
  { id: 'ranking', title: '이번 주 랭킹 · 얼굴', path: '/me/ranking', steps: [] },
  { id: 'note-received', title: '받은 PRO\'S NOTE · 고마워요 얼굴', path: '/me/notes/pn1', steps: [['scroll', 900]] },
  { id: 'library-map', title: '라이브러리 상황 맵 · 지도 위 내 팔로로', path: '/library', steps: [['tap', '상황 맵', { wait: 3000 }]] },
  // 영어 직원(Aiden · Logan · Lily)은 교재 인물 그림이라 캐릭터 칸이 아니에요
  { id: 'scene-staff-en', title: '영어 상황 롤플레이 · 직원 얼굴', path: '/scene/travel-2/flow', steps: [['wait', 1500]], min: 0 },
  { id: 'scene-staff-ja', title: '일본어 상황 롤플레이 · 직원 얼굴 (Nana)', path: '/scene/ja-travel-2/flow', steps: [['wait', 1500]] },
  { id: 'scene-talk-ja', title: '일본어 AI 미션 대화 · 직원 얼굴', path: '/scene/ja-travel-2/talk', steps: [['wait', 1500]] },
  // 산타 세트처럼 입는 보상은 아이템 그림이 없어도 내 팔로로가 보여요 (빈 칸이었어요 · 2026-12-07)
  { id: 'rewards', title: '내 리워드 · 산타 세트 칸에 내 팔로로', path: '/me/rewards', steps: [] },
];
for (const c of CHAR_SCREENS)
  SCENARIOS.push({
    id: `char-${c.id}`,
    title: `캐릭터가 다 보여요 · ${c.title}`,
    who: 'linked',
    path: c.path,
    widths: [390],
    steps: [['wait', 1500], ...c.steps, CHAR_WAIT, ['shot', 'chars']],
    expect: [charsShown(c.min ?? 1), ['noBrokenImages'], ['noErrors']],
  });
// 사람마다 마이 · 홈 · 다른 멤버 프로필
for (const who of ['guest', 'trial', 'pending', 'pro', 'supporter', 'two-ms'])
  SCENARIOS.push(
    { id: `char-my-${who}`, title: `캐릭터가 다 보여요 · 마이 · ${who}`, who, path: '/my', widths: [390], steps: [['wait', 1500], CHAR_WAIT, ['shot', 'chars']], expect: [charsShown(), ['noBrokenImages']] },
    { id: `char-profile-${who}`, title: `캐릭터가 다 보여요 · 다른 멤버 프로필 · ${who}`, who, path: `/me/profile/${encodeURIComponent('하나')}`, widths: [390], steps: [['wait', 1500], CHAR_WAIT, ['shot', 'chars']], expect: [charsShown(), ['noBrokenImages']] },
  );

// ---- 대표 카드 극한 점검 (2026-12-07): 디자인 전부 × 실제 크기 × 카드 만들기 한도 안 가장 넓은 문구 — 글자가 카드 밖으로 나가면 안 돼요 ----
for (const st of ['challenge-small', 'challenge-card', 'general-small', 'general-card', 'general-poster', 'plain', 'ko-limit', 'small-first-line'])
  SCENARIOS.push({
    id: `card-stress-${st}`,
    title: `(스토리) 대표 카드 극한 점검 · ${st}: 글자가 카드 안에 다 들어가요`,
    story: `ui-cardartstress--${st}`,
    widths: [430],
    height: 2400,
    expect: [['textInside', 'stress-'], ['noClipped']],
  });

// ---- 카드 만들기 (2026-12-07): 한도 안 가장 넓은 문구(W · M)를 넣어도 미리보기 · 디자인 20개 고르기 칸 글자가 칸 안 · 디자인 이름 안 잘림 ----
const fillCard = (n) => ['js', `(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; for (const [label, v] of [['카드 문구 첫 줄', 'W'.repeat(${n})], ['카드 문구 둘째 줄', 'M'.repeat(${n})]]) { const el = document.querySelector('input[aria-label="' + label + '"]'); if (!el) throw new Error('카드 문구 칸이 없어요: ' + label); set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); } })()`];
for (const [key, path, n] of [['challenge', '/challenge/new', 9], ['club', '/club/new', 12], ['meet', '/meet/new', 12], ['event', '/events/propose', 12]])
  SCENARIOS.push({
    id: `card-maker-wide-${key}`,
    title: `카드 만들기 · ${path}: 가장 넓은 문구도 미리보기 · 디자인 고르기 칸 안 · 디자인 이름 안 잘림`,
    who: 'linked',
    path,
    widths: [360, 430],
    steps: [['wait', 1500], fillCard(n), ['wait', 900], ['js', `document.querySelector('[data-testid="card-maker-pv"]')?.scrollIntoView({ block: 'center' })`], ['wait', 500], ['shot', 'maker']],
    // 목록 미리보기 줄의 한 줄 설명(지점 · 분류 · 멤버 …)은 실제 목록처럼 … 로 줄어드는 게 정한 모양이라 카드 만들기 칸만 봐요
    expect: [['visibleId', 'card-maker-des-', 20], ['textInside', 'card-maker-pv', { border: 2 }], ['textInside', 'card-maker-des-', { border: 1.5 }], ['noClipped', { within: 'card-maker-' }], ...BASIC],
  });

// ---- 카드 문구 한 줄 한도 = 폭 (사용자 결정 2026-12-07): 한글 · 일본어 · 중국어 8자 · 영문 · 스페인어 12자 ----
const typeCard = (first, second) => ['js', `(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; for (const [label, v] of [['카드 문구 첫 줄', ${JSON.stringify(first)}], ['카드 문구 둘째 줄', ${JSON.stringify(second)}]]) { const el = document.querySelector('input[aria-label="' + label + '"]'); set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); } })()`];
const cardValues = (first, second) => ['js', `(() => { const v = ['카드 문구 첫 줄', '카드 문구 둘째 줄'].map((l) => document.querySelector('input[aria-label="' + l + '"]').value); return v[0] === ${JSON.stringify(first)} && v[1] === ${JSON.stringify(second)} ? true : '카드 문구 칸: ' + v.join(' / '); })()`];
for (const [key, path] of [['club', '/club/new'], ['meet', '/meet/new'], ['event', '/events/propose']])
  SCENARIOS.push({
    id: `card-maker-limit-${key}`,
    title: `카드 만들기 · ${path}: 한 줄 한도는 폭 — 한글은 8자까지 (9자째는 안 받아요) · 스페인어는 12자`,
    who: 'linked',
    path,
    widths: [390],
    steps: [['wait', 1500], typeCard('가나다라마바사아', 'MAÑANA ÉXITO'), ['wait', 400], typeCard('가나다라마바사아자', 'MAÑANA ÉXITO!'), ['wait', 600], ['shot', 'limit']],
    expect: [cardValues('가나다라마바사아', 'MAÑANA ÉXITO'), ['textInside', 'card-maker-pv', { border: 2 }], ['noClipped', { within: 'card-maker-' }]],
  });

// ---- 디자인 고르기 칸 20개는 치기를 멈춘 뒤에 글자가 바뀌어요 (사용자 2026-12-09: 한 글자마다 20장을 다시 그려 느렸어요) ----
// 큰 미리보기는 치는 대로 바로 · 디자인 칸은 0.3초 쉰 뒤에
const desWords = (key) => `[...document.querySelectorAll('[data-testid="card-maker-des-${key}"] [data-testid="card-words"]')].map((e) => e.textContent).join('|')`;
const pvWords = `[...document.querySelectorAll('[data-testid="card-maker-pv"] [data-testid="card-words"]')].map((e) => e.textContent).join('|')`;
SCENARIOS.push({
  id: 'flow-card-maker-design-settled',
  title: '챌린지 열기 · 카드 문구를 치면 큰 미리보기는 바로, 디자인 칸 20개는 멈춘 뒤에 같은 글자로',
  who: 'linked',
  path: '/challenge/new',
  widths: [390],
  steps: [
    ['wait', 1500],
    // 쳐 놓은 글 → 바꾸자마자 큰 미리보기만 새 글, 디자인 칸은 앞 글 그대로
    typeCard('GO', ''),
    ['wait', 700],
    ['js', `(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; const el = document.querySelector('input[aria-label="카드 문구 첫 줄"]'); set.call(el, 'RUN'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`],
    ['wait', 60],
    ['js', `(() => { const pv = ${pvWords}; const des = ${desWords('stripe')}; return pv.includes('RUN') && des.includes('GO') && !des.includes('RUN') ? true : '치는 중 — 미리보기 ' + pv + ' · 디자인 칸 ' + des; })()`],
    ['wait', 700],
    ['js', `document.querySelector('[data-testid="card-maker-pv"]')?.scrollIntoView({ block: 'center' })`],
    ['shot', 'settled'],
  ],
  expect: [['js', `(() => { const des = ${desWords('stripe')}; return des.includes('RUN') ? true : '멈춘 뒤 디자인 칸: ' + des; })()`], ['textInside', 'card-maker-des-', { border: 1.5 }], ...BASIC],
});

// ---- 챌린지 작은 칸(60 이하)은 만든 카드 첫 줄만 (사용자 결정 2026-12-07 · 동아리 목록 썸네일과 같게) + 카드 만들기에 안내 ----
SCENARIOS.push({
  id: 'card-small-first-line-challenge',
  title: '챌린지 열기 · 카드 WALK / 30 MIN: 핫한 챌린지 작은 칸은 첫 줄만 · 챌린지 카드는 두 줄 · "작은 칸은 카드 첫 줄만" 안내',
  who: 'linked',
  path: '/challenge/new',
  widths: [360, 430],
  steps: [
    ['wait', 1500],
    typeCard('WALK', '30 MIN'),
    ['wait', 900],
    ['js', `[...document.querySelectorAll('div')].find((d) => d.childElementCount === 0 && d.textContent === '지금 핫한 챌린지')?.scrollIntoView({ block: 'start' })`],
    ['wait', 500],
    ['shot', 'preview'],
  ],
  expect: [
    ['text', '작은 칸은 카드 첫 줄만'],
    // 첫 줄만 그린 카드 = WALK 만 있고 30 MIN 은 없는 카드 글자 칸 (핫한 챌린지 42 칸 하나) · 나머지(미리보기 · 디자인 20개 · 챌린지 카드 96)는 두 줄
    ['js', `(() => { const w = [...document.querySelectorAll('[data-testid="card-words"]')].map((e) => e.textContent || ''); const one = w.filter((t) => t.includes('WALK') && !t.includes('30 MIN')).length; const two = w.filter((t) => t.includes('WALK') && t.includes('30 MIN')).length; return one === 1 && two >= 2 ? true : '첫 줄만 ' + one + '칸 · 두 줄 ' + two + '칸'; })()`],
    ['noClipped', { within: 'card-maker-' }],
    ...BASIC,
  ],
});

// ---- 한글 조합 입력 (2026-12-07 점검): 치는 중에 글을 바꾸는 칸(챌린지 소개 줄 앞 •)이 조합을 깨면 '• ㅇ아침' 이 돼요 ----
SCENARIOS.push({
  id: 'flow-ime-challenge-intro',
  title: '챌린지 열기 · 소개에 한글 두 줄(아침 ⏎ 운동)을 자판처럼 조합해서 치면 "• 아침 / • 운동" 그대로 (자모가 따로 안 남아요)',
  who: 'linked',
  path: '/challenge/new',
  widths: [390],
  steps: [['wait', 1500], ['ime', '챌린지 소개', '아침\n운동'], ['wait', 400], ['shot', 'intro']],
  expect: [['js', `(() => { const v = document.querySelector('[aria-label="챌린지 소개"]').value; return v === '• 아침\\n• 운동' ? true : '소개 칸: ' + JSON.stringify(v); })()`], ...BASIC],
});
// 보통 칸도 같은 자판 입력으로 (재현 방법이 맞는지 — 이름 칸은 글을 안 바꿔요)
SCENARIOS.push({
  id: 'flow-ime-challenge-name',
  title: '챌린지 열기 · 이름에 한글(아침 운동)을 자판처럼 조합해서 치면 그대로',
  who: 'linked',
  path: '/challenge/new',
  widths: [390],
  steps: [['wait', 1500], ['ime', '챌린지 이름', '아침 운동'], ['wait', 300]],
  expect: [['js', `(() => { const v = document.querySelector('[aria-label="챌린지 이름"]').value; return v === '아침 운동' ? true : '이름 칸: ' + JSON.stringify(v); })()`]],
});

// ---- 챌린지 카드 문구에 한글 (사용자 2026-12-09: 한글이 하나도 안 쳐졌어요 — 영문만 받던 칸) ----
SCENARIOS.push({
  id: 'flow-ime-challenge-card',
  title: '챌린지 열기 · 대표 카드 문구에 한글(매일 걷기 / 30분)을 자판처럼 조합해서 치면 그대로 · 미리보기 칸 안',
  who: 'linked',
  path: '/challenge/new',
  widths: [390],
  steps: [['wait', 1500], ['ime', '카드 문구 첫 줄', '매일 걷기'], ['ime', '카드 문구 둘째 줄', '30분'], ['wait', 600], ['js', `document.querySelector('[data-testid="card-maker-pv"]')?.scrollIntoView({ block: 'center' })`], ['wait', 400], ['shot', 'card']],
  expect: [cardValues('매일 걷기', '30분'), ['text', '최대 영문 9자 · 한글 6자'], ['textInside', 'card-maker-pv', { border: 2 }], ['noClipped', { within: 'card-maker-' }], ...BASIC],
});

// ---- 한글 조합 입력 둘러보기 (2026-12-07): 화면마다 보이는 글 칸 전부에 '아침' 을 자판처럼 쳐서 '앞 글 + 아침' 인지 ----
// 한글을 안 받는 칸(영문만)은 allowFilter 에 칸 이름을 적어요
// [이름, 사람, 주소, 칸이 보일 때까지 누를 것, 한글 안 받는 칸] — 글쓰기(/compose)는 사진을 고른 뒤에야 글 칸이 나와 빼요 · 자주 묻는 질문은 글 칸이 없어요
const IME_SCREENS = [
  // 챌린지 카드 문구도 한글을 받아요 (사용자 2026-12-09 — 전엔 영문만이라 한글이 안 쳐졌어요)
  ['challenge-new', 'linked', '/challenge/new', [], []],
  ['club-new', 'linked', '/club/new'],
  ['meet-new', 'linked', '/meet/new'],
  ['event-propose', 'linked', '/events/propose'],
  ['settings-bio', 'linked', '/me/settings', [['tap', '닉네임 · 한 줄 소개'], ['wait', 900]]],
  ['expressions', 'linked', '/me/expressions'],
  ['change', 'linked', '/me/change', [['tap', '잠깐 쉬어가기'], ['wait', 1200], ['scroll', 1400], ['wait', 500]]],
  ['notes-write', 'pro', '/me/notes/write'],
  ['onboarding-link', 'guest', '/onboarding/link'],
  ['lounge-comment', 'linked', '/lounge', [['tap', '댓글'], ['wait', 1200]]],
  ['club-chat', 'linked', '/club/cl1', [['tap', '채팅'], ['wait', 1200]]],
  ['club-board-write', 'linked', '/club/cl1', [['tap', '게시판'], ['wait', 900], ['tap', '게시판 글쓰기'], ['wait', 1200]]],
];
for (const [key, who, path, open = [], allowFilter = []] of IME_SCREENS)
  SCENARIOS.push({
    id: `ime-${key}`,
    title: `한글 조합 입력 · ${path} (${who}): 보이는 글 칸마다 '아침' 이 그대로 들어가요 (자모가 따로 안 남아요)`,
    who,
    path,
    widths: [390],
    steps: [['wait', 1800], ...open, ['imeAll', { allowFilter }], ['shot', 'ime']],
    expect: [['noErrors']],
  });
// 닉네임 정하기는 로그인 전 화면이라 스토리로 (가짜 서버 사람은 늘 로그인돼 있어요) · 회원가입은 스토리가 없고 칸이 글을 안 바꿔요(코드 확인)
SCENARIOS.push({
  id: 'ime-onboarding-nickname',
  title: "(스토리) 한글 조합 입력 · 온보딩 닉네임: '아침' 이 그대로 들어가요",
  story: 'pages-onboarding-nickname--default',
  widths: [390],
  steps: [['wait', 1200], ['imeAll', {}], ['shot', 'ime']],
  expect: [['noErrors']],
});
// 커뮤니티 글쓰기: 사진을 골라야 글 칸이 나와요 → 라운지 + 만들기 › 커뮤니티 글쓰기 › 앨범에서 고르기(파일 넣기) › 다음 › 글 칸에 한글
SCENARIOS.push({
  id: 'ime-compose',
  title: "한글 조합 입력 · 커뮤니티 글쓰기 (사진 고른 뒤 글 칸): '아침' 이 그대로 들어가요",
  who: 'linked',
  path: '/lounge',
  widths: [390],
  steps: [
    ['wait', 1500],
    ['tap', '만들기'],
    ['wait', 900],
    ['tapId', 'create-tile-photo'],
    ['wait', 1500],
    ['pickFile', '앨범에서 고르기'],
    ['tap', '다음'],
    ['wait', 1200],
    ['imeAll', {}],
    ['shot', 'ime'],
  ],
  expect: [['noErrors']],
});
SCENARIOS.push({
  id: 'ime-compose-long',
  title: '한글 조합 입력 · 커뮤니티 글쓰기: 띄어쓰기 · 두 줄 한글 문장도 그대로',
  who: 'linked',
  path: '/lounge',
  widths: [390],
  steps: [
    ['wait', 1500],
    ['tap', '만들기'],
    ['wait', 900],
    ['tapId', 'create-tile-photo'],
    ['wait', 1500],
    ['pickFile', '앨범에서 고르기'],
    ['tap', '다음'],
    ['wait', 1200],
    ['ime', '글 내용', '오늘 아침 영어 공부했어요\n같이 할 사람 구해요'],
    ['wait', 400],
    ['shot', 'long'],
  ],
  expect: [['js', `(() => { const v = document.querySelector('[aria-label="글 내용"]').value; return v === '오늘 아침 영어 공부했어요\\n같이 할 사람 구해요' ? true : '글 내용: ' + JSON.stringify(v); })()`], ['noErrors']],
});

// ---- 일본어 조합 입력 (2026-12-07): 로마자 자판처럼 asagohan → あさごはん → (변환) 朝ご飯 → 확정. 글 칸에 '앞 글 + 朝ご飯' 인지 ----
// 앱 화면 (한글 점검과 같은 화면) — 챌린지 카드 문구는 영어만 받아요
for (const [key, who, path, open = [], allowFilter = []] of IME_SCREENS)
  SCENARIOS.push({
    id: `imeja-${key}`,
    title: `일본어 조합 입력 · ${path} (${who}): 보이는 글 칸마다 '朝ご飯' 이 그대로 (로마자가 안 남아요)`,
    who,
    path,
    widths: [390],
    steps: [['wait', 1800], ...open, ['imeAll', { allowFilter, lang: 'ja' }], ['shot', 'imeja']],
    expect: [['noErrors']],
  });
SCENARIOS.push(
  {
    id: 'imeja-onboarding-nickname',
    title: "(스토리) 일본어 조합 입력 · 온보딩 닉네임: '朝ご飯' 이 그대로",
    story: 'pages-onboarding-nickname--default',
    widths: [390],
    steps: [['wait', 1200], ['imeAll', { lang: 'ja' }]],
    expect: [['noErrors']],
  },
  {
    id: 'imeja-compose',
    title: "일본어 조합 입력 · 커뮤니티 글쓰기 (사진 고른 뒤): '朝ご飯' 이 그대로",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [['wait', 1500], ['tap', '만들기'], ['wait', 900], ['tapId', 'create-tile-photo'], ['wait', 1500], ['pickFile', '앨범에서 고르기'], ['tap', '다음'], ['wait', 1200], ['imeAll', { lang: 'ja' }]],
    expect: [['noErrors']],
  },
  // 일본어 학습: 상황 맵 AI 미션 대화 쓰기 칸
  {
    id: 'imeja-scene-talk',
    title: "일본어 조합 입력 · 상황 맵(일본어) AI 미션 대화 › 쓰기: '朝ご飯' 이 그대로",
    who: 'linked',
    path: '/scene/ja-travel-2/talk',
    widths: [390],
    steps: [['wait', 2500], ['tap', '쓰기'], ['wait', 1000], ['imeAll', { lang: 'ja' }], ['shot', 'imeja']],
    expect: [['noErrors']],
  },
);
// 학습 화면 답 칸 (스토리 · 영어 문제지만 같은 칸이 일본어 레슨에서도 쓰여요)
for (const story of ['lesson-answertask--write', 'lesson-talkview--write', 'lesson-storyview--partial', 'lesson34-sayblock--no-speak-write'])
  SCENARIOS.push({
    id: `imeja-${story}`,
    title: `(스토리) 일본어 조합 입력 · 학습 답 칸 ${story}: '朝ご飯' 이 그대로`,
    story,
    widths: [390],
    steps: [['wait', 1500], ['imeAll', { lang: 'ja' }]],
    expect: [['noErrors']],
  });
// 카드 문구 한도 끝에서 일본어: 'ありがとう'(7.5칸) 뒤에 '朝ご飯'(4.5칸 → 딱 12칸). 치는 중 읽기 'あさごはん'(7.5칸)은 한도를 넘어도 변환하면 맞아요
SCENARIOS.push({
  id: 'imeja-card-limit',
  title: "일본어 조합 입력 · 카드 문구 한도 끝: 'ありがとう' + 朝ご飯 → 'ありがとう朝ご飯' (읽기가 길어도 변환할 수 있어요)",
  who: 'linked',
  path: '/club/new',
  widths: [390],
  steps: [['wait', 1500], typeCard('ありがとう', ''), ['wait', 400], ['js', `(() => { const el = document.querySelector('input[aria-label="카드 문구 첫 줄"]'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); })()`], ['ime', '카드 문구 첫 줄', '朝ご飯', { lang: 'ja' }], ['wait', 400]],
  expect: [cardValues('ありがとう朝ご飯', '')],
});
// 글자 수 한도 끝에서 일본어: 읽기(あさごはん 5자)가 변환한 글(朝ご飯 3자)보다 길어도 변환할 수 있어요
const fillField = (label, v) => ['js', `(() => { const el = document.querySelector('[aria-label="${label}"]'); const set = Object.getOwnPropertyDescriptor(el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set; el.focus(); set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`];
const fieldIs = (label, want) => ['js', `(() => { const v = document.querySelector('[aria-label="${label}"]').value; return v === ${JSON.stringify(want)} ? true : '${label}: ' + JSON.stringify(v); })()`];
SCENARIOS.push(
  {
    id: 'imeja-limit-say',
    title: "일본어 조합 입력 · 팔로로 말풍선 10자 끝: '가나다라마바사' + 朝ご飯 → 10자 그대로",
    who: 'linked',
    path: '/me/customize?tab=say',
    widths: [390],
    steps: [['wait', 2000], fillField('팔로로 옆 말풍선', '가나다라마바사'), ['wait', 300], ['ime', '팔로로 옆 말풍선', '朝ご飯', { lang: 'ja' }], ['wait', 300]],
    expect: [fieldIs('팔로로 옆 말풍선', '가나다라마바사朝ご飯')],
  },
  {
    id: 'imeja-limit-bio',
    title: "일본어 조합 입력 · 한 줄 소개 40자 끝: 37자 + 朝ご飯 → 40자 그대로",
    who: 'linked',
    path: '/me/settings',
    widths: [390],
    steps: [['wait', 1800], ['tap', '닉네임 · 한 줄 소개'], ['wait', 900], fillField('한 줄 소개 (프로필에 보여요)', 'あ'.repeat(37)), ['wait', 300], ['ime', '한 줄 소개 (프로필에 보여요)', '朝ご飯', { lang: 'ja' }], ['wait', 300]],
    expect: [fieldIs('한 줄 소개 (프로필에 보여요)', 'あ'.repeat(37) + '朝ご飯')],
  },
);

// 챌린지 쓰기는 [시작]을 눌러야 칸이 열려요 — Typing 스토리의 play 가 [시작]을 먼저 누를 때도 있어서 [시작]은 보이면만 눌러요
// (전엔 꼭 누르려다 '시작' 을 못 찾아 멈췄어요 · 2026-12-09) · 신문(lesson34-newspaper)은 결과 화면이라 글 칸이 없어요
for (const [lang, id] of [['ja', 'imeja-lesson-chalview'], ['ko', 'ime-lesson-chalview']])
  SCENARIOS.push({
    id,
    title: `(스토리) ${lang === 'ja' ? '일본어' : '한글'} 조합 입력 · Lv.1·2 챌린지 쓰기 ([시작] 뒤 답 칸): 그대로 들어가요`,
    story: 'lesson-chalview--typing',
    widths: [390],
    steps: [['wait', 1500], ['tap', '시작', { optional: true }], ['untilText', '확인'], ['wait', 700], ['imeAll', lang === 'ja' ? { lang: 'ja' } : {}]],
    // 스토리 자체 play 가 콘솔 에러를 남길 수 있어 noErrors 는 빼요 (입력 결과는 imeAll 이 봐요)
    expect: [],
  });

// ---- 느림 줄이기 (2026-12-08 · APK 가 너무 느려요) ----
SCENARIOS.push(
  {
    id: 'lib-chips-slide',
    // 스터디 맵 ↔ 상황 맵: 칩 줄이 툭 생기고 사라지면 지도 판이 한 번에 튀었어요 → 칩 줄을 0.22초 동안 접고 펴요 (사용자 2026-12-11)
    title: '라이브러리: 스터디 맵 ↔ 상황 맵을 오갈 때 칩 줄이 접히고 펴지며 지도 판이 같이 미끄러져요',
    who: 'linked',
    path: '/library',
    widths: [390],
    steps: [
      ['wait', 4000],
      ['js', "(() => { window.__top = (s) => document.querySelector('[data-testid=lib-world]').getBoundingClientRect().top; window.__y0 = window.__top(); return true; })()"],
      ['tap', '상황 맵', { wait: 60 }],
      // 누르고 바로는 아직 미끄러지는 중이에요 (한 번에 튀지 않아요)
      ['js', "(() => { const y = window.__top(); if (y <= window.__y0) throw new Error('지도 판이 아직 그대로예요'); window.__mid = y; return true; })()"],
      ['wait', 600],
      ['js', "(() => { const y = window.__top(); if (!(y > window.__mid)) throw new Error('칩 줄이 한 번에 펴졌어요 (' + window.__y0 + ' → ' + window.__mid + ' → ' + y + ')'); return true; })()"],
      ['tap', '스터디 맵', { wait: 600 }],
      ['js', "(() => { const y = window.__top(); if (Math.abs(y - window.__y0) > 1) throw new Error('칩 줄이 다 안 접혔어요'); const h = [...document.querySelectorAll('[aria-hidden=true]')].some((e) => (e.innerText || '').includes('비즈니스')); if (!h) throw new Error('접힌 칩 줄이 화면 읽기에 남아 있어요'); const inert = [...document.querySelectorAll('[inert]')].some((e) => (e.innerText || '').includes('비즈니스')); if (!inert) throw new Error('접힌 칩이 Tab 키로 잡혀요 (inert 없음)'); return true; })()"],
    ],
  },
  {
    id: 'perf-lib-photo-map',
    // 폰 · 웹 모두 지도를 3D 로 만들지 않고 찍어 둔 사진으로 (사용자 결정 2026-12-10 — 맵 · 언어를 바꿀 때 몇 분씩 멈췄어요 · "웹에서도 이미지로").
    // 칩을 바꾸면 회색 칸 없이 바로 뜨고, 알약(지금 퀘스트)을 누르면 다가가며 아래 카드가 떠요
    title: '라이브러리 지도 = 사진 지도: 칩을 바꾸면 1초 안에 뜨고, 알약을 누르면 다가가며 카드가 떠요',
    who: 'linked',
    path: '/library',
    widths: [390],
    steps: [
      ['wait', 4000],
      ['tap', '상황 맵', { wait: 1200 }],
      ['js', "(() => { const w = document.querySelector('[data-testid=map-wait]'); if (w && w.getBoundingClientRect().height > 0) throw new Error('회색 칸이 남아 있어요'); if (!document.querySelector('[data-testid=world-photo]')) throw new Error('사진 지도가 없어요'); return true; })()"],
      ['shot', 'travel'],
      ['tap', '비즈니스', { wait: 1000 }],
      ['js', "(() => { const w = document.querySelector('[data-testid=map-wait]'); if (w && w.getBoundingClientRect().height > 0) throw new Error('회색 칸이 남아 있어요'); if (!document.querySelector('[data-testid=world-photo]')) throw new Error('사진 지도가 없어요'); return true; })()"],
      ['shot', 'biz'],
      ['tapId', 'sit-pill'],
      ['wait', 900],
      ['shot', 'focus'],
    ],
    expect: [['text', '초급'], ['js', "!document.querySelector('[data-testid=world-photo] canvas') || '사진 지도 안에 3D 칸이 있어요'"], ...BASIC],
  },
  {
    id: 'perf-lib-no-photo',
    // 3D 지도는 개발용(?map=3d)으로만 남아요 (폰 · 웹 기본은 사진 지도 · perf-lib-photo-map · 2026-12-10)
    title: '라이브러리 3D 지도(개발용 ?map=3d): 3D 로 그려지고, 맵을 바꾼 뒤에도 도는 표시가 남지 않아요 (도는 표시가 뜨는 차례는 library-world 테스트)',
    who: 'linked',
    path: '/library?map=3d',
    widths: [390],
    steps: [
      ['wait', 300],
      ['shot', 'wait'],
      ['wait', 9000],
      ['shot', 'study'],
      ['tap', '상황 맵', { wait: 300 }],
      ['shot', 'swap'],
      ['wait', 12000],
      ['shot', 'travel'],
    ],
    expect: [
      ['js', "!!document.querySelector('canvas') || '3D 지도 칸(canvas)이 없어요'"],
      ['js', "![...document.querySelectorAll('[aria-label=\"불러오는 중\"]')].some((e) => e.getBoundingClientRect().height > 0) || '오래 기다려도 도는 표시가 남아 있어요'"],
      ...BASIC,
    ],
  },
  ...[
    ['xmas', '크리스마스 맵: 떨어지는 장식 30 → 8 · 별 · 전구는 멈춘 그림 · 전에는 100개 넘게'],
    ['newyear', '새해 맵: 색종이 6 · 단어 3 · 풍선 2 · 불꽃 · 반짝이 · 깃발은 멈춘 그림 · 전에는 100개 넘게'],
    ['winter', '평소 계절 맵(2월 겨울): 떨어지는 장식 24 → 8 · 전에는 60개 넘게'],
  ].map(([season, what]) => ({
    id: `perf-home-motion-${season}`,
    title: `홈: 끝없이 도는 움직임 45개 아래 (${what})`,
    who: 'linked',
    path: `/home?season=${season}`,
    widths: [390],
    steps: [
      // 튜토리얼(처음 사용 · 멤버 가이드)은 끝낸 사람으로 — 가이드 창이 탭 바를 가려요
      ['js', "for (const p of ['pallo@linked-', 'pallo-']) localStorage.setItem(p + 'mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] }))"],
      ['reload'],
      ['dismiss'],
      ['scroll', 700],
      ['wait', 1500],
      ['shot', 'map'],
      ['js', "window.__qaRunOn = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity).length"],
      // 다른 탭으로 가면 홈 장식은 그 자리에서 멈춰요 (지우지 않고 paused) — 돌던 수가 줄어야 해요
      ['tap', '라이브러리', { wait: 1500 }],
      ['js', "window.__qaRunOff = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity).length"],
    ],
    expect: [
      ['js', "window.__qaRunOn <= 45 || `홈에서 도는 움직임 ${window.__qaRunOn}개`"],
      ['js', "window.__qaRunOn - window.__qaRunOff >= 8 || `다른 탭에서 장식이 안 멈췄어요 (${window.__qaRunOn} → ${window.__qaRunOff})`"],
      ...BASIC,
    ],
  })),
);

// ---- 날짜 줄 · 달력 '오늘' 막대 (2026-12-09): 체험 상담 날짜 줄(온보딩 · 홈 체험 신청)에만 오늘 막대가 빠져 있었어요 ----
SCENARIOS.push(
  ...[
    ['no-time', '오늘을 고른 칸(보라) — 흰 막대'],
    ['other-day', '다른 날을 고른 칸 — 오늘 칸에 잉크 막대'],
  ].map(([st, what]) => ({
    id: `today-mark-trial-${st}`,
    title: `(스토리) 체험 상담 날짜 줄에도 오늘 막대 · ${what}`,
    story: `onboarding-trialslots--${st}`,
    widths: [360],
    expect: [['visibleId', 'today-mark', 1], ['noOverflowX'], ['noClipped']],
  })),
);

// ---- 빈 화면 자리 (2026-12-09): '…이 없어요' 글은 바로 위 칸(안내 글 · 본문 시작)에서 EMPTY_PAD 40 — 칸 사이 gap · 목록용 위 여백이 더해지면 안 돼요 ----
/** 빈 글 상자 위(글에 직접 준 위 여백은 빼고) ↔ above(leaf) 가 돌려준 y 의 간격이 want(±1) 인지 */
const emptyGap = (text, above, want) => [
  'js',
  `(() => { const leaf = (t) => [...document.querySelectorAll('body *')].find((d) => d.childElementCount === 0 && d.textContent === t && d.getBoundingClientRect().height > 0); const e = leaf(${JSON.stringify(text)}); if (!e) return '빈 글이 안 보여요: ' + ${JSON.stringify(text)}; const y = (${above})(leaf, e); const gap = Math.round(e.getBoundingClientRect().top + parseFloat(getComputedStyle(e).paddingTop) - y); return Math.abs(gap - ${want}) <= 1 || '빈 글 위 간격 ' + gap + ' (${want} 이어야 해요)'; })()`,
];
/** 바로 위에 보이는 칸 (빈 글 · 그 조상의 앞 형제) 아래 */
const PREV_BOX = `(leaf, e) => { for (let x = e; x && x !== document.body; x = x.parentElement) for (let s = x.previousElementSibling; s; s = s.previousElementSibling) { const r = s.getBoundingClientRect(); if (r.height > 0) return r.bottom; } return NaN; }`;
/** 제목 줄 아래 선 */
const UNDER_TITLE = (title) => `(leaf) => { let e = leaf(${JSON.stringify(title)}); while (e && !(parseFloat(getComputedStyle(e).borderBottomWidth) > 0)) e = e.parentElement; return e ? e.getBoundingClientRect().bottom : NaN; }`;
SCENARIOS.push(
  {
    id: 'empty-pad-meet-requests',
    title: '참여 신청 관리 · 신청 없음: 빈 글이 안내 글 아래 40 (카드 사이 14 가 더해져 54 였어요)',
    who: 'linked',
    path: '/meet/requests',
    widths: [360, 430],
    steps: [['untilText', '지금 답할 참여 신청이 없어요']],
    expect: [emptyGap('지금 답할 참여 신청이 없어요', `(leaf) => leaf('내가 연 번개에 들어온 참여 신청을 여기서 한꺼번에 관리해요.').getBoundingClientRect().bottom`, 40), ...BASIC],
  },
  {
    id: 'empty-pad-consultations',
    title: '상담 신청 내역 · 신청 없음(비회원): 빈 글이 제목 줄 아래 16 + 40 — 다른 하위 화면(찜한 모임 등)과 같아요 (목록용 위 4 로 44 였어요)',
    who: 'guest',
    path: '/me/consultations',
    widths: [390],
    steps: [['untilText', '아직 신청한 체험 상담이 없어요.']],
    expect: [emptyGap('아직 신청한 체험 상담이 없어요.', UNDER_TITLE('상담 신청 내역'), 56), ...BASIC],
  },
  {
    id: 'empty-pad-lounge-meet',
    title: "라운지 번개 · 동아리 · 다가오는 번개 없음: 빈 글이 '번개' 구획 머리 아래 40 (날짜 줄 대신 둔 4 가 더해져 44 였어요)",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [['tap', '번개 · 동아리'], ['untilText', '다가오는 번개가 없어요.']],
    expect: [emptyGap('다가오는 번개가 없어요.\n첫 번개를 열어 보세요!', PREV_BOX, 40), ...BASIC],
  },
  {
    id: 'empty-pad-saved',
    title: '찜한 모임 0개: 빈 글이 제목 줄 아래 16 + 40 (하위 화면 빈 화면 기준)',
    who: 'linked',
    path: '/me/saved',
    widths: [390],
    steps: [['untilText', '상세 화면의 하트를 누르면 여기 모여요.']],
    expect: [emptyGap('상세 화면의 하트를 누르면 여기 모여요.', UNDER_TITLE('찜한 모임 0개'), 56), ...BASIC],
  },
);

// ---- 홈 상황 맵 다음 맵 표지판 NEXT MAP 글자 (2026-12-09 사용자 '다 검정') ----
// 반투명 유리 위 회색(#8C8597)이 크리스마스 초록 카드에서 거의 안 보였어요 (대비 1:1). 계절과 상관없이 맵 이름과 같은 검정
SCENARIOS.push(
  ...['xmas', 'newyear', 'winter'].map((season) => ({
    id: `home-next-map-ink-${season}`,
    title: `홈 상황 맵 다음 맵 표지판: NEXT MAP 글자가 맵 이름과 같은 검정 (${season})`,
    who: 'linked',
    path: `/home?season=${season}`,
    widths: [390],
    steps: [
      // 튜토리얼(처음 사용 · 멤버 가이드)은 끝낸 사람으로 — 가이드 창이 홈을 가려요
      ['js', "for (const p of ['pallo@linked-', 'pallo-']) localStorage.setItem(p + 'mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] }))"],
      ['reload'],
      ['dismiss'],
      ['untilText', 'NEXT MAP'],
      ['scroll', 1400],
      ['wait', 800],
      ['shot', 'next'],
    ],
    expect: [
      [
        'js',
        "(() => { const t = [...document.querySelectorAll('div,span')].find((e) => e.childElementCount === 0 && e.textContent.trim() === 'NEXT MAP'); if (!t) return 'NEXT MAP 글자가 없어요'; const c = getComputedStyle(t).color; return c === 'rgb(30, 26, 43)' || `NEXT MAP 글자 색이 ${c} 예요 (검정 #1E1A2B 이어야 해요)`; })()",
      ],
      ...BASIC,
    ],
  })),
);

// ---- 홈 상황 맵 '새 맵 · 커밍순' 칩 (2026-12-09 사용자) ----
// 어두운 크리스마스 카드에선 회색 글자가 초록 위에서 안 보여서 크림(흐리게), 평소 흰 카드에선 회색 그대로
SCENARIOS.push(
  ...[
    ['xmas', 'rgba(255, 248, 232, 0.8)', 'rgba(255, 248, 232, 0.6)', '크림'],
    ['winter', 'rgb(140, 133, 151)', 'rgb(154, 147, 166)', '회색'],
  ].map(([season, color, border, name]) => ({
    id: `home-soon-chip-${season}`,
    title: `홈 상황 맵 '새 맵 · 커밍순' 칩 글자: ${name} (${season})`,
    who: 'linked',
    path: `/home?season=${season}`,
    widths: [390],
    steps: [
      // 튜토리얼(처음 사용 · 멤버 가이드)은 끝낸 사람으로 — 가이드 창이 홈을 가려요
      ['js', "for (const p of ['pallo@linked-', 'pallo-']) localStorage.setItem(p + 'mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] }))"],
      ['reload'],
      ['dismiss'],
      ['untilText', '커밍순'],
      ['shot', 'chips'],
    ],
    expect: [
      [
        'js',
        `(() => { const t = [...document.querySelectorAll('div,span')].find((e) => e.childElementCount === 0 && e.textContent.trim() === '새 맵 · 커밍순'); if (!t) return '커밍순 칩이 없어요'; const c = getComputedStyle(t).color; const b = getComputedStyle(t.closest('[role=button]')).borderTopColor; return (c === '${color}' && b === '${border}') || \`커밍순 칩 글자 \${c} · 점선 \${b} 예요 (${name} ${color} · ${border} 이어야 해요)\`; })()`,
      ],
      ...BASIC,
    ],
  })),
);

// ---- 홈 상황 맵 NEW 칩: 홈에서 눌러도 꺼지고 다시 열어도 안 떠요 (2026-12-09 사용자) ----
SCENARIOS.push({
  id: 'home-new-chip-tap',
  title: "홈 상황 맵 NEW 칩: 홈에서 누르면 NEW 가 꺼지고, 앱을 다시 열어도 안 떠요 (라이브러리에서 연 것과 같아요)",
  who: 'linked',
  path: '/home',
  widths: [390],
  steps: [
    // 튜토리얼은 끝낸 사람 · 새 맵 본 표시는 비운 채로 (처음 보는 사람처럼 NEW 가 떠요). NEW 는 화면 안 맵 칩(이름표 '… · NEW')만 세요 — 뒤에 미리 열어 둔 라이브러리 탭의 '상황 맵 NEW' 는 빼요
    ['js', "for (const p of ['pallo@linked-', 'pallo-']) { localStorage.setItem(p + 'mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] })); localStorage.removeItem(p + 'library'); } sessionStorage.removeItem('qaNewBefore'); sessionStorage.removeItem('qaNewAfterTap')"],
    ['reload'],
    ['dismiss'],
    ['untilText', 'NEW'],
    ['js', "sessionStorage.setItem('qaNewBefore', String([...document.querySelectorAll('[role=tab][aria-label$=\\'· NEW\\']')].filter((t) => { const r = t.getBoundingClientRect(); return r.width > 0 && r.left < innerWidth && r.right > 0; }).length))"],
    ['tap', 'NEW', { wait: 800 }],
    ['js', "sessionStorage.setItem('qaNewAfterTap', String([...document.querySelectorAll('[role=tab][aria-label$=\\'· NEW\\']')].filter((t) => { const r = t.getBoundingClientRect(); return r.width > 0 && r.left < innerWidth && r.right > 0; }).length))"],
    ['shot', 'tapped'],
    // 다시 열어도 (기기에 남아요)
    ['reload'],
    ['dismiss'],
    ['untilText', '커밍순'],
    ['wait', 800],
    ['shot', 'reopened'],
  ],
  expect: [
    ['js', "sessionStorage.getItem('qaNewBefore') === '1' || `처음에 NEW 가 ${sessionStorage.getItem('qaNewBefore')}개였어요 (1개여야 해요)`"],
    ['js', "sessionStorage.getItem('qaNewAfterTap') === '0' || `누른 뒤에도 NEW 가 ${sessionStorage.getItem('qaNewAfterTap')}개 남았어요`"],
    ['js', "[...document.querySelectorAll('[role=tab][aria-label$=\\'· NEW\\']')].filter((t) => { const r = t.getBoundingClientRect(); return r.width > 0 && r.left < innerWidth && r.right > 0; }).length === 0 || `다시 열었더니 NEW 가 또 떴어요 (${[...document.querySelectorAll('[role=tab][aria-label$=\\'· NEW\\']')].filter((t) => { const r = t.getBoundingClientRect(); return r.width > 0 && r.left < innerWidth && r.right > 0; }).length}개)`"],
    ...BASIC,
  ],
});

// ---- 미션 익히기 위 상황 한 줄 (2026-12-09 사용자 결정) ----
SCENARIOS.push(
  ...[
    ['pages-scene-step--mission', 'en', '직원이 원하는 자리를 물어봐요', '창가 자리 받기', '초급'],
    ['pages-scene-step--mission-ja', 'ja', '심사관이 왜 왔는지 물어요', '여행 목적 말하기', '초급'],
    // 중급: 두 문장이라 카드가 많아요 — 엄지 자리 · 넘침도 BASIC 으로 봐요
    ['pages-scene-step--mission-level-2', 'en-l2', '직원이 원하는 자리를 물어봐요', '창가 자리 받기', '중급'],
    ['pages-scene-step--mission-high', 'en-l3', '직원이 원하는 자리를 물어봐요', '창가 자리 받기', '고급'],
    ['pages-scene-step--mission-ja-level-2', 'ja-l2', '심사관이 왜 왔는지 물어요', '여행 목적 말하기', '중급'],
    ['pages-scene-step--mission-ja-high', 'ja-l3', '심사관이 왜 왔는지 물어요', '여행 목적 말하기', '고급'],
  ].map(([story, lang, sit, mission, tier]) => ({
    id: `story-sitmap-mission-sit-${lang}`,
    title: `(스토리) 미션 익히기: 미션 이름 '${mission}' 없이 상황 한 줄 '${sit}'로 시작해요`,
    story,
    widths: PHONES,
    expect: [
      ['text', sit],
      ['noText', mission],
      // 화면 읽기: 상황 줄이 제목(header)으로 '미션 1 / 3 · 난이도. 상황' 을 읽어요
      ['js', `[...document.querySelectorAll('[role=heading]')].some((e) => e.getAttribute('aria-label') === ${JSON.stringify(`미션 1 / 3 · ${tier}. ${sit}`)}) || '상황 줄 화면 읽기 라벨이 달라요'`],
      ...BASIC,
    ],
  })),
);

// ---- 상황 퀴즈 직원 말풍선은 흰 칸 없이 (2026-12-09 사용자 결정 · 어느 레벨이든) ----
const BUBBLE_NO_WHITE_BOX = `(() => {
  const bubs = [...document.querySelectorAll('[data-testid="quiz-bubble"]')];
  if (!bubs.length) return '직원 말풍선이 안 보여요 (첫 문제가 말풍선 문제가 아니에요 — 스토리 fixedShuffle · 장면 데이터 순서 확인)';
  for (const b of bubs) {
    let p = b.parentElement;
    for (let k = 0; k < 3 && p; k++, p = p.parentElement) if (getComputedStyle(p).backgroundColor === 'rgb(255, 255, 255)') return '직원 말풍선이 흰 칸 안에 있어요';
  }
  return true;
})()`;
SCENARIOS.push(
  ...[
    ['pages-scene-step--quiz-level-2', 'en-l2'],
    ['pages-scene-step--quiz-ja-level-2', 'ja-l2'],
    ['pages-scene-step--quiz-high', 'en-l3'],
    ['pages-scene-step--quiz-ja-high', 'ja-l3'],
  ].map(([story, lv]) => ({
    id: `story-sitmap-quiz-bubble-${lv}`,
    title: `(스토리) 상황 퀴즈 ${lv}: 직원 말풍선이 흰 칸 없이 바로 놓여요`,
    story,
    widths: PHONES,
    expect: [['js', BUBBLE_NO_WHITE_BOX], ...BASIC],
  })),
);

// ---- AI 미션 대화 바른 문장 (2026-12-09): 대문자로 시작 · 고친 줄에 문장부호 없이 · Could 부탁은 첫 문장만 물음표 ----
SCENARIOS.push({
  id: 'story-sitmap-talk-fix-en',
  title: '(스토리) AI 미션 대화: 틀린 답 → 바른 문장이 대문자로 시작 · 고친 줄은 seet → seat · 자연스럽게 말하기 뒤 문장은 마침표',
  story: 'pages-scene-step--talk-lv',
  widths: PHONES,
  steps: [
    ['wait', 3500],
    ['tap', '쓰기', { wait: 600 }],
    ['type', 'can i have a windo seet? i like to look outside.'],
    ['tap', '보내기', { wait: 1500 }],
    ['untilText', '바른 문장', 20000],
    ['wait', 1500],
    ['shot', 'fix'],
  ],
  expect: [['text', 'Can I have a window seat?'], ['text', 'windo → window'], ['text', 'seet → seat'], ['noText', 'seet? → seat?'], ['noText', 'look outside?'], ...BASIC],
});
// 대문자만 다른 답(can i go)엔 바른 문장 칸 없이 — 레슨 대화(samePlain)와 같아요 (2026-12-09 리뷰)
SCENARIOS.push({
  id: 'story-sitmap-talk-caseonly-en',
  title: '(스토리) AI 미션 대화: 대문자만 다른 답엔 바른 문장 칸이 안 떠요',
  story: 'pages-scene-step--talk-lv',
  widths: [390],
  steps: [
    ['wait', 3500],
    ['tap', '쓰기', { wait: 600 }],
    ['type', 'can i have a window seat please'],
    ['tap', '보내기', { wait: 1500 }],
    ['untilText', '자연스럽게 말하기', 20000],
    ['wait', 1500],
    ['shot', 'caseonly'],
  ],
  expect: [['noText', '바른 문장'], ...BASIC],
});

// ---- 동아리 채팅 날짜 알약 아래 (2026-12-09 사용자 '갭 차이가 너무 심해') ----
// 줄 사이는 10 인데 다음 줄이 다른 멤버 이름(12 · 줄 17)이면 글자 위 빈 줄 간격 때문에 아래가 넓어 보였어요 → 알약 아래만 4 당겨 6
SCENARIOS.push({
  id: 'club-chat-day-pill-gap',
  title: "동아리 채팅: '오늘' 날짜 알약 아래 → 다른 멤버 이름 줄 6 (위 칸 → 알약 10 과 같아 보이게)",
  who: 'linked',
  path: '/club/cl5',
  widths: [390],
  steps: [
    // 모임 안에서 '멤버'로 열어야 채팅이 보여요 (개발용 모임 역할)
    ['js', "localStorage.setItem('pallo-dev-profile', JSON.stringify({ who: 'linked', club: 'member' }))"],
    ['reload'],
    ['tap', '채팅'],
    ['untilText', '오늘'],
    ['wait', 800],
  ],
  expect: [
    [
      'js',
      "(() => { const pill = [...document.querySelectorAll('div,span')].find((e) => e.childElementCount === 0 && e.textContent === '오늘' && getComputedStyle(e).backgroundColor === 'rgb(227, 220, 203)'); if (!pill) return '날짜 알약이 없어요'; const r = pill.getBoundingClientRect(); const name = [...document.querySelectorAll('div,span')].filter((e) => e.childElementCount === 0 && e.textContent.trim() && e.getBoundingClientRect().top > r.bottom).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]; if (!name) return '알약 아래 줄이 없어요'; const gap = Math.round(name.getBoundingClientRect().top - r.bottom); return Math.abs(gap - 6) <= 1 || `알약 아래 → 이름 줄 ${gap} (6 이어야 해요)`; })()",
    ],
    ...BASIC,
  ],
});

// ---- 이벤트 목록 줄: 날짜 · 장소가 길면 다음 줄로 (2026-12-09 사용자 '문구 길면 아래줄로 줄바꿈') ----
SCENARIOS.push({
  id: 'event-row-place-wraps',
  title: '이벤트 목록 줄: 긴 장소(제주 애월 게스트하우스 · 김포공항 집결)가 … 없이 두 줄로 · 줄 높이는 썸네일 그대로',
  who: 'linked',
  path: '/event',
  widths: [360, 390],
  steps: [['untilText', '제주 영어 캠프 1박 2일'], ['wait', 600]],
  expect: [
    [
      'js',
      "(() => { const e = [...document.querySelectorAll('div,span')].find((d) => d.childElementCount === 0 && d.textContent.includes('김포공항 집결')); if (!e) return '장소 줄이 없어요'; const h = e.getBoundingClientRect().height; if (h < 30) return `장소 줄이 한 줄이에요 (${Math.round(h)})`; return e.scrollHeight <= e.clientHeight + 1 || '장소 줄이 … 로 잘렸어요'; })()",
    ],
    ...BASIC,
  ],
});

// ---- 이벤트 목록 줄: 제목이 두 줄이면 장소는 한 줄 (2026-12-09 사용자 '카드 아래 흰 여백') ----
// 글자를 넓혀 제목을 두 줄로 만들어도 줄 높이 = 썸네일 120 + 안쪽 20 + 테두리 4 (글 칸이 썸네일보다 길어져 아래 흰 여백이 생겼어요)
SCENARIOS.push({
  id: 'event-row-two-line-title',
  title: '이벤트 목록 줄: 제목 두 줄이면 날짜 · 장소 한 줄 — 썸네일 아래 흰 여백 없음',
  who: 'linked',
  path: '/event',
  widths: [360, 390],
  steps: [
    ['untilText', '제주 영어 캠프 1박 2일'],
    ['js', "(() => { const s = document.createElement('style'); s.textContent = '[dir=auto]{letter-spacing:6px !important}'; document.head.appendChild(s); return true; })()"],
    ['wait', 1200],
  ],
  expect: [
    [
      'js',
      "(() => { const p = [...document.querySelectorAll('div,span')].find((d) => d.childElementCount === 0 && d.textContent.includes('김포공항 집결')); if (!p) return '장소 줄이 없어요'; let row = p; while (row && !(parseFloat(getComputedStyle(row).borderTopWidth) === 2 && getComputedStyle(row).borderRadius === '18px')) row = row.parentElement; if (!row) return '줄 카드를 못 찾았어요'; const h = Math.round(row.getBoundingClientRect().height); return Math.abs(h - 144) <= 1 || `줄 높이 ${h} (썸네일 기준 144 여야 해요 · 아래 흰 여백)`; })()",
    ],
  ],
});

// ---- 올리기 · 만들기 전부 (2026-12-09 전체 점검): 글 · 댓글 · 챌린지 · 번개 · 동아리 · 이벤트 · 프로필 · 꾸미기 · 표현함 · 노트 · 체험 · 연기 · 출석 · 신고 · 차단 ----
// 저장하면 끝까지: 칸 검사(빈 칸이면 경고) → 보내기 → 토스트 → 새 것이 목록 · 상세에 보이는지. 쓰다 닫으면 '작성을 그만할까요?' 는 적은 게 있을 때만.
// 같은 Chrome 의 다음 시나리오에 남지 않게, 기기에 남는 값(모임 · 차단 · 개발용 모임 역할)은 시작할 때 비우고 다시 열어요.
const WRITE_RESET = (who = 'linked') => [
  ['js', `for (const k of ['pallo@${who}-meets', 'pallo@${who}-blocks-v2']) localStorage.removeItem(k); localStorage.setItem('pallo-dev-profile', JSON.stringify({ who: '${who}', club: 'auto' }))`],
  ['reload'],
];
/** 버튼 안에 버튼이 없어야 해요 (웹 HTML 오류 · 누르는 곳이 헷갈려요) — 단계 중간에 */
const NO_NESTED_NOW = [
  'js',
  "(() => { const out = ':is(button,a,[role=button],[role=link],[tabindex=\"0\"])'; const n = [...document.querySelectorAll(out + ' :is(button,a,[role=button],[role=link])')].map((e) => (e.getAttribute('aria-label') || e.innerText || '').slice(0, 20)); if (n.length) throw new Error('버튼 안에 버튼: ' + n.join(' · ')); return true; })()",
];
/** 시트 바깥(어두운 바탕 — 화면 전체 '닫기')을 눌러요. 시트가 길면 가운데를 누르는 tap 은 시트 안을 눌러서 js 로 (RN 웹 Pressable 은 click 도 받아요) */
const TAP_BACKDROP = [
  'js',
  "(() => { const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; }; const b = [...document.querySelectorAll('[aria-label=\"닫기\"]')].sort((x, y) => area(y) - area(x))[0]; if (!b) throw new Error('시트 바깥(닫기)이 없어요'); b.click(); return true; })()",
];
/** 같은 글자의 버튼이 여럿일 때(창 뒤 작은 버튼 · 창 안 큰 버튼) 가장 큰 것을 눌러요 — tap 은 작은 칸부터 골라서 */
const CLICK_BIGGEST = (text) => [
  'js',
  `(() => { const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; }; const b = [...document.querySelectorAll('[role=button]')].filter((e) => e.innerText.trim() === ${JSON.stringify(text)} && area(e) > 0).sort((x, y) => area(y) - area(x))[0]; if (!b) throw new Error(${JSON.stringify(`'${text}' 버튼이 없어요`)}); b.click(); return true; })()`,
];
/** 보이는 첫 글의 좋아요 수 */
const LIKE_COUNT = "(() => { const vis = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const st = getComputedStyle(x); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.top < innerHeight; }; const c = [...document.querySelectorAll('[aria-label=\"좋아요 누른 사람 보기\"]')].find(vis); return c ? Number(c.innerText.trim() || 0) : -1; })()";
const MONS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const daysAhead = (n) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
};
// 다른 사람이 연 다가오는 번개 (가짜 서버 예시 번개는 다 지난 날짜라 기기 번개로 하나 넣어요)
const QA_MEET_DAY = daysAhead(6);
const QA_MEET = { id: 'qa-m1', br: '잠실점', reg: '서울', day: String(QA_MEET_DAY.getDate()).padStart(2, '0'), mon: MONS[QA_MEET_DAY.getMonth()], year: QA_MEET_DAY.getFullYear(), wd: `${'일월화수목금토'[QA_MEET_DAY.getDay()]} 19:30`, title: 'QA 신청 번개', place: '잠실 카페', addr: '서울 송파구 올림픽로 300', host: '태오', cur: 2, max: 6 };
// 이벤트 제안 희망 날짜: 1주 뒤부터 — 9일 뒤 (달이 바뀌면 '다음 달'을 먼저 눌러요)
const PROPOSE_DAY = daysAhead(9);
const PROPOSE_NEXT_MONTH = PROPOSE_DAY.getMonth() !== new Date().getMonth();

SCENARIOS.push(
  {
    id: 'write-post-compose',
    title: "커뮤니티 글쓰기: 사진 2장 → 글 없이 올리면 '내용을 적어 주세요' → 올리면 토스트 · 추천 맨 위 · 내 글엔 ⋯(신고 · 차단) 없음 · 내가 쓴 글에 보여요",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ['tap', '만들기'],
      ['tapId', 'create-tile-photo', { wait: 1500 }],
      ['pickFile', '앨범에서 고르기', 'assets/images/icon.png'],
      ['pickFile', '사진 더 넣기', 'assets/images/splash-icon.png'],
      ['untilText', '2/10', 4000],
      ['tap', '다음', { wait: 1200 }],
      ['tap', '올리기', { wait: 400 }],
      ['untilText', '내용을 적어 주세요', 3000],
      ['ime', '글 내용', '카페에서 영어로 주문했어요'],
      ['tap', '올리기', { wait: 300 }],
      ['untilText', '커뮤니티에 올렸어요', 6000],
      ['untilText', '카페에서 영어로 주문했어요', 6000],
      ['wait', 600],
      ['shot', 'posted'],
      ['js', "(() => { if (document.querySelector('[aria-label=\"Tammy 글 더보기\"]')) throw new Error('내 글에 ⋯(신고 · 차단) 메뉴가 보여요'); return true; })()"],
      // go 단계는 주소 뒤 ?box= 를 떼서 직접 옮겨요
      ['js', "location.assign('/me/saved?box=mine&who=linked')"],
      ['wait', 4000],
      ['untilText', '내가 쓴 글 1개', 6000],
    ],
    expect: [['text', '카페에서 영어로 주문했어요'], ...BASIC],
  },
  {
    id: 'write-post-leave',
    title: "커뮤니티 글쓰기: 빈 채로 닫으면 바로 닫히고, 사진을 넣고 닫으면 '작성을 그만할까요?' → [계속 쓰기] 그대로 · [나가기] 닫힘",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ['tap', '만들기'],
      ['tapId', 'create-tile-photo', { wait: 1500 }],
      TAP_BACKDROP,
      ['wait', 1500],
      ['assertUrl', '^/lounge$'],
      ['tap', '만들기'],
      ['tapId', 'create-tile-photo', { wait: 1500 }],
      ['pickFile', '앨범에서 고르기', 'assets/images/icon.png'],
      TAP_BACKDROP,
      ['untilText', '작성을 그만할까요?', 3000],
      ['tap', '계속 쓰기', { wait: 900 }],
      ['untilText', '사진 빼기', 3000],
      TAP_BACKDROP,
      ['untilText', '작성을 그만할까요?', 3000],
      ['tap', '나가기', { wait: 1800 }],
    ],
    expect: [['url', '^/lounge$'], ['noText', '사진 빼기'], ...BASIC],
  },
  {
    id: 'write-post-comments',
    title: '커뮤니티 댓글: 달기(내 닉네임으로) · 수정 · 삭제 — 토스트 · 목록이 맞아요',
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ['tap', '커뮤니티', { wait: 1500 }],
      ['tap', '댓글', { wait: 1500 }],
      ['ime', '댓글 쓰기', '저도 써 볼게요'],
      ['tap', '올리기', { wait: 1500 }],
      ['untilText', '저도 써 볼게요', 3000],
      ['js', "(() => { if (!/Tammy\\s*방금/.test(document.body.innerText)) throw new Error('단 댓글이 내 닉네임(Tammy)으로 안 보여요'); return true; })()"],
      ['tap', '수정', { wait: 800 }],
      ['untilText', '댓글 수정 중', 3000],
      ['ime', '댓글 쓰기', ' 꼭'],
      ['tap', '올리기', { wait: 600 }],
      ['untilText', '댓글을 수정했어요', 3000],
      ['untilText', '저도 써 볼게요 꼭', 3000],
      ['tap', '삭제', { wait: 800 }],
      ['untilText', '댓글을 지웠어요', 3000],
      ['wait', 1200],
    ],
    expect: [['noText', '저도 써 볼게요 꼭'], ...BASIC],
  },
  {
    id: 'write-post-like-save',
    title: "커뮤니티 좋아요 · 저장: 하트가 켜지고, 저장하면 '라운지 저장함에 담았어요' [보러가기] → 저장함에 그 글",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ['js', `sessionStorage.setItem('qaLikes', String(${LIKE_COUNT}))`],
      ['tap', '좋아요', { wait: 900 }],
      ['js', `(() => { const was = Number(sessionStorage.getItem('qaLikes')); const now = ${LIKE_COUNT}; if (now !== was + 1) throw new Error('좋아요 수가 ' + was + ' → ' + now + ' 예요 (+1 이어야 해요)'); return true; })()`],
      ['tap', '저장', { wait: 300 }],
      ['untilText', '라운지 저장함에 담았어요', 3000],
      ['tap', '보러가기', { wait: 1800 }],
      ['untilText', '라운지 저장함 1개', 5000],
    ],
    expect: [['url', '^/me/saved$'], ...BASIC],
  },
  {
    id: 'write-challenge-open-verify',
    title: "챌린지 열기(카드 문구 포함) → 상세 → 오늘 인증: 빈 칸 경고 · 쓰다 닫으면 '작성을 그만할까요?' · 인증하면 인증 탭 맨 위에",
    who: 'linked',
    path: '/challenge/new',
    widths: [390],
    steps: [
      ['wait', 1500],
      ['ime', '챌린지 이름', '매일 영어 일기'],
      ['tap', '챌린지 열기', { wait: 600 }],
      ['untilText', '운영 규칙을 확인해 주세요', 3000],
      ['ime', '챌린지 소개', '하루 세 줄 써요'],
      ['ime', '카드 문구 첫 줄', 'DIARY'],
      ['tap', '운영 규칙을 확인했어요', { wait: 400 }],
      ['tap', '챌린지 열기', { wait: 300 }],
      ['untilText', '챌린지 열기를 신청했어요', 6000],
      ['untilText', '오늘 인증하기', 6000],
      ['tap', '오늘 인증하기', { wait: 1500 }],
      ['tap', '인증하기', { wait: 600 }],
      ['untilText', '댓글 한 줄을 남겨 주세요', 3000],
      ['ime', '인증 댓글', '세 줄 썼어요'],
      TAP_BACKDROP,
      ['untilText', '작성을 그만할까요?', 3000],
      ['tap', '계속 쓰기', { wait: 900 }],
      ['tap', '인증하기', { wait: 300 }],
      ['untilText', '오늘 체크했어요', 5000],
      ['wait', 800],
    ],
    expect: [['url', '^/challenge/'], ['text', '세 줄 썼어요'], ['text', '오늘 인증 완료'], ...BASIC],
  },
  {
    id: 'write-challenge-photo-verify',
    title: '사진 + 댓글 챌린지 → 오늘 인증: 사진 고르기 → 다음 → 소감 → 인증하면 인증 탭에 사진 글',
    who: 'linked',
    path: '/challenge/new',
    widths: [390],
    steps: [
      ['wait', 1500],
      ['ime', '챌린지 이름', '사진 인증 챌린지'],
      ['tap', '사진 + 댓글', { wait: 400 }],
      ['ime', '챌린지 소개', '매일 사진 한 장'],
      ['tap', '운영 규칙을 확인했어요', { wait: 400 }],
      ['tap', '챌린지 열기', { wait: 300 }],
      ['untilText', '오늘 인증하기', 6000],
      ['tap', '오늘 인증하기', { wait: 1500 }],
      ['pickFile', '앨범에서 고르기', 'assets/images/icon.png'],
      ['tap', '다음', { wait: 1000 }],
      ['ime', '한 줄 소감', '오늘도 했어요'],
      ['tap', '인증하기', { wait: 300 }],
      ['untilText', '오늘 체크했어요', 5000],
      ['wait', 800],
    ],
    expect: [['text', '오늘도 했어요'], ['text', '오늘 인증 완료'], ...BASIC],
  },
  {
    id: 'write-meet-open-host',
    title: '번개 열기(제목 · 장소 검색 · 포스터) → 지도 · 목록 → 상세(호스트): 참여 신청 줄에 버튼 안 버튼 없음 · 수락 · 거절(사유) · 인사',
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['tap', '만들기'],
      ['tapId', 'create-tile-bolt', { wait: 1800 }],
      ['tap', '번개 열기 · 지도에 표시', { wait: 600 }],
      ['untilText', '제목을 적어 주세요', 3000],
      ['ime', '제목 *', '카페 영어 수다'],
      ['tap', '번개 열기 · 지도에 표시', { wait: 600 }],
      ['untilText', '장소를 검색해서 골라 주세요', 3000],
      ['tap', '장소 검색해서 고르기', { wait: 800 }],
      ['ime', '장소 검색어', '카페'],
      ['tap', '장소 찾기', { wait: 1500 }],
      ['tap', '미사 리버뷰 카페', { wait: 900 }],
      // 보이는 글자 · 읽어 주는 이름 모두 '사진 넣기' (전에는 화면은 '사진 넣기'인데 읽어 줄 때 '포스터 넣기'였어요)
      ['js', "(() => { if (!document.querySelector('[aria-label=\"사진 넣기\"]')) throw new Error('사진 넣기 버튼의 읽어 주는 이름이 달라요'); return true; })()"],
      ['pickFile', '사진 넣기', 'assets/images/icon.png'],
      // 넣은 사진 칸도 '1번째 사진' 으로 읽어요 (전에는 '1번째 포스터')
      ['js', "(() => { if (!document.querySelector('[aria-label^=\"1번째 사진\"]')) throw new Error('넣은 사진 칸 읽는 이름이 달라요'); return true; })()"],
      ['tap', '번개 열기 · 지도에 표시', { wait: 300 }],
      ['untilText', '번개를 열었어요', 6000],
      ['wait', 4000],
      // 번개 · 동아리 탭 번개 카드 줄에 보여요 → 카드를 눌러 상세로
      ['tap', '번개 · 동아리', { wait: 1500 }],
      ['tap', '카페 영어 수다 자세히 보기', { wait: 2500 }],
      ['assertUrl', '^/meet/'],
      ['untilText', '참여 신청 2명', 5000],
      NO_NESTED_NOW,
      ['tap', '민준님 수락', { wait: 1000 }],
      ['untilText', '민준님 참여를 수락했어요', 3000],
      ['tap', '소라님 거절', { wait: 1200 }],
      ['tap', '모임 조건과 안 맞음', { wait: 600 }],
      ['ime', '이유 · 꼭 적어요 · 운영진만 봐요', '레벨이 달라요'],
      ['tap', '거절하기', { wait: 1500 }],
      ['untilText', '거절했어요', 3000],
      ['ime', '함께할 멤버들에게 인사 남기기', '잘 부탁해요'],
      ['tap', '남기기', { wait: 1000 }],
      ['untilText', '인사를 남겼어요', 3000],
      NO_NESTED_NOW,
    ],
    expect: [['noText', '참여 신청 1명'], ['text', '잘 부탁해요'], ...BASIC],
  },
  {
    id: 'write-meet-apply',
    title: '다른 사람이 연 번개: 참여 신청하기 → 안내 확인 → 신청 → ‘신청되었어요!’ · 수락 기다리는 중',
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ['js', `localStorage.setItem('pallo@linked-meets', JSON.stringify({ v: 2, d: { myMeets: [${JSON.stringify(QA_MEET)}] } }))`],
      ['go', '/meet/qa-m1'],
      ['untilText', '참여 신청하기', 6000],
      ['tap', '참여 신청하기', { wait: 1500 }],
      ['tap', '모임 내용과 안내를 확인했어요', { wait: 500 }],
      ['tap', '참여 신청하기', { wait: 1800 }],
      ['untilText', '신청되었어요', 4000],
      ['tap', '확인', { wait: 1000 }],
      ['js', "localStorage.removeItem('pallo@linked-meets')"],
    ],
    expect: [['text', '수락 기다리는 중'], ...BASIC],
  },
  {
    id: 'write-meet-past-reviews',
    title: "지난 번개 '후기 보기' → 창 제목이 '후기' (전엔 '댓글') · 후기를 남기면 맨 아래에",
    who: 'linked',
    path: '/meet/m17',
    widths: [390],
    steps: [
      ['tap', '후기 보기', { wait: 1500 }],
      ['js', "(() => { if (![...document.querySelectorAll('[role=heading]')].some((e) => e.textContent === '후기')) throw new Error('후기 창 제목이 후기가 아니에요'); return true; })()"],
      ['ime', '댓글 쓰기', '즐거웠어요'],
      ['tap', '올리기', { wait: 1200 }],
    ],
    expect: [['text', '즐거웠어요'], ...BASIC],
  },
  {
    id: 'write-club-create-apply',
    title: "동아리 만들기: 빈 칸 경고 → 승인 요청 → 토스트 · 번개 · 동아리 탭 '내가 신청한 동아리' → 수정 → '신청 내용을 수정했어요'",
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['tap', '만들기'],
      ['tapId', 'create-tile-club', { wait: 1800 }],
      ['tap', '승인 요청하기', { wait: 600 }],
      ['untilText', '동아리 이름을 적어 주세요', 3000],
      ['js', "(() => { const m = document.querySelector('[aria-label=\"동아리 이름 *\"]').maxLength; if (m !== 30) throw new Error('동아리 이름 한도가 ' + m + ' 예요 (30)'); return true; })()"],
      ['ime', '동아리 이름 *', 'QA 영어 북클럽'],
      ['ime', '한 줄 소개 * · 라운지 목록에 보여요', '같이 원서 읽어요'],
      ['ime', '동아리 소개 *', '한 주에 한 챕터씩 읽어요'],
      ['tap', '운영 규칙을 확인했어요', { wait: 400 }],
      ['tap', '승인 요청하기', { wait: 300 }],
      ['untilText', '승인을 요청했어요', 6000],
      ['tap', '번개 · 동아리', { wait: 1500 }],
      ['untilText', 'QA 영어 북클럽', 6000],
      ['tap', '수정', { wait: 2000 }],
      ['assertUrl', '^/club/new$'],
      ['ime', '한 줄 소개 * · 라운지 목록에 보여요', ' 매주'],
      ['tap', '수정 내용 보내기', { wait: 300 }],
      ['untilText', '신청 내용을 수정했어요', 6000],
      ['js', "localStorage.removeItem('pallo@linked-meets')"],
    ],
    expect: [['text', '내가 신청한 동아리'], ...BASIC],
  },
  {
    id: 'write-club-member-greet-attend',
    title: "가입한 동아리: 가입 인사 남기기 → 토스트 · 일정 참석 → '참석 완료!' → 인사말 남기기 → '인사말을 남겼어요'",
    who: 'linked',
    path: '/club/cl1',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['ime', '동아리 멤버들에게 인사 남기기', '잘 부탁드려요'],
      ['tap', '남기기', { wait: 1000 }],
      ['untilText', '인사를 남겼어요', 3000],
      ['tap', '모집 중', { wait: 1500 }],
      ['tap', '참석하기', { wait: 2000 }],
      ['untilText', '참석 완료!', 4000],
      ['tap', '인사말 남기기', { wait: 2000 }],
      ['ime', '예) 퇴근하고 바로 갈게요!', '책 가져갈게요'],
      ['tap', '남기기', { wait: 1000 }],
      ['untilText', '인사말을 남겼어요', 3000],
      ['js', "localStorage.removeItem('pallo@linked-meets')"],
    ],
    expect: [['text', '책 가져갈게요'], ...BASIC],
  },
  {
    id: 'write-club-board',
    title: "동아리 게시판 글쓰기: 빈 제목 경고 · 제목 50 · 본문 2000 한도 · 쓰다 닫으면 '작성을 그만할까요?' · 올리면 맨 위 → 삭제 [되돌리기]",
    who: 'linked',
    path: '/club/cl1',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['tap', '게시판', { wait: 1200 }],
      ['tap', '게시판 글쓰기', { wait: 1200 }],
      ['tap', '올리기', { wait: 600 }],
      ['untilText', '제목을 적어 주세요', 3000],
      ['js', "(() => { const t = document.querySelector('[aria-label=\"제목\"]').maxLength; const b = document.querySelector('[aria-label=\"글 내용\"]').maxLength; if (t !== 50 || b !== 2000) throw new Error('게시판 글 한도 ' + t + ' · ' + b + ' (50 · 2000)'); return true; })()"],
      ['ime', '제목', '이번 주 후기'],
      TAP_BACKDROP,
      ['untilText', '작성을 그만할까요?', 3000],
      ['tap', '계속 쓰기', { wait: 900 }],
      ['ime', '글 내용', '좋은 문장을 많이 나눴어요'],
      ['tap', '올리기', { wait: 1200 }],
      ['untilText', '게시판에 올렸어요', 3000],
      ['untilText', '좋은 문장을 많이 나눴어요', 3000],
      ['tap', '삭제', { wait: 900 }],
      ['untilText', '글을 지웠어요', 3000],
      ['js', "localStorage.removeItem('pallo@linked-meets')"],
    ],
    expect: [['noText', '좋은 문장을 많이 나눴어요'], ...BASIC],
  },
  {
    id: 'write-club-chat',
    title: '동아리 채팅 보내기: 메시지가 맨 아래에 · 입력 한도 1000자',
    who: 'linked',
    path: '/club/cl1',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['tap', '채팅', { wait: 1500 }],
      ['ime', '채팅 메시지', '저도 갈게요'],
      ['tap', '보내기', { wait: 1200 }],
      ['js', "localStorage.removeItem('pallo@linked-meets')"],
    ],
    expect: [['text', '저도 갈게요'], ['js', "document.querySelector('[aria-label=\"채팅 메시지\"]').maxLength === 1000 || '채팅 칸 한도가 1000 이 아니에요'"], ...BASIC],
  },
  {
    id: 'write-club-join-apply',
    title: "가입 안 한 동아리: 가입 신청하기 → 안내 확인 → 신청 → '가입 신청을 보냈어요' → 가입 인사 남기기 → 토스트",
    who: 'linked',
    path: '/club/cl5',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['tap', '가입 신청하기', { wait: 1500 }],
      ['tap', '동아리 안내를 확인했어요', { wait: 500 }],
      ['tap', '가입 신청하기', { wait: 2000 }],
      ['untilText', '가입 신청을 보냈어요', 4000],
      ['type', '영화 좋아해요'],
      ['tap', '인사 남기기', { wait: 1500 }],
      ['untilText', '가입 인사를 남겼어요', 3000],
      ['js', "localStorage.removeItem('pallo@linked-meets')"],
    ],
    expect: [['text', '가입 신청 중'], ...BASIC],
  },
  {
    id: 'write-club-host',
    title: "동아리 호스트(개발용 역할): 관리 › 가입 신청 승인 → 토스트 · + 일정 만들기(빈 주제 경고) → '일정을 올렸어요'",
    who: 'linked',
    path: '/club/cl1',
    widths: [390],
    steps: [
      ['js', "localStorage.removeItem('pallo@linked-meets'); localStorage.setItem('pallo-dev-profile', JSON.stringify({ who: 'linked', club: 'host' }))"],
      ['reload'],
      ['tap', '관리', { wait: 1500 }],
      ['tap', '가입 신청', { wait: 1200 }],
      ['tap', '지우', { wait: 1200 }],
      ['tap', '승인', { wait: 1500 }],
      ['untilText', '지우님이 원서 북클럽에 가입했어요', 3000],
      ['js', "localStorage.removeItem('pallo@linked-meets'); localStorage.setItem('pallo-dev-profile', JSON.stringify({ who: 'linked', club: 'host' }))"],
      ['reload'],
      ['tap', '+ 일정 만들기', { wait: 1500 }],
      ['tap', '일정 올리기', { wait: 600 }],
      ['untilText', '이번 모임 주제를 적어 주세요', 3000],
      ['ime', '이번 모임 주제 *', '어린 왕자 10장'],
      ['tap', '일정 올리기', { wait: 1200 }],
      ['untilText', '일정을 올렸어요', 3000],
      ['js', "localStorage.removeItem('pallo@linked-meets'); localStorage.setItem('pallo-dev-profile', JSON.stringify({ who: 'linked', club: 'auto' }))"],
    ],
    expect: [['text', '어린 왕자 10장'], ...BASIC],
  },
  {
    id: 'write-event-propose',
    title: "이벤트 제안: 빈 칸은 위에서부터 경고 · 제목 100 한도 → 보내기 → '제안을 보냈어요' · '내가 제안한 이벤트'에",
    who: 'linked',
    path: '/event',
    widths: [390],
    steps: [
      ['tap', '이벤트 제안하기', { wait: 1800 }],
      ['tap', '제안 보내기', { wait: 600 }],
      ['untilText', '희망 날짜를 골라 주세요', 3000],
      ...(PROPOSE_NEXT_MONTH ? [['tap', '다음 달', { wait: 500 }]] : []),
      ['tap', `${PROPOSE_DAY.getMonth() + 1}월 ${PROPOSE_DAY.getDate()}일`, { wait: 500 }],
      ['tap', '액티비티', { wait: 400 }],
      ['js', "(() => { const m = document.querySelector('[aria-label=\"이벤트 제목 *\"]').maxLength; if (m !== 100) throw new Error('이벤트 제목 한도가 ' + m + ' 예요 (100)'); return true; })()"],
      ['ime', '이벤트 제목 *', '한강 영어 피크닉'],
      ['ime', '어떤 이벤트인가요?', '돗자리 펴고 영어로 수다 떨어요'],
      ['tap', '무료', { wait: 400 }],
      ['tap', '제안 보내기', { wait: 300 }],
      ['untilText', '제안을 보냈어요', 6000],
    ],
    expect: [['url', '^/event$'], ['text', '한강 영어 피크닉'], ['text', '내가 제안한 이벤트'], ...BASIC],
  },
  {
    id: 'write-event-apply-cancel',
    title: "이벤트 참여 신청(입금 안내 확인) → '참여했어요' · 내 신청 → 참여 취소 → '참여를 취소했어요' (예시 이벤트 e2 · 12.20)",
    who: 'linked',
    path: '/events/e2',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['tap', '참여하기', { wait: 1500 }],
      ['tap', '모임 내용 · 안내 · 입금 계좌를 확인했어요', { wait: 500 }],
      ['tap', '12,000원 입금하고 참여하기', { wait: 1800 }],
      ['untilText', '참여했어요', 4000],
      ['untilText', '신청했어요!', 3000],
      ['wait', 3000],
      ['tap', '참여 완료', { wait: 1500 }],
      ['tap', '참여 취소', { wait: 1800 }],
      ['untilText', '참여를 취소했어요', 4000],
      ['js', "localStorage.removeItem('pallo@linked-meets')"],
    ],
    expect: [['text', '참여하기'], ...BASIC],
  },
  {
    id: 'write-profile-nick-bio',
    title: '닉네임 · 한 줄 소개: 적다 닫고 다시 열면 저장한 값부터 (적던 글이 남지 않아요) → 1자 닉네임 경고 → 저장 → 마이에 소개',
    who: 'linked',
    path: '/me/settings',
    widths: [390],
    steps: [
      ['tap', '닉네임 · 한 줄 소개', { wait: 1200 }],
      ['ime', '한 줄 소개 (프로필에 보여요)', '주말마다 영어해요'],
      TAP_BACKDROP,
      ['wait', 1400],
      ['tap', '닉네임 · 한 줄 소개', { wait: 1200 }],
      ['js', "(() => { const v = document.querySelector('[aria-label=\"한 줄 소개 (프로필에 보여요)\"]').value; if (v.includes('주말마다 영어해요')) throw new Error('닫았다 다시 열었는데 저장 안 한 소개가 남아 있어요: ' + v); return true; })()"],
      ['ime', '한 줄 소개 (프로필에 보여요)', '주말마다 영어해요'],
      ['tap', '저장하기', { wait: 300 }],
      ['untilText', '저장했어요', 3000],
      ['go', '/my'],
      ['untilText', '주말마다 영어해요', 6000],
    ],
    expect: [...BASIC],
  },
  {
    id: 'write-customize-save',
    title: "팔로로 꾸미기: 색을 바꿔 저장하면 '저장했어요' (끝에 처음 색으로 되돌려요)",
    who: 'linked',
    path: '/me/customize',
    widths: [390],
    steps: [
      ['wait', 1500],
      ['tap', '팔로로', { wait: 900 }],
      ['tap', '보라', { wait: 700 }],
      ['tap', '저장하기', { wait: 300 }],
      ['untilText', '저장했어요', 4000],
      ['wait', 3000],
      ['tap', '노랑', { wait: 700 }],
      ['tap', '저장하기', { wait: 300 }],
      ['untilText', '저장했어요', 4000],
    ],
    expect: [...BASIC],
  },
  {
    id: 'write-expressions-remove-undo',
    title: "내 표현함: 저장 취소 → '표현함에서 뺐어요' [되돌리기] → 개수 · 줄이 돌아와요",
    who: 'linked',
    path: '/me/expressions',
    widths: [390],
    steps: [
      ['wait', 1500],
      ['js', "sessionStorage.setItem('qaExprCount', String(document.querySelectorAll('[aria-label=\"저장 취소\"]').length))"],
      ['tap', '저장 취소', { wait: 300 }],
      ['untilText', '표현함에서 뺐어요', 3000],
      ['tap', '되돌리기', { wait: 1200 }],
    ],
    expect: [['js', "String(document.querySelectorAll('[aria-label=\"저장 취소\"]').length) === sessionStorage.getItem('qaExprCount') || '되돌렸는데 표현 수가 달라요'"], ...BASIC],
  },
  {
    id: 'write-pro-note-thanks',
    title: "PRO'S NOTE 고마워요 → '보냈어요' · 감사 인사 보내기 시트 열림",
    who: 'linked',
    path: '/me/notes/pn4',
    widths: [390],
    steps: [['wait', 1500], ['tap', '고마워요', { optional: true, wait: 600 }], ['untilText', '보냈어요', 4000], ['tap', '감사 인사 보내기', { wait: 1500 }], ['untilText', '누가 볼까요?', 3000]],
    expect: [...BASIC],
  },
  {
    id: 'write-pro-note-send',
    title: "프로 노트 쓰기(프로): 질문 한도 300 · 등록 확인 → AI 답 → 노트 보내기 → 'N명에게 노트를 보냈어요'",
    who: 'pro',
    path: '/me/notes/write',
    widths: [390],
    steps: [
      ['wait', 2500],
      ['js', "(() => { const m = document.querySelector('[aria-label=\"질문\"]').maxLength; if (m !== 300) throw new Error('질문 한도가 ' + m + ' 예요 (300)'); return true; })()"],
      ['ime', '질문', '지각했을 때 뭐라고 해요?'],
      ['tap', '등록', { wait: 1200 }],
      ['untilText', '이 질문을 등록할까요?', 3000],
      CLICK_BIGGEST('등록'),
      ['wait', 3000],
      ['untilText', '지각했을 때 뭐라고 해요?', 4000],
      ['tap', '노트 보내기', { wait: 1500 }],
      ['untilText', '노트를 보낼까요?', 3000],
      CLICK_BIGGEST('보내기'),
      ['untilText', '노트를 보냈어요', 5000],
    ],
    expect: [['text', '지각했을 때 뭐라고 해요?'], ['text', '재전송하기'], ...BASIC],
  },
  {
    id: 'write-trial-book',
    title: "비회원 체험 상담 신청: 빈 칸 경고 → 지점 · 이름 · 번호 · 시간 → 예약 → 입장권 화면(웹 콘솔 오류 없음) → [확인] 홈에 체험 카드",
    who: 'guest',
    path: '/home',
    widths: [390],
    steps: [
      ['tap', '체험 상담 신청', { wait: 2000 }],
      ['assertUrl', '^/trial$'],
      ['tap', '체험 예약하기', { wait: 800 }],
      ['untilText', '지점을 골라 주세요', 3000],
      ['tap', '지점 선택하기', { wait: 1200 }],
      ['tap', '분당점', { wait: 1500 }],
      ['ime', '이름', '김테스트'],
      ['ime', '휴대폰 번호', '01000000000'],
      ['tap', '20:00', { wait: 500 }],
      ['tap', '체험 예약하기', { wait: 2500 }],
      ['assertUrl', '^/trial/done$'],
      ['untilText', '확정 연락이 곧 갈 거예요!', 4000],
      ['tap', '확인', { wait: 2000 }],
      ['assertUrl', '^/home$'],
    ],
    expect: [['text', '체험'], ...BASIC],
  },
  {
    id: 'write-change-holding',
    title: "연기 신청(회원): 잠깐 쉬어가기 → 사유 · 자세한 사유 → 다음 → 신청 확인 → 연기 신청하기 → '연기 신청했어요'",
    who: 'linked',
    path: '/me/change',
    widths: [390],
    steps: [
      ['tap', '잠깐 쉬어가기', { wait: 1500 }],
      ['tap', '여행', { wait: 500 }],
      ['ime', '자세한 연기 사유 (필수)', '가족 여행이 있어요'],
      ['tap', '다음', { wait: 1500 }],
      ['untilText', '신청 확인', 3000],
      ['tap', '연기 신청하기', { wait: 2000 }],
      ['untilText', '신청했어요', 4000],
    ],
    expect: [...BASIC],
  },
  {
    id: 'write-report-block',
    title: '글 ⋯ 신고(사유) → 토스트 · 차단(사유) → 그 사람 글이 피드에서 빠져요 → 설정 › 차단한 멤버에서 차단 해제 → 글이 돌아와요',
    who: 'linked',
    path: '/lounge',
    widths: [390],
    steps: [
      ...WRITE_RESET(),
      ['tap', '하나 글 더보기', { wait: 1000 }],
      ['tap', '신고하기', { wait: 1500 }],
      ['tap', '스팸 · 광고', { wait: 500 }],
      ['tap', '신고하기', { wait: 1500 }],
      ['untilText', '신고했어요', 3000],
      ['wait', 2800],
      ['tap', '하나 글 더보기', { wait: 1000 }],
      ['tap', '하나 차단하기', { wait: 1200 }],
      ['tap', '그냥 보고 싶지 않아요', { wait: 500 }],
      ['tap', '차단하기', { wait: 1500 }],
      ['untilText', '차단했어요', 3000],
      ['wait', 1200],
      ['js', "(() => { if (document.querySelector('[aria-label=\"하나 글 더보기\"]')) throw new Error('차단했는데 하나의 글이 피드에 남아 있어요'); return true; })()"],
      ['go', '/me/settings'],
      ['tap', '차단한 멤버', { exact: false, wait: 1500 }],
      ['tap', '하나 차단 해제', { wait: 1200 }],
      ['untilText', '차단을 풀었어요', 3000],
      ['go', '/lounge'],
      ['untilText', '하나 글 더보기', 6000],
    ],
    expect: [...BASIC],
  },
);

// 출석 · 사전 출석: 가짜 서버 오늘 수업은 요일마다 달라요 — 오늘 멤버로 듣는 수업이 있는 사람으로 (금 · 일은 수업이 없어서 빼요)
const ATTEND_TODAY = { 1: ['two-ms', 21], 2: ['linked', 19.5], 3: ['two-ms', 21], 4: ['linked', 19.5], 6: ['linked', 11] }[new Date().getDay()];
if (ATTEND_TODAY) {
  const [who, h] = ATTEND_TODAY;
  const hm = (x) => `${String(Math.floor(x)).padStart(2, '0')}:${String(Math.round((x % 1) * 60)).padStart(2, '0')}`;
  SCENARIOS.push(
    {
      id: 'write-attend-rsvp',
      title: `사전 출석(${who}): 수업 2시간 전 → 사전 출석체크 → 참석 알리기 → '참석을 알렸어요' · 카드 '사전 출석 완료'`,
      who,
      path: `/home?now=${hm(h - 2)}`,
      widths: [390],
      steps: [['tap', '사전 출석체크', { wait: 1500 }], ['tap', '참석 알리기', { exact: false, wait: 1500 }], ['untilText', '참석을 알렸어요', 3000]],
      expect: [['text', '사전 출석 완료'], ...BASIC],
    },
    {
      id: 'write-attend-checkin',
      title: `출석(${who}): 수업 시작 5분 뒤 → 출석체크 하기 → '출석 완료!'`,
      who,
      path: `/home?now=${hm(h + 5 / 60)}`,
      widths: [390],
      steps: [['tap', '출석체크 하기', { wait: 2000 }], ['untilText', '출석 완료!', 4000]],
      expect: [...BASIC],
    },
  );
}

// ---- 일본어 과 완료 축하 제목 (2026-12-09 전체 점검: 'Tammyさん、やったね！' 가 화면 오른쪽 끝을 넘었어요) ----
SCENARIOS.push({
  id: 'story-celebrate-ja-title',
  title: "(스토리) 일본어 과 완료 축하: 띄어쓰기 없는 긴 제목('Tammyさん、おつかれさま！')도 화면 밖으로 안 나가고 줄 안에서 두 줄로",
  story: 'lesson-celebrate--session-ja-title',
  widths: [360, 390, 430],
  steps: [['wait', 2500]],
  // 장면(구름 · 종이비행기)은 일부러 화면 밖까지 그려서 noOverflowX 대신 제목 글자만 재요: 오른쪽 끝이 화면 여백(16) 안
  expect: [
    ['text', 'AMAZING,'],
    [
      'js',
      `(() => { const c = document.querySelector('[data-testid="celebrate"]'); if (!c) return '축하 화면이 없어요'; const t = [...c.querySelectorAll('div,span')].filter((e) => e.childElementCount === 0 && /さん|かんぺき/.test(e.innerText || '')); if (!t.length) return '일본어 제목을 못 찾았어요'; const bad = t.map((e) => e.getBoundingClientRect()).filter((r) => r.right > innerWidth - 16 || r.left < 0); return bad.length ? '제목이 화면 끝을 넘어요: ' + bad.map((r) => Math.round(r.right)).join(',') + '/' + innerWidth : true; })()`,
    ],
    ['noClippedButtons'],
    ['noBrokenImages'],
    ['noErrors'],
  ],
});
// 리스닝 룸 '영어 가리기': 목록의 지금 문장(노란 줄)도 위 카드처럼 가려요 — 위 카드 '보기'를 누르면 둘 다 보여요
// (전엔 지금 줄에 답이 그대로 보였어요 · 테스트 앱 수정 캡처 2026-12-11)
{
  const SENT = 'Can I have a window seat?';
  const hiddenAll = (want) => [
    'js',
    `(() => { const els = [...document.querySelectorAll('div, span')].filter((e) => e.childElementCount === 0 && e.textContent === ${JSON.stringify(SENT)}); if (els.length < 2) throw new Error('문장 칸이 ' + els.length + '개예요'); const hid = els.map((e) => getComputedStyle(e).color === 'rgba(0, 0, 0, 0)'); if (!hid.every((h) => h === ${want})) throw new Error('가림이 다른 칸 (${want ? '가려야' : '보여야'} 해요): ' + JSON.stringify(hid)); return true; })()`,
  ];
  SCENARIOS.push({
    id: 'flow-listen-blind-now',
    title: "리스닝 룸 '영어 가리기': 지금 문장 줄도 가려지고, 위 카드 '영어 보기'를 누르면 함께 보여요",
    who: 'linked',
    path: '/listening?key=travel-1',
    widths: [390],
    steps: [['wait', 2500], ['tap', '영어 가리기', { exact: false, wait: 1200 }], ['shot', 'blind'], hiddenAll(true), ['tap', '영어 보기', { wait: 800 }], ['shot', 'reveal'], hiddenAll(false), ['tap', '영어 가리기', { exact: false, wait: 600 }]],
    expect: [...BASIC],
  });
}
