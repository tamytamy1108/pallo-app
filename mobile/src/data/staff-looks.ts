/**
 * 상황 맵 직원 팔로로 — 장면마다 직업에 맞춘 꾸밈 (장면 콘텐츠 id → 꾸민 모습).
 * 교재 인물 그림이 있는 사람(Logan · Aiden · Lily)은 그림을 쓰고, 여기 없는 장면은 이름으로 정해진 꾸밈(memberAvatar)이에요.
 * 같은 이름이라도 장면이 다르면 직업이 달라서 장면마다 따로 둬요 (예전엔 Emma 가 식당 직원 · 현지인 · 수업 친구였어요).
 * 아이템 · 배경 id 는 서버 에셋 카탈로그 코드예요(app-hub '에셋 관리'에 등록한 것) — 카탈로그에 없는 코드는 그리지 않아요.
 * 몸과 옷 빛깔이 비슷하면 옷이 안 보여요 — 남색 옷(정장 · 줄무늬 티 · 대학 후드)엔 보라 · 하늘 팔로로 말고 밝은 팔로로, 보라 후드엔 보라 팔로로 말고.
 */
import { DEFAULT_HAIR_COLOR, type Avatar } from './my';

const look = (body: string, bg: string, eq: Partial<Avatar['eq']>): Avatar => ({
  body,
  bg,
  hc: DEFAULT_HAIR_COLOR,
  flip: false,
  say: '',
  eq: { hair: null, eye: null, mitt: null, shoe: null, hat: null, face: null, wear: null, hand: null, acc: null, fx: null, ...eq },
});

export const STAFF_LOOKS: Record<string, Avatar> = {
  // 여행
  'travel-4': look('coral', 'sky', { hat: 'h-cap', face: 'f-stache', wear: 'w-tee', acc: 'a-watch' }), // 택시 기사 Eric
  'travel-5': look('pink', 'cream', { hair: 'hr-bun', eye: 'e-lash', wear: 'w-suit', acc: 'a-bow' }), // 호텔 프런트 Jason
  'travel-6': look('coral', 'cafe', { hair: 'hr-pony', wear: 'w-apron', acc: 'a-bow' }), // 식당 직원 Tammy
  'travel-7': look('purple', 'cherry', { hair: 'hr-bob', face: 'f-cheek', wear: 'w-sweater', acc: 'a-pearl' }), // 옷 가게 직원 Nora
  'travel-8': look('coral', 'sea', { hat: 'h-straw', face: 'f-freck', wear: 'w-tee', acc: 'a-bag' }), // 지나가던 현지인 Jun
  // 비즈니스
  'biz-2': look('pink', 'class', { hair: 'hr-long', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 협력사 팀장 Jenny
  'biz-3': look('pink', 'class', { hair: 'hr-long', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }),
  'biz-4': look('yellow', 'sky', { hair: 'hr-quiff', wear: 'w-suit', acc: 'a-tie' }), // 영업 담당 David
  'biz-5': look('pink', 'class', { hair: 'hr-long', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl', hand: 'd-mic' }),
  // 카페
  'cafe-2': look('green', 'cafe', { hat: 'h-phones', wear: 'w-hoodie', hand: 'd-coffee' }), // 옆자리 손님 Noah
  // 캠퍼스
  'campus-1': look('coral', 'class', { hair: 'hr-pig', face: 'f-cheek', wear: 'w-college', hand: 'd-book' }), // 같은 수업 친구 Emma
  'campus-2': look('sky', 'class', { hair: 'hr-spiky', face: 'f-glasses', wear: 'w-sweater', hand: 'd-book' }), // 조교 Ryan
  'campus-3': look('green', 'class', { hat: 'h-beanie', wear: 'w-hoodie' }), // 같은 조 친구 Mia
  'campus-4': look('green', 'cream', { hair: 'hr-bun', face: 'f-glasses', wear: 'w-sweater', acc: 'a-pearl', hand: 'd-book' }), // 도서관 사서 Martha
  'campus-5': look('green', 'sky', { hat: 'h-beanie', wear: 'w-overall', acc: 'a-scarf', shoe: 's-boot', hand: 'd-flag' }), // 하이킹 동아리 회장 Jordan
  'campus-6': look('yellow', 'cream', { hair: 'hr-curly', wear: 'w-hoodie', shoe: 's-slipper' }), // 룸메이트 Chris
  // ---- 일본어 상황 맵 (2026-11-30): 이름만으로 정한 꾸밈은 어색해서 직업에 맞춰요 ----
  // 여행
  // 일본어 인물은 모두 여자 · 이름도 여자 이름이에요 (사용자 결정 2026-12-03 · 성 Tanaka · Suzuki … → 이름 2026-12-04) — 넥타이 · 콧수염 · 짧은 머리 대신 진주 목걸이 · 단발 · 포니테일 · 곱슬머리
  'ja-travel-1': look('yellow', 'cream', { hair: 'hr-bob', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 입국 심사관 Emi
  'ja-travel-2': look('coral', 'sky', { hat: 'h-cap', eye: 'e-happy', wear: 'w-suit', acc: 'a-watch' }), // 역무원 Nana
  'ja-travel-3': look('yellow', 'sky', { hat: 'h-cap', wear: 'w-suit', acc: 'a-pearl', mitt: 'g-white' }), // 택시 기사 Miki
  'ja-travel-4': look('pink', 'cream', { hair: 'hr-bun', eye: 'e-lash', wear: 'w-suit', acc: 'a-bow' }), // 호텔 프런트 Ayaka
  'ja-travel-5': look('coral', 'cafe', { hair: 'hr-pony', eye: 'e-happy', face: 'f-cheek', wear: 'w-apron' }), // 라멘집 점원 Yuzu
  'ja-travel-6': look('green', 'cream', { hair: 'hr-pony', eye: 'e-sparkle', wear: 'w-apron' }), // 편의점 점원 Yui
  'ja-travel-7': look('pink', 'cherry', { hair: 'hr-bob', eye: 'e-lash', face: 'f-cheek', wear: 'w-sweater', acc: 'a-pearl' }), // 옷 가게 점원 Rin
  'ja-travel-8': look('coral', 'sea', { hat: 'h-straw', eye: 'e-happy', face: 'f-freck', wear: 'w-tee', acc: 'a-bag' }), // 길 가던 행인 Haruka
  // 비즈니스
  'ja-biz-1': look('yellow', 'class', { hair: 'hr-bob', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 거래처 부장 Keiko
  'ja-biz-2': look('coral', 'class', { hair: 'hr-bob', eye: 'e-calm', wear: 'w-suit', acc: 'a-pearl' }), // 회의 진행 과장 Naomi
  'ja-biz-3': look('pink', 'cream', { hair: 'hr-bun', eye: 'e-happy', wear: 'w-suit', acc: 'a-bow' }), // 거래처 안내 직원 Saki
  'ja-biz-4': look('yellow', 'sky', { hair: 'hr-pony', eye: 'e-happy', wear: 'w-suit', acc: 'a-pearl' }), // 거래처 과장 Mai
  'ja-biz-5': look('green', 'class', { hair: 'hr-curly', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 거래처 부장 Kana
  'ja-biz-6': look('yellow', 'class', { hair: 'hr-bob', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 거래처 부장 Reiko (이름 꾸밈에 콧수염이 나와서)
  'ja-biz-7': look('coral', 'cream', { hair: 'hr-bun', eye: 'e-happy', wear: 'w-suit', acc: 'a-bow' }), // 거래처 접수 직원 Chika
  'ja-biz-8': look('pink', 'class', { hair: 'hr-long', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 거래처 과장 Erika
  // 카페
  'ja-cafe-1': look('green', 'cafe', { hair: 'hr-pony', eye: 'e-sparkle', wear: 'w-apron', hand: 'd-coffee' }), // 카페 점원 Yui
  'ja-cafe-2': look('coral', 'cafe', { hair: 'hr-curly', eye: 'e-happy', wear: 'w-apron', acc: 'a-bow' }), // 카페 점원 Momo
  'ja-cafe-3': look('pink', 'cafe', { hair: 'hr-bob', eye: 'e-lash', face: 'f-cheek', wear: 'w-apron', hand: 'd-coffee' }), // 카페 점원 Aoi
  'ja-cafe-4': look('pink', 'cafe', { hair: 'hr-pony', eye: 'e-sparkle', face: 'f-cheek', wear: 'w-apron' }), // 카페 점원 Hana
  'ja-cafe-5': look('yellow', 'cafe', { hair: 'hr-bob', eye: 'e-happy', wear: 'w-apron', acc: 'a-bow' }), // 카페 점원 Rina
  'ja-cafe-6': look('green', 'cafe', { hair: 'hr-bun', eye: 'e-lash', wear: 'w-apron', hand: 'd-coffee' }), // 카페 점원 Mio
  'ja-cafe-7': look('coral', 'cafe', { hair: 'hr-long', eye: 'e-happy', wear: 'w-apron' }), // 카페 점원 Yuzu
  'ja-cafe-8': look('pink', 'cafe', { hair: 'hr-curly', eye: 'e-sparkle', face: 'f-cheek', wear: 'w-apron', acc: 'a-bow' }), // 카페 점원 Kaho
  // 캠퍼스
  'ja-campus-1': look('yellow', 'class', { hair: 'hr-curly', eye: 'e-calm', face: 'f-glasses', wear: 'w-sweater', hand: 'd-book' }), // 교수님 Akiko
  'ja-campus-2': look('coral', 'class', { hair: 'hr-long', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 교수님 Yumi
  'ja-campus-3': look('yellow', 'class', { hair: 'hr-pony', eye: 'e-happy', wear: 'w-hoodie', hat: 'h-phones' }), // 같은 조 학생 Sakura
  'ja-campus-4': look('green', 'cream', { hair: 'hr-bun', eye: 'e-calm', face: 'f-glasses', wear: 'w-sweater', hand: 'd-book' }), // 도서관 직원 Chiharu
  'ja-campus-5': look('pink', 'sky', { hair: 'hr-pig', eye: 'e-sparkle', face: 'f-cheek', wear: 'w-jersey', shoe: 's-hightop' }), // 동아리 선배 Yui
  'ja-campus-6': look('coral', 'cream', { hair: 'hr-curly', eye: 'e-happy', wear: 'w-overall', acc: 'a-watch', shoe: 's-slipper' }), // 기숙사 관리인 Michiko
  'ja-campus-7': look('green', 'class', { hair: 'hr-bun', eye: 'e-calm', face: 'f-glasses', wear: 'w-sweater', acc: 'a-pearl', hand: 'd-book' }), // 지도 교수님 Tomoko
  'ja-campus-8': look('pink', 'class', { hair: 'hr-long', eye: 'e-calm', face: 'f-glasses', wear: 'w-suit', acc: 'a-pearl' }), // 담당 교수님 Noriko
};

/**
 * 직원(이름 · 직업) → 꾸민 모습. 장면 화면들은 Flow(who · role)만 들고 있어서 이걸로 찾아요.
 * 장면 콘텐츠(약 1.4MB)는 처음 찾을 때 불러와요 — 홈 지도가 이 파일을 거쳐 가서, 위에서 불러오면 앱을 켤 때 다 실행됐어요 (2026-12-08)
 */
let byStaff: Record<string, Avatar> | null = null;
const byStaffOf = () =>
  (byStaff ??= Object.fromEntries(
    Object.entries(STAFF_LOOKS).flatMap(([id, av]) => {
      const f = (require('./situation-content') as typeof import('./situation-content')).SCENE_CONTENT[id]?.flow;
      return f ? [[`${f.who}|${f.role}`, av]] : [];
    }),
  ));

/**
 * 장면 화면의 직원은 그 장면 맵이 이미 불러와져 있어서 거기서 먼저 찾아요 — 장면 하나 열 때 64장면 전부를 실행하지 않게 (2026-12-09).
 * 같은 이름 · 직업이 여럿이면 전체 표처럼 뒤의 것 (지금은 biz-2 · biz-5 Jenny, 같은 맵). 불러온 맵에 없을 때만 전체 표.
 */
const loadedLookOf = (key: string): Avatar | undefined => {
  const { loadedSceneContent } = require('./scene-content') as typeof import('./scene-content');
  let hit: Avatar | undefined;
  for (const [id, av] of Object.entries(STAFF_LOOKS)) {
    const f = loadedSceneContent(id)?.flow;
    if (f && `${f.who}|${f.role}` === key) hit = av;
  }
  return hit;
};
export const staffLookOf = (who: string, role: string): Avatar | undefined => {
  const key = `${who}|${role}`;
  return byStaff ? byStaff[key] : (loadedLookOf(key) ?? byStaffOf()[key]);
};
