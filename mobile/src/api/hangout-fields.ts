/**
 * 번개 열기 폼의 나머지 칸 (서버 v2 — 끝 시간 · 상세 주소 · 포스터 · 카드 · 정원 무관) ↔ 화면 번개(data/meet Meet).
 * 라운지 카드(HangoutLoungeCardResponse) · 상세(HangoutV2DetailResponse) · 번개 열기 본문이 같이 써요.
 * 화면 컴포넌트는 불러오지 않아요 (jest 가 깨지지 않게).
 */
import { NO_LIMIT, WEEK, type Meet } from '@/data/meet';
import { cardWordsOf, knownDesign, type MadeCard } from '@/data/poster-colors';

/** 서버 정원 무관 (Capacity.UNLIMITED) — 화면은 NO_LIMIT(0) */
export const SERVER_NO_LIMIT = -1;

/** 서버 카드 — EventCardRequest · EventCardResponse */
export type HangoutCardValue = { color: string; words: string[]; design: string | null };

/** 라운지 카드에 더해진 칸 (예전 응답 · 가짜 서버엔 없을 수 있어요) */
export type HangoutCardExtras = {
  /** 'HH:mm:ss' · 자정까지면 '00:00:00' */
  meetEndTime?: string | null;
  /** 대표 포스터 사진 (0번) */
  coverPath?: string | null;
  card?: HangoutCardValue | null;
};

/** 상세에 더해진 칸 */
export type HangoutDetailExtras = {
  meetEndTime?: string | null;
  /** 직접 적은 상세 주소 — 호스트 · 확정 참여자에게만 와요 */
  placeDetail?: string | null;
  /** 포스터 전체 (0번 대표) */
  photoPaths?: string[];
  card?: HangoutCardValue | null;
};

/** 서버 정원 → 화면 정원 (-1 = 무관 → NO_LIMIT) */
export const capOfServer = (max: number) => (max < 0 ? NO_LIMIT : max);
/** 화면 정원 → 서버 정원 (NO_LIMIT → -1) */
export const capToServer = (max: number) => (max === NO_LIMIT ? SERVER_NO_LIMIT : max);

/** 화면 끝 시간 'HH:mm' → 서버 'HH:mm' (자정 '24:00' → '00:00') */
export const endToServer = (t: string) => (t === '24:00' ? '00:00' : t);
/** 서버 끝 시간 'HH:mm:ss' → 화면 'HH:mm' (자정 '00:00' → '24:00') */
export const endOfServer = (t: string) => (t.startsWith('00:00') ? '24:00' : t.slice(0, 5));

export const cardToServer = (c: MadeCard | undefined): HangoutCardValue | null => (c ? { color: c.color, words: c.words, design: c.design ?? null } : null);
const cardOfServer = (c: HangoutCardValue): MadeCard => ({ color: c.color, words: cardWordsOf(c.words), design: knownDesign(c.design) });

/** 'YYYY-MM-DD' + 시작 'HH:mm:ss' + 끝 → wd('금 20:00~22:00') */
function wdWithEnd(date: string, start: string, end: string) {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEK[new Date(y, m - 1, d).getDay()]} ${start.slice(0, 5)}~${endOfServer(end)}`;
}

/** 더해진 칸 → 화면 번개 칸 (없는 칸은 덮지 않아요) */
export function meetExtrasOf(x: HangoutCardExtras & HangoutDetailExtras, date: string, start: string): Partial<Meet> {
  const out: Partial<Meet> = {};
  if (x.meetEndTime) out.wd = wdWithEnd(date, start, x.meetEndTime);
  if (x.card) out.card = cardOfServer(x.card);
  if (x.photoPaths) out.posters = x.photoPaths.length ? x.photoPaths : undefined;
  else if (x.coverPath) out.posters = [x.coverPath];
  if (x.placeDetail) out.addr2 = x.placeDetail;
  return out;
}
