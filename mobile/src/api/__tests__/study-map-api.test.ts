import { fetchStudyMap } from '../study-map';
import { toMapUnits } from '../use-study-map';
import { setMockOptions } from '../mock';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

describe('스터디 맵 과 목록 (GET /study-map)', () => {
  it('레벨 0 ~ 2 는 세트 번호가 과 — 진도 키 · 레슨 주소가 예전 과 번호와 같아요', () => {
    const units = toMapUnits({
      level: 1,
      units: [
        { textbookId: 'tb-1', textbookTitle: 'Pattern English', setNumber: 1, setName: 'Cafe Complaint' },
        { textbookId: 'tb-1', textbookTitle: 'Pattern English', setNumber: 2, setName: 'Operation Cookbook' },
      ],
    });
    expect(units).toEqual([
      { key: '1', no: 1, chip: '1과', name: '1과 Cafe Complaint', title: 'Cafe Complaint', hasData: true },
      { key: '2', no: 2, chip: '2과', name: '2과 Operation Cookbook', title: 'Operation Cookbook', hasData: expect.any(Boolean) },
    ]);
  });

  it('레벨 3 · 4 는 교재가 과 — 교재 id 로 구분 · 서버 순서(최신 먼저) 그대로 1회 · 2회 · 콘텐츠 번호는 없어요', () => {
    const units = toMapUnits({
      level: 3,
      units: [
        { textbookId: 'tb-new', textbookTitle: 'New Topic', setNumber: 1, setName: 'New' },
        { textbookId: 'tb-old', textbookTitle: 'Old Topic', setNumber: 1, setName: 'Old' },
      ],
    });
    expect(units).toEqual([
      { key: 'tb-new', no: null, chip: '1회', name: 'New Topic', title: 'New Topic', hasData: false },
      { key: 'tb-old', no: null, chip: '2회', name: 'Old Topic', title: 'Old Topic', hasData: false },
    ]);
  });

  it('가짜 서버도 연 과만 줘요: 레벨 1 은 1과 하나 · 연 교재가 없는 레벨(0 · 3)과 없는 레벨은 빈 목록', async () => {
    const lv1 = await fetchStudyMap(1);
    expect(lv1.units.map((u) => u.setNumber)).toEqual([1]);

    await expect(fetchStudyMap(0)).resolves.toEqual({ level: 0, units: [] });
    await expect(fetchStudyMap(3)).resolves.toEqual({ level: 3, units: [] });
    await expect(fetchStudyMap(5)).resolves.toEqual({ level: 5, units: [] });
  });
});
