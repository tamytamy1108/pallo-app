import { claimsOf } from '@/components/lesson34/corners';

describe('claimsOf: 상대 주장을 질문하기 좋은 한 줄씩', () => {
  it('쉼표로 이어진 주장은 나눠요', () => {
    expect(claimsOf('Fans pay to be there and deserve a keepsake. Phones matter in emergencies, viral clips help artists, and a great show should hold fans’ attention without a ban.')).toEqual([
      'Fans pay to be there and deserve a keepsake.',
      'Phones matter in emergencies.',
      'Viral clips help artists.',
      'A great show should hold fans’ attention without a ban.',
    ]);
  });
  it('짧은 목록 · while 꼬리는 그대로', () => {
    expect(claimsOf('Legal sales could include screening, fair payment, and lifelong care.')).toEqual(['Legal sales could include screening, fair payment, and lifelong care.']);
    expect(claimsOf('Debt may undermine genuine consent, while wealthy patients gain an unfair advantage.')).toHaveLength(1);
  });
});
