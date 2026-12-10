import { hrefOf } from '@/api/push-to-banner';

describe('첫 스터디 전날 알림 (STUDY) 바로가기', () => {
  it('누르면 홈 출석 카드로 가요 (수업 id 와 상관없이)', () => {
    expect(hrefOf('STUDY', 'c1')).toBe('/home');
    expect(hrefOf('STUDY', undefined)).toBe('/home');
  });
});
