/**
 * 정기 모임 반복 (당근 모임처럼 매주 · 격주 · 매월, 최대 6번) — 시작 날짜부터 반복 날짜를 날짜순으로 돌려줘요 ('YYYY-MM-DD').
 * - 매주 · 격주: 고른 요일마다. 예) 12월 1일(화)부터 매주 6번 · 화 · 목 · 일 → 18개. 시작 날짜 요일을 안 골랐으면 시작 날짜는 빠져요.
 * - 매월: 시작 날짜의 그 날마다 (31일처럼 없는 달은 그 달 마지막 날).
 * 화면 컴포넌트를 불러오지 않아요 (jest 가 깨지지 않게).
 */

export type RepeatKind = 'weekly' | 'biweekly' | 'monthly';

/** 반복 횟수 최대 (당근 모임 6개) */
export const REPEAT_MAX_TIMES = 6;
/** 한 번에 만들 수 있는 회차 수 — 매주 6번 × 주 3일 (서버도 같아요) */
export const REPEAT_MAX_TOTAL = 18;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** start('YYYY-MM-DD') 부터 times 번 반복한 날짜 — weekdays(0=일 … 6=토)는 매주 · 격주만 */
export function repeatDates(start: string, kind: RepeatKind, weekdays: number[], times: number): string[] {
  if (!start || times < 1) return [];
  const s = new Date(start + 'T00:00');
  if (kind === 'monthly') {
    const out: string[] = [];
    for (let i = 0; i < times; i++) {
      const last = new Date(s.getFullYear(), s.getMonth() + i + 1, 0).getDate();
      out.push(ymd(new Date(s.getFullYear(), s.getMonth() + i, Math.min(s.getDate(), last))));
    }
    return out;
  }
  if (!weekdays.length) return [];
  const step = kind === 'biweekly' ? 2 : 1;
  const out: string[] = [];
  const d = new Date(s);
  for (let i = 0; i < times * step * 7; i++) {
    // 격주: 시작 주부터 한 주 걸러 (시작 날짜 기준 7일 묶음)
    if (Math.floor(i / 7) % step === 0 && weekdays.includes(d.getDay())) out.push(ymd(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}
