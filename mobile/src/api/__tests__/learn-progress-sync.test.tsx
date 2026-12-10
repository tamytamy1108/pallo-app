/**
 * 학습 진도 동기화 (api/use-learn-progress-sync · 실서버 모드) — 서버 진도(GET /me/progress)를 앱 진도 키로 바꿔 가게를 갈아 끼우고,
 * markDone · 건너뛰기 테스트 · 상자 열기가 스터디 맵 과(교재 id · 세트 번호)로 서버에 가는지, 서버가 거절하면 되돌리고 알리는지,
 * 서버에 이을 수 없는 과(일본어 교재)는 기기에만 남는지.
 * 서버 요청(api/client http)만 대역. 실서버 경로 자체는 백엔드 MobileLearnProgressV2ControllerTest 가 맡아요. 실행: npm test
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';

import { showToast, showWarnToast } from '@/components/ui/toast';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { chestKey, isChestOpened, markChestOpened } from '@/state/chest';
import { getLastStep, getSavedPos, getTodayDone, isDone, markDone, sceneKey, stepKey } from '@/state/progress';
import { passSkipTest } from '@/state/skip-test';

import { http } from '../client';
import { ApiError } from '../errors';
import type { LearnProgress, LessonRef } from '../learn-progress';
import { queryKeys } from '../queries';
import { appLessonOf, LearnProgressSync, resetProgressSyncForTest } from '../use-learn-progress-sync';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn(), showWarnToast: jest.fn() }));
jest.mock('../client', () => ({ http: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() } }));

const BOOK1 = 'book-lv1';
const lv3 = STUDY_LEVELS.find((x) => x.lv === 3)!.lessons.find((ls) => ls.data)!;
const ref = (level: number, setNumber: number, textbookTitle = 'Pattern English', textbookId = BOOK1): LessonRef => ({ textbookId, language: 'ENGLISH', level, textbookTitle, setNumber });
const today = '2026-12-03';

const SERVER: LearnProgress = {
  steps: [
    { lesson: ref(1, 2), stepId: 'pat', doneAt: '2026-12-03T01:00:00Z', doneDate: today, pos: null, total: null },
    { lesson: ref(1, 2), stepId: 'dlg', doneAt: null, doneDate: null, pos: 3, total: 9 },
    { lesson: ref(3, 1, lv3.title, 'book-lv3'), stepId: 'kw', doneAt: '2026-12-02T01:00:00Z', doneDate: '2026-12-02', pos: null, total: null },
  ],
  sceneSteps: [{ sceneId: 'ja-travel-2', stepId: 'mis', doneAt: '2026-12-03T02:00:00Z', doneDate: today, pos: null, total: null }],
  sceneStamps: ['ja-travel-2'],
  chests: [ref(1, 2)],
  last: { lesson: ref(1, 2), stepId: 'dlg', at: '2026-12-03T03:00:00Z' },
  today: { date: today, done: 2, goal: 2, streak: 2 },
};

let queryClient: QueryClient;
beforeEach(() => {
  resetProgressSyncForTest();
  jest.useFakeTimers({ now: new Date('2026-12-03T05:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  jest.mocked(http.get).mockImplementation(async (path: string, opts?: { query?: Record<string, unknown> }) => {
    if (path === '/me/progress') return SERVER;
    if (path === '/study-map') return { level: opts?.query?.level, units: [{ textbookId: BOOK1, textbookTitle: 'Pattern English', setNumber: 2, setName: 'Two' }] };
    throw new Error(`unexpected GET ${path}`);
  });
  jest.mocked(http.post).mockResolvedValue({ first: true, today: { date: today, done: 3, goal: 2, streak: 2 } });
  jest.mocked(http.put).mockResolvedValue(undefined);
});
afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
  jest.clearAllMocks();
});

async function mount() {
  const view = await render(
    <QueryClientProvider client={queryClient}>
      <LearnProgressSync />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(isDone(stepKey(1, 2, 'pat'))).toBe(true));
  return view;
}

it('서버 교재 과를 앱 과로 — 레벨 0~2 는 세트 번호, 3 · 4 는 교재 제목, 일본어 · 다른 언어는 잇지 않아요', () => {
  expect(appLessonOf(ref(1, 7))).toEqual({ lv: 1, unit: 7 });
  expect(appLessonOf(ref(3, 1, lv3.title))).toEqual({ lv: 3, unit: lv3.no });
  expect(appLessonOf(ref(3, 1, 'No Such Book'))).toBeNull();
  expect(appLessonOf({ ...ref(1, 1), language: 'JAPANESE' })).toBeNull();
});

it('서버 진도를 받으면 끝낸 단계 · 멈춘 곳 · 도장 · 마지막 단계 · 상자 · 오늘 목표가 서버 값이 돼요', async () => {
  const view = await mount();
  expect(isDone(stepKey(3, lv3.no, 'kw'))).toBe(true);
  expect(isDone(stepKey(1, 2, 'dlg'))).toBe(false);
  expect(getSavedPos(stepKey(1, 2, 'dlg'))).toBe(3);
  expect(isDone('ja-travel:2:mis')).toBe(true);
  expect(isDone(sceneKey('ja-travel-2'))).toBe(true);
  expect(getLastStep()).toMatchObject({ lv: 1, unit: 2, step: 'dlg' });
  expect(isChestOpened(chestKey(1, 2))).toBe(true);
  // 오늘 처음 끝낸 단계: 교재 pat + 장면 mis (도장 · 어제 kw 는 빼요)
  expect(getTodayDone()).toBe(2);
  await view.unmount();
});

it('단계를 끝내면 스터디 맵 과(교재 id · 세트 번호)로 보내고, 서버가 거절하면 되돌리고 알려요', async () => {
  const view = await mount();
  await act(async () => {
    markDone(stepKey(1, 2, 'bank'));
  });
  await waitFor(() => expect(http.post).toHaveBeenCalledWith(`/me/progress/textbooks/${BOOK1}/sets/2/steps/bank/complete`));

  jest.mocked(http.post).mockRejectedValueOnce(new ApiError({ kind: 'server', status: 500, code: 'x', message: '서버 오류' }));
  await act(async () => {
    markDone(stepKey(1, 2, 'sit'));
  });
  expect(isDone(stepKey(1, 2, 'sit'))).toBe(false);
  expect(showWarnToast).toHaveBeenCalledWith(expect.stringContaining('학습 기록을 저장하지 못했어요'));
  await view.unmount();
});

it('서버가 준 포인트 · 스파크는 토스트로 알리고, 아무것도 안 줬으면(다시 한 단계) 조용해요', async () => {
  const view = await mount();
  jest.mocked(http.post).mockResolvedValueOnce({ first: true, today: { date: today, done: 3, goal: 2, streak: 2 }, points: 5, sparks: 10, weekPoints: 25 });
  await act(async () => {
    markDone(stepKey(1, 2, 'bank'));
  });
  await waitFor(() => expect(showToast).toHaveBeenCalledWith('+5P · 스파크 +10'));

  jest.mocked(showToast).mockClear();
  jest.mocked(http.post).mockResolvedValueOnce({ first: false, today: { date: today, done: 3, goal: 2, streak: 2 }, points: 0, sparks: 0, weekPoints: 25 });
  await act(async () => {
    markDone(stepKey(1, 2, 'bank'));
  });
  await waitFor(() => expect(http.post).toHaveBeenCalledTimes(2));
  expect(showToast).not.toHaveBeenCalled();
  await view.unmount();
});

it('서버에 이을 수 없는 과(일본어 교재)는 보내지 않고, 서버 진도를 다시 받아도 기기 기록이 남아요', async () => {
  const view = await mount();
  await act(async () => {
    markDone(stepKey(11, 1, 'jpat'));
  });
  expect(http.post).not.toHaveBeenCalled();
  await act(async () => {
    await queryClient.refetchQueries({ queryKey: queryKeys.learnProgress });
  });
  expect(isDone(stepKey(11, 1, 'jpat'))).toBe(true);
  await view.unmount();
});

it('건너뛰기 테스트 통과는 단계를 하나씩이 아니라 POST /me/progress/skip-test 한 번으로 보내요', async () => {
  const view = await mount();
  // 홈 맵(onSkipPass)이 하는 일을 대신: 통과 알림을 받으면 그 구역 단계를 끝내요
  const { onSkipPass } = jest.requireActual<typeof import('@/state/skip-test')>('@/state/skip-test');
  const off = onSkipPass(() => {
    markDone(stepKey(1, 2, 'pat'));
    markDone(stepKey(1, 2, 'dlg'));
  });
  jest.mocked(http.post).mockResolvedValueOnce({ completedSteps: ['dlg'], today: { date: today, done: 3, goal: 2, streak: 2 } });
  await act(async () => {
    passSkipTest({ lv: 1, unit: 2, stage: 0 });
  });
  off();
  await waitFor(() =>
    expect(http.post).toHaveBeenCalledWith('/me/progress/skip-test', { textbookId: BOOK1, setNumber: 2, stage: 'pre', stepIds: ['pat', 'dlg'] }),
  );
  expect(http.post).toHaveBeenCalledTimes(1);
  await view.unmount();
});

it('상자를 열면 서버로 보내고, 실패하면 다시 닫혀요', async () => {
  const view = await mount();
  jest.mocked(http.get).mockImplementation(async (path: string) => {
    if (path === '/me/progress') return { ...SERVER, chests: [] };
    return { level: 1, units: [{ textbookId: BOOK1, textbookTitle: 'Pattern English', setNumber: 3, setName: 'Three' }] };
  });
  jest.mocked(http.post).mockRejectedValueOnce(new ApiError({ kind: 'server', status: 500, code: 'x', message: '서버 오류' }));
  await act(async () => {
    markChestOpened(chestKey(1, 3));
  });
  await waitFor(() => expect(isChestOpened(chestKey(1, 3))).toBe(false));
  expect(showWarnToast).toHaveBeenCalled();
  await view.unmount();
});

it('끝낸 장면 단계는 동기화 칸이 다시 붙어도(로그인 상태가 잠깐 바뀜) 사라지지 않아요 — 받아 둔 진도를 낡은 걸로 표시해 다시 받아요', async () => {
  const view = await mount();
  const key = 'travel:1:mis';
  let serverHas = false;
  jest.mocked(http.post).mockImplementation(async () => {
    serverHas = true;
    return { first: true, today: { date: today, done: 2, goal: 2, streak: 2 }, points: 0, sparks: 0, weekPoints: 0 };
  });
  jest.mocked(http.get).mockImplementation(async (path: string) => {
    if (path === '/me/progress')
      return serverHas ? { ...SERVER, sceneSteps: [...SERVER.sceneSteps, { sceneId: 'travel-1', stepId: 'mis', doneAt: '2026-12-03T04:00:00Z', doneDate: today, pos: null, total: null }] } : SERVER;
    return { level: 1, units: [] };
  });
  await act(async () => {
    markDone(key);
  });
  await waitFor(() => expect(http.post).toHaveBeenCalledWith('/me/progress/scenes/travel-1/steps/mis/complete'));
  // 기다리기 전에 칸이 떨어졌다가(로그인 상태 깜빡임) 다시 붙어요
  await view.unmount();
  expect(isDone(key)).toBe(false); // 떨어지면 서버 기록은 비워요 (다시 받기 전)
  await render(
    <QueryClientProvider client={queryClient}>
      <LearnProgressSync />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(isDone(key)).toBe(true));
});

it('다른 단계를 서버로 보내는 사이 받은 진도(그 단계 없음)로 끝낸 점을 지우지 않아요 — 보내기가 끝나면 다시 받아 맞춰요', async () => {
  await mount();
  const key = 'travel:1:mis';
  let serverHas = false;
  let finish: (() => void) | undefined;
  jest.mocked(http.post).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () => {
          serverHas = true;
          resolve({ first: true, today: { date: today, done: 2, goal: 2, streak: 2 }, points: 0, sparks: 0, weekPoints: 0 });
        };
      }),
  );
  jest.mocked(http.get).mockImplementation(async (path: string) => {
    if (path === '/me/progress')
      return serverHas ? { ...SERVER, sceneSteps: [...SERVER.sceneSteps, { sceneId: 'travel-1', stepId: 'mis', doneAt: '2026-12-03T04:00:00Z', doneDate: today, pos: null, total: null }] } : SERVER;
    return { level: 1, units: [] };
  });
  await act(async () => {
    markDone(key);
  });
  await waitFor(() => expect(finish).toBeDefined());
  // 보내는 중에 진도를 다시 받아요 (서버엔 아직 없어요)
  await act(async () => {
    await queryClient.refetchQueries({ queryKey: queryKeys.learnProgress });
  });
  expect(isDone(key)).toBe(true);
  const before = jest.mocked(http.get).mock.calls.filter(([p]) => p === '/me/progress').length;
  await act(async () => finish?.());
  await waitFor(() => expect(jest.mocked(http.get).mock.calls.filter(([p]) => p === '/me/progress').length).toBeGreaterThan(before), { timeout: 4000 });
  expect(isDone(key)).toBe(true);
});
