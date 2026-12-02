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

  it('레벨 3 · 4 는 교재를 앱 과에 이어요 — 라이브러리와 같은 번호 · 이름 · 진도 키, 이어지지 않는 교재는 빼요', () => {
    const units = toMapUnits({
      level: 4,
      units: [
        { textbookId: 'tb-new', textbookTitle: 'Behind the Mask', setNumber: 1, setName: 'x' },
        { textbookId: 'tb-unknown', textbookTitle: 'Not In App Yet', setNumber: 1, setName: 'y' },
        { textbookId: 'tb-old', textbookTitle: 'the present', setNumber: 1, setName: 'z' },
      ],
    });
    expect(units.map((u) => [u.key, u.no, u.chip, u.name])).toEqual([
      ['101', 101, '1회', '1회 The Present'],
      ['102', 102, '2회', '2회 Behind the Mask'],
    ]);
  });

  it('서버가 lessonNo 를 주면 제목 대신 그 번호로 이어요', () => {
    const units = toMapUnits({ level: 3, units: [{ textbookId: 'tb', textbookTitle: '전혀 다른 제목', setNumber: 1, setName: 's', lessonNo: 101 }] });
    expect(units.map((u) => [u.key, u.chip])).toEqual([['101', '1회']]);
  });

  it('가짜 서버는 라이브러리에서 열리는 과(콘텐츠가 든 과)만 줘요 · 레벨 3 · 4 는 최신 먼저', async () => {
    const lv1 = await fetchStudyMap(1);
    expect(lv1.units.map((u) => u.setNumber)).toEqual([1]);
    const lv0 = await fetchStudyMap(0);
    expect(lv0.units.map((u) => u.setNumber)).toEqual([1, 2]);
    const lv4 = await fetchStudyMap(4);
    expect(lv4.units.map((u) => u.textbookTitle)).toEqual(['Behind the Mask', 'The Present']);
    await expect(fetchStudyMap(5)).resolves.toEqual({ level: 5, units: [] });
  });
});
