/**
 * 캐시를 어디까지 멈추고 · 다시 받는지 (2026-12-09 속도 점검).
 * - loadedOnly: 낙관 반영 전에 멈추는 건 이미 받은 쿼리만 — 처음 받는 중인 쿼리를 멈추면 (v5) 받기 전 상태로 멈춘 채 회색 칸에 갇혀요
 * - 닉네임 · 소개 고치기(usePatchMe)는 그게 보이는 곳만 다시 받아요 (예전엔 ['me'] 아래 30여 개)
 * - 챌린지 분류는 챌린지 목록을 다시 받을 때 같이 다시 받지 않아요 (안 바뀌는 콘텐츠)
 * 실행: npm test
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { queryKeys } from '../queries';
import { loadedOnly } from '../query-client';
import { usePatchMe } from '../session';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
const mockPatch = jest.fn();
jest.mock('../me', () => ({ ...jest.requireActual('../me'), patchMe: (...a: unknown[]) => mockPatch(...a) }));

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity }, mutations: { retry: false } } });
  mockPatch.mockReset();
});
afterEach(() => qc.clear());

describe('loadedOnly', () => {
  it('처음 받는 중인 쿼리는 그대로 받고, 이미 받은 쿼리의 다시 받기만 멈춰요', async () => {
    let finishFirst: (v: string) => void = () => undefined;
    void qc.prefetchQuery({ queryKey: ['first'], queryFn: () => new Promise<string>((r) => (finishFirst = r)) });
    // 받아 둔 값이 있고 다시 받는 중
    qc.setQueryData(['loaded'], 'old');
    void qc.fetchQuery({ queryKey: ['loaded'], queryFn: () => new Promise<string>(() => undefined), staleTime: 0 }).catch(() => undefined);

    await qc.cancelQueries({ ...loadedOnly });
    expect(qc.getQueryState(['first'])?.fetchStatus).toBe('fetching');
    expect(qc.getQueryState(['loaded'])?.fetchStatus).toBe('idle');
    expect(qc.getQueryData(['loaded'])).toBe('old');

    finishFirst('new');
    await waitFor(() => expect(qc.getQueryData(['first'])).toBe('new'));
  });
});

describe('usePatchMe', () => {
  it('/me · 마이 · 내 프로필만 다시 받고, 다른 내 데이터 · 남의 프로필은 그대로 둬요', async () => {
    qc.setQueryData(queryKeys.me, { code: 'ME1', nickname: 'Old' });
    const keys = {
      me: queryKeys.me,
      myPage: queryKeys.myPage,
      myProfile: queryKeys.memberProfile('ME1'),
      otherProfile: queryKeys.memberProfile('OTHER'),
      sparks: queryKeys.mySparks,
      notifications: queryKeys.notifications(null),
    };
    Object.values(keys).forEach((k) => k !== queryKeys.me && qc.setQueryData(k, { v: 1 }));
    mockPatch.mockResolvedValue({ name: 'New', bio: '' });
    const { result } = await renderHook(() => usePatchMe(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ name: 'New' });
    });
    const stale = (k: readonly unknown[]) => qc.getQueryState(k)?.isInvalidated;
    expect(stale(keys.me)).toBe(true);
    expect(stale(keys.myPage)).toBe(true);
    expect(stale(keys.myProfile)).toBe(true);
    expect(stale(keys.otherProfile)).toBe(false);
    expect(stale(keys.sparks)).toBe(false);
    expect(stale(keys.notifications)).toBe(false);
  });
});

it('챌린지 목록을 다시 받아도 분류는 다시 받지 않아요', async () => {
  qc.setQueryData(queryKeys.challengeCategories, [{ code: 'EXERCISE' }]);
  qc.setQueryData(queryKeys.challengeLounge(null), { v: 1 });
  await qc.invalidateQueries({ queryKey: queryKeys.challengesAll });
  expect(qc.getQueryState(queryKeys.challengeLounge(null))?.isInvalidated).toBe(true);
  expect(qc.getQueryState(queryKeys.challengeCategories)?.isInvalidated).toBe(false);
});
