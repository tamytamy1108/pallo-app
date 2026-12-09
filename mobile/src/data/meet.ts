/**
 * 번개 · 동아리 가짜 데이터. 백엔드 API가 나오면 이 값을 서버에서 받아 와요.
 * 값은 프로토타입(prototype/index.html 의 LG_FEED · LG_PW · LG_DESC · LG_SPOT · LG_CLUBX2 …)과 같아요.
 * 맞는 API: docs/appendix/api-inventory.md — 59 `/meetups` · 60 `/meetups/:id/join` · `/waitlist` · 61 `/meetups/:id/close`
 *   · 63 `/clubs` · 65 `/clubs/:id/members` · 66 `/clubs/:id/staff` · 67 `/clubs/:id/board` · `/photos` · 68 `/clubs/:id/chat`
 *   · 69 `/clubs/:id/sessions` · `/club-sessions/:sid/attend` · 70 `/club-sessions/:sid/one-liner` · 지도 집계 `/lounge/map?kind=meet|club`
 */
import { SEED_NEW_AT } from './seed-time';

/** 프로토타입 LG_C — 포스터 · 지도에 쓰는 브랜드 색 */
import type { MadeCard } from './poster-colors';

export const C = { y: '#FFE200', pk: '#D0798E', pu: '#493087', sky: '#8FA6DC', lpu: '#E5DDF6', lsky: '#E3EAF8', ink: '#1E1A2B', cream: '#FBF6EA' } as const;

/** 정원 · 최대 인원 0 = 인원 무관 (개설할 때 '인원 무관'을 고르면 0) */
export const NO_LIMIT = 0;
/** 자리가 다 찼나요 (인원 무관이면 늘 아니에요) */
export const capFull = (cur: number, max: number) => max > 0 && cur >= max;
/** '3 / 6명' · 인원 무관이면 '3명 · 인원 무관' */
export const capText = (cur: number, max: number) => (max > 0 ? `${cur} / ${max}명` : `${cur}명 · 인원 무관`);

/** 동아리 지역 '전체' (지역 상관없이) */
export const ALL_REGIONS = '전체';

/** 동아리 가입 조건: 'PALLO 멤버만' 또는 '개설한 사람 지점 멤버만' (예: '하남점 멤버만') — 옛 '누구나' 는 멤버만과 같아요 */
export const CLUB_MEMBERS = '멤버만';
export const branchOnly = (br: string) => `${br} 멤버만`;

/** 지도 지역 (서버 LoungeRegion 과 같은 18곳 — 이름은 한국어 그대로, 서버와 주고받을 때는 REGION_CODE) */
export type Region = '서울' | '인천' | '경기' | '강원' | '충북' | '천안' | '충남' | '세종' | '대전' | '전북' | '광주' | '전남' | '경북' | '대구' | '경남' | '울산' | '부산' | '제주';
/** 예시 동아리 카테고리 — 서버 동아리는 CLUB_CATEGORY 마스터데이터 code(예: 'SPORTS')가 와요 (Club.cc 는 string) */
export type ClubCat = 'run' | 'book' | 'drama' | 'food' | 'study';
/** 포스터 큰 글자 줄들 · 바탕색 (프로토타입 LG_PW) */
export type PosterWords = [string[], string];
/** [이름, 프로필 바탕색, 지점] (프로토타입 LG_MEMS · LG_POOL) */
export type MemberSeed = [string, string, string];
export type AlbumArt = 'run' | 'cafe' | 'trip' | 'party' | 'book' | 'ramen';
type Who = 'H' | 'A' | 'B' | 'C' | 'D';
/** 게시판 예시 글: [종류, 쓴 사람(H 호스트 · A~D 멤버), 제목, 내용, 날짜, 좋아요, [[댓글 쓴 사람, 댓글]]] */
export type ClubPost = ['note' | 'rev' | 'hi', Who, string, string, string, number, [Who, string][]];
/** 채팅 예시 줄: [날짜 구분] · ['sys', 입장 알림] · [쓴 사람, 말] */
export type ClubChatSeed = [string] | [Who | 'sys', string];
export type ClubContent = { posts: ClubPost[]; album: [AlbumArt, string][]; chat: ClubChatSeed[] };

/** 서버가 정한 나와 모임의 관계 (백엔드 MobileGroupViewerRole) — 서버에서 온 번개 · 동아리에만 있어요 */
export type MeetViewerRole = 'HOST' | 'MEMBER' | 'PENDING' | 'REJECTED' | 'KICKED' | 'NONE';

/** 번개 (한 번 만나요). 날짜는 2026년 mon · day (서버 번개는 year 까지). mine · closed 는 내가 연 번개 */
export type Meet = {
  id: string;
  br: string;
  /** '전체' = 서버가 주소에서 지역을 못 뽑은 번개 (지도엔 안 나오고 지역 '전체'에서만 보여요) */
  reg: Region | typeof ALL_REGIONS;
  day: string;
  mon: string;
  wd: string;
  title: string;
  place: string;
  host: string;
  cur: number;
  max: number;
  mine?: boolean;
  closed?: boolean;
  /** 내가 올린 포스터 사진 (첫 장이 대표) */
  posters?: string[];
  /** 내가 만든 카드 (있으면 대표 · 사진은 그 뒤에) */
  card?: MadeCard;
  /** 상세 주소 · 직접 적은 것 */
  addr?: string;
  addr2?: string;
  /** 올린 때 (ms). 이 탭을 마지막으로 본 뒤면 '새 글' — data/seed-time.ts */
  at?: number;
  /** 서버 번개만: 해 (daysUntil 이 씀) */
  year?: number;
  /** 서버 번개만: 나와의 관계 (있으면 기기 상태 joined · asked 대신 이걸 봐요) */
  viewer?: MeetViewerRole;
  /** 서버 번개만: 대략적인 위치 (시 · 구 · 가까운 역 — 누구에게나) */
  area?: string;
  /** 서버 번개만: 1인 참가비 (원 · 없거나 0 = 무료) */
  fee?: number;
  /** 서버 번개만: 자리가 다 찼고 내가 참여 중이 아님 (서버 판정) */
  full?: boolean;
};

/** 동아리 (매주 만나요). days: 모이는 요일 (0 = 일). wait: 매니저 검토 중 · rejected: 거절 · closed: 닫힘 */
export type Club = {
  id: string;
  /** 카테고리 — 예시 동아리는 ClubCat, 서버 동아리는 CLUB_CATEGORY 마스터데이터 code */
  cc: ClubCat | string;
  /** 서버 동아리만: 카테고리 이름 (마스터데이터 label) */
  catLabel?: string;
  /** '전체' = 지역 상관없이 (모든 지역 목록에 보여요) */
  reg: Region | typeof ALL_REGIONS;
  name: string;
  /** 보여 줄 언어 한 줄 ('영어' · '영어 · 일본어' · '무관') */
  lang: string;
  br: string;
  when: string;
  n: number;
  /** 최대 인원 (나 포함). NO_LIMIT(0) = 인원 무관 */
  max: number;
  cond: string;
  host: string;
  /** 호스트 회원 code (서버 동아리만 — 얼굴을 누르면 이 code 로 프로필) */
  hostCode?: string;
  /** 호스트 서버 합성 얼굴 이미지 주소 (서버 동아리만) */
  hostFace?: string | null;
  /** 호스트 소개 숫자 (서버 동아리만 — 서버가 센 값). 없으면 예시 숫자 */
  hostStats?: { runningMonths: number | null; meetingCount: number; attendeesThisMonth: number } | null;
  /** 걸려 있는 호스트 넘기기 요청 (서버 동아리 · 방장 · 받는 사람에게만). toMe = 내가 받는 사람 */
  handover?: { toCode: string; toName: string; fromName: string; expiresAt: string; toMe: boolean } | null;
  /** 게시판 전체 글 수 (서버 동아리만 — 가입 전엔 서버가 미리보기 글만 줘서 가려진 글 수를 이 값으로 세요) */
  boardPosts?: number;
  days: number[];
  mine?: boolean;
  /** 매니저 검토 중 (동아리 만들기 신청 뒤 · 승인 전) */
  wait?: boolean;
  /** 매니저가 승인한 때 (ms) — 이때부터 만든 사람이 호스트예요 */
  okAt?: number;
  /** 관리자가 거절했어요 (이유 · 때) — 목록에는 안 보이고 내 신청 카드에만 */
  rejected?: { reason: string; at: number };
  /** 닫힌 동아리 (호스트가 닫음 · 관리자가 경고 뒤 닫음). 닫히면 호스트 권한도 없어져요 */
  closed?: { at: number; by: 'host' | 'admin'; reason?: string };
  /** 채팅방 공지 (가입하면 보여요) */
  memo?: string;
  posters?: string[];
  /** 내가 만든 카드 (있으면 대표 · 사진은 그 뒤에) */
  card?: MadeCard;
  /** 동아리 소개 (내가 만든 동아리) */
  intro?: string;
  /** 한 줄 소개 — 라운지 목록 둘째 줄 (서버 tagline). 목록에서 온 동아리는 intro 에도 같은 값 */
  tagline?: string;
  /** 고른 언어들 (내가 만든 동아리). ['무관'] 이면 언어 무관 */
  langs?: string[];
  /** 모이는 시간 [시작, 끝] ('20:00', '22:00') */
  time?: [string, string];
  /** 올린 때 (ms). 이 탭을 마지막으로 본 뒤면 '새 글' — data/seed-time.ts */
  at?: number;
  /** 모이기 시작하는 날 'YYYY-MM-DD' (내가 만든 동아리). 없으면 승인된 날부터 */
  start?: string;
  /** 승인 전에 신청 내용을 고친 때 (ms) — 고치면 관리자에게 알림이 가요 */
  editedAt?: number;
  /** 서버 동아리만: 나와의 관계 */
  viewer?: MeetViewerRole;
  /** 서버 동아리만: 게시판 마지막 글 때 (ISO · '최근 대화') · 만든 지 14일 안(NEW) */
  lastPostAt?: string | null;
  fresh?: boolean;
  /** 서버 동아리만: 지점 코드 (예전 동아리는 null) */
  branchCode?: string | null;
};

/** 동아리가 모이기 시작하는 날 한 줄 ('12월 3일부터 모여요'). 날을 안 정했으면 승인된 날 · 승인 전이면 '승인된 날부터' */
export const clubStartLine = (c: Pick<Club, 'start' | 'okAt' | 'wait' | 'rejected'>) => {
  const ok = c.okAt ? new Date(c.okAt) : null;
  ok?.setHours(0, 0, 0, 0);
  const picked = c.start ? new Date(c.start + 'T00:00') : null;
  // 고른 날보다 승인이 늦으면 승인된 날부터
  const d = picked && ok ? (picked < ok ? ok : picked) : (picked ?? ok);
  if (d) return `${d.getMonth() + 1}월 ${d.getDate()}일부터 모여요`;
  return c.wait || c.rejected ? '승인된 날부터 모여요' : null;
};

export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const WEEK = '일월화수목금토';

/** 오늘 0시 */
export const today0 = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
/** 모임 날짜까지 남은 날 (프로토타입 lgMeetN · LG_DD: 기기 날짜 기준, 지나면 음수) */
export const daysUntil = (it: { mon: string; day: string; year?: number }) => {
  // year: 서버에서 온 날짜만 (예시 모임은 2026년)
  const d = new Date(it.year ?? 2026, MONTHS.indexOf(it.mon), Number(it.day));
  return Math.round((d.getTime() - today0().getTime()) / 864e5);
};
export const isPast = (it: { mon: string; day: string; year?: number }) => daysUntil(it) < 0;
/** 'D-8' · 'D-DAY' · '지남' (프로토타입 lgMeetDD) */
export const dday = (it: { mon: string; day: string; year?: number }) => {
  const n = daysUntil(it);
  return n > 0 ? `D-${n}` : n === 0 ? 'D-DAY' : '지남';
};
/** '11.22' */
export const monthDay = (it: { mon: string; day: string }) => `${MONTHS.indexOf(it.mon) + 1}.${Number(it.day)}`;
/** 같은 id 는 늘 같은 값 (프로토타입 lgH — 예시 숫자를 고정해요) */
export const hashId = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
export const won = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}원`;

export const MEETS: Meet[] = [
  { id: 'm1', br: '영등포', reg: '서울', day: '14', mon: 'NOV', wd: '금 20:00', title: '퇴근 후 영어 맥주 번개', place: '영등포 근처 수제맥주집', host: '하나 프로', cur: 6, max: 8 },
  { id: 'm3', br: '영등포', reg: '경기', day: '18', mon: 'NOV', wd: '화 12:30', title: '판교 점심 영어 산책', place: '판교역 4번 출구', host: '태오', cur: 3, max: 6 },
  { id: 'm4', br: '연신내', reg: '부산', day: '16', mon: 'NOV', wd: '일 08:00', title: '광안리 러닝 & 스몰토크', place: '광안리 해변 · 연신내', host: 'Leo 프로', cur: 5, max: 8 },
  { id: 'm5', br: '대전 둔산점', reg: '대구', day: '15', mon: 'NOV', wd: '토 19:00', title: '동성로 영어 보드게임', place: '동성로 보드게임 카페', host: '지우', cur: 4, max: 4 },
  { id: 'm6', br: '영등포', reg: '서울', day: '08', mon: 'NOV', wd: '토 19:00', title: '할로윈 영어 펍 번개', place: '홍대 펍 · 영등포', host: '하나 프로', cur: 8, max: 8 },
  { id: 'm7', br: '연신내', reg: '부산', day: '02', mon: 'NOV', wd: '일 07:00', title: '해운대 일출 러닝', place: '해운대 해변 · 연신내', host: 'Leo 프로', cur: 6, max: 8 },
  { id: 'm8', br: '영등포', reg: '경기', day: '30', mon: 'OCT', wd: '목 12:30', title: '판교 점심 영어 산책', place: '판교역 4번 출구', host: '태오', cur: 5, max: 6 },
  { id: 'm9', br: '연신내', reg: '서울', day: '13', mon: 'NOV', wd: '목 19:30', title: '홍대 일본어 이자카야 번개', place: '홍대 이자카야 · 연신내', host: '유키', cur: 5, max: 8 },
  { id: 'm10', br: '영등포', reg: '서울', day: '20', mon: 'NOV', wd: '목 20:00', title: '영등포 영어 보드게임', place: '영등포 앞 보드게임 카페', host: '소라', cur: 3, max: 6 },
  { id: 'm11', br: '대전 둔산점', reg: '대전', day: '16', mon: 'NOV', wd: '일 11:00', title: '둔산동 스몰토크 브런치', place: '둔산동 브런치 카페', host: '지우', cur: 4, max: 6 },
  { id: 'm12', br: '대구 달서점', reg: '대구', day: '22', mon: 'NOV', wd: '토 15:00', title: '달서 카페 영어 수다', place: '두류공원 앞 카페 · 대구 달서점', host: '민서', cur: 2, max: 6 },
  { id: 'm13', at: SEED_NEW_AT, br: '부산 수영점', reg: '부산', day: '23', mon: 'NOV', wd: '일 10:00', title: '광안리 바다 산책 & 영어', place: '광안리 해변 · 부산 수영점', host: '하람', cur: 6, max: 10 },
  { id: 'm14', br: '영등포', reg: '경기', day: '19', mon: 'NOV', wd: '수 19:00', title: '수원 행궁동 영어 산책', place: '행궁동 공방거리', host: '태오', cur: 2, max: 5 },
  { id: 'm15', br: '하남점', reg: '경기', day: '28', mon: 'NOV', wd: '금 20:00', title: '하남 스타필드 영어 저녁 번개', place: '스타필드 하남 푸드코트 · 하남점', host: '서연', cur: 5, max: 8 },
  { id: 'm16', br: '잠실점', reg: '서울', day: '03', mon: 'DEC', wd: '수 19:30', title: '석촌호수 야경 산책 & 영어', place: '석촌호수 동호 입구 · 잠실점', host: '태오', cur: 4, max: 8 },
  { id: 'm17', br: '연신내', reg: '서울', day: '07', mon: 'DEC', wd: '일 14:00', title: '일본어 카페 수다 번개', place: '연신내역 앞 카페 · 연신내', host: '유키', cur: 3, max: 6 },
];

export const CLUBS: Club[] = [
  { id: 'cl5', cc: 'drama', reg: '서울', name: '영화 대사 따라 하기', lang: '영어', br: '잠실점', when: '매주 금 20:00', n: 8, max: 12, cond: '누구나', host: '민준', days: [5] },
  { id: 'cl6', cc: 'food', reg: '경기', name: '판교 점심 영어 모임', lang: '영어', br: '분당점', when: '매주 화 · 목 12:30', n: 6, max: 10, cond: '누구나', host: '태오', days: [2, 4] },
  { id: 'cl7', cc: 'drama', reg: '대구', name: '중국어 드라마 동아리', lang: '중국어', br: '대구일본어중국어점', when: '매주 수 20:00', n: 5, max: 10, cond: 'Lv.2 이상', host: '민서', days: [3] },
  { id: 'cl8', cc: 'study', reg: '대구', name: '스페인어 기초 스터디', lang: '스페인어', br: '대구동성로', when: '월 · 토 19:00', n: 4, max: 8, cond: '누구나', host: '라파', days: [1, 6] },
  { id: 'cl9', cc: 'run', reg: '부산', name: '해운대 러닝 & 영어', lang: '영어', br: '부산 수영점', when: '매주 토 07:00', n: 7, max: 15, cond: '누구나', host: '하람', days: [6] },
  { id: 'cl10', cc: 'book', reg: '서울', name: '하루키 원서 읽기', lang: '일본어', br: '연신내', when: '격주 일 15:00', n: 6, max: 8, cond: '누구나', host: '유키', days: [0] },
  { id: 'cl11', at: SEED_NEW_AT, cc: 'study', reg: '경기', name: '퇴근 후 프리토킹 스터디', lang: '영어', br: '분당점', when: '매주 월 · 수 20:30', n: 5, max: 8, cond: 'Lv.2 이상', host: '소라', days: [1, 3] },
  { id: 'cl1', cc: 'book', reg: '서울', name: '원서 북클럽', lang: '영어', br: '영등포', when: '매주 화 20:00', n: 7, max: 10, cond: 'Lv.2 이상', host: '소라', days: [2] },
  { id: 'cl2', cc: 'run', reg: '서울', name: '러닝 동아리', lang: '영어', br: '잠실점', when: '매주 일 08:00 · 석촌호수', n: 9, max: 15, cond: '누구나', host: '태오', days: [0] },
  { id: 'cl3', cc: 'food', reg: '부산', name: '스페인어 타파스 모임', lang: '스페인어', br: '부산대점', when: '격주 토 18:00', n: 6, max: 8, cond: '스페인어 수강생', host: 'Leo', days: [6] },
  { id: 'cl4', cc: 'drama', reg: '대전', name: '일본 드라마 쉐도잉', lang: '일본어', br: '대전 둔산점', when: '매주 목 21:00 · 온라인', n: 11, max: 20, cond: '누구나', host: '지우', days: [4] },
];

export const POSTER_WORDS: Record<string, PosterWords> = {
  m1: [['AFTER', 'WORK', 'BEER'], C.pk],
  m3: [['LUNCH', 'WALK'], C.y],
  m4: [['RUN &', 'TALK'], C.sky],
  m5: [['BOARD', 'GAMES'], C.lpu],
  m6: [['HALLO', 'WEEN', 'PUB'], C.pu],
  m7: [['SUN', 'RISE', 'RUN'], C.pk],
  m8: [['LUNCH', 'WALK'], C.y],
  m9: [['IZAKAYA', 'NIGHT'], C.pu],
  m10: [['GAME', 'NIGHT'], C.y],
  m11: [['BRUNCH', 'TALK'], C.pk],
  m12: [['CAFE', 'CHAT'], C.sky],
  m13: [['SEA', 'WALK'], C.sky],
  m14: [['OLD', 'TOWN', 'WALK'], C.y],
  m15: [['DINNER', 'TALK'], C.pk],
  m16: [['NIGHT', 'WALK'], C.pu],
  m17: [['CAFE', 'NIHONGO'], C.y],
  cl1: [['BOOK', 'CLUB'], C.lpu],
  cl2: [['RUN', 'CLUB'], C.y],
  cl3: [['TAPAS', '& HOLA'], C.pk],
  cl4: [['DRAMA', 'SHADOW'], C.sky],
  cl5: [['MOVIE', 'LINES'], C.pu],
  cl6: [['LUNCH', 'CLUB'], C.y],
  cl7: [['CHINA', 'DRAMA'], C.pk],
  cl8: [['HOLA', 'BASICS'], C.lpu],
  cl9: [['HAEUNDAE', 'RUN'], C.sky],
  cl10: [['BOOK', 'JP'], C.lsky],
  cl11: [['FREE', 'TALK'], C.y],
};

export const POSTER_MORE: Record<string, PosterWords[]> = {
  m1: [[['CHEERS', '& TALK'], C.y], [['MENU', '& MAP'], C.sky]],
  m9: [[['MENU', 'NIHONGO'], C.y]],
  cl1: [[['LITTLE', 'PRINCE'], C.y], [['CH.7', 'THE FOX'], C.pk]],
  cl2: [[['5K', 'EASY'], C.sky]],
};

/**
 * 지역 · 지도 핀 자리 [이름, x, y] (지도 viewBox 220 × 281 안 · 모두 육지 위). 서버 LoungeRegion 과 같은 순서 · 같은 18곳.
 * 번개 지역은 서버가 장소 주소에서 뽑고(천안시 = 천안, 그 밖 충남 = 충남), 동아리 지역은 만들 때 골라요.
 */
export const REGIONS: readonly (readonly [Region, number, number])[] = [
  ['서울', 98, 62],
  ['인천', 86, 68],
  ['경기', 114, 78],
  ['강원', 147, 53],
  ['충북', 126, 100],
  ['천안', 104, 103],
  ['충남', 92, 114],
  ['세종', 111, 115],
  ['대전', 118, 124],
  ['전북', 104, 148],
  ['광주', 95, 179],
  ['전남', 90, 196],
  ['경북', 166, 119],
  ['대구', 159, 142],
  ['경남', 146, 173],
  ['울산', 192, 160],
  ['부산', 176, 178],
  ['제주', 81, 259],
];

/** 지역 이름 → 서버 코드 (LoungeRegion) */
export const REGION_CODE: Record<Region, string> = {
  서울: 'SEOUL',
  인천: 'INCHEON',
  경기: 'GYEONGGI',
  강원: 'GANGWON',
  충북: 'CHUNGBUK',
  천안: 'CHEONAN',
  충남: 'CHUNGNAM',
  세종: 'SEJONG',
  대전: 'DAEJEON',
  전북: 'JEONBUK',
  광주: 'GWANGJU',
  전남: 'JEONNAM',
  경북: 'GYEONGBUK',
  대구: 'DAEGU',
  경남: 'GYEONGNAM',
  울산: 'ULSAN',
  부산: 'BUSAN',
  제주: 'JEJU',
};
/** 서버 코드 → 지역 이름 (모르는 코드 · null 이면 null) */
export const regionOfCode = (code: string | null | undefined): Region | null => (code ? ((Object.keys(REGION_CODE) as Region[]).find((r) => REGION_CODE[r] === code) ?? null) : null);

/** 지역별 주소 첫 낱말 (서버 LoungeRegion.fromAddress 와 같게 — '강원특별자치도' 처럼 뒤가 붙어도 앞만 봐요) */
const REGION_PREFIX: [Region, string[]][] = [
  ['서울', ['서울']], ['인천', ['인천']], ['경기', ['경기']], ['강원', ['강원']], ['충북', ['충북', '충청북']], ['천안', ['천안']],
  ['충남', ['충남', '충청남']], ['세종', ['세종']], ['대전', ['대전']], ['전북', ['전북', '전라북']], ['광주', ['광주']], ['전남', ['전남', '전라남']],
  ['경북', ['경북', '경상북']], ['대구', ['대구']], ['경남', ['경남', '경상남']], ['울산', ['울산']], ['부산', ['부산']], ['제주', ['제주']],
];
/**
 * 주소 → 지역 (모르면 null). 진짜 지역은 서버가 주소에서 뽑아요 — 이건 번개 열기 미리보기 · 가짜 서버용.
 * 충남 천안시는 '천안' (서버와 같게).
 */
export function regionOfAddress(addr: string | null | undefined): Region | null {
  const words = (addr ?? '').trim().split(/\s+/);
  if (!words[0]) return null;
  const found = REGION_PREFIX.find(([, ps]) => ps.some((x) => words[0].startsWith(x)))?.[0] ?? null;
  return found === '충남' && words[1]?.startsWith('천안') ? '천안' : found;
}

export const CLUB_CATS = [['run', '러닝 · 운동', 'run'], ['book', '북클럽', 'book'], ['drama', '영화 · 드라마', 'film'], ['food', '맛집 · 카페', 'cup'], ['study', '회화 스터디', 'cmt']] as const;

/** 예시 내용(테마 · 준비물 · 글)을 고를 카테고리 — 서버 카테고리(SPORTS …)는 예시가 없어서 회화 스터디 예시로 */
export const catKey = (c: { cc: string }): ClubCat => (CLUB_CATS.find((k) => k[0] === c.cc)?.[0] ?? 'study');

export const CLUB_ACT: string[] = ['방금 대화', '10분 전 대화', '30분 전 대화', '1시간 전 대화', '3시간 전 대화', '어제 대화'];

export const MEMBERS: MemberSeed[] = [
  ['지우', C.sky, '대전 둔산점 · 영등포'],
  ['소라', '#CDEBD0', '영등포 · 연신내'],
  ['Leo', C.pk, '연신내'],
  ['민준', C.lsky, '잠실점'],
  ['유키', C.lpu, '연신내'],
  ['태오', C.y, '영등포'],
  ['하람', C.sky, '부산 수영점'],
  ['수아', C.lpu, '잠실점 · 대구 달서점'],
];

export const MEMBER_POOL: MemberSeed[] = [
  ['하나', C.y, '영등포'],
  ['Jay', C.pk, '연신내'],
  ['민서', C.lsky, '대구 달서점'],
  ['라파', C.y, '대전 둔산점'],
  ['서준', '#CDEBD0', '잠실점'],
  ['예린', C.sky, '잠실점'],
  ['Kenji', C.lpu, '연신내'],
  ['다온', C.pk, '영등포 · 잠실점'],
];

export const MEMBER_HI: string[] = [
  '퇴근하고 바로 갈게요!',
  '처음이라 떨리는데 잘 부탁드려요',
  '영어 울렁증 극복하러 가요',
  '지난번에 이어 또 와요 :)',
  '조금 늦을 수도 있어요, 미리 말할게요',
  '맛있는 거 먹으면서 이야기해요',
  '',
  '오늘 배운 표현 꼭 써 볼게요',
];

export const DESC: Record<string, string> = {
  m1: '퇴근하고 가볍게 한잔하면서 영어로 30분! 그다음은 자유롭게 이야기해요. 처음 오는 분도 대환영이에요.',
  m9: '일본어로 메뉴를 주문하고, 오늘 배운 표현을 하나씩 써 봐요. 일본어 처음이어도 괜찮아요.',
  cl1: '매주 한 챕터씩 영어로 소리 내어 읽고, 마음에 든 문장을 한 줄씩 이야기해요. 지금은 어린 왕자를 읽어요.',
  cl2: '석촌호수 한 바퀴를 천천히 뛰고, 끝나면 카페에서 영어 수다 20분. 속도는 각자 편하게!',
  cl3: '타파스 한 접시씩 시켜 놓고 스페인어로만 주문하고 이야기해요. 틀려도 다 같이 웃어요.',
  cl4: '일본 드라마 한 장면을 같이 보고, 대사를 따라 말해 봐요. 집에서 편하게 온라인으로 모여요.',
  cl5: '영화 명대사를 하나 골라 감정까지 살려 따라 해요. 이번 달은 로맨틱 코미디 특집이에요.',
  cl6: '판교 점심시간 40분, 샐러드 먹으면서 영어로 근황 토크해요. 회사 근처라 부담 없어요.',
  cl7: '중국 드라마 속 일상 표현을 모아 같이 연습해요. 좋아하는 배우 이야기는 덤!',
  cl8: '왕초보도 환영! 인사부터 주문까지, 매번 바로 써먹을 문장 다섯 개를 익혀요.',
  cl9: '토요일 아침 해안도로를 달리고, 쉬는 동안 영어로 오늘 목표를 말해요.',
  cl10: '하루키 단편을 일본어 원문으로 한 쪽씩 읽고, 좋았던 문장을 소리 내어 나눠요.',
  cl11: '퇴근 후 한 시간, 정해진 주제로 영어 프리토킹. 매번 짝을 바꿔 가며 이야기해요.',
};

export const NOTE: Record<string, string> = {
  m1: '입구 쪽 긴 테이블이에요. 첫 30분은 영어로만 이야기해요. 음료는 각자 계산해요.',
  m9: '예약은 제 이름(유키)으로 되어 있어요. 일본어로 주문 한 번씩 해 봐요. 각자 계산해요.',
  cl1: '책은 각자 준비해요(전자책 OK). 첫 모임은 자기소개와 좋아하는 문장 한 줄이면 충분해요.',
  cl2: '석촌호수 동문 앞에서 모여요. 속도는 각자 편하게, 끝나고 카페는 자유 참여예요.',
};

export const HOST_INTRO: Record<ClubCat, string> = {
  run: '달리기 초보였다가 영어로 수다 떠는 재미에 빠져서 만든 모임이에요. 속도보다 꾸준히, 완벽한 문장보다 일단 말해 보기!',
  book: '원서 한 권을 끝까지 읽어 본 적 없는 분들 환영해요. 저도 어린 왕자로 시작했어요. 매주 한 문장씩만 가져와 주세요.',
  drama: '좋아하는 장면을 내 목소리로 따라 하다 보면 표현이 진짜 내 것이 돼요. 연기 실력은 상관없어요!',
  food: '맛있는 걸 먹으면 말도 잘 나와요. 주문은 현지어로, 수다는 편하게. 먹는 거 좋아하는 분이면 누구나 환영해요.',
  study: '듣기는 되는데 입이 안 떨어지는 분들을 위한 모임이에요. 틀려도 괜찮은 자리, 제가 먼저 많이 틀릴게요.',
};

export const CLUB_SPOT: Record<string, [string, string]> = {
  cl1: ['영등포 3층 라운지', '서울 영등포구 영중로 · 영등포역 5번 출구 도보 4분'],
  cl2: ['석촌호수 동문 매표소 앞', '서울 송파구 잠실동 석촌호수로 · 잠실역 2번 출구 도보 7분'],
  cl3: ['타파스 바 엘 리몬', '부산 해운대구 구남로 · 해운대역 3번 출구 도보 5분'],
  cl4: ['온라인 (화상 모임)', '접속 링크는 시작 10분 전에 채팅방에 올려요'],
  cl5: ['잠실점 2층 세미나실', '서울 송파구 올림픽로 · 잠실역 8번 출구 도보 3분'],
  cl6: ['판교 테크노밸리 중앙광장', '경기 성남시 분당구 판교역로 · 판교역 1번 출구 도보 3분'],
  cl7: ['대구일본어중국어점 1층 카페', '대구 중구 동성로 · 중앙로역 2번 출구 도보 4분'],
  cl8: ['대구동성로 스터디룸 B', '대구 중구 동성로 · 반월당역 13번 출구 도보 3분'],
  cl9: ['해운대 해수욕장 이벤트 광장 앞', '부산 해운대구 해운대해변로 · 해운대역 5번 출구 도보 8분'],
  cl10: ['연신내 북라운지', '서울 은평구 연서로 · 연신내역 3번 출구 도보 3분'],
  cl11: ['정자역 스터디카페 2층', '경기 성남시 분당구 정자일로 · 정자역 3번 출구 도보 2분'],
};

export const SESSION_THEME: Record<ClubCat, string[]> = {
  run: ['5km 러닝', '10km 도전', '인터벌 데이', '송년 러닝'],
  book: ['어린 왕자 8장', '어린 왕자 9장', '좋아하는 문장 발표', '다음 책 투표'],
  drama: ['회식 거절 장면', '사과하는 장면', '전화 받는 장면', '시즌 정주행 토크'],
  food: ['타파스 바', '시장 투어', '디저트 카페', '송년 회식'],
  study: ['요즘 빠진 것', 'My worst trip ever', '회사 이야기', '연말 계획'],
};

export const BRING: Record<ClubCat, string> = { run: '물 · 편한 신발 · 얇은 바람막이', book: '이번 주 읽은 장 · 마음에 든 문장 하나', drama: '이어폰 · 표현 노트', food: '현지어 메뉴 이름 하나 · 각자 계산', study: '2분 이야기 하나' };

export const CLUB_META: Record<string, { thing: string; spot2: string }> = {
  cl1: { thing: '어린 왕자', spot2: '영등포 북카페' },
  cl10: { thing: '노르웨이의 숲', spot2: '연신내 북라운지' },
  cl2: { thing: '석촌호수 한 바퀴', spot2: '석촌호수 동문' },
  cl9: { thing: '해운대에서 동백섬까지', spot2: '해운대 해변' },
  cl4: { thing: '일본 회사 드라마', spot2: '온라인' },
  cl5: { thing: '로맨틱 코미디', spot2: '잠실 스터디룸' },
  cl7: { thing: '중국 청춘 드라마', spot2: '동성로 스터디카페' },
  cl3: { thing: '타파스', spot2: '부산대 앞 바' },
  cl6: { thing: '판교 점심 맛집', spot2: '판교역 근처' },
  cl8: { thing: '스페인어 기초 회화', spot2: '동성로 스터디룸' },
  cl11: { thing: '퇴근 후 프리토킹', spot2: '분당 스터디카페' },
};

export const CLUB_EXPR: Record<string, string[]> = {
  '영어': ['You got this!', 'Good job today!', 'What do you recommend?', 'I’ll give it a try!', 'See you next week!'],
  '일본어': ['頑張って！', 'お疲れさまでした！', 'おすすめは何ですか？', 'やってみます！', 'また来週！'],
  '중국어': ['加油！', '辛苦了！', '你推荐什么？', '我试试看！', '下周见！'],
  '스페인어': ['¡Tú puedes!', '¡Buen trabajo!', '¿Qué me recomiendas?', '¡Lo intento!', '¡Hasta la próxima semana!'],
};

export const CLUB_CONTENT: Record<ClubCat, ClubContent> = {
  run: {
    posts: [
      [
        'note',
        'H',
        '12월 정기 모임 일정 · 코스 안내',
        '12월에도 {D}에 모여요. {T} 코스 5km를 같이 뛰고, 끝나면 근처 카페에서 {L}로 20분 이야기해요. 마지막 주는 송년 러닝이라 끝나고 브런치까지 함께해요!',
        '11월 10일',
        12,
        [['A', '송년 러닝 무조건 갑니다'], ['B', '브런치 메뉴 투표해요!']],
      ],
      [
        'rev',
        'H',
        '11/8 정기 모임 후기 · 9명 모두 5km 완주!',
        '바람이 꽤 불었는데 끝까지 다 같이 뛰었어요. 카페에서는 "What keeps you running?"으로 이야기했고, 다음 주 질문은 "Morning person or night owl?"예요. 미리 생각해 와요!',
        '11월 8일',
        14,
        [['A', '다음 주 질문 벌써 고민 중이에요'], ['C', '오늘 페이스 딱 좋았어요']],
      ],
      [
        'rev',
        'A',
        '첫 10km 완주했어요!!',
        '혼자서는 절대 못 했을 거예요. 7km쯤에서 포기하려는데 옆에서 "{E1}" 해 줘서 끝까지 갔어요. 다들 고마워요!',
        '11월 5일',
        18,
        [['H', '진짜 대단해요! 다음 목표는 하프?'], ['C', '저도 언젠가 10km...']],
      ],
      [
        'hi',
        'D',
        '안녕하세요! 러닝 3개월 차예요',
        '5km 겨우 뛰는 초보인데 {L}도 같이 늘었으면 좋겠어요. 페이스 느려도 괜찮을까요?',
        '11월 4일',
        7,
        [['H', '환영해요! 우리 페이스 진짜 느려요 :)'], ['B', '저도 처음엔 걷다 뛰다 했어요']],
      ],
      ['note', 'H', '비 오는 날 규칙', '비 예보가 60% 넘으면 모임 날 아침 6시에 채팅방에 공지해요. 그날은 실내 스트레칭과 카페 수다만 해요. 공지가 없으면 그대로 진행!', '11월 3일', 6, []],
      [
        'rev',
        'C',
        '카페 수다 질문 모음',
        '지금까지 나온 질문들 정리해 봤어요.\nMorning person or night owl?\nWhat’s your comfort food?\nWhere do you want to run abroad?\n다음 질문 아이디어 댓글로 받아요!',
        '10월 30일',
        9,
        [['B', 'What would you do with a free day?'], ['A', '이거 좋아요!']],
      ],
      [
        'rev',
        'B',
        '할로윈 런 사진 올렸어요',
        '코스튬 입고 뛴 사진 사진첩에 올려 뒀어요. 마녀 모자 쓰고 5km 뛴 {Cn}님이 MVP!',
        '10월 31일',
        21,
        [['C', '모자 날아갈 뻔했어요 ㅋㅋ'], ['H', '내년에도 해요']],
      ],
      [
        'hi',
        'B',
        '이사 와서 새로 가입했어요',
        '다른 동네에서 러닝 크루 하다가 이사 왔어요. 동네 친구도 사귀고 {L} 말하기도 늘리고 싶어요. 잘 부탁드려요!',
        '10월 28일',
        8,
        [['H', '환영해요! 코스 금방 익숙해질 거예요']],
      ],
      ['rev', 'D', '처음 참여했는데 너무 좋았어요', '뛰면서 {L}로 말하니까 숨이 두 배로 차더라고요 ㅋㅋ 그래도 끝나고 커피 마시면서 한 이야기가 제일 기억에 남아요.', '10월 25일', 6, []],
    ],
    album: [
      ['run', '11/8 · 5km 완주'],
      ['cafe', '끝나고 카페 수다 20분'],
      ['run', '출발 전 스트레칭'],
      ['trip', '해 뜨는 코스'],
      ['party', '할로윈 런 · 마녀 모자'],
      ['cafe', '이번 주 질문 카드'],
      ['run', '첫 10km 완주 인증'],
      ['trip', '{S} 노을'],
      ['party', '한 달 개근 축하'],
      ['cafe', '비 오는 날 실내 모임'],
      ['run', '반환점 단체 사진'],
      ['trip', '다음 코스 답사'],
    ],
    chat: [
      ['그저께'],
      ['H', '이번 주도 {D} 그대로예요! 출발은 {S}'],
      ['A', '저 이번 주는 10분 늦을 것 같아요 ㅠㅠ'],
      ['H', '괜찮아요, 첫 바퀴 천천히 돌게요'],
      ['B', '물병 하나 남는 거 있으면 빌려주실 분?'],
      ['C', '제가 두 개 챙길게요!'],
      ['어제'],
      ['H', '내일 비 소식 있어서 아침 6시에 다시 공지할게요'],
      ['D', '비 오면 카페만 가는 거죠?'],
      ['H', '네! 실내 스트레칭하고 카페 수다'],
      ['sys', 'C님이 사진 3장을 올렸어요'],
      ['A', '지난주 노을 사진 진짜 예쁘다'],
      ['오늘'],
      ['H', '비 안 와요! 예정대로 진행합니다'],
      ['B', 'Good morning! 저 지금 출발해요'],
      ['C', '{E1}'],
      ['D', '저 5분 늦어요 ㅠㅠ 먼저 출발해 주세요'],
      ['H', 'No worries! 첫 바퀴는 천천히 돌게요'],
      ['A', 'Today’s question: Morning person or night owl?'],
      ['B', 'Definitely a night owl ㅋㅋ'],
      ['C', '{E2}'],
    ],
  },
  book: {
    posts: [
      [
        'note',
        'H',
        '이번 달 읽는 범위 · {T}',
        '이번 달은 {T}을(를) 매주 한 장씩 읽어요. 모임에서는 각자 마음에 든 문장 하나를 {L}로 소리 내어 읽고, 왜 골랐는지 이야기해요. 다 못 읽어 와도 괜찮아요!',
        '11월 10일',
        10,
        [['A', '다 못 읽어도 된다니 마음이 편해요'], ['C', '이번 장 짧아서 좋아요']],
      ],
      [
        'rev',
        'H',
        '3주차 후기 · 한 문장으로 30분',
        '오늘은 한 사람이 고른 문장 하나로 30분 넘게 이야기했어요. 같은 문장인데 다들 다르게 읽은 게 신기했어요. 다음 주는 다음 장까지 읽어 와요!',
        '11월 8일',
        11,
        [['A', '그 문장 저도 밑줄 쳤어요'], ['C', '{L}로 감상 말하는 게 점점 덜 무서워요']],
      ],
      [
        'hi',
        'D',
        '원서는 처음이에요',
        '학교 다닐 때 이후로 {L} 책을 끝까지 읽어 본 적이 없어서 도전해 보고 싶었어요. 사전 찾으면서 천천히 따라갈게요!',
        '11월 6일',
        6,
        [['H', '{T}은(는) 첫 원서로 딱이에요. 환영해요!']],
      ],
      ['rev', 'B', '소리 내어 읽기가 생각보다 좋아요', '혼자 읽을 땐 그냥 넘겼던 문장이 소리 내어 읽으니까 더 오래 남아요. 다음엔 제가 한 단락 맡아 볼게요.', '11월 2일', 7, []],
      [
        'note',
        'H',
        '다음 책 투표',
        '{T} 다음에 읽을 책을 정해요. 후보는 세 권, 다음 모임 전까지 댓글로 투표해 주세요. 제일 많이 나온 책으로 1월부터 시작해요.',
        '10월 30일',
        9,
        [['A', '1번이요!'], ['B', '저는 3번'], ['C', '1번 찬성']],
      ],
      [
        'rev',
        'A',
        '단어장 공유해요',
        '이번 장에서 모르는 단어 정리한 거 사진첩에 올렸어요. 뜻이랑 예문까지 적어 뒀으니 필요한 분 보세요!',
        '10월 27일',
        14,
        [['D', '저 이거 진짜 필요했어요 감사해요'], ['H', '최고예요']],
      ],
      [
        'hi',
        'C',
        '책 좋아하는 직장인이에요',
        '출퇴근 지하철에서 읽을 원서를 찾다가 가입했어요. 혼자 읽으면 자꾸 멈춰서, 같이 읽는 힘을 빌리고 싶어요.',
        '10월 25일',
        5,
        [['H', '같이 읽으면 진짜 끝까지 가요!']],
      ],
      ['rev', 'D', '첫 모임 후기', '긴장했는데 다들 천천히 읽어 주셔서 편했어요. 제가 고른 문장을 말했을 때 다들 고개 끄덕여 줘서 감동...', '10월 22일', 8, []],
    ],
    album: [
      ['book', '이번 주 읽은 장'],
      ['cafe', '모임 장소 · {S}'],
      ['book', '밑줄 친 문장 모음'],
      ['cafe', '끝나고 디저트'],
      ['book', '다음 책 투표'],
      ['party', '시즌 1 마무리'],
      ['book', '단어장 공유'],
      ['cafe', '창가 자리 명당'],
      ['book', '각자 고른 문장 카드'],
      ['party', '생일 축하 케이크'],
      ['trip', '북카페 투어'],
      ['book', '완독 기념 사진'],
    ],
    chat: [
      ['그저께'],
      ['H', '이번 주는 다음 장까지예요! 마음에 든 문장 하나씩 골라 오기'],
      ['A', '이번 장 길어요?'],
      ['H', '짧아요 :) 15분이면 충분해요'],
      ['B', '저 사전 앱 추천해 주실 분'],
      ['C', '저는 그냥 휴대폰 기본 사전 써요'],
      ['어제'],
      ['sys', 'D님이 들어왔어요'],
      ['D', '안녕하세요! 이번 주부터 같이 읽어요'],
      ['H', '환영해요! 지난 장 요약 공지에 있어요'],
      ['A', '단어장 사진첩에 올렸어요'],
      ['오늘'],
      ['H', '오늘 {S}에서 봬요. 창가 자리 잡아 둘게요'],
      ['B', '오늘 문장 벌써 골랐어요'],
      ['C', '저 오늘 고른 문장 너무 짧은데 괜찮죠?'],
      ['H', '짧을수록 좋아요 ㅋㅋ'],
      ['D', '{E4}'],
      ['A', '{E5}'],
    ],
  },
  drama: {
    posts: [
      [
        'note',
        'H',
        '이번 주 장면 · 링크와 대사',
        '이번 주는 {T} 한 장면(3분)을 같이 봐요. 대사는 공지 사진에 올려 뒀어요. 처음엔 자막 켜고, 두 번째부터 끄고 따라 해요.',
        '11월 10일',
        9,
        [['A', '대사 미리 연습해 갈게요']],
      ],
      [
        'rev',
        'H',
        '이번 주 장면 · 회식 거절하는 법',
        '역할을 바꿔 가며 다섯 번씩 따라 했어요. 마지막엔 대본 없이 즉흥으로 이어 가기까지! 다음 주는 사과하는 장면이에요.',
        '11월 8일',
        12,
        [['A', '역할 바꾸니까 진짜 연기하는 기분'], ['B', '이 표현 회사에서 바로 써먹을래요']],
      ],
      ['hi', 'D', '드라마로 공부하는 거 좋아해요', '자막 없이 {T} 보는 게 목표예요! 쉐도잉은 처음이라 많이 배울게요.', '11월 6일', 6, [['H', '목표 좋다! 같이 끝까지 가요']]],
      ['rev', 'B', '쉐도잉 2주 차 후기', '처음엔 속도를 못 따라갔는데 이번 주엔 한 장면을 끝까지 따라 했어요. 녹음해서 들어 보니 확실히 늘었어요.', '11월 2일', 8, []],
      [
        'rev',
        'A',
        '자주 나오는 표현 정리',
        '지금까지 본 장면에서 세 번 이상 나온 표현만 모았어요. "{E4}" 같은 거요. 사진첩에 표로 올려 뒀어요!',
        '10월 30일',
        15,
        [['C', '이거 진짜 유용해요'], ['H', '공지에 고정할게요']],
      ],
      [
        'note',
        'H',
        '연말 상영회 할까요?',
        '12월 마지막 모임은 장면 연습 대신 한 편을 같이 보고 이야기하는 상영회 어때요? 간식은 각자 하나씩! 댓글로 의견 주세요.',
        '10월 28일',
        11,
        [['B', '좋아요!!'], ['D', '팝콘 챙길게요']],
      ],
      ['hi', 'C', '연기 동아리 출신이에요', '학교 다닐 때 연극을 했어서 대사 따라 하는 거 자신 있어요 ㅋㅋ 발음은 자신 없지만요! 잘 부탁드려요.', '10월 25일', 7, [['H', '연기 지도 부탁드려요 ㅋㅋ']]],
      ['rev', 'D', '오늘 처음 녹음해 봤어요', '제 목소리로 대사 듣는 거 진짜 어색했는데, 강사님처럼 다들 칭찬해 줘서 용기 얻었어요.', '10월 22일', 6, []],
    ],
    album: [
      ['party', '오늘의 장면 상영'],
      ['cafe', '대사 카드 만들기'],
      ['book', '표현 노트'],
      ['party', '역할극 리허설'],
      ['cafe', '쉬는 시간'],
      ['trip', '촬영지 이야기'],
      ['book', '자주 나오는 표현 표'],
      ['party', '연말 상영회 준비'],
      ['cafe', '{S} 모임 자리'],
      ['book', '녹음 전후 비교'],
      ['party', '즉흥 연기 타임'],
      ['cafe', '간식 타임'],
    ],
    chat: [
      ['그저께'],
      ['H', '내일 볼 장면 링크 미리 올려요! 3분짜리예요'],
      ['A', '자막 켜고 봐도 돼요?'],
      ['H', '처음엔 켜고, 두 번째부터 꺼 봐요'],
      ['B', '대사 출력해 갈까요?'],
      ['H', '공지 사진으로 보면 돼요'],
      ['어제'],
      ['sys', 'D님이 들어왔어요'],
      ['D', '안녕하세요! 이번 주부터 같이해요'],
      ['C', '환영해요~ 첫날은 듣기만 해도 돼요'],
      ['A', '표현 표 사진첩에 올렸어요'],
      ['오늘'],
      ['B', '오늘 대사 벌써 외웠어요 ㅋㅋ'],
      ['C', '이 부분 억양 어렵네요...'],
      ['H', '오늘 그 부분 다 같이 천천히 해 봐요'],
      ['D', '{E4}'],
      ['A', '{E2}'],
    ],
  },
  food: {
    posts: [
      [
        'note',
        'H',
        '이번 주 예약 · {T}',
        '이번 주는 {S}에서 모여요. 6명으로 예약했어요. 메뉴는 각자 하나씩 {L}로 주문하기! 계산은 각자 해요.',
        '11월 10일',
        10,
        [['A', '메뉴판 미리 볼 수 있어요?'], ['H', '사진 공지에 올렸어요']],
      ],
      [
        'rev',
        'H',
        '메뉴판 정복기 · 주문은 전부 {L}로',
        '이번 주는 각자 한 메뉴씩 {L}로 주문했어요. 직원분이 웃으면서 받아 주셔서 다들 자신감 업! 다음엔 "{E3}" 물어보기에 도전해요.',
        '11월 8일',
        13,
        [['A', '주문 성공했을 때 너무 뿌듯했어요'], ['C', '다음 장소 기대돼요']],
      ],
      ['hi', 'D', '맛있는 거 먹으면서 말하고 싶어요', '책상 앞에서 하는 공부는 오래 못 가더라고요. 먹으면서 이야기하면 더 잘 기억날 것 같아요!', '11월 6일', 6, [['H', '완전 맞는 말이에요. 환영해요!']]],
      ['rev', 'B', '처음 왔는데 메뉴 이름을 다 외웠어요', '메뉴판 단어가 이렇게 쓸모 있을 줄 몰랐어요. 다음 여행 가면 바로 써먹을 거예요.', '11월 2일', 7, []],
      [
        'note',
        'H',
        '다음 장소 추천받아요',
        '{L}로 주문할 수 있는 가게 아시면 댓글로 알려 주세요. 메뉴판에 {L}가 있으면 더 좋아요!',
        '10월 30일',
        8,
        [['C', '역 앞에 새로 생긴 곳 어때요?'], ['A', '저 거기 가 봤는데 좋아요']],
      ],
      ['rev', 'A', '맛 표현 모음', '오늘 배운 맛 표현 정리했어요. 맛있다, 짜다, 담백하다, 또 오고 싶다... 사진첩에 메뉴판이랑 같이 올렸어요.', '10월 27일', 12, [['D', '저장했어요!']]],
      ['hi', 'C', '근처 회사 다녀요', '점심이나 퇴근 후에 가볍게 참여하고 싶어서 가입했어요. 매운 거 잘 먹어요 ㅋㅋ', '10월 25일', 5, [['H', '매운 메뉴 있는 날 꼭 오세요!']]],
      ['rev', 'D', '사장님이랑 대화했어요', '계산할 때 사장님이 {L}로 말 걸어 주셔서 짧게 대화했는데 너무 신기했어요. 이 모임 아니었으면 못 했을 거예요.', '10월 22일', 9, []],
    ],
    album: [
      ['ramen', '오늘의 메뉴'],
      ['cafe', '디저트 타임'],
      ['ramen', '메뉴판 읽기 연습'],
      ['party', '건배!'],
      ['cafe', '2차 카페'],
      ['trip', '다음 장소 답사'],
      ['ramen', '각자 주문한 메뉴'],
      ['party', '생일 축하'],
      ['cafe', '맛 표현 노트'],
      ['ramen', '사장님 추천 메뉴'],
      ['trip', '{S} 골목'],
      ['party', '한 달 기념 회식'],
    ],
    chat: [
      ['그저께'],
      ['H', '이번 주 예약 저녁 7시예요! 6명으로 잡아 뒀어요'],
      ['A', '혹시 한 명 더 가도 돼요?'],
      ['H', '자리 하나 남아요 :) 이름 알려 주세요'],
      ['B', '저 매운 거 못 먹는데 괜찮을까요'],
      ['H', '안 매운 메뉴도 많아요!'],
      ['어제'],
      ['sys', 'C님이 들어왔어요'],
      ['C', '안녕하세요! 내일부터 같이 가요'],
      ['A', '환영해요~'],
      ['H', '메뉴판 사진 공지에 올렸어요'],
      ['오늘'],
      ['C', '오늘 메뉴판 미리 봤어요. 주문 연습 중'],
      ['B', '저 오늘 주문 담당 할게요!'],
      ['D', '{E3}'],
      ['H', '오늘은 그 문장으로 다 같이 물어봐요'],
      ['A', '{E2}'],
    ],
  },
  study: {
    posts: [
      [
        'note',
        'H',
        '이번 달 주제표',
        '이번 달 주제예요.\n1주 · 요즘 빠진 것\n2주 · My worst trip ever\n3주 · 어릴 때 꿈\n4주 · 올해의 나에게 상 주기\n주제마다 2분 이야기를 준비해 오면 좋아요!',
        '11월 10일',
        11,
        [['A', '3주 주제 너무 좋아요'], ['C', '2분 생각보다 길어요 ㅋㅋ']],
      ],
      [
        'rev',
        'H',
        '이번 주 프리토킹 · 요즘 빠진 것',
        '각자 요즘 빠진 걸 2분씩 이야기하고 질문 세 개씩 받았어요. 캠핑, 뜨개질, 보드게임까지! 다음 주 주제는 "My worst trip ever"예요.',
        '11월 8일',
        12,
        [['A', '뜨개질 이야기 너무 웃겼어요 ㅋㅋ'], ['B', '다음 주 주제 할 말 많아요']],
      ],
      ['hi', 'D', '말하기가 제일 약해요', '듣기는 되는데 입이 안 떨어져서 왔어요. 틀려도 계속 말해 볼게요!', '11월 6일', 6, [['H', '그러려고 모인 거예요. 환영해요!']]],
      ['rev', 'B', '짝 바꾸기 진짜 좋네요', '매번 짝을 바꾸니까 같은 이야기도 다르게 하게 돼요. 한 시간이 금방 갔어요.', '11월 2일', 7, []],
      [
        'rev',
        'A',
        '오늘 막혔던 표현 정리',
        '오늘 말하다가 막혔던 표현들 모아서 다 같이 고친 버전으로 정리했어요. 다음 주에 한 번씩 써 보기로 해요!',
        '10월 30일',
        14,
        [['C', '저 이거 출력해서 붙여 놨어요'], ['H', '공지에 고정할게요']],
      ],
      ['note', 'H', '짝 정하는 방법', '매주 들어온 순서대로 짝을 정해요. 늦게 오면 3명 팀으로 들어가요. 말하기가 부담되면 첫 10분은 듣기만 해도 괜찮아요.', '10월 28일', 7, []],
      ['hi', 'C', '퇴근 후 머리 식히러 왔어요', '하루 종일 한국어로만 일하다가 {L}로 이야기하면 머리가 오히려 시원해져요 ㅋㅋ 잘 부탁드려요.', '10월 25일', 5, [['H', '그 맛에 오는 거죠!']]],
      [
        'rev',
        'D',
        '한 달 출석했어요',
        '한 달 동안 한 번도 안 빠졌어요! 처음엔 자기소개도 버벅였는데 이제는 질문도 먼저 해요. "{E4}" 이 말이 제일 많이 늘었어요 ㅋㅋ',
        '10월 22일',
        13,
        [['A', '축하해요!!'], ['H', '개근상 드려야겠다']],
      ],
    ],
    album: [
      ['cafe', '오늘의 주제 카드'],
      ['book', '표현 정리 노트'],
      ['cafe', '짝꿍 토크'],
      ['party', '한 달 출석 축하'],
      ['book', '다음 주 주제 투표'],
      ['trip', '야외 스터디 날'],
      ['cafe', '{S} 모임 자리'],
      ['book', '막혔던 표현 모음'],
      ['party', '주제 발표 시간'],
      ['cafe', '쉬는 시간 간식'],
      ['trip', '산책하며 말하기'],
      ['book', '이번 달 주제표'],
    ],
    chat: [
      ['그저께'],
      ['H', '내일 주제는 "My worst trip ever" 예요! 2분 이야기 준비해 와요'],
      ['A', '최악의 여행... 너무 많은데 ㅋㅋ'],
      ['H', '제일 웃긴 걸로 골라 와요'],
      ['B', '저 오늘 처음 가요! 잘 부탁드려요'],
      ['C', 'Welcome! 편하게 오세요'],
      ['어제'],
      ['sys', 'D님이 들어왔어요'],
      ['D', '안녕하세요! 퇴근하고 바로 갈게요'],
      ['H', '오늘 첫 짝은 D님이랑 저예요 :)'],
      ['A', '막혔던 표현 정리 올렸어요'],
      ['오늘'],
      ['B', '오늘 주제 2분 연습했는데 1분 만에 끝났어요 ㅋㅋ'],
      ['H', '질문 받으면 금방 2분 돼요'],
      ['C', '{E4}'],
      ['D', '{E5}'],
    ],
  },
};

