/**
 * 프로 노트가 캐시를 먼저 바꾸는지 (2026-12-09 속도 점검).
 * - 노트 쓰기(api/use-pro-note-write): 질문 지우기 · 되돌리기(원래 자리) · 다시 답 받기('답 쓰는 중')가 누르는 순간 바뀌고, 실패하면 되돌려요.
 * - 받은 노트(api/use-pros-note): 열람을 남기면 목록 줄 NEW 가 바로 꺼지고, 이미 읽은 줄이면 열 때 다시 보내지 않아요.
 */
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Page } from '../client';
import type { WriteNote, WriteQuestion } from '../pro-note-write';
import type { ProsNoteListItem } from '../pros-notes';
import { queryKeys } from '../queries';
import { useRemoveQuestion, useRestoreQuestion, useRetryQuestion } from '../use-pro-note-write';
import { useMarkProsNoteRead, useProsNote } from '../use-pros-note';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/home/attendance', () => ({ rewardAttendance: jest.fn() }));
jest.mock('../server-rewards', () => ({ announceServerReward: jest.fn() }));

const mockApi = { removeQuestion: jest.fn(), restoreQuestion: jest.fn(), retryQuestion: jest.fn(), markProsNoteRead: jest.fn(), fetchProsNote: jest.fn() };
jest.mock('../pro-note-write', () => ({
  ...jest.requireActual('../pro-note-write'),
  removeQuestion: (...a: unknown[]) => mockApi.removeQuestion(...a),
  restoreQuestion: (...a: unknown[]) => mockApi.restoreQuestion(...a),
  retryQuestion: (...a: unknown[]) => mockApi.retryQuestion(...a),
}));
jest.mock('../pros-notes', () => ({
  ...jest.requireActual('../pros-notes'),
  markProsNoteRead: (...a: unknown[]) => mockApi.markProsNoteRead(...a),
  fetchProsNote: (...a: unknown[]) => mockApi.fetchProsNote(...a),
}));

function later<T>() {
  let resolve: (v: T) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  Object.values(mockApi).forEach((f) => f.mockReset());
});
afterEach(() => queryClient.clear());

describe('노트 쓰기 — 질문 카드', () => {
  const NOTE = 'n1';
  const key = queryKeys.proNoteWrite(NOTE);
  const q = (id: string, over: Partial<WriteQuestion> = {}): WriteQuestion => ({ id, question: `질문 ${id}`, answer: `답 ${id}`, status: 'ANSWERED', askedAt: '2026-12-09T10:00:00Z', ...over });
  const note = (questions: WriteQuestion[]) => ({ id: NOTE, questions }) as WriteNote;
  const cards = () => queryClient.getQueryData<WriteNote>(key)?.questions.map((x) => x.id);

  beforeEach(() => queryClient.setQueryData(key, note([q('a'), q('b'), q('c')])));

  it('지우기: 카드가 바로 빠지고, 실패하면 돌아와요', async () => {
    const call = later<void>();
    mockApi.removeQuestion.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useRemoveQuestion(NOTE), { wrapper });
    await act(async () => result.current.mutate('b'));
    await waitFor(() => expect(cards()).toEqual(['a', 'c']));
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(cards()).toEqual(['a', 'b', 'c']));
  });

  it('되돌리기: 지운 카드를 원래 자리에 바로 끼워요 (서버엔 그 질문 id)', async () => {
    queryClient.setQueryData(key, note([q('a'), q('c')]));
    mockApi.restoreQuestion.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useRestoreQuestion(NOTE), { wrapper });
    await act(async () => result.current.mutate({ item: q('b'), index: 1 }));
    await waitFor(() => expect(cards()).toEqual(['a', 'b', 'c']));
    expect(mockApi.restoreQuestion).toHaveBeenCalledWith(NOTE, 'b');
  });

  it('다시 답 받기: 그 카드가 바로 답 쓰는 중(답 없음), 실패하면 되돌려요', async () => {
    queryClient.setQueryData(key, note([q('a'), q('b', { status: 'FAILED', answer: null })]));
    const call = later<void>();
    mockApi.retryQuestion.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useRetryQuestion(NOTE), { wrapper });
    await act(async () => result.current.mutate('b'));
    await waitFor(() => expect(queryClient.getQueryData<WriteNote>(key)?.questions[1]).toMatchObject({ status: 'ANSWERING', answer: null }));
    expect(queryClient.getQueryData<WriteNote>(key)?.questions[0].status).toBe('ANSWERED');
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(queryClient.getQueryData<WriteNote>(key)?.questions[1].status).toBe('FAILED'));
  });
});

describe('받은 노트 — 열람', () => {
  const listKey = queryKeys.prosNotes('RECEIVED', null);
  const row = (id: string, unread: boolean) => ({ note: { id }, unread }) as ProsNoteListItem;
  const list = (rows: ProsNoteListItem[]): InfiniteData<Page<ProsNoteListItem>, string | null> => ({ pages: [{ items: rows, nextCursor: null }], pageParams: [null] });
  const unread = () => queryClient.getQueryData<InfiniteData<Page<ProsNoteListItem>>>(listKey)?.pages[0].items.map((r) => [r.note.id, r.unread]);

  it('보내는 동안 목록 줄 NEW 가 꺼지고, 실패하면 다시 켜져요 (다음에 열 때 또 남기게)', async () => {
    queryClient.setQueryData(listKey, list([row('p1', true), row('p2', true)]));
    const call = later<void>();
    mockApi.markProsNoteRead.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useMarkProsNoteRead(), { wrapper });
    await act(async () => result.current.mutate('p2'));
    await waitFor(() => expect(unread()).toEqual([['p1', true], ['p2', false]]));
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(unread()).toEqual([['p1', true], ['p2', true]]));
  });

  it('목록 줄이 이미 읽음이면 노트를 열어도 열람을 다시 보내지 않아요 · 줄이 없거나 안 읽음이면 보내요', async () => {
    // 받은 노트 (viewerRole PARTICIPANT) 한 장
    mockApi.fetchProsNote.mockImplementation((id: string) =>
      Promise.resolve({
        note: { id, course: { courseId: 'c', title: '수업', languageLabel: '영어', branchName: '강남', date: '2026-12-09', time: '19:00', endTime: '21:00' }, leaderName: '프로', questionCount: 0, participantCount: 1, readCount: 0, sentAt: '2026-12-09T12:00:00Z', viewerRole: 'PARTICIPANT', previewQuestion: '' },
        questions: [],
        thanked: false,
        thanksCount: 0,
        thankedBy: [],
        messages: [],
      }),
    );
    mockApi.markProsNoteRead.mockReturnValue(new Promise(() => undefined));
    queryClient.setQueryData(listKey, list([row('read', false), row('new', true)]));

    const sent = () => mockApi.markProsNoteRead.mock.calls.map((c) => c[0]).sort();
    await renderHook(
      () => {
        useProsNote('read');
        useProsNote('new');
        useProsNote('none');
      },
      { wrapper },
    );
    await waitFor(() => expect(sent()).toEqual(['new', 'none']));
    expect(queryClient.getQueryState(queryKeys.prosNote('read'))?.status).toBe('success');
  });

  it('열람 기록이 실패해 줄이 되돌아가도 다시 보내며 돌지 않아요 (한 번만 · 다음에 열 때 다시)', async () => {
    mockApi.fetchProsNote.mockImplementation((id: string) =>
      Promise.resolve({
        note: { id, course: { courseId: 'c', title: '수업', languageLabel: '영어', branchName: '강남', date: '2026-12-09', time: '19:00', endTime: '21:00' }, leaderName: '프로', questionCount: 0, participantCount: 1, readCount: 0, sentAt: '2026-12-09T12:00:00Z', viewerRole: 'PARTICIPANT', previewQuestion: '' },
        questions: [],
        thanked: false,
        thanksCount: 0,
        thankedBy: [],
        messages: [],
      }),
    );
    // 인터넷이 끊긴 것처럼 조금 뒤에 실패
    mockApi.markProsNoteRead.mockImplementation(() => new Promise((_, reject) => setTimeout(() => reject(new Error('offline')), 20)));
    queryClient.setQueryData(listKey, list([row('loop', true)]));
    await renderHook(() => useProsNote('loop'), { wrapper });
    await waitFor(() => expect(mockApi.markProsNoteRead).toHaveBeenCalledTimes(1));
    await act(async () => new Promise((r) => setTimeout(r, 200)));
    expect(mockApi.markProsNoteRead).toHaveBeenCalledTimes(1);
    expect(unread()).toEqual([['loop', true]]);
  });
});
