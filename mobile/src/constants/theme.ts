/**
 * PALLO 디자인 토큰 — 루트의 DESIGN.md 를 그대로 옮긴 값이에요.
 * 색 · 둥글기 · 간격을 바꿀 땐 DESIGN.md 와 이 파일을 같이 고쳐요.
 */

export const Colors = {
  cream: '#FBF6EA',
  ink: '#1E1A2B',
  inkSub: '#5A5366',
  line: '#E3DCCB',
  white: '#FFFFFF',
  stage: '#E7E0CF',
  yellow: '#FFE200',
  purple: '#493087',
  rosePink: '#D0798E',
  sky: '#8FA6DC',
  lavender: '#E5DDF6',
  skyMist: '#E3EAF8',
  lessonTeal: '#138A9E',
  langEn: '#4463A8',
  langJa: '#F06593',
  langZh: '#EA373F',
  langEs: '#69BE5F',
  /** 출석률 높음(90% 이상) · 중간(70~89%) · 낮음(70% 아래) — 크림 · 흰 바탕 위 큰 숫자 대비 3:1 이상 */
  rateHigh: '#2E8B57',
  rateMid: '#C25E00',
  rateLow: '#D23B3B',
  /** 짝 맞추기 카드 (모든 레벨 · 상황 맵 Bank 같아요): 고른 카드 = yellow · 맞힌 짝도 노랑(정답은 늘 노랑 · 눌린 채 흐리게) · 틀린 짝 = 단어 카드 오답과 같은 분홍 점선 + × */
  matchOk: '#FFE200',
  matchOkLine: '#1E1A2B',
  matchOkInk: '#1E1A2B',
  matchBad: '#FBE1E8',
  matchBadLine: '#C2416B',
  matchBadInk: '#A3243C',
  /** 마이 숫자 칸 아이콘 선 (파스텔 · 2026-11-28): 불꽃 · 왕관/번개 · 하트. 사람(참여중)은 sky */
  pastelCoral: '#F29A8A',
  pastelGold: '#EDB54A',
  pastelPink: '#EF9BB4',
  /** 커피 갈색 — 카페 맵 교재 표지 아래 (크림 글자 대비 7.8:1 · 2026-12-04) */
  cocoa: '#6B4429',
  /** 다음에 할 칸 바탕 (퀘스트 화면 단계 카드 · 라이브러리 퀘스트 줄) */
  nextSoft: '#FFFBE0',
  /** 연분홍 그림 바탕 (내 리워드 진행 중 보상 카드 · 2026-12-04) */
  blush: '#F6D9DF',
  /** 가는 진행 막대 빈 자리 (크림보다 한 톤 짙게) */
  track: '#EFE8D6',
  /** 배지 민트 · 금 고리 (마이 배지 칸과 같은 색 · 내 리워드 메달 2026-12-04) */
  mint: '#CDEBD0',
  gold: '#EDC04F',
  /** 보라 카드 안 진행 막대 빈 자리 (내 리워드 이번 주 포인트 · 2026-12-04) */
  purpleDeep: '#2F1F5A',
} as const;

/**
 * 보상 그림 바탕 (내 리워드 보상 카드 · 자세히 보기 창 · 2026-12-04) — 보상마다 어울리는 장면.
 * top → bottom 은 세로 그라데이션, 나머지는 장식(눈 · 햇살 · 색종이) 색이에요.
 */
export const Scene = {
  /** 보상 고정 바탕 — 금빛 햇살 (아이템 하나 · 배경 없는 세트 · components/rewards/backdrop) — 크림 → 노랑 · 가운데서 퍼지는 빛줄기 */
  sun: { top: '#FFF6D2', bottom: '#FFD84A', ray: '#FFE98A', glow: '#FFFBEA', spark: '#FFFFFF' },
} as const;

export const Radius = {
  key: 10,
  control: 14,
  cardSm: 18,
  card: 22,
  pill: 27,
  sheet: 28,
} as const;

export const Spacing = {
  tight: 8,
  stack: 14,
  gutter: 16,
  feed: 22,
  /**
   * 다섯 탭 맨 위 제목 줄만 이만큼 더 내려요 (TabHeadTop 다음에 · 둘째 줄부터는 그대로: marginTop + 같은 만큼 marginBottom 빼기).
   * 폰 위(상태 바 · 아일랜드) ↔ 제목, 제목 ↔ 둘째 줄(탭 · 칩) 간격이 같아지게 (아이폰 18 Pro Max 실측: 영어 제목 Unbounded 기준 8 이면 위 28 · 아래 29).
   * transform 은 홈 · 마이의 Appear(올라오는 움직임)가 덮어써서 안 먹혀요 — 여백으로 내려요.
   */
  headDrop: 8,
} as const;

/** 아래 떠 있는 탭 바 높이 + 여백 — 화면 아래쪽 내용이 가려지지 않게 이만큼 띄워요. */
export const TabBarSpace = 96;
/**
 * 스크롤을 끝까지 내렸을 때 맨 아래 여백 — 모든 화면이 같아요 (2026-11-28).
 * 탭 화면은 탭 바 위로 이만큼 (TabScrollEnd), 탭 바 없는 화면은 홈 줄(아래 안전 영역) 위로 이만큼 (ScrollEnd).
 */
export const ScrollEnd = 40;
export const TabScrollEnd = TabBarSpace + ScrollEnd;
/** 다섯 탭(홈 · 라이브러리 · 라운지 · 이벤트 · 마이)의 첫 줄(제목) 위 여백 — 상태 바 · 아일랜드 바로 밑에 붙지 않게, 다섯 탭이 같아요 */
export const TabHeadTop = 10;
/** 머리줄 바로 아래 붙는 탭 줄(동아리 · 챌린지 상세 · 프로스 노트) 한 칸 높이 — 셋이 같아요 */
export const TAB_ROW_H = 52;
/**
 * 빈 상태 칸 ('아직 ○○이 없어요' + 버튼 · 링크) 위아래 여백 — 바로 위 요소(제목 줄 아래 본문 시작 · 탭 줄 · 칩 줄 · 안내 글) 아래 이만큼에서 글이 시작해요.
 * 앱 전체 같아요 · 불러오는 중 · 오류 칸(LoadingState · ErrorState)과도 같아서 불러온 뒤 글이 튀지 않아요 (2026-12-08 사용자 '빈 상태 위치 통일').
 * 섹션 · 카드 안의 짧은 빈 줄(EmptyState compact)은 12.
 */
export const EMPTY_PAD = 40;
/** 빈 상태 글 ↔ 아래 버튼 · 링크 (눈에 보이는 글자 · 버튼 테두리 사이) */
export const EMPTY_BTN_GAP = 14;
