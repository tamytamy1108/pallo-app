/**
 * 이벤트 낙관적 바꾸기 (api/use-event-extras · use-events · use-event-proposals) — 누르자마자 캐시가 바뀌고,
 * 서버가 실패하면 누르기 전으로 돌아오는지. 서버 함수만 대역(끝나는 때를 손으로 정해요). 실행: npm test
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { createEventProposal, hideEventProposal, uploadEventPhoto, type EventProposal } from '../event-proposals';
import { setEventVacancyAlert, type EventVacancyAlert } from '../event-extras';
import { fetchEvent, greetEvent, type EventMember, type ServerEvent } from '../events';
import { queryKeys } from '../queries';
import { eventExtrasKeys, useSetEventVacancyAlert } from '../use-event-extras';
import { useHideEventProposal, useSubmitEventProposal } from '../use-event-proposals';
import { useEventGreeting, useServerEvent } from '../use-events';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn(), showWarnToast: jest.fn() }));
jest.mock('../event-extras', () => ({ ...jest.requireActual('../event-extras'), setEventVacancyAlert: jest.fn() }));
jest.mock('../events', () => ({ ...jest.requireActual('../events'), greetEvent: jest.fn(), fetchEvent: jest.fn() }));
jest.mock('../event-proposals', () => ({
  ...jest.requireActual('../event-proposals'),
  hideEventProposal: jest.fn(),
  uploadEventPhoto: jest.fn(),
  createEventProposal: jest.fn(),
}));

/** 끝나는 때를 테스트가 정하는 약속 */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}

afterEach(() => jest.clearAllMocks());

describe('빈자리 알림 켜기', () => {
  it('누르자마자 켜 보이고, 실패하면 꺼진 채로 돌아와요', async () => {
    const { qc, wrapper } = setup();
    const key = eventExtrasKeys.vacancyAlert('ev1');
    qc.setQueryData<EventVacancyAlert>(key, { on: false });
    const d = deferred<EventVacancyAlert>();
    jest.mocked(setEventVacancyAlert).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useSetEventVacancyAlert('ev1'), { wrapper });

    await act(async () => result.current.mutate(true));
    await waitFor(() => expect(qc.getQueryData(key)).toEqual({ on: true }));

    await act(async () => {
      d.reject(new Error('409'));
      await d.promise.catch(() => {});
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(qc.getQueryData(key)).toEqual({ on: false });
  });
});

describe('함께하는 멤버 인사', () => {
  const rows: EventMember[] = [
    { code: 'H', displayName: '호스트', avatarPath: null, branchName: null, host: true, me: false, greeting: null } as EventMember,
    { code: 'ME', displayName: '나', avatarPath: null, branchName: null, host: false, me: true, greeting: null } as EventMember,
  ];

  it('내 줄 인사가 바로 바뀌고, 실패하면 되돌아와요', async () => {
    const { qc, wrapper } = setup();
    const key = queryKeys.eventMembers('ev1');
    qc.setQueryData(key, rows);
    const d = deferred<void>();
    jest.mocked(greetEvent).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useEventGreeting('ev1'), { wrapper });

    await act(async () => result.current.mutate(' 반가워요 '));
    await waitFor(() => expect(qc.getQueryData<EventMember[]>(key)?.[1].greeting).toBe('반가워요'));
    expect(qc.getQueryData<EventMember[]>(key)?.[0].greeting).toBeNull();

    await act(async () => {
      d.reject(new Error('404'));
      await d.promise.catch(() => {});
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(qc.getQueryData<EventMember[]>(key)?.[1].greeting).toBeNull();
  });
});

const proposal = (id: string): EventProposal => ({ id, title: id, status: 'APPROVED' }) as EventProposal;

describe('내 제안 지우기', () => {
  it('목록에서 바로 빠지고, 실패하면 제자리로 돌아와요', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(queryKeys.eventProposals, [proposal('a'), proposal('b')]);
    const d = deferred<void>();
    jest.mocked(hideEventProposal).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useHideEventProposal(), { wrapper });

    await act(async () => result.current.mutate('a'));
    await waitFor(() => expect(qc.getQueryData<EventProposal[]>(queryKeys.eventProposals)?.map((r) => r.id)).toEqual(['b']));

    await act(async () => {
      d.reject(new Error('서버 오류'));
      await d.promise.catch(() => {});
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(qc.getQueryData<EventProposal[]>(queryKeys.eventProposals)?.map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('제안 보내기 사진', () => {
  it('새 사진만 올리고(이미 있는 사진은 그대로) 고른 순서대로 path 를 보내요', async () => {
    const { wrapper } = setup();
    // 두 번째 사진이 먼저 끝나도 순서는 고른 그대로
    jest.mocked(uploadEventPhoto).mockImplementation((uri) => new Promise((res) => setTimeout(() => res(`path/${uri}`), uri === 'u1' ? 20 : 1)));
    jest.mocked(createEventProposal).mockResolvedValue(proposal('new'));
    const { result } = await renderHook(() => useSubmitEventProposal(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ body: {} as never, photoUris: ['u1', 'kept/k', 'u2'], keepPhotos: ['kept/k'], branchName: '연신내' });
    });
    expect(uploadEventPhoto).toHaveBeenCalledTimes(2);
    expect(jest.mocked(createEventProposal).mock.calls[0][0].photoPaths).toEqual(['path/u1', 'kept/k', 'path/u2']);
  });
});

describe('이벤트 상세 — 목록 줄 먼저', () => {
  const row = {
    id: 'ev9', branchCode: 'B01', branchName: '연신내', categoryCode: 'PARTY', categoryLabel: '파티', title: '영어 파티', description: '',
    date: '2099-12-06', startTime: '19:00', endTime: '21:00', placeName: null, placeAddress: null, addressDetail: null, capacity: 20, fee: 0,
    photos: [], card: null, host: null, mine: false, status: 'OPEN', participantCount: 1, applied: false,
  } as unknown as ServerEvent;

  it('다가오는 목록에 받아 둔 줄이 있으면 상세가 오기 전에 바로 보여요 (먼저 보이는 중 표시)', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(queryKeys.eventsUpcoming({ branchCodes: [], category: null }), [row]);
    jest.mocked(fetchEvent).mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useServerEvent('ev9', true), { wrapper });

    await waitFor(() => expect(result.current.data?.title).toBe('영어 파티'));
    expect(result.current.isPlaceholderData).toBe(true);
  });
});
