/**
 * PRO'S NOTE 쓰기 (api/pros-note-write 가짜 서버 · use-pros-note-write) — 회차로 노트를 열고, 질문을 함께 보내 답을 받고,
 * 답을 못 받은 질문이 있으면 못 보내고, 보내면 같은 회차는 다시 못 열어요.
 * 가짜 서버 노트는 모듈 안에 남아서 아래 테스트는 순서대로 이어져요 (데모 회차 하나).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { setMockOptions } from '../mock';
import { fetchProsNoteDrafts, MOCK_DEMO_SESSION, openProsNote } from '../pros-note-write';
import { mergeItems, prosNoteWriteKeys, useProsNoteWrite } from '../use-pros-note-write';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

describe('mergeItems', () => {
  it('등록 중 질문과 같은 글의 "답 받는 중" 서버 질문은 하나만 보여요 (다시 열어 초안을 새로 받았을 때)', () => {
    const items = mergeItems(
      [
        { id: 'q1', question: 'A', answer: 'a', status: 'ANSWERED', askedAt: '' },
        { id: 'q2', question: 'B', answer: null, status: 'ANSWERING', askedAt: '' },
      ],
      [{ tempId: 't1', question: 'B', status: 'ANSWERING', requestError: null }],
      { q1: '지우지 못했어요' },
    );
    expect(items.map((i) => [i.key, i.status, i.requestError])).toEqual([
      ['q1', 'ANSWERED', '지우지 못했어요'],
      ['t1', 'ANSWERING', null],
    ]);
  });
});

describe('PRO\'S NOTE 쓰기 (가짜 서버 · 데모 회차)', () => {
  let queryClient: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  beforeEach(() => {
    // gcTime: Infinity — 캐시 비우기 타이머가 테스트가 끝난 뒤 jest 를 붙잡지 않게
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  });
  afterEach(() => queryClient.clear());

  it('같은 회차는 몇 번 열어도 같은 노트예요', async () => {
    const a = await openProsNote(MOCK_DEMO_SESSION);
    const b = await openProsNote(MOCK_DEMO_SESSION);
    expect(b.id).toBe(a.id);
    expect(a).toMatchObject({ sessionId: MOCK_DEMO_SESSION, closed: false, questions: [] });
    expect((await fetchProsNoteDrafts()).map((d) => d.id)).toEqual([a.id]);
  });

  it('질문을 연달아 더하면 함께 답을 받고, 답을 못 받은 질문이 있으면 못 보내요 — 지우면 보낼 수 있어요', async () => {
    const hook = await renderHook(() => useProsNoteWrite(MOCK_DEMO_SESSION), { wrapper });
    await waitFor(() => expect(hook.result.current.draft).not.toBeNull());
    expect(hook.result.current.canSend).toBe(false);

    // 가짜 서버를 조금 늦춰 '답 받는 중'을 잡아요
    setMockOptions({ delayMs: 50 });
    await act(async () => {
      hook.result.current.addQuestion('I very like it 왜 틀려요?');
      hook.result.current.addQuestion('commute 는 명사예요?');
      hook.result.current.addQuestion('실패하는 질문');
    });
    // 바로 '답 받는 중'으로 보여요
    expect(hook.result.current.items.map((i) => i.status)).toEqual(['ANSWERING', 'ANSWERING', 'ANSWERING']);

    await waitFor(() => expect(hook.result.current.answering).toBe(0));
    expect(hook.result.current.items.map((i) => i.status)).toEqual(['ANSWERED', 'ANSWERED', 'FAILED']);
    expect(hook.result.current.items[0].answer).toBeTruthy();
    expect(hook.result.current.canSend).toBe(false);

    await act(async () => hook.result.current.removeItem(hook.result.current.items[2]));
    await waitFor(() => expect(hook.result.current.items).toHaveLength(2));
    await waitFor(() => expect(hook.result.current.canSend).toBe(true));
  });

  it('등록 요청 자체가 실패하면 "등록 못 한 질문"으로 남고, 다시 받으면 등록돼요', async () => {
    const hook = await renderHook(() => useProsNoteWrite(MOCK_DEMO_SESSION), { wrapper });
    await waitFor(() => expect(hook.result.current.items).toHaveLength(2));

    setMockOptions({ fail: ['prosNoteAnswer'] });
    await act(async () => hook.result.current.addQuestion('How was your day?'));
    await waitFor(() => expect(hook.result.current.unregistered).toBe(1));
    const failed = hook.result.current.items[2];
    expect(failed).toMatchObject({ questionId: null, status: 'FAILED', requestError: '불러오지 못했어요' });
    expect(hook.result.current.canSend).toBe(false);

    setMockOptions({ fail: [] });
    await act(async () => hook.result.current.retryItem(failed));
    await waitFor(() => expect(hook.result.current.unregistered).toBe(0));
    await waitFor(() => expect(hook.result.current.items.map((i) => i.status)).toEqual(['ANSWERED', 'ANSWERED', 'ANSWERED']));
    expect(hook.result.current.items[2].questionId).not.toBeNull();
  });

  it('고치면 답을 새로 받아요', async () => {
    const hook = await renderHook(() => useProsNoteWrite(MOCK_DEMO_SESSION), { wrapper });
    await waitFor(() => expect(hook.result.current.items).toHaveLength(3));
    const first = hook.result.current.items[0];
    expect(hook.result.current.canEdit(first)).toBe(true);

    setMockOptions({ delayMs: 400 });
    await act(async () => hook.result.current.editQuestion(first.questionId!, 'I really like it 이 맞아요?'));
    // 바로 '답 받는 중'으로 (캐시 알림은 다음 틱에 와요)
    await waitFor(() => expect(hook.result.current.items[0]).toMatchObject({ status: 'ANSWERING', answer: null }));
    await waitFor(() => expect(hook.result.current.items[0]).toMatchObject({ status: 'ANSWERED', question: 'I really like it 이 맞아요?' }));
  });

  it('보내면 보낸 노트 id 가 오고 쓰기 캐시가 비어요 — 같은 회차는 다시 못 열고, 쓰는 중 목록에서도 빠져요', async () => {
    const hook = await renderHook(() => useProsNoteWrite(MOCK_DEMO_SESSION), { wrapper });
    await waitFor(() => expect(hook.result.current.canSend).toBe(true));
    const draftId = hook.result.current.draft!.id;

    let sentId = '';
    await act(async () => {
      sentId = await hook.result.current.send();
    });
    expect(sentId).toBe(draftId);
    expect(queryClient.getQueryData(prosNoteWriteKeys.draft(MOCK_DEMO_SESSION))).toBeUndefined();

    await expect(openProsNote(MOCK_DEMO_SESSION)).rejects.toMatchObject({ status: 409, code: 'illegal_operation' });
    expect(await fetchProsNoteDrafts()).toEqual([]);
  });
});
