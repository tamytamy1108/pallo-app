/**
 * 지점을 골라 둔 이벤트 · 번개 탭이 지점 목록(GET /branches)을 기다리는지 (2026-12-09 리뷰).
 * 받는 동안은 기다리고(전 지점 목록을 받았다가 다시 받지 않게), 목록을 못 받으면 기다리지 않고 전 지점으로 받아요
 * — 기다리기만 하면 다시 시도할 곳 없이 회색 칸에 갇혀요.
 */
import { renderHook } from '@testing-library/react-native';

import { useEventListParams } from '../use-events';
import type { LoungeBranch } from '../use-lounge-branches';
import { useMeetLoungeParams } from '../use-meet-lounge';

const mockBranches = { branches: [] as LoungeBranch[], isPending: true, isError: false, refetch: jest.fn() };
jest.mock('../use-lounge-branches', () => ({
  ...jest.requireActual('../use-lounge-branches'),
  useLoungeBranchesQuery: () => mockBranches,
}));

const set = (s: Partial<typeof mockBranches>) => Object.assign(mockBranches, s);

beforeEach(() => set({ branches: [], isPending: true, isError: false }));

const HOOKS: [string, () => { params: { branchCodes: string[] }; ready: boolean }][] = [
  ['이벤트', () => useEventListParams(['가산'], 'all')],
  ['번개 · 동아리', () => useMeetLoungeParams(['가산'], null)],
];

it.each(HOOKS)('%s: 지점 목록을 받는 동안은 기다리고, 받으면 그 지점 코드로', async (_name, hook) => {
  const r = await renderHook(hook);
  expect(r.result.current.ready).toBe(false);
  set({ branches: [{ key: '가산', code: 'GS', name: '가산점', region: '서울' }], isPending: false });
  await r.rerender({});
  expect(r.result.current.ready).toBe(true);
  expect(r.result.current.params.branchCodes).toEqual(['GS']);
});

it.each(HOOKS)('%s: 지점 목록을 못 받으면 기다리지 않고 전 지점으로', async (_name, hook) => {
  set({ isPending: false, isError: true });
  const r = await renderHook(hook);
  expect(r.result.current.ready).toBe(true);
  expect(r.result.current.params.branchCodes).toEqual([]);
});

it('지점을 안 골랐으면 목록을 기다리지 않아요', async () => {
  const r = await renderHook(() => useEventListParams([], 'all'));
  expect(r.result.current.ready).toBe(true);
});
