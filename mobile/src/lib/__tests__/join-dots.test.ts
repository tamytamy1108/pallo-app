import { joinDots } from '../join-dots';

describe('joinDots — 문구 앞 · 끝에 점이 남지 않게', () => {
  it('빈 조각은 빼고 이어요 (동아리 머리줄 · 최근 대화 없음)', () => {
    expect(joinDots('테스트', '서울', '멤버 2명', '')).toBe('테스트 · 서울 · 멤버 2명');
  });

  it('앞 · 가운데가 비어도 점이 겹치거나 앞에 오지 않아요', () => {
    expect(joinDots('', '강남', null, undefined, false, '오후 7:00')).toBe('강남 · 오후 7:00');
    expect(joinDots('  ', '멤버 0명')).toBe('멤버 0명');
  });

  it('숫자 0 은 그대로 · 다 비면 빈 글자', () => {
    expect(joinDots('정원', 0)).toBe('정원 · 0');
    expect(joinDots('', null)).toBe('');
  });
});
