import { sentN, sentences, words } from '../text';

/*
 * 일본어 Lv.3 · 4 말하기: 문장 수를 영어 . ! ? 와 띄어쓰기로만 세서, 일본어 답은 몇 문장을 말해도 '0문장'이라
 * 필수 문장 수를 못 채워 다음으로 못 넘어갔어요 (테스트 앱 2026-12-10 · 。？、 판정).
 */
describe('일본어 답 문장 수', () => {
  test('。？！ 로 나눈 문장', () => {
    expect(sentN('東京に住んでいます。仕事は会社員です。')).toBe(2);
    expect(sentN('週末は何をしますか？映画を見ます！')).toBe(2);
    expect(sentences('東京に住んでいます。仕事は会社員です。')).toBe(2);
  });

  test('말로 답해서 。가 없어도 です · ます 끝말로 세요', () => {
    expect(sentN('東京に住んでいます仕事は会社員です')).toBe(2);
    expect(sentN('昨日は行きませんでした今日は行きます')).toBe(2);
    expect(sentN('ですから大丈夫')).toBe(1);
  });

  test('、 는 문장을 나누지 않아요 · 낱말 수는 글자 2자당 하나', () => {
    expect(sentN('はい、東京に住んでいます。')).toBe(1);
    expect(words('東京に住んでいます')).toBe(5);
  });

  test('영어는 그대로', () => {
    expect(sentN('I live in Seoul. I work at a bank.')).toBe(2);
    expect(sentN('I live in Seoul because I work there')).toBe(2);
    expect(words('I live in Seoul')).toBe(4);
  });
});
