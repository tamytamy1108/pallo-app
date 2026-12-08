/*
 * 멤버 가이드 예시 화면의 샘플 데이터 — 막 멤버가 된 사람은 팔로우 · 기록이 비어 있어서, 예시 화면은 여기 값으로만 그려요 (화면마다 '예시' 표시).
 * 서버 값이 아니에요. 문구 · 숫자를 바꾸려면 여기만 고쳐요 (그리는 쪽: ./member-guide).
 */

/** 예시 화면의 내 닉네임 (멤버 가이드 안에서만) */
export const SAMPLE_NAME = 'Tammy';

/*
 * 예시 화면의 팔로로는 앱에 들어 있는 그림으로 그려요 — 꾸미기 그림(서버 카탈로그)은 아직 못 받았을 수 있어서
 * (막 멤버가 된 사람 · 가짜 서버) 비어 보이지 않게. 사람마다 색이 달라요.
 */
export const BODY = {
  Tammy: require('@/assets/characters/av/body-yellow.png'),
  민준: require('@/assets/characters/av/body-purple.png'),
  서현: require('@/assets/characters/av/body-pink.png'),
  하나: require('@/assets/characters/av/body-sky.png'),
} as const;
export type Who = keyof typeof BODY;
export const ITEM = {
  bunny: require('@/assets/characters/av/h-bunny.png'),
  balloon: require('@/assets/characters/av/d-balloon.png'),
} as const;

/*
 * 예시 화면 팔로로 옷 — 앱에 든 아이템 그림을 몸 그림(520×332) 위 자리에 얹어요.
 * r = [왼쪽, 위, 너비, 높이] (몸 그림 크기에 대한 비율 · scripts/av-art/geo.json 그대로 · 모자는 위로 나가요)
 * 순서대로 그려요: 신발 → 옷 → 얼굴 → 액세서리 → 모자 → 손
 */
export type Wear = { src: number; r: readonly [number, number, number, number] };
const W = (src: number, r: readonly [number, number, number, number]): Wear => ({ src, r });
export const OUTFIT: Record<Who, readonly Wear[]> = {
  Tammy: [
    W(require('@/assets/characters/av/s-maryjane.png'), [0.1974, 0.7068, 0.5923, 0.2631]),
    W(require('@/assets/characters/av/w-overall.png'), [0.1974, 0.1506, 0.5923, 0.7912]),
    W(ITEM.bunny, [0.3949, -0.4739, 0.3641, 0.5843]),
  ],
  민준: [
    W(require('@/assets/characters/av/s-hightop.png'), [0.1974, 0.6988, 0.5923, 0.2711]),
    W(require('@/assets/characters/av/w-hoodie.png'), [0.0872, 0.0261, 0.791, 0.6867]),
    W(require('@/assets/characters/av/f-glasses.png'), [0.3474, -0.004, 0.4551, 0.4096]),
    W(require('@/assets/characters/av/h-cap.png'), [0.3526, -0.3333, 0.4487, 0.4618]),
  ],
  서현: [
    W(require('@/assets/characters/av/s-stripe.png'), [0.1974, 0.6566, 0.5923, 0.3133]),
    W(require('@/assets/characters/av/w-sweater.png'), [0.0923, 0.0261, 0.7808, 0.6747]),
    W(require('@/assets/characters/av/f-cheek.png'), [0.3821, 0.3614, 0.3936, 0.1145]),
    W(require('@/assets/characters/av/a-scarf.png'), [0.3433, 0.3396, 0.3872, 0.4639]),
    W(require('@/assets/characters/av/h-beret.png'), [0.3859, -0.2329, 0.4282, 0.3835]),
  ],
  하나: [
    W(require('@/assets/characters/av/w-college.png'), [0.0872, 0.0261, 0.791, 0.6928]),
    W(require('@/assets/characters/av/f-freck.png'), [0.4013, 0.3574, 0.3513, 0.0843]),
    W(require('@/assets/characters/av/a-lei.png'), [0.3731, 0.3273, 0.4154, 0.2972]),
    W(require('@/assets/characters/av/h-straw.png'), [0.2718, -0.2129, 0.6103, 0.3896]),
  ],
};
/** 꾸미기 무대에서 손에 드는 하트 풍선 */
export const HAND = W(ITEM.balloon, [0.8462, -0.5321, 0.2615, 0.8715]);
/** 꾸미기 무대 배경 (벚꽃) */
export const STAGE_BG = require('@/assets/characters/av/bg-cherry.png');
/** av/body-*.png 520×332 */
export const BODY_RATIO = 332 / 520;

/** 예시 화면에 들어가는 글 · 숫자 (장 순서대로) */
export const SAMPLE = {
  /** 1 · 홈 출석 카드 · 2 · 함께 가자 시트 · 6 · 내 스터디 시간표 */
  study: { name: '영어 월수 8시', left: '02:07', date: '12.08', time: '8:00', days: '월 · 수 저녁' },
  /** 예시 화면의 지점 */
  branch: '강남점',
  /** 2 · 함께 가자고 할 팔로우한 멤버 (on: 고름) */
  invitees: [
    { name: '민준', on: true },
    { name: '서현', on: true },
    { name: '하나', on: false },
  ] as const satisfies readonly { name: Who; on: boolean }[],
  /** 3 · 누적 포인트 달리기 — 상대(서현) · 나 */
  race: { rival: '서현' as Who, rivalMeta: '영어 · 강남점 · 2025년 가입', theirs: 2440, mine: 2970 },
  /** 4 · 꾸미기 — 내 스파크 · 아이템 [이름, 값, 등급, 그림] */
  sparks: '1,240',
  shop: [
    ['토끼 머리띠', 300, '레어', ITEM.bunny],
    ['하트 풍선', 180, '일반', ITEM.balloon],
  ] as const,
  /** 5 · 받은 PRO'S NOTE 한 장 (앱 예시 노트 data/account 와 같은 내용) */
  note: {
    title: "11/8(토) PRO'S NOTE",
    date: '11월 8일 토요일',
    meta: '강남점 · Karl 프로 · 정리 4개',
    items: [
      {
        tag: '표현' as const,
        title: "I'm running late",
        body: "약속에 늦을 것 같을 때 미리 알리는 말이에요. 이미 늦었으면 I'm late.",
        ex: ["Sorry, I'm running late. I'll be there in 10 minutes."],
        saved: true,
      },
    ],
  },
  /** 6 · 마이 › 내 스터디 카드 */
  team: { plan: 'PREMIUM', changes: '3회', team: '1팀 · 주 2회' },
};
