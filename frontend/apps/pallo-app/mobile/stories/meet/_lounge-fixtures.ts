/**
 * 라운지 '번개 · 동아리' 탭 스토리용 서버 응답 (api/meet-lounge MeetLoungeResponse · HangoutCard · ClubRow 모양 그대로).
 * `parameters.queries` 로 캐시를 미리 채워서 가짜 서버 없이 상태마다 같은 화면이 나와요. 날짜는 오늘 기준으로 만들어요.
 */
import type { ClubCategoryCount, ClubRow, HangoutCard, MeetLoungeParams, MeetLoungeResponse } from '@/api/meet-lounge';
import { queryKeys } from '@/api/queries';
import { REGION_CODE, REGIONS } from '@/data/meet';

const DAY_MS = 24 * 60 * 60 * 1000;
const ymd = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * DAY_MS);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 서버 CLUB_CATEGORY 마스터데이터 모양 */
export const CATS: Omit<ClubCategoryCount, 'count'>[] = [
  { code: 'SPORTS', label: '운동 · 스포츠' },
  { code: 'STUDY_LANGUAGE', label: '공부 · 언어' },
  { code: 'CULTURE', label: '문화 · 예술' },
  { code: 'HOBBY_CRAFT', label: '취미 · 공예' },
  { code: 'ETC', label: '기타' },
];
const LABEL = Object.fromEntries(CATS.map((c) => [c.code, c.label]));

type CardIn = Partial<HangoutCard> & { id: string; title: string };

/** 번개 카드 (기본: 사흘 뒤 19:30 · 서울 · 미참여 · 5/8) */
export function hangout(c: CardIn & { inDays?: number }): HangoutCard {
  const { inDays = 3, ...rest } = c;
  return {
    branchCode: 'YDP',
    branchName: '영등포점',
    placeName: null,
    area: '서울 영등포구 · 영등포역 근처',
    region: 'SEOUL',
    meetDate: ymd(inDays),
    meetTime: '19:30:00',
    hostCode: 'h1',
    hostNickname: '지우',
    participantCount: 5,
    maxCapacity: 8,
    fee: null,
    recruitClosed: false,
    full: false,
    past: inDays < 0,
    viewerRole: 'NONE',
    ...rest,
  };
}

type RowIn = Partial<ClubRow> & { id: string; name: string };

/** 동아리 줄 (기본: 공부 · 언어 · 영등포점 · 지역 전체 · 멤버 12) */
export function club(r: RowIn): ClubRow {
  const categoryCode = r.categoryCode ?? 'STUDY_LANGUAGE';
  return {
    emoji: null,
    categoryLabel: LABEL[categoryCode] ?? categoryCode,
    tagline: '매주 영어로 수다 떨어요',
    branchCode: 'YDP',
    branchName: '영등포점',
    region: null,
    memberCount: 12,
    maxMembers: 20,
    imagePath: null,
    thumbnailPath: null,
    lastPostAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    fresh: false,
    viewerRole: 'NONE',
    ...r,
    categoryCode,
  };
}

/** 카드 · 동아리를 서버처럼 나눠요 — 다가오는(닫힘은 뒤) · 지난 · 지도 숫자 · 카테고리 숫자 · 첫 쪽 5개 */
export function meetLounge(cards: HangoutCard[], clubs: ClubRow[]): MeetLoungeResponse {
  const upcoming = cards.filter((c) => !c.past).sort((a, b) => Number(a.recruitClosed) - Number(b.recruitClosed) || (a.meetDate + a.meetTime).localeCompare(b.meetDate + b.meetTime));
  const past = cards.filter((c) => c.past).sort((a, b) => (b.meetDate + b.meetTime).localeCompare(a.meetDate + a.meetTime));
  const open = upcoming.filter((c) => !c.recruitClosed);
  return {
    counts: { meet: open.length, club: clubs.length },
    map: REGIONS.map(([r]) => ({ region: REGION_CODE[r], meet: open.filter((c) => c.region === REGION_CODE[r]).length, club: clubs.filter((c) => c.region === REGION_CODE[r]).length })),
    hangouts: { upcoming, past, openCount: open.length },
    clubs: { categories: CATS.map((k) => ({ ...k, count: clubs.filter((c) => c.categoryCode === k.code).length })), total: clubs.length, items: clubs.slice(0, 5) },
  };
}

/** 라운지 '전체' 지점 · 전 지역 요청 값 (MeetTab args branch '전체') */
export const ALL_PARAMS: MeetLoungeParams = { branchCodes: [], branchNames: [], region: null };

/** `parameters.queries` — 탭 첫 화면 */
export const seedLounge = (data: MeetLoungeResponse, p: MeetLoungeParams = ALL_PARAMS): [readonly unknown[], unknown][] => [[queryKeys.meetLounge(p), data]];

// ---- 예시 ----
export const CARDS = {
  today: hangout({ id: 'h-1', title: '오늘 저녁 영어 산책', inDays: 0, viewerRole: 'MEMBER', placeName: '카페 온도', participantCount: 6 }),
  tomorrow: hangout({ id: 'h-2', title: '내일 점심 영어 수다', inDays: 1, participantCount: 8, full: true }),
  busan: hangout({ id: 'h-3', title: '광안리 바다 산책', inDays: 3, region: 'BUSAN', branchName: '부산 수영점', area: '부산 수영구 · 광안역 근처' }),
  incheon: hangout({ id: 'h-4', title: '송도 센트럴파크 피크닉', inDays: 4, region: 'INCHEON', branchName: '인천 송도점', area: '인천 연수구 · 센트럴파크역 근처', viewerRole: 'PENDING' }),
  mine: hangout({ id: 'h-5', title: '내가 연 번개 (닫음)', inDays: 5, viewerRole: 'HOST', recruitClosed: true, placeName: '스터디룸 B', hostNickname: '태미' }),
  noRegion: hangout({ id: 'h-6', title: '온라인 영어 수다', inDays: 2, region: null, area: '장소 미정' }),
  past: hangout({ id: 'h-7', title: '지난주 북토크', inDays: -6, viewerRole: 'MEMBER', placeName: '책방 숲' }),
};

export const CLUB_ROWS = [
  club({ id: 'c-1', name: '영어 원서 북클럽', categoryCode: 'CULTURE', viewerRole: 'MEMBER', region: 'SEOUL' }),
  club({ id: 'c-2', name: '한강 러닝 크루', categoryCode: 'SPORTS', memberCount: 34, maxMembers: null, region: 'SEOUL' }),
  club({ id: 'c-3', name: '새로 만든 회화 모임', fresh: true, lastPostAt: null, viewerRole: 'HOST' }),
  club({ id: 'c-4', name: '부산 바다 수영', categoryCode: 'SPORTS', region: 'BUSAN', branchName: '부산 수영점' }),
  club({ id: 'c-5', name: '뜨개질 수다방', categoryCode: 'HOBBY_CRAFT', lastPostAt: new Date(Date.now() - 2 * DAY_MS).toISOString() }),
  club({ id: 'c-6', name: '광주 영화 모임', categoryCode: 'CULTURE', region: 'GWANGJU', branchName: '광주 상무점' }),
  club({ id: 'c-7', name: '모르는 분류 동아리', categoryCode: 'NEW_KIND', categoryLabel: '새 분류' }),
];
