import { myBranches } from '@/state/me';

describe('myBranches', () => {
  it('서버가 준 활성 지점이 있으면 그 목록 (이름순 그대로)', () => {
    expect(myBranches({ branch: '강남점', branches: ['강남점', '하남점'] })).toEqual(['강남점', '하남점']);
  });
  it('아직 못 받았으면(빈 목록) 내 지점 하나', () => {
    expect(myBranches({ branch: '하남점', branches: [] })).toEqual(['하남점']);
  });
  it('지점이 없으면 빈 목록', () => {
    expect(myBranches({ branch: '', branches: [] })).toEqual([]);
  });
});
