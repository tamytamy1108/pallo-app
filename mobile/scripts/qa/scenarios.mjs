/**
 * 화면 시나리오 (scripts/qa/run.mjs 가 돌려요). 한 시나리오 = 누가(who) · 어디서(path 또는 story) · 무엇을 누르고(steps) · 무엇을 봐야 하는지(expect).
 *
 * who: 개발용 사람 (lib/dev-profile) — guest 비회원 · trial 체험 예약 · pending 연동 확인 중 · rejected 연동 안 됨 ·
 *      linked 회원 · two-ms 멤버십 둘 · pro-member 프로+회원 · pro 프로 · supporter 서포터 스텝
 * story: Storybook 스토리 id (서버 응답을 그대로 채운 화면 — 실제 서버처럼 빠진 값이 있는 경우를 재현할 때)
 * steps: ['tap', 글자] · ['tapId', testID] · ['scroll', dy] · ['wait', ms] · ['untilText', 글자] · ['dismiss'] · ['shot', 이름]
 * expect: ['sameSize', testID 앞부분, { dim:'wh', tol }] · ['topAligned', idA, idB] · ['visibleId', id, 개수] · ['text', 글자] · ['noText', 글자]
 *         · ['noClipped', { allow: [정규식], within: testID 앞부분 }] · ['noClippedButtons'] · ['noOverflowX'] · ['noBrokenImages'] · ['noErrors'] · ['js', 식]
 * widths: 폰 폭 (360 작은 안드로이드 · 390 아이폰 기본 · 430 아이폰 Pro Max/Plus)
 */
const PHONES = [360, 390, 430];

/** 화면마다 늘 보는 것: 버튼 글자 안 잘림 · 화면 밖으로 안 삐짐 · 그림 다 뜸 · 빨간 에러 없음 */
const BASIC = [['noClippedButtons'], ['noOverflowX'], ['noBrokenImages'], ['noErrors']];

export const SCENARIOS = [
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
    title: '(스토리 · 서버 응답 그대로) 대표 카드 없는 챌린지 포스터 글자가 다 보임 (MY / CHAL / LENGE)',
    story: 'challenge-challengetab--default',
    widths: PHONES,
    expect: [['noClipped', { allow: ['^30일 영어 일기 3줄$'] }], ['text', 'MOVE'], ...BASIC],
  },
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
