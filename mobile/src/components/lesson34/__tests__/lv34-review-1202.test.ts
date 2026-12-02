/** Lv.3 · 4 점검 고치기 (2026-12-02) — 교정 규칙이 맞는 영어를 틀리게 고치지 않아요 · 엉터리 글 거르기 · SAY IT BETTER 핵심 구 */
import { LV3_101 } from '@/data/lesson34-lv3';
import { LV4_101, LV4_HW } from '@/data/lesson34-lv4';
import { STEPS34 } from '@/data/lessons34';
import { aiFix, fullPhraseRe, notEnglish } from '../text';

const fixed = (v: string) => aiFix(v, LV3_101.live).text;

describe('AI 대화 교정 규칙', () => {
  it.each(['I try to make it work.', 'Let it go.', 'Does she like it?', 'I saw it happen.', 'I had had enough.', 'I think that that is true.', 'It was a one-hour commute.', 'She has a European passport.'])('맞는 문장은 그대로: %s', (v) => {
    expect(fixed(v)).toBe(v);
  });
  it('고칠 곳은 고쳐요', () => {
    expect(fixed('She like coffee.')).toBe('She likes coffee.');
    expect(fixed('I ate a apple.')).toBe('I ate an apple.');
  });
});

describe('Lv.3 습관 교정 (LIVE)', () => {
  it('3인칭 동사 끝 -es · -ies', () => {
    expect(fixed('He’s usually going to the gym.')).toMatch(/He usually goes to the gym/);
    expect(fixed('She is often watching TV.')).toMatch(/She often watches TV/);
    expect(fixed('He is usually studying at night.')).toMatch(/He usually studies at night/);
  });
  it('맞는 진행형 · 현재형은 그대로', () => {
    for (const v of ['I’m always running late.', 'I work from home these days.']) expect(fixed(v)).toBe(v.replace(/’/g, "'"));
  });
});

describe('엉터리 글 거르기', () => {
  it('자판 두드리기는 junk · 진짜 답은 통과', () => {
    expect(notEnglish('asdf qwer zxcv uiop')).toBe('junk');
    expect(notEnglish('I like running clubs because they are fun.')).toBeNull();
    expect(notEnglish('Netflix')).toBeNull();
  });
});

describe('Lv.4 SAY IT BETTER 핵심 구', () => {
  const all = [...LV4_HW.better, ...LV4_101.better];
  it('업그레이드 문장은 모두 자기 핵심 구에 맞아요', () => {
    for (const [, up, , core] of all) expect(new RegExp(core ?? '$^', 'i').test(up.replace(/’/g, "'"))).toBe(true);
  });
  it('꼴이 바뀌어도 맞고, 엉뚱한 말은 안 맞아요', () => {
    const re = (k: number) => new RegExp(LV4_HW.better[k][3] ?? '$^', 'i');
    expect(re(1).test("That song is on everyone's lips.")).toBe(true);
    expect(re(2).test('Old houses give me the creeps.')).toBe(true);
    expect(re(2).test('It gave me the chance to travel.')).toBe(false);
    expect(re(3).test('He holds up a sign.')).toBe(false);
    expect(new RegExp(LV4_101.better[3][3] ?? '$^', 'i').test('I put my whole life on hold.')).toBe(true);
  });
});

describe('Lv.4 콘텐츠', () => {
  it('즉흥 스피치 토픽이 회차마다 있어요', () => {
    expect(LV4_HW.roulette?.length).toBeGreaterThan(0);
    expect(LV4_101.roulette?.length).toBeGreaterThan(0);
  });
  it('다시 꺼내기 문장마다 그 표현이 들어 있어요', () => {
    for (const U of [LV4_HW, LV4_101]) U.recall?.forEach((ex, j) => expect(fullPhraseRe(U.key[j][0]).test(ex)).toBe(true));
  });
  it('단계 설명이 화면과 같아요', () => {
    expect(STEPS34[4].main.find((s) => s.id === 'free2')?.d).toContain('질문 3개');
    expect(STEPS34[4].post.find((s) => s.id === 'final')?.t).not.toContain('룰렛');
  });
});
