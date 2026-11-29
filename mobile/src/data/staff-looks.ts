/**
 * 상황 맵 직원 팔로로 — 장면마다 직업에 맞춘 꾸밈 (장면 콘텐츠 id → 꾸민 모습).
 * 교재 인물 그림이 있는 사람(Logan · Aiden · Lily)은 그림을 쓰고, 여기 없는 장면은 이름으로 정해진 꾸밈(memberAvatar)이에요.
 * 같은 이름이라도 장면이 다르면 직업이 달라서 장면마다 따로 둬요 (예전엔 Emma 가 식당 직원 · 현지인 · 수업 친구였어요).
 * 아이템 id 는 data/av-items.ts 에 있는 것만.
 * 몸 색과 옷 색이 비슷하면 옷이 안 보여요 — 남색 옷(정장 · 줄무늬 티 · 대학 후드)엔 보라 · 하늘 몸 말고 밝은 몸, 보라 후드엔 보라 몸 말고.
 */
import type { Avatar } from './my';
import { SCENE_CONTENT } from './situation-content';

const look = (color: string, bg: string, hc: string, eq: Partial<Avatar['eq']>): Avatar => ({
  color,
  bg,
  hc,
  flip: false,
  say: '',
  eq: { hair: null, eye: null, mitt: null, shoe: null, hat: null, face: null, wear: null, hand: null, acc: null, fx: null, ...eq },
});

export const STAFF_LOOKS: Record<string, Avatar> = {
  // 여행
  'travel-4': look('coral', 'sky', '#3B2A20', { hat: 'h-cap', face: 'f-stache', wear: 'w-tee', acc: 'a-watch' }), // 택시 기사 Eric
  'travel-5': look('pink', 'cream', '#3B2A20', { hair: 'hr-bun', eye: 'e-lash', wear: 'w-suit', acc: 'a-bow' }), // 호텔 프런트 Jason
  'travel-6': look('coral', 'cafe', '#7A4A2A', { hair: 'hr-pony', wear: 'w-apron', acc: 'a-bow' }), // 식당 직원 Tammy
  'travel-7': look('purple', 'cherry', '#C68B4E', { hair: 'hr-bob', face: 'f-cheek', wear: 'w-sweater', acc: 'a-pearl' }), // 옷 가게 직원 Zio
  'travel-8': look('coral', 'sea', '#7A4A2A', { hat: 'h-straw', face: 'f-freck', wear: 'w-tee', acc: 'a-bag' }), // 지나가던 현지인 Jun
  // 비즈니스
  'biz-2': look('pink', 'class', '#1E1A2B', { hair: 'hr-long', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 협력사 팀장 Tiffany
  'biz-3': look('pink', 'class', '#1E1A2B', { hair: 'hr-long', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }),
  'biz-4': look('yellow', 'sky', '#1E1A2B', { hair: 'hr-quiff', wear: 'w-suit', acc: 'a-tie' }), // 영업 담당 David
  'biz-5': look('pink', 'class', '#1E1A2B', { hair: 'hr-long', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl', hand: 'd-mic' }),
  // 카페
  'cafe-2': look('green', 'cafe', '#3B2A20', { hat: 'h-phones', wear: 'w-hoodie', hand: 'd-coffee' }), // 옆자리 손님 Noah
  // 캠퍼스
  'campus-1': look('coral', 'class', '#7A4A2A', { hair: 'hr-pig', face: 'f-cheek', wear: 'w-college', hand: 'd-book' }), // 같은 수업 친구 Emma
  'campus-2': look('sky', 'class', '#1E1A2B', { hair: 'hr-spiky', face: 'f-glasses', wear: 'w-sweater', hand: 'd-book' }), // 조교 Ryan
  'campus-3': look('green', 'class', '#C68B4E', { hat: 'h-beanie', wear: 'w-hoodie' }), // 같은 조 친구 Mia
  'campus-4': look('green', 'cream', '#A7ABB8', { hair: 'hr-bun', face: 'f-glasses', wear: 'w-sweater', acc: 'a-pearl', hand: 'd-book' }), // 도서관 사서 Martha
  'campus-5': look('green', 'sky', '#3B2A20', { hat: 'h-beanie', wear: 'w-overall', acc: 'a-scarf', shoe: 's-boot', hand: 'd-flag' }), // 하이킹 동아리 회장 Jordan
  'campus-6': look('yellow', 'cream', '#3B2A20', { hair: 'hr-curly', wear: 'w-hoodie', shoe: 's-slipper' }), // 룸메이트 Chris
  // ---- 일본어 상황 맵 (2026-11-30): 이름만으로 정한 꾸밈은 어색해서 직업에 맞춰요 ----
  // 여행
  'ja-travel-1': look('yellow', 'cream', '#2B2420', { hair: 'hr-quiff', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-tie' }), // 입국 심사관 Tanaka
  'ja-travel-2': look('coral', 'sky', '#2B2420', { hat: 'h-cap', eye: 'e-happy', wear: 'w-suit', acc: 'a-watch' }), // 역무원 Suzuki
  'ja-travel-3': look('yellow', 'sky', '#3B2A20', { hat: 'h-cap', face: 'f-stache', wear: 'w-suit', acc: 'a-tie', mitt: 'g-white' }), // 택시 기사 Yamada
  'ja-travel-4': look('pink', 'cream', '#2B2420', { hair: 'hr-bun', eye: 'e-lash', wear: 'w-suit', acc: 'a-bow' }), // 호텔 프런트 Nakamura
  'ja-travel-5': look('coral', 'cafe', '#2B2420', { hair: 'hr-spiky', eye: 'e-happy', face: 'f-cheek', wear: 'w-apron' }), // 라멘집 점원 Kenta
  'ja-travel-6': look('green', 'cream', '#3B2A20', { hair: 'hr-pony', eye: 'e-sparkle', wear: 'w-apron' }), // 편의점 점원 Yui
  'ja-travel-7': look('pink', 'cherry', '#7A4A2A', { hair: 'hr-bob', eye: 'e-lash', face: 'f-cheek', wear: 'w-sweater', acc: 'a-pearl' }), // 옷 가게 점원 Sato
  'ja-travel-8': look('coral', 'sea', '#3B2A20', { hat: 'h-straw', eye: 'e-happy', face: 'f-freck', wear: 'w-tee', acc: 'a-bag' }), // 길 가던 행인 Haruka
  // 비즈니스
  'ja-biz-1': look('yellow', 'class', '#2B2420', { hair: 'hr-quiff', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-tie' }), // 거래처 부장 Tanaka
  'ja-biz-2': look('coral', 'class', '#2B2420', { hair: 'hr-bob', eye: 'e-calm', wear: 'w-suit', acc: 'a-pearl' }), // 회의 진행 과장 Suzuki
  'ja-biz-3': look('pink', 'cream', '#3B2A20', { hair: 'hr-bun', eye: 'e-happy', wear: 'w-suit', acc: 'a-bow' }), // 거래처 안내 직원 Ito
  'ja-biz-4': look('yellow', 'sky', '#2B2420', { hair: 'hr-spiky', eye: 'e-happy', wear: 'w-suit', acc: 'a-tie' }), // 거래처 과장 Nakamura
  'ja-biz-5': look('green', 'class', '#A7ABB8', { hair: 'hr-bowl', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-tie' }), // 거래처 부장 Yamamoto
  // 카페
  'ja-cafe-1': look('green', 'cafe', '#3B2A20', { hair: 'hr-pony', eye: 'e-sparkle', wear: 'w-apron', hand: 'd-coffee' }), // 카페 점원 Yui
  'ja-cafe-2': look('coral', 'cafe', '#2B2420', { hair: 'hr-curly', eye: 'e-happy', wear: 'w-apron', acc: 'a-bow' }), // 카페 점원 Sato
  'ja-cafe-3': look('pink', 'cafe', '#7A4A2A', { hair: 'hr-bob', eye: 'e-lash', face: 'f-cheek', wear: 'w-apron', hand: 'd-coffee' }), // 카페 점원 Aoi
  // 캠퍼스
  'ja-campus-1': look('yellow', 'class', '#A7ABB8', { hair: 'hr-bowl', eye: 'e-calm', face: 'f-glasses', wear: 'w-sweater', hand: 'd-book' }), // 교수님 Tanaka
  'ja-campus-2': look('coral', 'class', '#3B2A20', { hair: 'hr-long', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 교수님 Yamamoto
  'ja-campus-3': look('yellow', 'class', '#2B2420', { hair: 'hr-spiky', eye: 'e-happy', wear: 'w-hoodie', hat: 'h-phones' }), // 같은 조 학생 Haruto
  'ja-campus-4': look('green', 'cream', '#3B2A20', { hair: 'hr-bun', eye: 'e-calm', face: 'f-glasses', wear: 'w-sweater', hand: 'd-book' }), // 도서관 직원 Suzuki
  'ja-campus-5': look('pink', 'sky', '#3B2A20', { hair: 'hr-pig', eye: 'e-sparkle', face: 'f-cheek', wear: 'w-jersey', shoe: 's-hightop' }), // 동아리 선배 Yui
  'ja-campus-6': look('coral', 'cream', '#A7ABB8', { hair: 'hr-bowl', eye: 'e-happy', wear: 'w-overall', acc: 'a-watch', shoe: 's-slipper' }), // 기숙사 관리인 Watanabe
};

/** 직원(이름 · 직업) → 꾸민 모습. 장면 화면들은 Flow(who · role)만 들고 있어서 이걸로 찾아요 */
const BY_STAFF: Record<string, Avatar> = Object.fromEntries(
  Object.entries(STAFF_LOOKS).flatMap(([id, av]) => {
    const f = SCENE_CONTENT[id]?.flow;
    return f ? [[`${f.who}|${f.role}`, av]] : [];
  }),
);
export const staffLookOf = (who: string, role: string): Avatar | undefined => BY_STAFF[`${who}|${role}`];
