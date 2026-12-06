/**
 * 알아볼 수 없는 답 · 대화 채점 규칙 (2026-12-04 상황 맵 AI 대화에서 장난 글자에 아무 교정이 없던 일 뒤로 모든 화면 공통).
 * 영어 notEnglish · 일본어 notJapanese → unreadable 하나로 모든 자유 답 화면이 같은 규칙을 써요.
 */
import { localBetter } from '@/api/ai';
import { naturalOf } from '@/components/lesson34/text';
import { fixJa, notJapanese } from '../ja-fix';
import { checkKeyword, fixedText, fixSentence, gradeTalk, notEnglish, unreadable } from '../words';

describe('영어: 알아볼 수 없는 답', () => {
  test.each(['ejfhajhdjkahdjk', 'sdkfjsldkfj', 'hahahaha', 'asdf qwer zxcv', 'ejfhajhdjk sdkfjh qwlekj'])('%s → junk', (v) => {
    expect(notEnglish(v)).toBe('junk');
  });
  test('한국어는 ko', () => expect(notEnglish('하남데스')).toBe('ko'));
  test.each(['Yes', 'window', 'strengths', 'I wnat a windw seat', 'Glass', 'shall'])('%s → 영어로 봐요', (v) => {
    expect(notEnglish(v)).toBeNull();
  });
});

describe('일본어: 알아볼 수 없는 답', () => {
  test.each(['はは', 'ははははは', 'ふふふ', 'www', '笑', 'あああ', 'asdf'])('%s → junk', (v) => expect(notJapanese(v)).toBe('junk'));
  test('한국어는 ko', () => expect(notJapanese('하남데스 하남데스')).toBe('ko'));
  test.each(['すごよ', 'うん', '窓側の席をお願いします。', 'わたしわ学生です'])('%s → 일본어로 봐요', (v) => expect(notJapanese(v)).toBeNull());
  test('unreadable 은 대화 언어로 골라요', () => {
    expect(unreadable('하남데스', true)).toBe('ko');
    expect(unreadable('ははは', true)).toBe('junk');
    expect(unreadable('hahaha')).toBe('junk');
  });
});

describe('레슨 대화 채점 gradeTalk', () => {
  test('세 낱말 장난 글자는 약한 답 (예전엔 ok · I see.)', () => {
    expect(gradeTalk('ejfhajhdjk sdkfjh qwlekj', [])).toMatchObject({ k: 'weak', why: '영어 문장으로 답해 볼까요?' });
    expect(gradeTalk('asdf qwer zxcv', []).k).toBe('weak');
  });
  test('일본어 대화: 다섯 글자 웃음도 약한 답 · 한국어엔 일본어로 답하라고 (예전엔 영어로)', () => {
    expect(gradeTalk('ははははは', [], true)).toMatchObject({ k: 'weak', why: '일본어 문장으로 답해 볼까요?' });
    expect(gradeTalk('하남데스 하남데스', [], true)).toMatchObject({ k: 'weak', why: '일본어로 답해 볼까요?' });
  });
  test('보통 답은 그대로', () => {
    expect(gradeTalk('I like an ocean view at night.', []).k).not.toBe('weak');
    expect(gradeTalk('窓側の席をお願いします。', [], true).k).not.toBe('weak');
  });
});

describe('고치기', () => {
  test('두 글자 뒤바뀜이 자판 이웃 글자보다 먼저 (wnat → want, what 아님)', () => {
    expect(fixedText(fixSentence('I wnat a windw seat', ['window seat']))).toBe('I want a window seat');
  });
  test('I like to ~ 는 I’m really into to ~ 로 바꾸지 않아요', () => {
    expect(naturalOf('I would like a window seat because I like to look outside.')?.text).toBe("I'd like a window seat because I like to look outside.");
    expect(naturalOf('I like coffee and cake.')?.text).toMatch(/really into/);
  });
  test('일본어: い 빠진 すごよ → すごいよ (すごす는 그대로)', () => {
    expect(fixJa('すごよ')).toBe('すごいよ');
    expect(fixJa('週末をすごす')).toBe('週末をすごす');
  });
  test('My Story 키워드: 웃음 · 자판 두드리기는 다시', () => {
    expect(checkKeyword('hahahaha', ['window'], ['window']).kind).toBe('bad');
    expect(checkKeyword('ejfhajhdjkahdjk', ['window'], ['window']).kind).toBe('bad');
  });
  test('규칙 더 좋은 답(localBetter): 세 낱말 장난 글자도 본보기 답 (예전엔 장난 글자 그대로)', () => {
    expect(localBetter({ text: 'asdf qwer zxcv', question: 'q', keywords: [], model: 'MODEL' }).better).toBe('MODEL');
  });
});
