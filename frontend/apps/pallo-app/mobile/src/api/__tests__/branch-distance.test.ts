/**
 * 가까운 지점 — 거리 글자 · 내 위치에서 본 자리 · 기기 안 거리 · 방위 계산과 가까운 순 정렬 · 가까운 순 목록 판정.
 */
import { formatDistance, measure, mockBranchOptions, nearestBranches, relativePlace, withDistances, type BranchOption, type BranchOptionRow } from '../onboarding';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

const row = (over: Partial<BranchOption> = {}): BranchOption => ({
  code: 'A',
  name: 'A점',
  status: 'ACTIVE',
  linkStatus: null,
  region: '서울',
  latitude: null,
  longitude: null,
  distanceMeters: null,
  direction: null,
  ...over,
});
const wire = (code: string, latitude: number | null, longitude: number | null): BranchOptionRow => ({ code, name: code, status: 'ACTIVE', linkStatus: null, region: '서울', latitude, longitude });

/** 서울시청 */
const ME = { lat: 37.5665, lng: 126.978 };

describe('formatDistance', () => {
  it('1km 안은 10m 단위 (최소 10m)', () => {
    expect(formatDistance(0)).toBe('10m');
    expect(formatDistance(4)).toBe('10m');
    expect(formatDistance(354)).toBe('350m');
    expect(formatDistance(999)).toBe('1000m');
  });
  it('1km ~ 10km 는 소수 한 자리, 그 밖은 정수 km', () => {
    expect(formatDistance(1000)).toBe('1.0km');
    expect(formatDistance(8793)).toBe('8.8km');
    expect(formatDistance(9999)).toBe('10.0km');
    expect(formatDistance(10000)).toBe('10km');
    expect(formatDistance(20021)).toBe('20km');
  });
});

describe('relativePlace', () => {
  it('방위 + 거리', () => {
    expect(relativePlace(row({ distanceMeters: 8793, direction: 'SE' }))).toBe('남동쪽 8.8km');
    expect(relativePlace(row({ distanceMeters: 640, direction: 'N' }))).toBe('북쪽 640m');
  });
  it('방위가 없으면(바로 옆) 거리만, 거리를 모르면 null', () => {
    expect(relativePlace(row({ distanceMeters: 30, direction: null }))).toBe('30m');
    expect(relativePlace(row())).toBeNull();
  });
});

describe('measure', () => {
  it('서울시청 → 강남역 남동쪽 8.8km, → 하남 동쪽 20km', () => {
    expect(measure(ME, { lat: 37.4979, lng: 127.0276 })).toEqual({ distanceMeters: 8793, direction: 'SE' });
    expect(measure(ME, { lat: 37.56, lng: 127.205 })).toEqual({ distanceMeters: 20021, direction: 'E' });
  });
  it('같은 점이면 0m · 방위 없음', () => {
    expect(measure(ME, ME)).toEqual({ distanceMeters: 0, direction: null });
  });
});

describe('withDistances', () => {
  const rows = [wire('HANAM', 37.56, 127.205), wire('NOWHERE', null, null), wire('GANGNAM', 37.4979, 127.0276), wire('HALF', 37.5, null)];

  it('내 위치가 없으면 받은 순서 그대로, 거리 · 방위 null', () => {
    const out = withDistances(rows, null);
    expect(out.map((b) => b.code)).toEqual(['HANAM', 'NOWHERE', 'GANGNAM', 'HALF']);
    expect(out.every((b) => b.distanceMeters == null && b.direction == null)).toBe(true);
  });
  it('내 위치가 있으면 가까운 순, 좌표 없는(한쪽만 있는) 지점은 맨 뒤에 받은 순서대로', () => {
    const out = withDistances(rows, ME);
    expect(out.map((b) => b.code)).toEqual(['GANGNAM', 'HANAM', 'NOWHERE', 'HALF']);
    expect(out[0]).toMatchObject({ distanceMeters: 8793, direction: 'SE' });
    expect(out[2]).toMatchObject({ distanceMeters: null, direction: null });
  });
  it('받은 목록은 건드리지 않아요', () => {
    withDistances(rows, ME);
    expect(rows.map((b) => b.code)).toEqual(['HANAM', 'NOWHERE', 'GANGNAM', 'HALF']);
  });
});

describe('nearestBranches', () => {
  it('거리를 하나라도 붙였으면 그 순서 그대로', () => {
    const rows = [row({ code: 'B', distanceMeters: 100 }), row({ code: 'A' })];
    expect(nearestBranches(rows)).toBe(rows);
  });
  it('거리가 하나도 없으면 null (지역 묶음)', () => {
    expect(nearestBranches([row(), row({ code: 'B' })])).toBeNull();
    expect(nearestBranches([])).toBeNull();
  });
});

it('가짜 서버 지점은 대부분 좌표가 있고, 좌표 없는 지점도 섞여요', () => {
  const rows = mockBranchOptions();
  expect(rows.some((b) => b.latitude != null && b.longitude != null)).toBe(true);
  expect(rows.every((b) => (b.latitude == null) === (b.longitude == null))).toBe(true);
});
