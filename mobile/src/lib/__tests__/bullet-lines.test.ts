import { bulletClean, bulletFocus, bulletize, bulletTyped } from '../bullet-lines';

/* 챌린지 소개 '한 줄에 하나씩' — 치는 중엔 글을 안 바꿔요 (한글 조합이 깨져 '• ㅇ아침' 이 됐어요 · 2026-12-07) */
describe('줄 앞 점 칸 (bullet-lines)', () => {
  it('빈 칸을 누르면 첫 줄 점을 미리', () => {
    expect(bulletFocus('')).toBe('• ');
    expect(bulletFocus('• 아침')).toBe('• 아침');
  });
  it.each([
    ['조합 중 자모는 그대로 (점이 이미 있어요)', '• ', '• ㅇ', '• ㅇ'],
    ['줄 끝에서 Enter → 다음 줄 점을 미리', '• 아침', '• 아침\n', '• 아침\n• '],
    ['가운데 줄 바꿈은 그대로 (떠날 때 정리)', '• 아침운동', '• 아침\n운동', '• 아침\n운동'],
    ['붙여 넣은 여러 줄은 그대로 (떠날 때 정리)', '', '아침\n운동', '아침\n운동'],
  ])('%s', (_, prev, typed, want) => {
    expect(bulletTyped(prev, typed)).toBe(want);
  });
  it.each([
    ['점만 있는 줄은 빼요', '• 아침\n• ', '• 아침'],
    ['붙여 넣은 줄에 점', '아침\n- 운동\n* 독서', '• 아침\n• 운동\n• 독서'],
    ['아무것도 안 적었으면 빈 글', '• ', ''],
  ])('떠날 때 · 올릴 때: %s', (_, v, want) => {
    expect(bulletClean(v)).toBe(want);
  });
  it('bulletize 는 예전과 같아요', () => {
    expect(bulletize('아침\n\n• 운동')).toBe('• 아침\n\n• 운동');
  });
});
