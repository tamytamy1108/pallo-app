/**
 * 동아리 상세 바꾸기 훅이 캐시를 먼저 바꾸는지 (api/use-club-detail · 2026-12-09 속도 점검).
 * 좋아요 · 필독 · 글 지우기 · 일정 취소 · 빈자리 알림은 누르는 순간 바뀌고 실패하면 되돌려요.
 * 참석은 미리 바꾸지 않고 돌려받은 줄을 그 자리에 넣어요. 채팅은 임시 줄을 먼저 넣고 답으로 바꾸거나 빼요.
 */
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { ClubBoardPostRow, ClubChatPage, ClubChatRow, ClubMeetingRow } from '../club-detail';
import { useAttendClubMeeting, useClubMeetingVacancyAlert, useDeleteClubMeeting, useDeleteClubPost, useLikeClubPost, usePinClubPost, useSendClubChat } from '../use-club-detail';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('../use-my-code', () => ({ useMyCode: () => 'ME01' }));

const mockApi = {
  likeClubPost: jest.fn(),
  pinClubPost: jest.fn(),
  deleteClubPost: jest.fn(),
  deleteClubMeeting: jest.fn(),
  attendClubMeeting: jest.fn(),
  setClubMeetingVacancyAlert: jest.fn(),
  sendClubChat: jest.fn(),
};
jest.mock('../club-detail', () => ({
  ...jest.requireActual('../club-detail'),
  likeClubPost: (...a: unknown[]) => mockApi.likeClubPost(...a),
  pinClubPost: (...a: unknown[]) => mockApi.pinClubPost(...a),
  deleteClubPost: (...a: unknown[]) => mockApi.deleteClubPost(...a),
  deleteClubMeeting: (...a: unknown[]) => mockApi.deleteClubMeeting(...a),
  attendClubMeeting: (...a: unknown[]) => mockApi.attendClubMeeting(...a),
  setClubMeetingVacancyAlert: (...a: unknown[]) => mockApi.setClubMeetingVacancyAlert(...a),
  sendClubChat: (...a: unknown[]) => mockApi.sendClubChat(...a),
}));

const ID = 'c1';
const boardKey = ['clubs', ID, 'board'];
const meetingsKey = ['clubs', ID, 'meetings'];
const chatKey = ['clubs', ID, 'chat'];

/** 끝을 테스트가 정하는 약속 */
function later<T>() {
  let resolve: (v: T) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const post = (id: number, over: Partial<ClubBoardPostRow> = {}): ClubBoardPostRow => ({
  id,
  category: 'REVIEW',
  title: `글 ${id}`,
  content: '',
  pinned: false,
  authorCode: 'A',
  authorName: 'A',
  authorAvatarPath: null,
  authorHost: false,
  likeCount: 2,
  commentCount: 0,
  liked: false,
  canManage: true,
  canEdit: true,
  canComment: true,
  createdAt: '2026-12-01T10:00:00Z',
  imagePaths: [],
  ...over,
});

const meeting = (id: number, over: Partial<ClubMeetingRow> = {}): ClubMeetingRow => ({
  id,
  topic: `회차 ${id}`,
  meetDate: '2026-12-20',
  meetTime: '19:00:00',
  placeName: '라운지',
  placeAddress: null,
  capacity: 8,
  memo: null,
  hostCode: 'H',
  hostName: 'H',
  participantCount: 3,
  full: false,
  host: false,
  attending: false,
  canAttend: true,
  upcoming: true,
  participants: [],
  vacancyAlert: false,
  ...over,
});

const chatRow = (id: number, content: string): ClubChatRow => ({ id, authorCode: 'B', authorName: 'B', host: false, mine: false, content, createdAt: '2026-12-09T10:00:00Z' });

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const board = () => queryClient.getQueryData<ClubBoardPostRow[]>(boardKey);
const meetings = () => queryClient.getQueryData<ClubMeetingRow[]>(meetingsKey);
const chatItems = () => queryClient.getQueryData<InfiniteData<ClubChatPage>>(chatKey)?.pages[0].items;

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  Object.values(mockApi).forEach((f) => f.mockReset());
});
afterEach(() => queryClient.clear());

describe('게시판', () => {
  it('좋아요: 보내는 동안 하트 · 수가 바뀌고, 실패하면 되돌려요', async () => {
    queryClient.setQueryData(boardKey, [post(1), post(2)]);
    const call = later<ClubBoardPostRow>();
    mockApi.likeClubPost.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useLikeClubPost(ID), { wrapper });
    await act(async () => result.current.mutate({ postId: 2, on: true }));
    await waitFor(() => expect(board()?.[1]).toMatchObject({ liked: true, likeCount: 3 }));
    expect(board()?.[0]).toMatchObject({ liked: false, likeCount: 2 });
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(board()?.[1]).toMatchObject({ liked: false, likeCount: 2 }));
  });

  it('필독: 올리면 바로 맨 위로 (필독끼리 순서 그대로)', async () => {
    queryClient.setQueryData(boardKey, [post(1, { pinned: true }), post(2), post(3)]);
    mockApi.pinClubPost.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => usePinClubPost(ID), { wrapper });
    await act(async () => result.current.mutate({ postId: 3, pinned: true }));
    await waitFor(() => expect(board()?.map((x) => x.id)).toEqual([1, 3, 2]));
    expect(board()?.[1].pinned).toBe(true);
  });

  it('글 지우기: 줄이 바로 빠지고, 실패하면 돌아와요', async () => {
    queryClient.setQueryData(boardKey, [post(1), post(2)]);
    const call = later<void>();
    mockApi.deleteClubPost.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useDeleteClubPost(ID), { wrapper });
    await act(async () => result.current.mutate(1));
    await waitFor(() => expect(board()?.map((x) => x.id)).toEqual([2]));
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(board()?.map((x) => x.id)).toEqual([1, 2]));
  });
});

describe('정기 모임', () => {
  it('일정 취소: 회차가 바로 빠지고, 실패하면 돌아와요', async () => {
    queryClient.setQueryData(meetingsKey, [meeting(1), meeting(2)]);
    const call = later<void>();
    mockApi.deleteClubMeeting.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useDeleteClubMeeting(ID), { wrapper });
    await act(async () => result.current.mutate(2));
    await waitFor(() => expect(meetings()?.map((x) => x.id)).toEqual([1]));
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(meetings()?.map((x) => x.id)).toEqual([1, 2]));
  });

  it('빈자리 알림: 그 회차 줄만 바로 켜지고, 실패하면 꺼져요', async () => {
    queryClient.setQueryData(meetingsKey, [meeting(1), meeting(2)]);
    const call = later<ClubMeetingRow>();
    mockApi.setClubMeetingVacancyAlert.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useClubMeetingVacancyAlert(ID), { wrapper });
    await act(async () => result.current.mutate({ meetingId: 1, on: true }));
    await waitFor(() => expect(meetings()?.[0].vacancyAlert).toBe(true));
    expect(meetings()?.[1].vacancyAlert).toBe(false);
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(meetings()?.[0].vacancyAlert).toBe(false));
  });

  it('참석: 미리 바꾸지 않고, 돌려받은 줄을 그 자리에 넣어요 (목록을 다시 받지 않아요)', async () => {
    queryClient.setQueryData(meetingsKey, [meeting(1), meeting(2)]);
    const call = later<ClubMeetingRow>();
    mockApi.attendClubMeeting.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useAttendClubMeeting(ID), { wrapper });
    await act(async () => result.current.mutate({ meetingId: 2, on: true }));
    await waitFor(() => expect(mockApi.attendClubMeeting).toHaveBeenCalledWith(ID, 2, true));
    expect(meetings()?.[1]).toMatchObject({ attending: false, participantCount: 3 });
    await act(async () => {
      call.resolve(meeting(2, { attending: true, participantCount: 4 }));
      await call.promise;
    });
    await waitFor(() => expect(meetings()?.[1]).toMatchObject({ attending: true, participantCount: 4 }));
    expect(queryClient.getQueryState(meetingsKey)?.isInvalidated).toBe(false);
  });
});

describe('채팅', () => {
  const seed = () =>
    queryClient.setQueryData<InfiniteData<ClubChatPage, number | null>>(chatKey, { pages: [{ items: [chatRow(5, '안녕'), chatRow(4, '반가워요')], nextBefore: 4 }, { items: [chatRow(3, '옛 말')], nextBefore: null }], pageParams: [null, 4] });

  it('보내는 순간 내 임시 줄이 첫 쪽 맨 앞에 · 답이 오면 서버 줄로 바뀌어요', async () => {
    seed();
    const call = later<ClubChatRow>();
    mockApi.sendClubChat.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useSendClubChat(ID), { wrapper });
    await act(async () => result.current.mutate('새 말'));
    await waitFor(() => expect(chatItems()?.[0]).toMatchObject({ content: '새 말', mine: true, authorCode: 'ME01' }));
    expect(chatItems()?.[0].id).toBeLessThan(0);
    expect(chatItems()).toHaveLength(3);
    await act(async () => {
      call.resolve({ ...chatRow(6, '새 말'), mine: true });
      await call.promise;
    });
    await waitFor(() => expect(chatItems()?.[0].id).toBe(6));
    expect(chatItems()?.map((x) => x.id)).toEqual([6, 5, 4]);
  });

  it('못 보내면 임시 줄을 빼요', async () => {
    seed();
    const call = later<ClubChatRow>();
    mockApi.sendClubChat.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useSendClubChat(ID), { wrapper });
    await act(async () => result.current.mutate('새 말'));
    await waitFor(() => expect(chatItems()).toHaveLength(3));
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(chatItems()?.map((x) => x.id)).toEqual([5, 4]));
  });
});
