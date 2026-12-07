import { CH_PW, chCatOfCode, plainPosterFit } from '@/data/challenge';

/*
 * 폰에서 찾은 것 (2026-12-07): 라운지 챌린지 카드 · 핫한 챌린지 네모 칸에 'MY / CHA…' 만 보이고 셋째 줄이 비쳤어요.
 * 서버 목록 응답에는 만든 카드(card)가 없어서 분류 기본 포스터(components/challenge/cover PlainPoster)가 그려지는데,
 * 운동(EXERCISE)이 '자유' 문구(MY / CHAL / LENGE · 세 줄)로 떨어지고, 포스터가 두 줄까지만 그렸어요.
 * 화면에서 실제로 안 잘리는지는 scripts/qa 시나리오 story-challenge-server-poster 가 봐요.
 */
describe('챌린지 기본 포스터 (무늬 없는 포스터)', () => {
  it('문구 줄 수만큼 다 그려요 (세 줄 → 세 줄)', () => {
    expect(CH_PW.free.split('\n')).toHaveLength(3);
    expect(plainPosterFit(CH_PW.free, 96).lines).toBe(3);
    expect(plainPosterFit(CH_PW.move, 96).lines).toBe(2);
  });

  it.each([42, 58, 96, 112])('칸 %ipx: 모든 줄이 칸 높이 · 가장 긴 줄이 칸 폭 안에', (size) => {
    for (const words of Object.values(CH_PW)) {
      const { inset, lines, fontSize } = plainPosterFit(words, size);
      const room = size - inset * 2;
      const longest = Math.max(...words.split('\n').map((l) => l.length));
      expect(fontSize * 1.05 * lines).toBeLessThanOrEqual(room + 0.01);
      expect(fontSize * longest).toBeLessThanOrEqual(room);
    }
  });

  it('서버 분류 코드 → 그 분류 포스터 (운동은 MOVE DAILY · 습관은 STUDY HABIT)', () => {
    expect(chCatOfCode('EXERCISE')).toBe('move');
    expect(chCatOfCode('HABIT')).toBe('habit');
    expect(chCatOfCode('LANGUAGE')).toBe('study');
    expect(chCatOfCode('READING')).toBe('free');
    expect(chCatOfCode('health')).toBe('health');
    expect(chCatOfCode('모르는분류')).toBe('free');
  });
});
