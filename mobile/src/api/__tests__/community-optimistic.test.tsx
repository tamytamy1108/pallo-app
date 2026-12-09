/**
 * 라운지 · 챌린지 · 마이 낙관적 바꾸기 (api/use-community · use-challenge-detail · use-challenge-lounge · use-my-activity) —
 * 누르자마자 캐시가 바뀌고, 서버가 실패하면 피드를 통째로 다시 받지 않고 누르기 전으로 돌아오는지. 서버 함수만 대역. 실행: npm test
 */
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { showToast } from '@/components/ui/toast';
import type { SavedExpression } from '@/state/expressions';

import { setChallengeSaved, setChallengeVerificationLiked, type ChallengeDetailScreen, type ChallengeLounge, type ChallengeVerificationPost } from '../challenges';
import { deleteCommunityPost, toggleCommunityLike, toggleCommunityScrap, uploadCommunityPostImage, writeCommunityPost, type CommunityPost, type CommunityPostPage } from '../community';
import { MY_POSTS_KEY, restoreMyExpression, SAVED_POSTS_KEY, type MyExpression, type MyExpressionPage, type SavedPostPage } from '../my-activity';
import { queryKeys } from '../queries';
import { useLikeChallengeVerification } from '../use-challenge-detail';
import { useSetChallengeSaved } from '../use-challenge-lounge';
import { useDeleteCommunityPost, useToggleCommunityLike, useToggleCommunityScrap, useWriteCommunityPost } from '../use-community';
import { useRestoreMyExpression, useUnsaveSavedPost } from '../use-my-activity';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn(), showWarnToast: jest.fn() }));
jest.mock('../community', () => ({
  ...jest.requireActual('../community'),
  toggleCommunityLike: jest.fn(),
  toggleCommunityScrap: jest.fn(),
  deleteCommunityPost: jest.fn(),
  uploadCommunityPostImage: jest.fn(),
  writeCommunityPost: jest.fn(),
}));
jest.mock('../challenges', () => ({ ...jest.requireActual('../challenges'), setChallengeVerificationLiked: jest.fn(), setChallengeSaved: jest.fn() }));
jest.mock('../my-activity', () => ({ ...jest.requireActual('../my-activity'), restoreMyExpression: jest.fn(), saveMyExpression: jest.fn() }));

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

/** 실패하게 끝내고 훅이 오류 상태가 될 때까지 */
async function failWith(d: { reject: (e: unknown) => void; promise: Promise<unknown> }, isError: () => boolean) {
  await act(async () => {
    d.reject(new Error('서버 오류'));
    await d.promise.catch(() => {});
  });
  await waitFor(() => expect(isError()).toBe(true));
}

const post = (id: string, over: Partial<CommunityPost> = {}): CommunityPost => ({ id, likedByMe: false, likeCount: 1, scrappedByMe: true, commentCount: 0, ...over }) as CommunityPost;
const FEED_KEY = queryKeys.communityPosts(null, []);
const feedOf = (...items: CommunityPost[]): InfiniteData<CommunityPostPage, string | null> => ({ pages: [{ items, nextCursor: null } as CommunityPostPage], pageParams: [null] });
const feedPost = (qc: QueryClient, id: string) => qc.getQueryData<InfiniteData<CommunityPostPage>>(FEED_KEY)?.pages[0].items.find((p) => p.id === id);

afterEach(() => jest.clearAllMocks());

describe('커뮤니티 하트', () => {
  it('피드 · 저장함 카드가 바로 바뀌고, 실패하면 누르기 전으로 (피드는 다시 받지 않아요)', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(FEED_KEY, feedOf(post('p1'), post('p2')));
    qc.setQueryData<SavedPostPage>(SAVED_POSTS_KEY, { rows: [post('p1')], totalCount: 1 });
    const invalidate = jest.spyOn(qc, 'invalidateQueries');
    const d = deferred<{ on: boolean; count: number }>();
    jest.mocked(toggleCommunityLike).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useToggleCommunityLike(), { wrapper });

    await act(async () => result.current.mutate('p1'));
    await waitFor(() => expect(feedPost(qc, 'p1')).toMatchObject({ likedByMe: true, likeCount: 2 }));
    expect(qc.getQueryData<SavedPostPage>(SAVED_POSTS_KEY)?.rows[0]).toMatchObject({ likedByMe: true, likeCount: 2 });

    await failWith(d, () => result.current.isError);
    expect(feedPost(qc, 'p1')).toMatchObject({ likedByMe: false, likeCount: 1 });
    expect(qc.getQueryData<SavedPostPage>(SAVED_POSTS_KEY)?.rows[0]).toMatchObject({ likedByMe: false, likeCount: 1 });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: queryKeys.communityAll });
  });

  it('빠르게 두 번 누르면 앞 응답이 뒤에 누른 하트를 덮지 않고, 마지막 응답으로 맞춰요', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(FEED_KEY, feedOf(post('p1')));
    const d1 = deferred<{ on: boolean; count: number }>();
    const d2 = deferred<{ on: boolean; count: number }>();
    jest.mocked(toggleCommunityLike).mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const { result } = await renderHook(() => useToggleCommunityLike(), { wrapper });

    await act(async () => result.current.mutate('p1'));
    await act(async () => result.current.mutate('p1'));
    await waitFor(() => expect(feedPost(qc, 'p1')).toMatchObject({ likedByMe: false, likeCount: 1 }));

    await act(async () => d1.resolve({ on: true, count: 2 }));
    expect(feedPost(qc, 'p1')).toMatchObject({ likedByMe: false, likeCount: 1 });

    await act(async () => d2.resolve({ on: false, count: 1 }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(feedPost(qc, 'p1')).toMatchObject({ likedByMe: false, likeCount: 1 });
  });
});

describe('커뮤니티 스크랩', () => {
  it('피드 · 저장함 카드가 바로 바뀌고, 실패하면 누르기 전으로', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(FEED_KEY, feedOf(post('p1', { scrappedByMe: false })));
    const d = deferred<{ on: boolean; count: number }>();
    jest.mocked(toggleCommunityScrap).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useToggleCommunityScrap(), { wrapper });

    await act(async () => result.current.mutate('p1'));
    await waitFor(() => expect(feedPost(qc, 'p1')).toMatchObject({ scrappedByMe: true }));
    await failWith(d, () => result.current.isError);
    expect(feedPost(qc, 'p1')).toMatchObject({ scrappedByMe: false });
  });

  it('빠르게 두 번 누르면 앞 응답이 덮지 않고, 마지막 응답으로 맞춰요', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(FEED_KEY, feedOf(post('p1', { scrappedByMe: false })));
    const d1 = deferred<{ on: boolean; count: number }>();
    const d2 = deferred<{ on: boolean; count: number }>();
    jest.mocked(toggleCommunityScrap).mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);
    const { result } = await renderHook(() => useToggleCommunityScrap(), { wrapper });

    await act(async () => result.current.mutate('p1'));
    await act(async () => result.current.mutate('p1'));
    await waitFor(() => expect(feedPost(qc, 'p1')).toMatchObject({ scrappedByMe: false }));
    await act(async () => d1.resolve({ on: true, count: 1 }));
    expect(feedPost(qc, 'p1')).toMatchObject({ scrappedByMe: false });
    await act(async () => d2.resolve({ on: false, count: 0 }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(feedPost(qc, 'p1')).toMatchObject({ scrappedByMe: false });
  });
});

describe('내 글 지우기', () => {
  it('피드 · 저장함 · 내가 쓴 글에서 바로 빠지고, 실패하면 돌아오고 훅이 알려요', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(FEED_KEY, feedOf(post('p1'), post('p2')));
    qc.setQueryData<SavedPostPage>(SAVED_POSTS_KEY, { rows: [post('p1')], totalCount: 1 });
    qc.setQueryData<SavedPostPage>(MY_POSTS_KEY, { rows: [post('p1'), post('p3')], totalCount: 2 });
    const d = deferred<void>();
    jest.mocked(deleteCommunityPost).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useDeleteCommunityPost(), { wrapper });

    await act(async () => result.current.mutate('p1'));
    await waitFor(() => expect(feedPost(qc, 'p1')).toBeUndefined());
    expect(qc.getQueryData<SavedPostPage>(SAVED_POSTS_KEY)).toEqual({ rows: [], totalCount: 0 });
    expect(qc.getQueryData<SavedPostPage>(MY_POSTS_KEY)?.rows.map((p) => p.id)).toEqual(['p3']);

    await failWith(d, () => result.current.isError);
    expect(feedPost(qc, 'p1')).toBeDefined();
    expect(qc.getQueryData<SavedPostPage>(SAVED_POSTS_KEY)?.totalCount).toBe(1);
    expect(qc.getQueryData<SavedPostPage>(MY_POSTS_KEY)?.rows.map((p) => p.id)).toEqual(['p1', 'p3']);
    expect(showToast).toHaveBeenCalled();
  });
});

describe('커뮤니티 글쓰기 사진', () => {
  it('사진을 함께 올려도 고른 순서대로 보내요', async () => {
    const { wrapper } = setup();
    jest.mocked(uploadCommunityPostImage).mockImplementation((uri) => new Promise((res) => setTimeout(() => res(`url/${uri}`), uri === 'a' ? 20 : 1)));
    jest.mocked(writeCommunityPost).mockResolvedValue(post('new'));
    const { result } = await renderHook(() => useWriteCommunityPost(), { wrapper });
    const framing = { scale: 1, x: 0, y: 0 } as never;

    await act(async () => {
      await result.current.mutateAsync({ cat: 'daily', text: '글', photos: ['a', 'b', 'c'].map((uri) => ({ uri, framing })), ratio: 1, branchCode: 'B01', who: '나' });
    });
    expect(jest.mocked(writeCommunityPost).mock.calls[0][0].imageUrls).toEqual(['url/a', 'url/b', 'url/c']);
  });
});

describe('마이 저장함에서 빼기', () => {
  it('저장함에서 빼면 피드 카드의 저장 표시도 바로 꺼져요', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(FEED_KEY, feedOf(post('p1', { scrappedByMe: true })));
    qc.setQueryData<SavedPostPage>(SAVED_POSTS_KEY, { rows: [post('p1')], totalCount: 1 });
    jest.mocked(toggleCommunityScrap).mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useUnsaveSavedPost(), { wrapper });

    await act(async () => result.current.mutate('p1'));
    await waitFor(() => expect(feedPost(qc, 'p1')?.scrappedByMe).toBe(false));
    expect(qc.getQueryData<SavedPostPage>(SAVED_POSTS_KEY)).toEqual({ rows: [], totalCount: 0 });
  });
});

describe('표현 되돌리기', () => {
  it('뺀 자리(at)에 바로 다시 넣고 수를 하나 늘려요, 실패하면 되돌려요', async () => {
    const { qc, wrapper } = setup();
    const row = (id: string) => ({ id, expression: id, meaning: null, example: null, fixedSentence: null, sourceKind: null, sourceTitle: null, savedAt: '2026-12-01T00:00:00.000Z', correctionRequestId: 'r' }) as MyExpression;
    qc.setQueryData<MyExpressionPage>(queryKeys.myExpressions, { rows: [row('a'), row('c')], totalCount: 2 });
    const x: SavedExpression = { id: 'b', en: 'I am on it', ko: '제가 할게요', source: '', savedAt: Date.parse('2026-12-02T00:00:00Z'), core: 'on it', correctionRequestId: 'r1' };
    const d = deferred<MyExpression>();
    jest.mocked(restoreMyExpression).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useRestoreMyExpression(), { wrapper });

    await act(async () => result.current.mutate({ x, at: 1 }));
    await waitFor(() => expect(qc.getQueryData<MyExpressionPage>(queryKeys.myExpressions)?.rows.map((r) => r.id)).toEqual(['a', 'b', 'c']));
    expect(qc.getQueryData<MyExpressionPage>(queryKeys.myExpressions)?.totalCount).toBe(3);
    expect(qc.getQueryData<MyExpressionPage>(queryKeys.myExpressions)?.rows[1]).toMatchObject({ expression: 'on it', example: 'I am on it', correctionRequestId: 'r1' });

    await failWith(d, () => result.current.isError);
    expect(qc.getQueryData<MyExpressionPage>(queryKeys.myExpressions)?.rows.map((r) => r.id)).toEqual(['a', 'c']);
  });
});

describe('챌린지 인증 좋아요 · 찜', () => {
  const v = (id: number, over: Partial<ChallengeVerificationPost> = {}) => ({ id, viewerLiked: false, likeCount: 0, ...over }) as ChallengeVerificationPost;

  it('인증 탭 · 상세 최근 인증이 바로 켜지고, 실패하면 다시 받지 않고 되돌려요', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData<InfiniteData<ChallengeVerificationPost[]>>(queryKeys.challengeVerifications('c1'), { pages: [[v(1), v(2)]], pageParams: [1] });
    qc.setQueryData(queryKeys.challengeDetail('c1'), { recentVerifications: [v(1)] } as unknown as ChallengeDetailScreen);
    const invalidate = jest.spyOn(qc, 'invalidateQueries');
    const d = deferred<ChallengeVerificationPost>();
    jest.mocked(setChallengeVerificationLiked).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useLikeChallengeVerification('c1'), { wrapper });

    await act(async () => result.current.mutate({ postId: 1, on: true }));
    await waitFor(() => expect(qc.getQueryData<InfiniteData<ChallengeVerificationPost[]>>(queryKeys.challengeVerifications('c1'))?.pages[0][0]).toMatchObject({ viewerLiked: true, likeCount: 1 }));
    expect(qc.getQueryData<ChallengeDetailScreen>(queryKeys.challengeDetail('c1'))?.recentVerifications[0]).toMatchObject({ viewerLiked: true, likeCount: 1 });

    await failWith(d, () => result.current.isError);
    expect(qc.getQueryData<InfiniteData<ChallengeVerificationPost[]>>(queryKeys.challengeVerifications('c1'))?.pages[0][0]).toMatchObject({ viewerLiked: false, likeCount: 0 });
    expect(qc.getQueryData<ChallengeDetailScreen>(queryKeys.challengeDetail('c1'))?.recentVerifications[0]).toMatchObject({ viewerLiked: false });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('찜 하트: 라운지 카드 · 상세가 바로 바뀌고, 실패하면 되돌려요', async () => {
    const { qc, wrapper } = setup();
    const card = { id: 'c1', saved: false };
    qc.setQueryData(queryKeys.challengeLounge(null), { hot: [card], running: [card], joined: [], upcoming: [] } as unknown as ChallengeLounge);
    qc.setQueryData(queryKeys.challengeDetail('c1'), { challenge: { id: 'c1', saved: false } } as unknown as ChallengeDetailScreen);
    const d = deferred<void>();
    jest.mocked(setChallengeSaved).mockReturnValue(d.promise);
    const { result } = await renderHook(() => useSetChallengeSaved(), { wrapper });

    await act(async () => result.current.mutate({ id: 'c1', on: true }));
    await waitFor(() => expect(qc.getQueryData<ChallengeLounge>(queryKeys.challengeLounge(null))?.hot[0].saved).toBe(true));
    expect(qc.getQueryData<ChallengeDetailScreen>(queryKeys.challengeDetail('c1'))?.challenge.saved).toBe(true);

    await failWith(d, () => result.current.isError);
    expect(qc.getQueryData<ChallengeLounge>(queryKeys.challengeLounge(null))?.running[0].saved).toBe(false);
    expect(qc.getQueryData<ChallengeDetailScreen>(queryKeys.challengeDetail('c1'))?.challenge.saved).toBe(false);
  });
});
