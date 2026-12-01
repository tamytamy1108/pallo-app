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
