/**
 * 튜토리얼 — 띄울 차례는 /me 의 tutorials(가짜 서버: 서버와 같은 판정) 하나로, 앱은 이번 실행의 다시 보기 · [나중에]만 더해요.
 * 실행: npm test
 */
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { setMockOptions } from '@/api/mock';
import { meQuery, queryKeys } from '@/api/queries';
import { useCompleteTutorial, useTutorialsDue } from '@/api/use-tutorials';
import { clearSavedData } from '@/lib/store';
import { updateMe } from '@/state/me';
import { updateOnboarding } from '@/state/onboarding';

import { endReplay, putOffMemberGuide, replayTutorial, useActiveTutorial } from '../state';

jest.mock('@/api/config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

/** 로그인 상태(api/session)처럼 /me 를 받아 두는 쪽(useQuery)과 함께 — 튜토리얼 훅은 그 캐시만 읽어요 */
async function render() {
  await queryClient.fetchQuery(meQuery());
  return renderHook(
    () => {
      useQuery(meQuery());
      return { due: useTutorialsDue(), active: useActiveTutorial(), complete: useCompleteTutorial() };
    },
    { wrapper },
  );
}

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clearSavedData();
  setMockOptions({ delayMs: 0, fail: [] });
  endReplay();
  updateOnboarding({ done: true });
});

describe('튜토리얼 차례 (/me tutorials)', () => {
  it('가입을 마친 비회원 — 처음 사용 가이드만', async () => {
    updateMe({ memberAccessLevel: 'UNREGISTERED' });
    const { result } = await render();
    expect(result.current.due).toEqual({ firstGuide: true, memberGuide: false });
    expect(result.current.active).toBe('first');
  });

  it('회원이면 처음 사용 가이드가 먼저, 끝내면 멤버 가이드', async () => {
    updateMe({ memberAccessLevel: 'ACTIVE_MEMBER' });
    const { result } = await render();
    expect(result.current.active).toBe('first');

    await act(() => result.current.complete.mutateAsync('FIRST_GUIDE'));
    await waitFor(() => expect(result.current.due).toEqual({ firstGuide: false, memberGuide: true }));
    expect(result.current.active).toBe('member');

    // 서버(가짜)에도 남아서 다시 받아도 그대로
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.me, exact: true }));
    expect(result.current.due.firstGuide).toBe(false);
  });

  it('비회원일 때는 멤버 가이드가 안 뜨다가, 회원이 되어 /me 를 다시 받으면 뜬다 (연동 승인)', async () => {
    updateMe({ memberAccessLevel: 'UNREGISTERED' });
    const { result } = await render();
    await act(() => result.current.complete.mutateAsync('FIRST_GUIDE'));
    await waitFor(() => expect(result.current.active).toBeNull());

    updateMe({ memberAccessLevel: 'ACTIVE_MEMBER' });
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.me, exact: true }));
    await waitFor(() => expect(result.current.active).toBe('member'));
  });

  it('멤버십이 끝난 지점 회원(INACTIVE)도 멤버 가이드 대상', async () => {
    updateMe({ memberAccessLevel: 'INACTIVE_MEMBER' });
    const { result } = await render();
    expect(result.current.due.memberGuide).toBe(true);
  });

  it('끝내기가 실패하면 /me 를 다시 받아 서버 값으로 돌아가요 (다음에 다시 떠요)', async () => {
    updateMe({ memberAccessLevel: 'UNREGISTERED' });
    const { result } = await render();
    setMockOptions({ fail: ['completeTutorial'] });
    await act(() => expect(result.current.complete.mutateAsync('FIRST_GUIDE')).rejects.toBeTruthy());
    await waitFor(() => expect(result.current.due.firstGuide).toBe(true));
  });

  it('옛 서버라 /me 에 tutorials 가 없으면 아무것도 띄우지 않아요', async () => {
    const { result } = await render();
    // 다시 받기가 이 값을 덮지 않게 (가짜 서버는 늘 tutorials 를 줘요)
    setMockOptions({ fail: ['me'] });
    await act(() => {
      queryClient.setQueryData(meQuery().queryKey, (old) => (old ? { ...old, tutorials: undefined as never } : old));
    });
    // 캐시를 고친 값은 다음 차례에 화면에 와요 (/me 는 2분 동안 다시 받지 않아서 열 때 다시 받기에 묻어오지 않아요)
    await waitFor(() => expect(result.current.due).toEqual({ firstGuide: false, memberGuide: false }));
    expect(result.current.active).toBeNull();
  });

  it('설정에서 다시 보기 — 차례가 아니어도 그 가이드를 띄우고, 닫으면 내려가요 (서버 값은 그대로)', async () => {
    updateMe({ memberAccessLevel: 'ACTIVE_MEMBER' });
    const { result } = await render();
    await act(() => result.current.complete.mutateAsync('FIRST_GUIDE'));
    await act(() => result.current.complete.mutateAsync('MEMBER_GUIDE'));
    await waitFor(() => expect(result.current.active).toBeNull());

    await act(() => replayTutorial('first'));
    expect(result.current.active).toBe('first');
    await act(() => endReplay());
    expect(result.current.active).toBeNull();
    expect(result.current.due).toEqual({ firstGuide: false, memberGuide: false });
  });

  // [나중에]는 이번 실행 동안 남아요 — 다른 경우에 새지 않게 맨 마지막에
  it('[나중에] — 자동으로 뜬 멤버 가이드를 이번 실행에서만 내려 두고, 서버 값(차례)은 그대로', async () => {
    updateMe({ memberAccessLevel: 'ACTIVE_MEMBER' });
    const { result } = await render();
    await act(() => result.current.complete.mutateAsync('FIRST_GUIDE'));
    await waitFor(() => expect(result.current.active).toBe('member'));

    await act(() => putOffMemberGuide());
    expect(result.current.active).toBeNull();
    expect(result.current.due.memberGuide).toBe(true);
    // 설정에서 다시 보기는 [나중에]와 상관없이 떠요
    await act(() => replayTutorial('member'));
    expect(result.current.active).toBe('member');
  });
});
