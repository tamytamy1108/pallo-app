import { fetchClassProgress, mockClassProgress, type ClassProgressLevel } from '../class-progress';
import { setMockOptions } from '../mock';
import { toClassProgressView } from '../use-class-progress';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

const level = (lv: number, weekLessons: number[]): ClassProgressLevel => ({
  level: lv,
  course: null,
  courseRange: null,
  weekStart: '2026-10-05',
  weekLessons,
  days: [],
});

describe('내 반 진도 (GET /me/week-lessons)', () => {
  it('앱 레벨 코드로 찾아요 — 영어 0 ~ 2 · 일본어 10 ~ 12, 내 레벨은 첫 줄 것', () => {
    const view = toClassProgressView({
      branches: [
        { branchCode: 'B', branchName: '지점 B', languageCode: 'ENGLISH', languageLabel: '영어', myLevel: 2, levels: [level(0, [1, 2]), level(1, [13, 14]), level(2, [5])] },
        { branchCode: 'A', branchName: '지점 A', languageCode: 'ENGLISH', languageLabel: '영어', myLevel: 1, levels: [level(1, [3, 4])] },
        { branchCode: 'A', branchName: '지점 A', languageCode: 'JAPANESE', languageLabel: '일본어', myLevel: 0, levels: [level(0, [7, 8])] },
      ],
    });
    expect(view.myLv).toBe(2);
    expect(view.weekOf(1)).toEqual([13, 14]); // 같은 언어면 앞 줄(최근 멤버십 지점)
    expect(view.weekOf(2)).toEqual([5]);
    expect(view.weekOf(10)).toEqual([7, 8]);
    expect(view.weekOf(3)).toEqual([]); // 프리토킹은 진도 없음
    expect(view.levelOf(4)).toBeNull();
  });

  it('멤버십이 없으면 내 레벨도 진도도 없어요', () => {
    const view = toClassProgressView({ branches: [] });
    expect(view.myLv).toBeNull();
    expect(view.weekOf(1)).toEqual([]);
  });

  it('가짜 서버는 예전 임시 값과 같아요 — 영어 Lv.1 이번 주 5 · 6과 · 3주차, 금요일은 휴무', async () => {
    const res = await fetchClassProgress();
    const view = toClassProgressView(res);
    expect(view.myLv).toBe(1);
    expect(view.weekOf(1)).toEqual([5, 6]);
    expect(view.weekOf(0)).toEqual([1, 2]);
    const lv1 = view.levelOf(1)!;
    expect(lv1.courseRange?.week).toBe(3);
    expect(lv1.days.filter((d) => d.kind === 'OFF' && d.reason === '금요일 정기휴무').length).toBe(lv1.courseRange!.totalWeeks);
  });

  it('가짜 서버 날짜: 이번 주 월요일 · 과정 첫날', () => {
    const res = mockClassProgress(new Date(2026, 9, 7)); // 수요일
    const lv1 = res.branches[0].levels[1];
    expect(lv1.weekStart).toBe('2026-10-05');
    expect(lv1.courseRange?.start).toBe('2026-09-21');
    expect(lv1.days.find((d) => d.date === '2026-10-05')).toMatchObject({ kind: 'CLASS', lessonNo: 5, slot: 'A' });
    expect(lv1.days.find((d) => d.date === '2026-10-07')).toMatchObject({ kind: 'CLASS', lessonNo: 6, slot: 'B' });
  });
});
