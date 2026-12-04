import { myBranches } from '@/state/me';

describe('myBranches', () => {
  it('내 지점 하나', () => {
    expect(myBranches({ branch: '하남점' })).toEqual(['하남점']);
  });
  it('지점이 없으면 빈 목록', () => {
    expect(myBranches({ branch: '' })).toEqual([]);
  });
});
