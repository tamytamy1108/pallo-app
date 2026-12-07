/**
 * 지도 아래 카드가 떠 있는 탭 바에 가리면 화면을 얼마나 올릴지 (사용자 요청 2026-12-07)
 */
import { REVEAL_GAP, revealOffset } from '../reveal';

describe('revealOffset', () => {
  const barTop = 656; // 창 730 − 탭 바 아래 12 − 탭 바 62
  test('카드 아래 끝이 탭 바 위 끝 − 12 보다 위면 그대로', () => {
    expect(revealOffset(barTop - REVEAL_GAP, barTop)).toBe(0);
    expect(revealOffset(400, barTop)).toBe(0);
  });
  test('가리면 그만큼(+12) 올려요', () => {
    expect(revealOffset(663, barTop)).toBe(663 - (barTop - REVEAL_GAP));
    expect(revealOffset(700.2, barTop)).toBe(57);
  });
});
