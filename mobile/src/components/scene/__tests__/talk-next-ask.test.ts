/** AI 미션 대화: 내 말에 이미 들어 있는 미션은 다시 묻지 않아요 (테스터 신고 2026-12-10) */
import { SCENE_CONTENT } from '@/data/situation-content';
import { missionHits, nextAsk } from '../talk-grade';

describe('nextAsk', () => {
  test('보통은 다음 질문', () => {
    expect(nextAsk(0, 3, [false, false, false], [true, false, false])).toBe(1);
  });
  test('다음 미션을 이미 말했으면 건너뛰어요', () => {
    expect(nextAsk(0, 3, [false, false, false], [true, true, false])).toBe(2);
    expect(nextAsk(0, 3, [false, false, true], [true, true, false])).toBe(3);
  });
  test('앞서 말한 미션도 건너뛰어요', () => {
    expect(nextAsk(0, 3, [false, true, false], [true, false, false])).toBe(2);
  });
  test('미션 뒤 장면 질문 · 마무리는 순서대로', () => {
    expect(nextAsk(3, 3, [true, true, true], [false, false, false])).toBe(4);
  });
});

test('입국 심사: 첫 답에 기간 · 숙소까지 말하면 "얼마나 머무르세요?"를 또 묻지 않아요', () => {
  const mis = SCENE_CONTENT['travel-3'].flow.mis;
  const said = "I'm here on vacation. I'm staying for five days at a hotel downtown.";
  const now = missionHits(mis, said);
  const next = nextAsk(0, mis.length, mis.map(() => false), now);
  expect(mis[next]?.t).toBe('첫 방문 말하기');
});
