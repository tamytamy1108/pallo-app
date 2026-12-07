/**
 * 만든 카드 색 (번개 · 동아리 · 챌린지 · 이벤트 제안을 열 때 고르는 카드 바탕색).
 * 카드는 기본 포스터 모양(번개 · 동아리는 동그라미 무늬, 챌린지 · 이벤트는 단색) 위에 고른 색과 직접 적은 문구를 넣어요.
 * 포스터 사진이 없으면 카드는 꼭 있어야 해요 (색은 기본 색부터 · 문구 첫 줄은 꼭 적어요). 사진이 있으면 카드는 선택이고,
 * 카드를 만들면 그게 대표(첫 장)가 되고 사진은 그 뒤에 붙어요.
 * 맞는 API(예정): 각 개설 요청의 `card: { design, color, words }`.
 */

/**
 * 카드 디자인 (그림은 components/ui/card-art). 2026-12-04 카드 시안 보드에서 고른 20가지, 고르기 줄 순서 그대로.
 * 서버는 key 만 저장해요 (card.design) — 새 key 를 더하면 docs/api/openapi.yaml 의 key 목록도 같이 고쳐요.
 */
export const CARD_DESIGNS = [
  { key: 'stripe', name: '줄무늬 띠' },
  { key: 'wave', name: '물결' },
  { key: 'diag', name: '사선 띠' },
  { key: 'bubble', name: '말풍선' },
  { key: 'big', name: '큰 글자' },
  { key: 'half', name: '반반' },
  { key: 'polaroid', name: '폴라로이드' },
  { key: 'note', name: '형광펜 노트' },
  { key: 'film', name: '필름' },
  { key: 'rainbow', name: '무지개' },
  { key: 'hill', name: '팔로 언덕' },
  { key: 'flag', name: '팔로 깃발' },
  { key: 'ticket', name: '탑승권' },
  { key: 'game', name: '게임 화면' },
  { key: 'neon', name: '네온 사인' },
  { key: 'cassette', name: '카세트테이프' },
  { key: 'comic', name: '만화 컷' },
  { key: 'counter', name: '팔로 카운터' },
  { key: 'jersey', name: '등번호' },
  { key: 'stamp', name: '우표' },
] as const satisfies readonly { key: string; name: string }[];
export type CardDesign = (typeof CARD_DESIGNS)[number]['key'];

/**
 * 뺀 디자인 → 비슷한 새 디자인 (사용자 결정 2026-12-04). 서버에 예전 key 로 저장된 카드도 이 표대로 새 디자인으로 그려요.
 * 예전 key 는 받는 값으로만 남고, 어디에서도 그대로 그리지 않아요.
 */
export const LEGACY_DESIGN = {
  circle: 'rainbow', // 큰 원 → 무지개
  char: 'hill', // 무대 캐릭터 → 팔로 언덕
  check: 'diag', // 체크 띠 → 사선 띠
  stage: 'neon', // 무대 조명 → 네온 사인
} as const satisfies Record<string, CardDesign>;
export type LegacyDesign = keyof typeof LEGACY_DESIGN;

/** 새 카드의 처음 디자인 (고르기 줄 첫 칸) */
export const DEFAULT_DESIGN: CardDesign = CARD_DESIGNS[0].key;
/** design 이 비어 있던 예전 카드는 처음 모양이 '큰 원' 이었어요 → 무지개 */
const EMPTY_DESIGN: CardDesign = LEGACY_DESIGN.circle;

const isDesign = (d: string): d is CardDesign => CARD_DESIGNS.some((x) => x.key === d);
const isLegacy = (d: string): d is LegacyDesign => Object.prototype.hasOwnProperty.call(LEGACY_DESIGN, d);

/** 서버 · 저장된 값의 디자인 key → 그릴 디자인. 예전 key 는 새 디자인으로, 모르는 key 는 undefined */
export const knownDesign = (d: string | null | undefined): CardDesign | undefined => {
  if (!d) return undefined;
  if (isDesign(d)) return d;
  return isLegacy(d) ? LEGACY_DESIGN[d] : undefined;
};
/** 그릴 디자인 — 비었거나 모르는 key 면 무지개 (예전 기본 '큰 원' 자리) */
export const resolveDesign = (d: string | null | undefined): CardDesign => knownDesign(d) ?? EMPTY_DESIGN;

/** 만든 카드: 디자인 · 바탕색 · 큰 글자 줄들 (최대 2줄). design 이 없으면 무지개로 그려요 (resolveDesign) */
export type MadeCard = { color: string; words: string[]; design?: CardDesign };

/** dark: 어두운 바탕 (글자 노랑) · acc: 포스터 무늬 색 */
export type CardColor = { name: string; hex: string; dark: boolean; acc: string };

export const CARD_COLORS: readonly CardColor[] = [
  { name: '팔로 옐로', hex: '#FFE200', dark: false, acc: '#D0798E' },
  { name: '로즈 핑크', hex: '#D0798E', dark: true, acc: '#FFFFFF' },
  { name: '팔로 퍼플', hex: '#493087', dark: true, acc: '#D0798E' },
  { name: '스카이', hex: '#8FA6DC', dark: false, acc: '#FFE200' },
  { name: '라벤더', hex: '#E5DDF6', dark: false, acc: '#493087' },
  { name: '민트', hex: '#7FD6A8', dark: false, acc: '#FFE200' },
  { name: '코랄', hex: '#FF8A6B', dark: false, acc: '#FFE200' },
  { name: '오렌지', hex: '#FFB547', dark: false, acc: '#FFFFFF' },
  { name: '블루', hex: '#2F6FD0', dark: true, acc: '#FFE200' },
  { name: '레드', hex: '#E5484D', dark: true, acc: '#FFE200' },
  { name: '잉크', hex: '#1E1A2B', dark: true, acc: '#FFE200' },
  { name: '크림', hex: '#FBF6EA', dark: false, acc: '#FFE200' },
];

export const cardColor = (hex: string) => CARD_COLORS.find((c) => c.hex === hex);
/** 고른 카드 색이 어두운지 (글자를 노랑으로) */
export const cardDark = (hex: string) => !!cardColor(hex)?.dark;
/**
 * 서버에서 온 카드 문구를 늘 문자열 배열로 — null · 배열 아님 · 줄에 null 이 섞여 와도 멈추지 않게 (2026-12-07 점검).
 * 서버 응답을 MadeCard 로 바꾸는 곳(이벤트 · 제안 · 동아리 · 챌린지 카드)에서 써요.
 */
export const cardWordsOf = (words: unknown): string[] => (Array.isArray(words) ? words.map((x) => (typeof x === 'string' ? x : '')) : []);
/** 적은 줄만 (빈 줄 빼고) — 다 비면 기본 글자 */
export const cardWords = (words: string[], fallback: string[]) => {
  const w = cardWordsOf(words).map((x) => x.trim()).filter(Boolean);
  return w.length ? w : fallback;
};
/** 가장 긴 줄이 칸 폭(width)의 82% 안에 들어가는 글자 크기 (디스플레이 글꼴 대문자 · 한글 한 글자 ≈ 1em) — 웹은 글자 자동 줄이기가 없어서 직접 맞춰요 */
export const fitWordSize = (words: string[], width: number, max: number) => {
  const longest = Math.max(1, ...words.map((w) => [...w].length));
  return Math.max(7, Math.min(max, (width * 0.82) / longest));
};
/** 새 카드 (기본 색 · 문구는 빈 칸 — 올리기 전에 첫 줄을 꼭 적어요) */
export const newCard = (color: string = CARD_COLORS[0].hex, design: CardDesign = DEFAULT_DESIGN): MadeCard => ({ color, words: ['', ''], design });
/**
 * 올릴 때 쓰는 카드: 포스터 사진이 없으면 카드는 꼭 있어야 해요 (색을 안 골랐으면 기본 색).
 * 사진이 있으면 카드는 선택 — 켠 경우에만.
 */
export const usedCard = (card: MadeCard | null, hasPhoto: boolean, color?: string) => card ?? (hasPhoto ? undefined : newCard(color));
/** 카드 문구를 안 적었으면 미리보기에 보이던 예시 글자 그대로 올려요 (카드만 골라도 바로 만들 수 있게) */
export const fillWords = (c: MadeCard | undefined, example: string[]) => (c && !cardWordsOf(c.words).some((w) => w.trim()) ? { ...c, words: [...example] } : c);
