/**
 * 라운지 커뮤니티 탭 훅 — 피드(쪽 넘김) · 글 하나 · 하트 · 스크랩 · 댓글 목록 · 댓글 달기(답글) · 댓글 하트 (api/community).
 *
 * 글쓰기는 사진을 두 장씩 함께 올린 뒤(순서 유지) 그 path 로 글을 보내고, 다 되면 피드를 다시 받아요.
 * 하트 · 스크랩은 누르자마자 캐시(피드 · 글 하나 · 저장함)를 바꿔 보이고(서버를 기다리지 않게), 서버 응답 수로 맞춰요. 실패하면 누르기 전으로 되돌려요.
 * 댓글 하트는 서버 응답으로 바꾸고, 실패하면 다시 받아요.
 * 가짜 서버는 기기 안 라운지 예시 데이터(data/lounge-store)를 그대로 써요 — 서버가 없을 때도 지금과 같은 글 · 하트 · 댓글이 보여요.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type Query, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { Comment } from '@/components/common/comments-sheet';
import { LG_C, LG_LIKERS, nameHash, type AllSub, type ComSub, type Post, type PostCat } from '@/data/lounge';
import { addPost, addPostComment, editPost, findItem, getLounge, postComments, removePost, setPostComments, toggleLike, toggleSave, useLounge } from '@/data/lounge-store';
import type { PhotoFraming } from '@/lib/photo-framing';
import { agoLabel, parseAgo, whenLabel } from '@/lib/when';
import { getMe } from '@/state/me';
import { showToast } from '@/components/ui/toast';

import {
  addCommunityComment,
  deleteCommunityComment,
  deleteCommunityPost,
  editCommunityComment,
  editCommunityPost,
  fetchCommunityComments,
  fetchCommunityLikers,
  fetchCommunityPost,
  fetchCommunityPosts,
  fetchRecommendedPosts,
  fetchWritableBranches,
  liveThread,
  setCommunityMock,
  toggleCommunityCommentLike,
  toggleCommunityLike,
  toggleCommunityScrap,
  uploadCommunityPostImage,
  writeCommunityPost,
  type CommunityComment,
  type CommunityCommentList,
  type CommunityLikers,
  type CommunityPost,
  type CommunityPostPage,
  type CommunityTopic,
  type RecommendPick,
  type WritableBranch,
} from './community';
import { mockBlockedCodes } from './blocks';
import { apiConfig } from './config';
import { apiErrorMessage, isNotFound } from './errors';
import { MY_POSTS_KEY, SAVED_POSTS_KEY, type SavedPostPage } from './my-activity';
import { queryKeys, SLOW_CHANGING_STALE_MS } from './queries';
import { uploadInOrder } from './upload-many';
import { branchCodesOf, sameBranch, useLoungeBranches } from './use-lounge-branches';
import { giveTalkSpark } from '@/lib/talk-spark';

/* ───────── 주제 칩 ↔ 서버 주제 ───────── */

const TOPIC_OF: Record<PostCat, CommunityTopic> = { daily: 'DAILY', study: 'STUDY', event: 'EVENT', travel: 'TRAVEL', club: 'CLUB', meet: 'MEETUP' };
const CAT_OF: Record<CommunityTopic, PostCat> = { DAILY: 'daily', STUDY: 'study', EVENT: 'event', TRAVEL: 'travel', CLUB: 'club', MEETUP: 'meet' };
/** 커뮤니티 서브 칩 → 서버 topic ('전체'면 null) */
export const topicOfSub = (sub: ComSub): CommunityTopic | null => (sub === 'all' ? null : TOPIC_OF[sub]);

/* ───────── 카드 · 댓글 모양으로 ───────── */

const AV = [LG_C.y, LG_C.sky, LG_C.pk, LG_C.lpu, LG_C.mint];

/**
 * 서버 글 → 카드(PostCard 모양). 가짜 서버일 때는 예시 글의 그림 · 스티커 · 역할을 그대로 더해요 (서버 글엔 없는 칸).
 */
export function toCardPost(d: CommunityPost): Post {
  const at = Date.parse(d.createdAt);
  const seed = apiConfig.useMock ? findItem(d.id) : undefined;
  const extra = seed && seed.k === 'post' ? { pic: seed.pic, lbl: seed.lbl, frames: seed.frames, av: seed.av, role: seed.role, club: seed.club, expr: seed.expr, time: seed.time, at: seed.at } : null;
  return {
    id: d.id,
    k: 'post',
    cat: CAT_OF[d.topic],
    who: d.author.nickname,
    whoCode: d.author.code,
    av: AV[nameHash(d.author.code) % AV.length],
    face: d.author.avatarPath,
    br: d.author.branchName ?? '',
    role: '',
    time: agoLabel(at),
    at,
    imgs: d.images.length ? d.images : undefined,
    ratio: d.ratio ?? undefined,
    n: d.images.length,
    likes: d.likeCount,
    text: d.body,
    ...extra,
    // 가짜 예시 글은 사진 대신 그림이라 장 수는 예시 그대로
    ...(extra && !d.images.length && seed && seed.k === 'post' ? { n: seed.n } : null),
    // 서버가 장마다 맞춘 값을 주면 그걸로 (가짜 예시 값보다 먼저)
    ...(d.frames?.length ? { frames: d.frames } : null),
  };
}

/**
 * 서버 댓글 → 댓글 창 모양. 창은 '다른 사람 하트 수 + 내 하트'로 세니까 내 하트를 빼서 넘겨요.
 * 지운 댓글(답글이 남아 자리만 지키는 줄 — liveThread)은 서버 안내 문구만: 내 것 · 하트로 다루지 않아요 (고치기 · 지우기 · 하트는 서버가 404)
 */
export function toSheetComment(c: CommunityComment, replies: CommunityComment[] = []): Comment {
  const live = !c.isDeleted;
  return {
    id: c.id,
    author: c.authorNickname,
    authorCode: c.authorCode,
    avatar: c.authorAvatarPath,
    text: c.content,
    time: agoLabel(Date.parse(c.createdAt)),
    mine: live && c.isMine,
    // '· 작성자' 도 서버 판정 그대로 (닉네임이 같은 다른 사람에게 붙지 않게)
    isAuthor: live && c.isAuthor,
    likes: live ? Math.max(0, c.likeCount - (c.viewerLiked ? 1 : 0)) : 0,
    liked: live && c.viewerLiked,
    replies: replies.length ? replies.map((r) => toSheetComment(r)) : undefined,
  };
}

/** 서버 댓글 목록(커뮤니티 · 챌린지 인증 · 이벤트 후기) → 댓글 창 목록 — 지운 댓글은 liveThread(api/community) 로 정리해요 */
export function toSheetComments(rows: CommunityCommentList['rows']): Comment[] {
  return rows.flatMap((t) => {
    const thread = liveThread(t.comment, t.replies);
    return thread ? [toSheetComment(thread.head, thread.replies)] : [];
  });
}

/* ───────── 피드 ───────── */

type FeedCache = InfiniteData<CommunityPostPage, string | null>;

/**
 * 커뮤니티 탭 피드 — 서브 칩(주제) · 고른 지점(이름)으로 서버가 걸러요. 끝에 닿으면 loadMore.
 * 당겨서 새로고침은 화면의 usePullRefresh 가 켜진 쿼리를 모두 다시 받아요.
 */
export function useCommunityFeed(sub: ComSub, branchNames: string[]) {
  const topic = topicOfSub(sub);
  return usePostFeed(branchNames, (codes) => ({
    queryKey: queryKeys.communityPosts(topic, codes),
    fetch: (cursor, signal) => fetchCommunityPosts({ topic, branchCodes: codes, cursor }, { signal }),
  }));
}

/** 추천 탭 서브 칩 → 서버 pick */
export const pickOfSub = (sub: AllSub): RecommendPick => (sub === 'hot' ? 'HOT' : 'ALL');

/**
 * 추천 탭 피드 — 지금은 커뮤니티 글만 (번개 · 이벤트 · 지도 카드는 나중에). 순서는 서버가 정해요:
 * 전체 = 최신순, 인기 = 최근 7일 하트 많은 순. 고른 지점은 커뮤니티 탭과 같이 걸러요.
 */
export function useRecommendedFeed(sub: AllSub, branchNames: string[]) {
  const pick = pickOfSub(sub);
  return usePostFeed(branchNames, (codes) => ({
    queryKey: queryKeys.communityRecommended(pick, codes),
    fetch: (cursor, signal) => fetchRecommendedPosts({ pick, branchCodes: codes, cursor }, { signal }),
  }));
}

/** 글 피드 공통 — 지점 이름 → 코드, 쪽 넘김, 가짜 서버에서 새 글을 올리면 다시 받기 */
function usePostFeed(
  branchNames: string[],
  make: (codes: string[]) => { queryKey: readonly unknown[]; fetch: (cursor: string | null, signal: AbortSignal) => Promise<CommunityPostPage> },
) {
  const branches = useLoungeBranches();
  const codes = useMemo(() => branchCodesOf(branches, branchNames), [branches, branchNames]);
  // 지점을 골랐는데 목록을 아직 못 받았으면 기다려요 (전체가 잠깐 보였다가 바뀌지 않게)
  const waiting = branchNames.length > 0 && branches.length === 0;
  const { queryKey, fetch } = make(codes);
  const q = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => fetch(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: !waiting,
  });
  const posts = useMemo(() => (q.data?.pages ?? []).flatMap((p) => p.items), [q.data]);
  // 가짜 서버: 기기에서 새 글을 올리면(예시 데이터에 더해져요) 다시 받아요. 실서버는 글쓰기 API 가 생길 때 그 훅이 맡아요
  const queryClient = useQueryClient();
  const mockCount = useLounge((s) => (apiConfig.useMock ? s.feed.length : 0));
  const firstCount = useRef(mockCount);
  useEffect(() => {
    if (mockCount === firstCount.current) return;
    firstCount.current = mockCount;
    void queryClient.invalidateQueries({ queryKey: ['community', 'posts'] });
  }, [mockCount, queryClient]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return { q, posts, loadMore };
}

/* ───────── 글 하나 ───────── */

/** 글 하나 캐시 키 — 피드 키(['community', 'posts', …])와 모양이 달라 따로 둬요 (communityAll 무효화에는 같이 걸려요) */
const communityPostKey = (id: string) => ['community', 'post', id] as const;

/** 이미 받아 둔 이 글 카드 — 피드 · 저장함 · 내가 쓴 글에서 찾아요 */
function findCachedPost(queryClient: QueryClient, id: string): CommunityPost | undefined {
  for (const [, data] of queryClient.getQueriesData<FeedCache>({ queryKey: ['community', 'posts'] })) {
    const hit = data?.pages.flatMap((pg) => pg.items).find((p) => p.id === id);
    if (hit) return hit;
  }
  for (const key of [SAVED_POSTS_KEY, MY_POSTS_KEY]) {
    const hit = queryClient.getQueryData<SavedPostPage>(key)?.rows.find((p) => p.id === id);
    if (hit) return hit;
  }
  return undefined;
}

/**
 * 글 하나 (GET /community/posts/{id}) — 알림 · 공유 링크 · 저장함처럼 피드 밖에서 서버 글 id 로 열 때.
 * 피드 · 저장함에서 받아 둔 카드가 있으면 그걸 먼저 보여 주고(placeholder), 서버 값이 오면 바꿔요.
 * enabled: 기기 예시 글이면 false (화면이 기기 글을 그려요).
 * notFound: 지운 글 · 없는 글 · 볼 수 없는 숨긴 글 (서버 404).
 */
export function useCommunityPost(id: string, enabled = true) {
  const queryClient = useQueryClient();
  const q = useQuery<CommunityPost>({
    queryKey: communityPostKey(id),
    queryFn: ({ signal }) => fetchCommunityPost(id, { signal }),
    enabled: enabled && !!id,
    placeholderData: () => findCachedPost(queryClient, id),
  });
  return {
    post: q.data,
    isPending: q.isPending,
    notFound: isNotFound(q.error),
    error: q.isError ? q.error : null,
    refetch: () => void q.refetch(),
  };
}

/** 캐시에 있는 이 글을 모두 바꿔요 — 피드 · 글 하나 · 저장함 · 내가 쓴 글 (마이 저장함 빼기도 같이 써요 · use-my-activity) */
export function patchCachedPost(queryClient: QueryClient, id: string, fn: (p: CommunityPost) => CommunityPost) {
  queryClient.setQueriesData<FeedCache>({ queryKey: ['community', 'posts'] }, (data) =>
    data ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.map((p) => (p.id === id ? fn(p) : p)) })) } : data,
  );
  queryClient.setQueryData<CommunityPost>(communityPostKey(id), (p) => (p ? fn(p) : p));
  for (const key of [SAVED_POSTS_KEY, MY_POSTS_KEY]) {
    queryClient.setQueryData<SavedPostPage>(key, (data) => (data ? { ...data, rows: data.rows.map((p) => (p.id === id ? fn(p) : p)) } : data));
  }
}

/** 글 카드가 든 캐시 — 피드 · 글 하나 · 저장함 · 내가 쓴 글 */
const isPostCache = (key: QueryKey) =>
  (key[0] === 'community' && (key[1] === 'posts' || key[1] === 'post')) ||
  (key.length === 2 && key[0] === SAVED_POSTS_KEY[0] && (key[1] === SAVED_POSTS_KEY[1] || key[1] === MY_POSTS_KEY[1]));

/** 이 캐시 값에 이 글이 들었나요 (피드 쪽 · 저장함 줄 · 글 하나) */
function hasPost(data: unknown, id: string): boolean {
  if (!data || typeof data !== 'object') return false;
  if ('pages' in data) return (data as FeedCache).pages.some((pg) => pg.items.some((p) => p.id === id));
  if ('rows' in data) return (data as SavedPostPage).rows.some((p) => p.id === id);
  return (data as CommunityPost).id === id;
}

/** 이 글이 든 캐시 — 아직 못 받은(비어 있는) 목록은 빼요. 받는 중인 걸 멈추면 다시 받지 않고 회색 칸에 머물러요 */
const postFilters = (id: string) => ({ predicate: (q: Query) => isPostCache(q.queryKey) && hasPost(q.state.data, id) });

type PostSnapshot = [QueryKey, unknown][];

/** 바꾸기 전에: 이 글이 든 캐시를 받는 중이면 멈추고(늦게 온 값이 누른 값을 덮지 않게) 지금 값을 남겨 둬요 */
async function holdPost(queryClient: QueryClient, id: string): Promise<PostSnapshot> {
  await queryClient.cancelQueries(postFilters(id));
  return queryClient.getQueriesData(postFilters(id));
}

const restorePosts = (queryClient: QueryClient, snap: PostSnapshot | undefined) => {
  for (const [key, data] of snap ?? []) queryClient.setQueryData(key, data);
};

/** 같은 글에 같은 일(하트 · 스크랩)이 아직 가는 중인 수 — 이 mutation 도 끝나기 전엔 하나로 세요 */
const pendingFor = (queryClient: QueryClient, mutationKey: QueryKey, postId: string) =>
  queryClient.isMutating({ mutationKey, predicate: (m) => m.state.variables === postId });

const LIKE_KEY = ['community', 'like'] as const;
const SCRAP_KEY = ['community', 'scrap'] as const;

/**
 * 하트 — 누르자마자 켜고 수를 맞춘 뒤, 서버가 준 수로 바꿔요. 실패하면 누르기 전으로 되돌려요.
 * 빠르게 여러 번 누르면 마지막 응답만 서버 값으로 맞춰요 — 앞 응답이 뒤에 누른 하트를 거꾸로 깜빡이게 하지 않게.
 */
export function useToggleCommunityLike() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: LIKE_KEY,
    mutationFn: (postId: string) => toggleCommunityLike(postId),
    onMutate: async (postId) => {
      const snap = await holdPost(queryClient, postId);
      patchCachedPost(queryClient, postId, (p) => ({ ...p, likedByMe: !p.likedByMe, likeCount: p.likeCount + (p.likedByMe ? -1 : 1) }));
      return { snap };
    },
    onSuccess: (r, postId) => {
      if (pendingFor(queryClient, LIKE_KEY, postId) <= 1) patchCachedPost(queryClient, postId, (p) => ({ ...p, likedByMe: r.on, likeCount: r.count }));
      void queryClient.invalidateQueries({ queryKey: queryKeys.communityLikers(postId) });
    },
    // 뒤에 누른 하트가 아직 가는 중이면 그쪽 응답이 맞춰요
    onError: (_e, postId, ctx) => {
      if (pendingFor(queryClient, LIKE_KEY, postId) <= 1) restorePosts(queryClient, ctx?.snap);
    },
  });
}

/** 좋아요 누른 사람 시트 — 시트를 열었을 때만 받아요 (GET /community/posts/{id}/likers) */
export function useCommunityLikers(postId: string, open: boolean) {
  return useQuery({
    queryKey: queryKeys.communityLikers(postId),
    queryFn: ({ signal }) => fetchCommunityLikers(postId, { signal }),
    enabled: open,
  });
}

/** 스크랩(라운지 저장함) — 돌려주는 값: 담았으면 true. 하트와 같이 실패하면 되돌리고, 마지막 응답만 서버 값으로 맞춰요 */
export function useToggleCommunityScrap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: SCRAP_KEY,
    mutationFn: (postId: string) => toggleCommunityScrap(postId),
    onMutate: async (postId) => {
      const snap = await holdPost(queryClient, postId);
      patchCachedPost(queryClient, postId, (p) => ({ ...p, scrappedByMe: !p.scrappedByMe }));
      return { snap };
    },
    onSuccess: (r, postId) => {
      if (pendingFor(queryClient, SCRAP_KEY, postId) <= 1) patchCachedPost(queryClient, postId, (p) => ({ ...p, scrappedByMe: r.on }));
    },
    onError: (_e, postId, ctx) => {
      if (pendingFor(queryClient, SCRAP_KEY, postId) <= 1) restorePosts(queryClient, ctx?.snap);
    },
  });
}

/* ───────── 글쓰기 ───────── */

const WRITABLE_BRANCHES_KEY = ['community', 'writable-branches'] as const;
const WRITABLE_BRANCHES_STALE_MS = SLOW_CHANGING_STALE_MS;
const NO_BRANCHES: WritableBranch[] = [];

/**
 * 글쓰기 폼 준비 — 글을 올릴 수 있는 지점(내 활성 멤버십 지점)과 기본 지점.
 * myBranch: 내 지점 이름(me.branch) — 같은 이름 지점이 있으면 그걸, 없으면 첫 지점을 기본으로 골라 둬요.
 */
export function useCommunityWriteForm(myBranch: string) {
  // 내 활성 멤버십 지점은 자주 안 바뀌어요 — 글쓰기를 열 때마다 다시 받지 않게 10분
  const q = useQuery({ queryKey: WRITABLE_BRANCHES_KEY, queryFn: ({ signal }) => fetchWritableBranches({ signal }), staleTime: WRITABLE_BRANCHES_STALE_MS });
  const branches = q.data ?? NO_BRANCHES;
  const defaultBranchCode = useMemo(() => branches.find((b) => sameBranch(b.name, myBranch))?.code ?? branches[0]?.code ?? null, [branches, myBranch]);
  return {
    branches,
    defaultBranchCode,
    /** 2곳 이상이면 화면이 지점을 고르게 해요 (1곳이면 칸 없이 그 지점) */
    pickBranch: branches.length > 1,
    branchesPending: q.isPending,
    branchesError: q.isError,
    /** 활성 멤버십 지점이 없어 글을 못 올려요 */
    noBranch: q.isSuccess && branches.length === 0,
    refetchBranches: () => void q.refetch(),
  };
}

export type WriteCommunityPostInput = {
  cat: PostCat;
  text: string;
  /** 고른 사진(기기 uri)과 장마다 맞춘 확대 · 위치 — 화면 순서대로 올려요 (0번이 첫 장) */
  photos: { uri: string; framing: PhotoFraming }[];
  /** 게시물 틀 비율 (첫 장 비율을 3:4 ~ 1.91:1 로 맞춘 값) */
  ratio: number;
  /** 올릴 지점 (useCommunityWriteForm 후보 중 하나) */
  branchCode: string;
  /** 가짜 서버가 이름 줄에 남길 이름 (실서버는 로그인 계정) */
  who: string;
};

/**
 * 커뮤니티 글쓰기 — 사진을 두 장씩 함께 올려(순서 유지 · api/upload-many) 받은 path 로 글을 보내요. 다 되면 커뮤니티 · 추천 피드와 마이(내 글 수)를 다시 받아요.
 * 사진 하나라도 실패하면 글은 보내지 않아요 (이미 올라간 사진은 서버에 쓰이지 않은 채 PENDING 으로 남아요).
 * 사진은 틀 가운데로 꽉 채워 그려요 — 장마다 확대 · 위치 맞추기(frames)는 TODO(고도화) (app/(app)/compose.tsx 참고).
 * 이달의 소통 스파크는 실서버가 커밋 뒤 주고 알림(푸시 SPARK)으로 알려요 — 응답에 sparks 는 없어요.
 */
export function useWriteCommunityPost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ cat, text, photos, ratio, branchCode, who }: WriteCommunityPostInput) => {
      const imageUrls = await uploadInOrder(photos, (p) => uploadCommunityPostImage(p.uri));
      return writeCommunityPost(
        { topic: TOPIC_OF[cat], body: text, imageUrls, ratio: imageUrls.length ? Math.round(ratio * 1000) / 1000 : null, branchCode },
        { who, frames: photos.length ? photos.map((p) => p.framing) : undefined },
      );
    },
    onSuccess: () => {
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ['community', 'posts'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]);
    },
  });
}

/**
 * 내 글 고치기 — 주제 · 글만 (사진 · 지점은 그대로). 서버가 준 고친 카드로 피드 · 글 하나 · 저장함 · 내가 쓴 글 캐시를 바로 바꾸고,
 * 주제가 바뀌면 주제 탭 목록이 달라지니 커뮤니티 · 추천 피드를 다시 받아요.
 */
export function useEditCommunityPost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, cat, text }: { id: string; cat: PostCat; text: string }) => editCommunityPost(id, { topic: TOPIC_OF[cat], body: text }),
    onSuccess: (post) => {
      patchCachedPost(queryClient, post.id, () => post);
      return queryClient.invalidateQueries({ queryKey: ['community', 'posts'] });
    },
  });
}

/**
 * 내 글 지우기 — 누르자마자 피드 · 저장함 · 내가 쓴 글에서 빼고(실패하면 되돌려요), 다 되면 그 글 하나는 캐시에서 빼고
 * 피드 · 저장함 · 내가 쓴 글 · 마이(내 글 수)를 다시 받아요.
 * 글 하나 화면에서 지웠으면 화면이 먼저 뒤로 가요 (components/lounge/post-card · onDeleted).
 */
export function useDeleteCommunityPost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCommunityPost(id),
    onMutate: async (id) => {
      const snap = await holdPost(queryClient, id);
      queryClient.setQueriesData<FeedCache>({ queryKey: ['community', 'posts'] }, (data) =>
        data ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.filter((p) => p.id !== id) })) } : data,
      );
      for (const key of [SAVED_POSTS_KEY, MY_POSTS_KEY]) {
        queryClient.setQueryData<SavedPostPage>(key, (data) =>
          data && data.rows.some((p) => p.id === id) ? { rows: data.rows.filter((p) => p.id !== id), totalCount: Math.max(0, data.totalCount - 1) } : data,
        );
      }
      return { snap };
    },
    // 알림은 훅에서 — 피드에서 지우면 카드(확인 창을 연 곳)가 바로 빠져서 부른 쪽 mutate 의 onSuccess · onError 가 안 불려요
    onError: (e, _id, ctx) => {
      restorePosts(queryClient, ctx?.snap);
      showToast(apiErrorMessage(e));
    },
    onSuccess: (_, id) => {
      showToast('글을 지웠어요');
      queryClient.removeQueries({ queryKey: communityPostKey(id) });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ['community', 'posts'] }),
        queryClient.invalidateQueries({ queryKey: SAVED_POSTS_KEY }),
        queryClient.invalidateQueries({ queryKey: MY_POSTS_KEY }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]);
    },
  });
}

/* ───────── 댓글 ───────── */

/** 댓글 창 목록 — 창을 열었을 때만 받아요 */
export function useCommunityComments(postId: string, open: boolean) {
  const q = useQuery({
    queryKey: queryKeys.communityComments(postId),
    queryFn: ({ signal }) => fetchCommunityComments(postId, { signal }),
    enabled: open,
  });
  const comments = useMemo(() => toSheetComments(q.data?.rows ?? []), [q.data]);
  return { q, comments };
}

/** 댓글 · 답글 달기 — 다 달면 목록과 글의 댓글 수를 다시 받아요 */
export function useAddCommunityComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ content, parentId }: { content: string; parentId?: string | null }) => addCommunityComment(postId, content, parentId ?? null),
    // 이달의 소통 스파크는 훅에서 — 부른 쪽 mutate 의 onSuccess 는 빠르게 두 번 보내면 앞의 것이 안 불려요 (점검 2026-12-07)
    onSuccess: () => {
      patchCachedPost(queryClient, postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
      giveTalkSpark();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.communityComments(postId) }),
  });
}

/** 내 댓글 고치기 */
export function useEditCommunityComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ commentId, content }: { commentId: string; content: string }) => editCommunityComment(postId, commentId, content),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.communityComments(postId) }),
  });
}

/** 내 댓글 지우기 — 목록과 글의 댓글 수를 다시 받아요 */
export function useDeleteCommunityComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => deleteCommunityComment(postId, commentId),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.communityComments(postId) }),
        queryClient.invalidateQueries({ queryKey: ['community', 'posts'] }),
        queryClient.invalidateQueries({ queryKey: communityPostKey(postId) }),
      ]),
  });
}

/** 댓글 하트 — 창이 먼저 켜 보이고, 서버 수로 목록을 맞춰요 */
export function useToggleCommunityCommentLike(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => toggleCommunityCommentLike(postId, commentId),
    onSuccess: (c) =>
      queryClient.setQueryData<CommunityCommentList>(queryKeys.communityComments(postId), (data) =>
        data
          ? {
              ...data,
              rows: data.rows.map((t) => ({
                comment: t.comment.id === c.id ? { ...t.comment, likeCount: c.likeCount, viewerLiked: c.viewerLiked } : t.comment,
                replies: t.replies.map((r) => (r.id === c.id ? { ...r, likeCount: c.likeCount, viewerLiked: c.viewerLiked } : r)),
              })),
            }
          : data,
      ),
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.communityComments(postId) }),
  });
}

/* ───────── 가짜 서버 (기기 안 예시 데이터) ───────── */

const MOCK_PAGE = 10;
/** 가짜 서버 '글을 올릴 수 있는 지점' 예시 (개발용 사람의 연동 지점 · 하나 더) */
const MOCK_BRANCHES: WritableBranch[] = [
  { code: 'HANAM', name: '하남점' },
  { code: 'JAMSIL', name: '잠실점' },
];
/** 가짜 서버의 내 code — 가짜 GET /me 의 code(state/me id)와 같아야 화면이 '내 글'을 알아봐요 (내 글 ⋯ 에 신고 · 차단이 뜨지 않게) */
const MOCK_ME = 'me';

/** 예시 댓글(창 모양) → 서버 모양 */
function mockCommentDto(c: Comment, parentId: string | null): CommunityComment {
  const ago = parseAgo(c.time) ?? 0;
  return {
    id: c.id,
    authorCode: c.mine ? MOCK_ME : c.author,
    authorNickname: c.author,
    authorAvatarPath: null,
    content: c.text,
    parentId,
    likeCount: (c.likes ?? 0) + (c.liked ? 1 : 0),
    viewerLiked: !!c.liked,
    isMine: !!c.mine,
    isDeleted: false,
    isDeletedByAdmin: false,
    isHidden: false,
    hiddenReason: null,
    isAuthor: false,
    createdAt: new Date(Date.now() - ago).toISOString(),
    editedAt: null,
  };
}

function mockPosts(): Post[] {
  const s = getLounge();
  // 차단한 멤버 글은 실서버처럼 빼요 (예시 글의 글쓴이 code 는 이름)
  const blocked = new Set(mockBlockedCodes());
  return s.feed.flatMap((p) => (p.k === 'post' && !s.hidden[p.who] && !blocked.has(p.who) ? [p] : []));
}

function mockPostDto(p: Post): CommunityPost {
  const s = getLounge();
  const liked = !!s.liked[p.id];
  const ago = parseAgo(p.time);
  const at = p.at ?? (ago === null ? Date.now() : Date.now() - ago);
  const topic: CommunityTopic = p.club ? 'CLUB' : TOPIC_OF[p.cat ?? 'daily'];
  return {
    id: p.id,
    topic,
    body: p.text,
    images: p.imgs ?? [],
    ratio: p.imgs?.length ? (p.ratio ?? 1) : null,
    likeCount: p.likes + (liked ? 1 : 0),
    commentCount: postComments(s, p).reduce((n, c) => n + 1 + (c.replies?.length ?? 0), 0),
    likedByMe: liked,
    scrappedByMe: !!s.saved[p.id],
    author: { code: p.mine ? MOCK_ME : p.who, nickname: p.who, branchName: p.br || null, avatarPath: null },
    createdAt: new Date(at).toISOString(),
  };
}

const mockPost = (id: string) => {
  const p = findItem(id);
  if (!p || p.k !== 'post') throw new Error('글을 찾을 수 없어요');
  return p;
};

/** 지점 없는 글 · '전 지점' 글은 늘 보여요. 두 지점('영등포 · 연신내')은 하나만 맞아도 */
const mockInBranches = (p: Post, branchCodes: string[]) =>
  !branchCodes.length || !p.br || p.br.includes('전 지점') || p.br.split(' · ').some((b) => branchCodes.some((c) => sameBranch(c, b)));

/** 가짜 서버 한 쪽 — cursor 는 몇 번째부터인지 */
function mockPage(all: Post[], cursor: string | null | undefined) {
  const from = cursor ? Number(cursor) : 0;
  const items = all.slice(from, from + MOCK_PAGE).map(mockPostDto);
  return { items, nextCursor: from + MOCK_PAGE < all.length ? String(from + MOCK_PAGE) : null };
}

/** 가짜 서버 좋아요 누른 사람 — 예시 멤버(LG_LIKERS)에서 글마다 다르게 · 내가 눌렀으면 맨 앞에 나 · 앞 30명 (서버 LIKERS_LIMIT 와 같게) */
function mockLikers(d: CommunityPost): CommunityLikers {
  const pool = LG_LIKERS.filter(([x]) => x !== d.author.nickname);
  const h = nameHash(d.id);
  const others = Math.min(d.likeCount - (d.likedByMe ? 1 : 0), 30 - (d.likedByMe ? 1 : 0));
  const items = Array.from({ length: Math.max(0, others) }, (_, i) => {
    const [name, , branch] = pool[(h + i) % pool.length];
    const n = i >= pool.length ? `${name}${Math.floor(i / pool.length) + 1}` : name;
    return { code: n, displayName: n, avatarPath: null, branchName: branch.split(' · ')[0], me: false };
  });
  const me = { code: MOCK_ME, displayName: getMe().name, avatarPath: null, branchName: getMe().branch || null, me: true };
  return { total: d.likeCount, items: d.likedByMe ? [me, ...items] : items };
}

/** 가짜 서버 '인기' 기간 (서버 HOT_WINDOW 와 같게) */
const MOCK_HOT_MS = 7 * 24 * 3600_000;

setCommunityMock({
  feed: ({ topic, branchCodes = [], cursor }) => {
    const all = mockPosts().filter((p) => {
      const t = p.club ? 'CLUB' : TOPIC_OF[p.cat ?? 'daily'];
      if (topic && !(t === topic || (topic === 'CLUB' && p.cat === 'club'))) return false;
      return mockInBranches(p, branchCodes);
    });
    return mockPage(all, cursor);
  },
  recommended: ({ pick, branchCodes = [], cursor }) => {
    const all = mockPosts().filter((p) => mockInBranches(p, branchCodes));
    if (pick !== 'HOT') return mockPage(all, cursor);
    // 서버처럼: 최근 7일 글을 하트 많은 순, 같으면 최신순
    const dto = new Map(all.map((p) => [p.id, mockPostDto(p)]));
    const at = (p: Post) => Date.parse(dto.get(p.id)!.createdAt);
    const likes = (p: Post) => dto.get(p.id)!.likeCount;
    const hot = all.filter((p) => Date.now() - at(p) <= MOCK_HOT_MS).sort((a, b) => likes(b) - likes(a) || at(b) - at(a));
    return mockPage(hot, cursor);
  },
  post: (id) => mockPostDto(mockPost(id)),
  like: (id) => {
    const p = mockPost(id);
    toggleLike(id);
    const d = mockPostDto(p);
    return { on: d.likedByMe, count: d.likeCount };
  },
  likers: (id) => mockLikers(mockPostDto(mockPost(id))),
  scrap: (id) => {
    mockPost(id);
    const on = toggleSave(id);
    return { on, count: on ? 1 : 0 };
  },
  comments: (id) => {
    const p = mockPost(id);
    const list = postComments(getLounge(), p);
    // 서버처럼 글쓴이가 단 댓글에 isAuthor (내 글이면 내 댓글 · 예시 글은 예시 이름이 겹치지 않아서 이름으로)
    const dto = (c: Comment, parentId: string | null) => ({ ...mockCommentDto(c, parentId), isAuthor: p.mine ? !!c.mine : c.author === p.who });
    return {
      rows: list.map((c) => ({ comment: dto(c, null), replies: (c.replies ?? []).map((r) => dto(r, c.id)) })),
      totalCount: list.length,
      commentCount: list.reduce((n, c) => n + 1 + (c.replies?.length ?? 0), 0),
    };
  },
  write: (body, local) => {
    // 예전 기기 글쓰기(compose)가 만들던 모양 그대로 — 커뮤니티 탭 '전체'로 돌려놔요 (addPost)
    const cat = CAT_OF[body.topic];
    const imgs = body.imageUrls;
    const br = MOCK_BRANCHES.find((b) => b.code === body.branchCode);
    if (!br) throw new Error('소속된 지점만 선택할 수 있어요');
    const post: Post = {
      id: `f${Date.now()}`,
      k: 'post',
      c0: 0,
      rec: true,
      cat,
      club: cat === 'club' ? '동아리' : undefined,
      who: local.who,
      av: LG_C.y,
      br: br.name,
      role: '',
      time: '방금',
      imgs: imgs.length ? imgs : undefined,
      frames: imgs.length ? local.frames : undefined,
      ratio: imgs.length ? (body.ratio ?? 1) : undefined,
      n: Math.max(1, imgs.length),
      likes: 0,
      text: body.body,
      mine: true,
    };
    addPost(post);
    return mockPostDto(post);
  },
  edit: (id, body) => {
    // 실서버처럼 내 글만 · 주제와 글만 바꿔요
    if (!mockPost(id).mine) throw new Error('쓴 사람만 고칠 수 있어요.');
    editPost(id, CAT_OF[body.topic], body.body);
    return mockPostDto(mockPost(id));
  },
  remove: (id) => {
    if (!mockPost(id).mine) throw new Error('작성자만 삭제할 수 있습니다.');
    removePost(id);
  },
  writableBranches: () => MOCK_BRANCHES,
  addComment: (id, content, parentId) => {
    const p = mockPost(id);
    // 실서버처럼 내 닉네임으로 남겨요 (예전엔 '나' 로 남아 보낸 뒤 이름이 바뀌어 보였어요)
    const me = getMe().name;
    if (!parentId) {
      addPostComment(p, me, content);
      const list = postComments(getLounge(), p);
      return mockCommentDto(list[list.length - 1], null);
    }
    const reply: Comment = { id: `${id}-r${Date.now()}`, author: me, text: content, time: '방금', mine: true, likes: 0 };
    setPostComments(id, postComments(getLounge(), p).map((c) => (c.id === parentId ? { ...c, replies: [...(c.replies ?? []), reply] } : c)));
    return mockCommentDto(reply, parentId);
  },
  likeComment: (id, commentId) => {
    const p = mockPost(id);
    let hit: { c: Comment; parent: string | null } | null = null;
    const flip = (c: Comment, parent: string | null): Comment => {
      if (c.id !== commentId) return c;
      const next = { ...c, liked: !c.liked };
      hit = { c: next, parent };
      return next;
    };
    setPostComments(id, postComments(getLounge(), p).map((c) => ({ ...flip(c, null), replies: c.replies?.map((r) => flip(r, c.id)) })));
    if (!hit) throw new Error('댓글을 찾을 수 없어요');
    const h = hit as { c: Comment; parent: string | null };
    return mockCommentDto(h.c, h.parent);
  },
  editComment: (id, commentId, content) => {
    const p = mockPost(id);
    const edit = (c: Comment) => (c.id === commentId ? { ...c, text: content } : c);
    const next = postComments(getLounge(), p).map((c) => ({ ...edit(c), replies: c.replies?.map(edit) }));
    setPostComments(id, next);
    const all = next.flatMap((c) => [{ c, parent: null as string | null }, ...(c.replies ?? []).map((r) => ({ c: r, parent: c.id }))]);
    const found = all.find((x) => x.c.id === commentId);
    if (!found) throw new Error('댓글을 찾을 수 없어요');
    return mockCommentDto(found.c, found.parent);
  },
  deleteComment: (id, commentId) => {
    const p = mockPost(id);
    setPostComments(id, postComments(getLounge(), p).flatMap((c) => (c.id === commentId ? [] : [{ ...c, replies: c.replies?.filter((r) => r.id !== commentId) }])));
  },
});

/** 화면 표시용: 가짜 예시 글의 '10분 전' 같은 글자를 지금 기준으로 */
export const cardWhen = (p: Post) => whenLabel(p.time, p.at);
