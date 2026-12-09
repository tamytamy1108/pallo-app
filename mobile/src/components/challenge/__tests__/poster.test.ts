import { CH_PW, chCatOfCode, cleanChallengeCardWord, plainPosterFit } from '@/data/challenge';
import { posterLineWidth } from '@/lib/script-fonts';

// 글꼴 파일은 대역 (폭 계산만 봐요 · jest.mock 은 import 보다 먼저 돌아요)
jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: () => 'System' }) }));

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
      const longest = Math.max(...words.split('\n').map((l) => posterLineWidth(l, 'unbounded')));
      expect(fontSize * 1.05 * lines).toBeLessThanOrEqual(room + 0.01);
      expect(fontSize * longest).toBeLessThanOrEqual(room);
    }
  });

  // 폰에서 찾은 것 (2026-12-07): 디자인 모르는 카드 · 이름 포스터가 42 · 58 칸에서 'MY CHALL…' · 'TAKE THE…' 로 잘렸어요 (글자 수로만 폭을 셌어요)
  it.each([42, 58, 96])('칸 %ipx: 넓은 글자(W · M) · 긴 이름도 잰 폭으로 칸 안에', (size) => {
    for (const words of ['WWWWWWWWW\nMMMMMMMMM', 'MY\nCHALLENGE', 'TAKE THE\nSTAGE EVERY DAY', 'SPEAK ENGLISH\nWITH CONFIDENCE', '가나다라마바사아자차카타\n하하하하하하하하하하하하', 'ありがとう\nございます']) {
      const { inset, fontSize } = plainPosterFit(words, size);
      const longest = Math.max(...words.split('\n').map((l) => posterLineWidth(l, 'unbounded')));
      expect(fontSize * longest).toBeLessThanOrEqual(size - inset * 2 - 4);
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

describe('챌린지 카드 문구 칸 (cleanChallengeCardWord)', () => {
  it.each([
    ['스페인어 글자도 받아요 (소문자는 대문자로)', '¡vamos! año éxito', '¡VAMOS! AÑO ÉXITO'],
    ['물음표 짝', '¿listos?', '¿LISTOS?'],
    ['영어 · 숫자는 그대로', 'walk 30 min', 'WALK 30 MIN'],
    ['한글 · 일본어 · 한자도 받아요 (2026-12-09)', '매일 walk 日本ごはん', '매일 WALK 日本ごはん'],
    ['한글 치는 중 낱자도 받아요 (조합이 되게)', 'ㄱㅏ각', 'ㄱㅏ각'],
    ['이모지는 빼요', '걷기🔥', '걷기'],
    ['일본어 자판으로 치는 중: 줄 끝 읽기 로마자는 그대로 (あS 가 되면 변환이 안 돼요)', 'go 朝ごはn', 'GO 朝ごはn'],
    ['안드로이드 전각 로마자 읽기도 그대로', 'あさごはんｄ', 'あさごはんｄ'],
    ['가나가 없는 줄 끝 로마자는 대문자로', 'ごはん walk', 'ごはん WALK'],
  ])('%s', (_, input, want) => {
    expect(cleanChallengeCardWord(input)).toBe(want);
  });

  it('칸을 떠날 때(done)는 남은 읽기 로마자도 대문자로 · 전각은 빼요', () => {
    expect(cleanChallengeCardWord('ごはんwalk', true)).toBe('ごはんWALK');
    expect(cleanChallengeCardWord('あさごはんｄ', true)).toBe('あさごはん');
  });

  it('일본어 반복 부호 · 문장부호도 받아요 (日々 가 日 로 바뀌었어요 · 리뷰 2026-12-09)', () => {
    expect(cleanChallengeCardWord('日々、人々。', true)).toBe('日々、人々。');
    expect(cleanChallengeCardWord('〆切')).toBe('〆切');
  });
});

describe('작은 칸은 만든 카드 첫 줄만 (smallCardWords · 2026-12-07)', () => {
  // cover.tsx 는 그림 부품을 불러와서, 줄 고르기만 따로 봐요
  const { smallCardWords, SMALL_CARD_MAX } = jest.requireActual<typeof import('@/components/challenge/cover')>('@/components/challenge/cover');
  it.each([
    ['순위 · 찜 · 마이 42: 첫 줄만', ['WALK', '30 MIN'], 42, ['WALK']],
    ['상세 58: 첫 줄만', ['¡VAMOS!', 'AÑO'], 58, ['¡VAMOS!']],
    ['챌린지 카드 96: 두 줄 그대로', ['WALK', '30 MIN'], 96, ['WALK', '30 MIN']],
    ['한 줄 카드는 그대로', ['READ'], 42, ['READ']],
    // 문구를 안 적고 연 자유 챌린지는 예시(MY / CHAL / LENGE)가 카드로 올라가요 — 'MY' 만 남지 않게 다 그려요
    ['세 줄 예시 문구는 다', CH_PW.free.split('\n'), 42, ['MY', 'CHAL', 'LENGE']],
  ])('%s', (_, words, size, want) => {
    expect(smallCardWords(words, size)).toEqual(want);
  });
  it('기준은 60 (동아리 썸네일 크기)', () => expect(SMALL_CARD_MAX).toBe(60));
});

describe('서버 카드 문구가 이상해도 멈추지 않아요 (2026-12-07 점검)', () => {
  const { cardWordsOf, fillWords } = jest.requireActual<typeof import('@/data/poster-colors')>('@/data/poster-colors');
  it.each([
    ['null', null, []],
    ['배열 아님', 'WALK', []],
    ['줄에 null', ['WALK', null], ['WALK', '']],
    ['그대로', ['WALK', '30 MIN'], ['WALK', '30 MIN']],
  ])('%s', (_, words, want) => {
    expect(cardWordsOf(words)).toEqual(want);
  });
  it('문구 null 카드를 그대로 올려도 예시 글자로 채워요 (제목만 고치고 올리기)', () => {
    const card = { color: '#FFE200', words: null as unknown as string[], design: 'stripe' as const };
    expect(fillWords(card, ['NEW', 'EVENT'])?.words).toEqual(['NEW', 'EVENT']);
  });
});
