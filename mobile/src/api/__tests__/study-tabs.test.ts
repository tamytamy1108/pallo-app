import { studySectionTitle, studyTabsOf, type MyPageLeading, type MyPageStudy } from '../my-page';

const study = (id: number, branchName: string, extra: Partial<MyPageStudy> = {}): MyPageStudy => ({
  membershipId: id,
  membershipName: 'PRO',
  branchName,
  startDate: '2026-03-01',
  endDate: '2027-05-31',
  remainingHoldingCount: 3,
  remainingCourseChangeCount: 3,
  teams: [],
  ...extra,
});
const leading: MyPageLeading = { since: '2025-03-04', branchName: '하남점', teams: [] };

describe('내 스터디 칸 탭 (studyTabsOf)', () => {
  it('멤버십 하나면 탭 하나 · 제목은 내 스터디', () => {
    const tabs = studyTabsOf({ study: study(1, '하남점'), studies: null, leading: null });
    expect(tabs.map((t) => t.label)).toEqual(['내 스터디']);
    expect(studySectionTitle(tabs)).toBe('내 스터디');
  });

  it('지점마다 멤버십이면 지점 이름 탭', () => {
    const a = study(1, '하남점');
    const tabs = studyTabsOf({ study: a, studies: [a, study(2, '잠실점', { membershipName: 'PLUS' })], leading: null });
    expect(tabs.map((t) => t.label)).toEqual(['하남점', '잠실점']);
  });

  it('프로가 스터디도 들으면 리딩 팀 · 내 스터디', () => {
    const s = study(1, '하남점', { kind: 'PRO_BENEFIT', membershipName: '프로 혜택' });
    const tabs = studyTabsOf({ study: s, studies: [s], leading });
    expect(tabs.map((t) => t.label)).toEqual(['리딩 팀', '내 스터디']);
    expect(studySectionTitle(tabs)).toBe('리딩 팀 · 내 스터디');
  });

  it('프로만이면 리딩 팀 하나 · 아무것도 없으면 빈 목록', () => {
    expect(studySectionTitle(studyTabsOf({ study: null, studies: null, leading }))).toBe('리딩 팀');
    expect(studyTabsOf({ study: null, studies: null, leading: null })).toEqual([]);
  });
});
