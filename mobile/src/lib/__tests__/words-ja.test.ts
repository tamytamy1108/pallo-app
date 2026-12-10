import { matchSpeech, segmentJa } from '../words';

const CARDS = '窓側の 席を お願いします。'.split(' ');

describe('일본어 따라 말하기 (상황 맵 일본어 버전)', () => {
  test('띄어쓰기 없이 들린 말을 카드 모양대로 나눠요 (들린 글자 그대로)', () => {
    expect(segmentJa('窓側の席をお願いします。', CARDS)).toBe('窓側の 席を お願いします');
    expect(segmentJa('ジュースをください', ['じゅーすを', 'ください。'])).toBe('ジュースを ください');
  });

  test('다 말하면 카드가 다 이어져요', () => {
    expect(matchSpeech('窓側の席をお願いします', CARDS).count).toBe(3);
  });

  test('가타카나 · 히라가나가 달라도 같은 말', () => {
    expect(matchSpeech('じゅーすをください', ['ジュースを', 'ください。']).count).toBe(2);
  });

  test('긴 구절은 한 글자 차이까지 인정 · 다른 말은 틀림', () => {
    expect(matchSpeech('窓側の席をお願いしまう', CARDS).count).toBe(3);
    const r = matchSpeech('窓側の水をお願いします', CARDS);
    expect(r.count).toBe(1);
    expect(r.wrongAt).not.toBeNull();
  });

  test('앞부분만 말하면 그만큼만 (틀린 건 아니에요)', () => {
    expect(matchSpeech('窓側の', CARDS)).toMatchObject({ count: 1, wrongAt: null });
  });

  test('군말(えっと)은 건너뛰어요', () => {
    expect(matchSpeech('えっと窓側の席をお願いします', CARDS).count).toBe(3);
  });

  test('영어는 그대로', () => {
    expect(matchSpeech('can i have a window seat', 'Can I have a window seat?'.split(' ')).count).toBe(6);
  });
});

describe('음성 인식이 문장부호 · 전각 글자를 붙여 적어도 (테스트 앱 2026-12-10)', () => {
  const Q = '迷って いるんですが、 一番 人気の ケーキは どれですか？'.split(' ');
  test.each([
    ['迷っているんですが、一番人気のケーキはどれですか？'],
    ['迷っているんですが一番人気のケーキはどれですか'],
    ['迷っているんですが。一番人気のケーキはどれですか?'],
    ['迷っているんですが、　一番人気のケーキは、どれですか！'],
  ])('%s → 카드가 다 이어져요', (said) => {
    expect(matchSpeech(said, Q).count).toBe(Q.length);
  });

  test('전각 숫자 · 가운뎃점', () => {
    expect(matchSpeech('１００円のコーヒーラテをください。', ['100円の', 'コーヒー・ラテを', 'ください。']).count).toBe(3);
  });

  test('영어 숫자 카드 (20 kilos) — 숫자로 들려도 낱말로 들려도', () => {
    const w = "Yes, I'd like to check this bag. It's about 20 kilos.".split(' ');
    expect(matchSpeech("Yes, I'd like to check this bag. It's about 20 kilos.", w).count).toBe(w.length);
    expect(matchSpeech("yes i'd like to check this bag it's about twenty kilos", w).count).toBe(w.length);
  });
});
