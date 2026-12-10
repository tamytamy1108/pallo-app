/**
 * 날짜 문자열 유틸 — 서버가 주고받는 날짜 모양('YYYY-MM-DD', 기기 날짜 기준)으로 바꿔요.
 * 화면 표시용 모양(M.DD · 요일 등)은 각 화면 규칙(attendance upcomingOf · data/account ymd)을 따라요.
 */

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 기기 날짜 'YYYY-MM-DD' (toISOString 은 UTC 라 KST 새벽에 하루 밀려요 — 쓰지 않아요) */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** from(기본 지금)에서 n일 뒤 기기 날짜 'YYYY-MM-DD' — 음수면 지난 날 */
export const isoDayAfter = (n: number, from: Date = new Date()) =>
  isoDay(new Date(from.getFullYear(), from.getMonth(), from.getDate() + n));
