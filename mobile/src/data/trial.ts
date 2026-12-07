/**
 * 휴대폰 번호 확인 · 꾸미기 (체험 예약 · 지점 연동 요청 · 휴대폰 로그인).
 * 체험 지점 · 시간표는 components/onboarding/branch-sheet · trial-slots 에 있어요.
 * 맞는 API: docs/appendix/api-inventory.md — 47 `POST /trial-bookings` · 48 `GET /trial-slots?branch=&date=`
 */

/** 01012345678 → 010-1234-5678 */
/** 숫자만 — 국가 번호(+82 10-…)로 들어오면 010… 으로 (아이폰 자동 채우기 · 2026-12-07 점검) */
export const phoneDigits = (v: string) => {
  const d = v.replace(/[^0-9]/g, '');
  return /^82(10\d{7,8})$/.test(d) ? `0${d.slice(2)}` : d;
};
/** 입력 칸 글: +82 로 시작하면 0 으로 바꾸고 숫자 · '-' 만 */
export const phoneTyped = (v: string) => v.trim().replace(/^\+82[\s-]*/, '0').replace(/[^0-9-]/g, '');
export const isPhone = (v: string) => /^01\d{8,9}$/.test(phoneDigits(v));
export const formatPhone = (v: string) => phoneDigits(v).replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
