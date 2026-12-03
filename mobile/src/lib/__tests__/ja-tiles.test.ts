import { jaTiles } from '../words';

describe('jaTiles — 일본어 카드 조각', () => {
  test('낱말 + です 는 두 장', () => {
    expect(jaTiles('五日間です。')).toEqual(['五日間', 'です。']);
  });
  test('조사 · します 를 나눠요', () => {
    expect(jaTiles('東京に 五日間 滞在します。')).toEqual(['東京', 'に', '五日間', '滞在', 'します。']);
    expect(jaTiles('新宿の ホテルです。')).toEqual(['新宿', 'の', 'ホテル', 'です。']);
  });
  test('히라가나뿐인 말 · 送り仮名 는 그대로', () => {
    expect(jaTiles('ありがとうございます。')).toEqual(['ありがとうございます。']);
    expect(jaTiles('来週の 月曜日に 帰ります。')).toEqual(['来週', 'の', '月曜日', 'に', '帰ります。']);
  });
  test('한 글자 낱말 · 부사 · す 동사는 한 덩어리 (소리 · 후리가나가 바뀌지 않게)', () => {
    expect(jaTiles('何ですか。')).toEqual(['何ですか。']);
    expect(jaTiles('先に 行きます。')).toEqual(['先に', '行きます。']);
    expect(jaTiles('一緒に 行きましょう。')).toEqual(['一緒に', '行きましょう。']);
    expect(jaTiles('十分です。')).toEqual(['十分です。']);
    expect(jaTiles('また 出直します。')).toEqual(['また', '出直します。']);
  });
});
