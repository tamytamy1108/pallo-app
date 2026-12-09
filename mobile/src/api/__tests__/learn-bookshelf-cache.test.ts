/**
 * 책장(fetchBookShelf)은 홈 스터디 맵(studyMapQuery)과 같은 캐시로 /study-map 을 받아요 (2026-12-09).
 * 예전엔 따로 불러서 앱을 켤 때 /study-map 레벨 0 · 1 · 2 를 두 번씩 받았어요.
 */
import { fetchBookShelf } from '../learn';
import { studyMapQuery } from '../queries';
import { queryClient } from '../query-client';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.example.com', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const mockGet = jest.fn();
jest.mock('../client', () => ({ http: { get: (...a: unknown[]) => mockGet(...a) } }));

beforeEach(() => {
  queryClient.clear();
  mockGet.mockReset();
  mockGet.mockImplementation((_path: string, { query }: { query: { level: number } }) => Promise.resolve({ level: query.level, units: [] }));
});
afterAll(() => queryClient.clear());

const studyMapCalls = () => mockGet.mock.calls.filter((c) => c[0] === '/study-map').map((c) => c[1].query.level);

it('홈 스터디 맵이 받아 둔 레벨은 다시 받지 않아요', async () => {
  await queryClient.fetchQuery(studyMapQuery(0));
  await queryClient.fetchQuery(studyMapQuery(1));
  expect(studyMapCalls()).toEqual([0, 1]);
  await fetchBookShelf();
  expect(studyMapCalls()).toEqual([0, 1, 2]);
});

it('책장이 받은 레벨은 홈 스터디 맵 캐시에 들어가요 · 같이 받으면 한 번만', async () => {
  await Promise.all([fetchBookShelf(), queryClient.fetchQuery(studyMapQuery(1))]);
  expect(studyMapCalls().sort()).toEqual([0, 1, 2]);
  expect(queryClient.getQueryData(studyMapQuery(2).queryKey)).toEqual({ level: 2, units: [] });
});

it('세 레벨을 한꺼번에 받아요 (하나씩 기다리지 않아요)', async () => {
  const pending: (() => void)[] = [];
  mockGet.mockImplementation((_p: string, { query }: { query: { level: number } }) => new Promise((r) => pending.push(() => r({ level: query.level, units: [] }))));
  const shelf = fetchBookShelf();
  await new Promise((r) => setTimeout(r, 0));
  expect(pending).toHaveLength(3);
  pending.forEach((go) => go());
  expect((await shelf)[0].length).toBeGreaterThan(0);
});
