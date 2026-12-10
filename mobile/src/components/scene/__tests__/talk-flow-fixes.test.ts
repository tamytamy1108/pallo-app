/**
 * AI 미션 대화 테스트 앱 고침 (2026-12-10): 직원 말 한 번만 읽기 · 관사 없는 '자연스럽게 말하기' 막기.
 */
import { levelUp } from '@/components/lesson/level-up';

import { bareNounAfterLike, sceneNatural, staffReadKey } from '../talk-grade';

describe('staffReadKey — 직원 말을 한 번만 읽어요', () => {
  it('내 말 · 반응이 뒤에 붙어도 열쇠가 그대로라 앞 질문을 다시 읽지 않아요', () => {
    const before = [{ who: 'staff' }];
    const answered = [{ who: 'staff' }, { who: 'me' }, { who: 'react' }];
    expect(staffReadKey(answered)).toBe(staffReadKey(before));
  });
  it('새 직원 말이 붙으면 열쇠가 바뀌어요 (다시 묻기도)', () => {
    expect(staffReadKey([{ who: 'staff' }, { who: 'me' }, { who: 'react' }, { who: 'staff' }])).toBe(3);
    expect(staffReadKey([{ who: 'me' }])).toBe(-1);
  });
});

describe('자연스럽게 말하기 규칙은 여전히 틀린 문장을 내지 않아요', () => {
  it("'I want window seat' → 'I'd like window seat.' 를 내지 않아요 (셀 수 있는 낱말은 관사를 채우고, 모르는 낱말은 안 다듬어요)", () => {
    expect(sceneNatural('I want window seat')).toBe("I'd like a window seat.");
    expect(sceneNatural('I want qwzx thing')).toBeNull();
    const up = levelUp('I want window seat', 'I want window seat', ['Can I have a window seat?']);
    expect(up?.text).not.toBe("I'd like window seat.");
  });
  it('관사 · 복수 · 셀 수 없는 것 · to 는 그대로 다듬어요', () => {
    expect(sceneNatural('I want a window seat')).toBe("I'd like a window seat.");
    expect(sceneNatural('I want two tickets')).toBe("I'd like two tickets.");
    expect(sceneNatural('I want oat milk')).toBe("I'd like oat milk.");
    expect(sceneNatural('I want to check in')).toBe("I'd like to check in.");
    expect(sceneNatural('can i have some water')).toBe('Could I have some water?');
  });
  it('bareNounAfterLike', () => {
    expect(bareNounAfterLike("I'd like window seat.")).toBe(true);
    expect(bareNounAfterLike("I'd like late check-out")).toBe(true);
    expect(bareNounAfterLike("I'd like towels")).toBe(false);
    expect(bareNounAfterLike("I'd like coffee, please")).toBe(false);
    expect(bareNounAfterLike('Could I get it to go?')).toBe(false);
  });
});
