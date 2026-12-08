/** 이을 수 있는 조각 — 빈 글자 · null · undefined · false 는 빼요 */
export type DotPart = string | number | null | undefined | false;

/**
 * 한 줄 문구를 ' · ' 로 이어요. 빈 조각은 빼서, 문구 앞 · 끝에 점이 남거나 점이 두 번 겹치지 않아요
 * (2026-12-08 사용자 '문구 끝에 점 안 오게 통일' — 동아리 머리줄 '테스트 · 서울 · 멤버 2명 ·').
 * 예) joinDots('강남', '', '멤버 2명') → '강남 · 멤버 2명'
 */
export const joinDots = (...parts: DotPart[]) =>
  parts
    .map((p) => (p == null || p === false ? '' : String(p).trim()))
    .filter(Boolean)
    .join(' · ');
