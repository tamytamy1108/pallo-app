/**
 * 라운지 커뮤니티 탭 — `/community/posts` (docs/api/openapi.yaml · 백엔드 MobileCommunityPostController · PostDetailController · ReactionController · CommentController).
 *
 * 활성 멤버십이 있는 회원은 지점 · 공개범위와 상관없이 모든 글을 봐요. 하트 · 스크랩 · 댓글 · 댓글 하트도 같은 기준이에요
 * (멤버십이 끝났거나 없으면 403). 지점 거르기를 주면 그 지점 글 + 지점 없는 글만 와요.
 */
import type { PhotoFraming } from '@/lib/photo-framing';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';
import { uploadImage } from './upload-image';

type Opts = { signal?: AbortSignal };

/** 글 주제 (서버 PostTopic) */
export type CommunityTopic = 'DAILY' | 'STUDY' | 'EVENT' | 'TRAVEL' | 'CLUB' | 'MEETUP';

export type CommunityPost = {
  id: string;
  topic: CommunityTopic;
  body: string;
  /** 사진 주소(서버 FQDN 그대로) — 올린 순서. 없으면 [] */
  images: string[];
  /** 사진 비율 가로 / 세로 (사진 없으면 null) — 게시물 틀 비율 (3:4 ~ 1.91:1, 앱이 그릴 때 한 번 더 맞춰요) */
  ratio: number | null;
  /**
   * images 와 같은 순서로 장마다 맞춘 확대 · 위치 (lib/photo-framing PhotoFraming). 서버에 없는 칸 — TODO(고도화) 글쓰기 확대 · 위치 맞추기와 함께 서버에 추가.
   * 지금 글쓰기는 맞추기 없이 늘 처음 모양이라, 없으면 장마다 틀 가운데로 꽉 채워(cover) 그려요.
   */
  frames?: PhotoFraming[] | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  scrappedByMe: boolean;
  /** avatarPath: 서버 합성 아바타 얼굴 이미지 주소 — 없으면 null 이라 이름으로 지은 얼굴 */
  author: { code: string; nickname: string; branchName: string | null; avatarPath: string | null };
  createdAt: string;
};

export type CommunityPostPage = { items: CommunityPost[]; nextCursor: string | null };

export type CommunityFeedParams = {
  topic?: CommunityTopic | null;
  /** 지점 코드 — 비었으면 전체 지점 */
  branchCodes?: string[];
  cursor?: string | null;
  size?: number;
};

/** 추천 탭 서브 칩 — 순서는 서버가 정해요 (지금: ALL = 최신순, HOT = 최근 7일 하트 많은 순) */
export type RecommendPick = 'ALL' | 'HOT';

export type RecommendedParams = {
  pick: RecommendPick;
  /** 지점 코드 — 비었으면 전체 지점 */
  branchCodes?: string[];
  cursor?: string | null;
  size?: number;
};

/** 하트 · 스크랩 토글 결과: 누른 뒤 내 상태 · 글 전체 수 */
export type CommunityReaction = { on: boolean; count: number };

/** 좋아요 누른 사람 한 줄 (백엔드 CommunityLikersResponse.Liker) — 누르면 그 사람 프로필 */
export type CommunityLiker = {
  code: string;
  displayName: string;
  /** 서버 합성 얼굴 이미지 주소 — 없으면 null (이름으로 지은 얼굴) */
  avatarPath: string | null;
  /** 연동된 지점 — 없으면 null */
  branchName: string | null;
  /** 이 줄이 나인지 */
  me: boolean;
};

/**
 * 좋아요 누른 사람 (백엔드 CommunityLikersResponse) — 내가 눌렀으면 맨 앞에 나, 그 뒤로 최근 누른 순 앞 30명.
 * total 은 카드 하트 수와 같아요 (탈퇴 · 차단으로 목록에서 빠진 사람도 세요)
 */
export type CommunityLikers = { total: number; items: CommunityLiker[] };

/** 공용 댓글 (서버 CommentResponse) */
export type CommunityComment = {
  id: string;
  authorCode: string;
  authorNickname: string;
  authorAvatarPath: string | null;
  content: string;
  parentId: string | null;
  likeCount: number;
  viewerLiked: boolean;
  isMine: boolean;
  isDeleted: boolean;
  isDeletedByAdmin: boolean;
  isHidden: boolean;
  hiddenReason: string | null;
  isAuthor: boolean;
  createdAt: string;
  editedAt: string | null;
};

export type CommunityCommentList = {
  rows: { comment: CommunityComment; replies: CommunityComment[] }[];
  /** 최상위 댓글 수 (더 보기 판정) */
  totalCount: number;
  /** 답글까지 모두 (화면의 '댓글 N') */
  commentCount: number;
};

/**
 * 서버(공용 댓글 · 번개 후기)는 지운 댓글도 스레드를 지키려고 목록에 남겨 보내요 (isDeleted · 본문은 '삭제된 댓글입니다.' 같은 안내 문구).
 * 지운 답글은 빼고, 살아 있는 답글이 없는 지운 댓글은 통째로 빼요(null). 답글이 남은 지운 댓글만 자리로 둬요.
 */
export function liveThread<T extends { isDeleted: boolean }>(head: T, replies: T[]): { head: T; replies: T[] } | null {
  const live = replies.filter((r) => !r.isDeleted);
  return head.isDeleted && !live.length ? null : { head, replies: live };
}

/** 글쓰기 본문 (POST /community/posts) — 사진은 먼저 올려 받은 path 로 */
export type CommunityPostWriteBody = {
  topic: CommunityTopic;
  body: string;
  /** 업로드 API 가 준 path (올린 순서, 0번이 첫 장) — 10장까지 */
  imageUrls: string[];
  /** 사진 틀 비율 가로 / 세로 (0.75 ~ 1.91, 소수 셋째 자리) — 사진이 없으면 null */
  ratio: number | null;
  /** 올릴 지점 코드 — GET /community/posts/writable-branches 후보 중 하나 (필수) */
  branchCode: string;
};

/** 글 고치기 본문 (PUT /community/posts/{id}) — 주제와 글만. 사진 · 사진 비율 · 지점은 고치지 않아요 (바꾸려면 지우고 다시 써요) */
export type CommunityPostEditBody = { topic: CommunityTopic; body: string };

/** 글을 올릴 수 있는 지점 (내 활성 멤버십 지점) */
export type WritableBranch = { code: string; name: string };

/**
 * 가짜 서버만 쓰는 값 — 서버 글에는 없는 칸(장마다 맞춘 확대 · 위치, 이름 줄)이라 기기 안 예시 글에 그대로 붙여요.
 * 실서버에는 보내지 않아요.
 */
export type CommunityPostWriteLocal = { who: string; frames?: PhotoFraming[] };

/** 댓글 한 번에 받는 수 — 글 하나 댓글은 대개 이 안이에요 */
export const COMMUNITY_COMMENT_PAGE = 50;

/* ───────── 가짜 서버 ───────── */

/**
 * 가짜 서버 — 기기 안 라운지 예시 데이터(data/lounge-store)를 보는 쪽(api/use-community)이 넣어 줘요.
 * 여기서 화면 · 저장소를 불러오지 않게 (api 테스트가 화면 부품까지 끌어오지 않도록).
 */
export type CommunityMockServer = {
  feed: (p: CommunityFeedParams) => CommunityPostPage;
  recommended: (p: RecommendedParams) => CommunityPostPage;
  post: (postId: string) => CommunityPost;
  like: (postId: string) => CommunityReaction;
  scrap: (postId: string) => CommunityReaction;
  likers: (postId: string) => CommunityLikers;
  comments: (postId: string) => CommunityCommentList;
  write: (body: CommunityPostWriteBody, local: CommunityPostWriteLocal) => CommunityPost;
  edit: (postId: string, body: CommunityPostEditBody) => CommunityPost;
  remove: (postId: string) => void;
  writableBranches: () => WritableBranch[];
  addComment: (postId: string, content: string, parentId: string | null) => CommunityComment;
  likeComment: (postId: string, commentId: string) => CommunityComment;
  editComment: (postId: string, commentId: string, content: string) => CommunityComment;
  deleteComment: (postId: string, commentId: string) => void;
};
const empty: CommunityMockServer = {
  feed: () => ({ items: [], nextCursor: null }),
  recommended: () => ({ items: [], nextCursor: null }),
  post: () => {
    throw new Error('가짜 서버가 아직 없어요');
  },
  like: () => ({ on: false, count: 0 }),
  scrap: () => ({ on: false, count: 0 }),
  likers: () => ({ total: 0, items: [] }),
  comments: () => ({ rows: [], totalCount: 0, commentCount: 0 }),
  write: () => {
    throw new Error('가짜 서버가 아직 없어요');
  },
  edit: () => {
    throw new Error('가짜 서버가 아직 없어요');
  },
  remove: () => undefined,
  writableBranches: () => [],
  addComment: () => {
    throw new Error('가짜 서버가 아직 없어요');
  },
  likeComment: () => {
    throw new Error('가짜 서버가 아직 없어요');
  },
  editComment: () => {
    throw new Error('가짜 서버가 아직 없어요');
  },
  deleteComment: () => undefined,
};
let mockServer: CommunityMockServer = empty;
export function setCommunityMock(server: CommunityMockServer) {
  mockServer = server;
}

/* ───────── API ───────── */

const postPath = (postId: string) => `/community/posts/${encodeURIComponent(postId)}`;

/** GET /community/posts?topic=&branch=&cursor=&size= — 최신순 한 쪽 */
export function fetchCommunityPosts(p: CommunityFeedParams, { signal }: Opts = {}): Promise<CommunityPostPage> {
  if (apiConfig.useMock) return mock('communityPosts', () => mockServer.feed(p));
  return http.get('/community/posts', {
    signal,
    query: {
      topic: p.topic ?? undefined,
      branch: p.branchCodes?.length ? p.branchCodes.join(',') : undefined,
      cursor: p.cursor ?? undefined,
      size: p.size,
    },
  });
}

/** GET /community/posts/recommended?pick=&branch=&cursor=&size= — 추천 탭 한 쪽 (받은 순서 그대로 그려요) */
export function fetchRecommendedPosts(p: RecommendedParams, { signal }: Opts = {}): Promise<CommunityPostPage> {
  if (apiConfig.useMock) return mock('communityRecommended', () => mockServer.recommended(p));
  return http.get('/community/posts/recommended', {
    signal,
    query: {
      pick: p.pick,
      branch: p.branchCodes?.length ? p.branchCodes.join(',') : undefined,
      cursor: p.cursor ?? undefined,
      size: p.size,
    },
  });
}

/**
 * GET /community/posts/{id} — 글 하나 (피드 카드와 같은 모양). 지운 글 · 없는 글 · 볼 수 없는 숨긴 글은 ApiError(404 · isNotFound),
 * 활성 멤버십이 없으면 403
 */
export function fetchCommunityPost(postId: string, { signal }: Opts = {}): Promise<CommunityPost> {
  if (apiConfig.useMock) return mock('communityPost', () => mockServer.post(postId));
  return http.get(postPath(postId), { signal });
}

/**
 * POST /uploads/images/community-post-image — 고른 사진(기기 uri) 한 장을 JPEG · PNG 로 바꿔 올리고 서버 path 를 돌려줘요 (api/upload-image).
 * 가짜 서버는 uri 를 그대로 path 로 돌려줘요(기기 안 글에 바로 보이게).
 */
export function uploadCommunityPostImage(uri: string): Promise<string> {
  if (apiConfig.useMock) return mock('uploadCommunityPostImage', () => uri);
  return uploadImage('community-post-image', uri);
}

/** GET /community/posts/writable-branches — 글을 올릴 수 있는 지점 (내 활성 멤버십 지점, 이름순) */
export function fetchWritableBranches({ signal }: Opts = {}): Promise<WritableBranch[]> {
  if (apiConfig.useMock) return mock('communityWritableBranches', () => mockServer.writableBranches());
  return http.get('/community/posts/writable-branches', { signal });
}

/** POST /community/posts — 글쓰기. 201, 피드 카드와 같은 모양으로 돌려줘요 (활성 멤버십이 없으면 409) */
export function writeCommunityPost(body: CommunityPostWriteBody, local: CommunityPostWriteLocal): Promise<CommunityPost> {
  if (apiConfig.useMock) return mock('communityWritePost', () => mockServer.write(body, local));
  return http.post('/community/posts', body);
}

/** PUT /community/posts/{id} — 내 글 고치기(주제 · 글만). 고친 카드 한 장을 돌려줘요. 남의 글 · 지운 글 · 멤버십이 끝났으면 409 */
export function editCommunityPost(postId: string, body: CommunityPostEditBody): Promise<CommunityPost> {
  if (apiConfig.useMock) return mock('communityEditPost', () => mockServer.edit(postId, body));
  return http.put(postPath(postId), body);
}

/** DELETE /community/posts/{id} — 내 글 지우기. 204, 남의 글 · 이미 지운 글이면 409 */
export function deleteCommunityPost(postId: string): Promise<void> {
  if (apiConfig.useMock) return mock('communityDeletePost', () => mockServer.remove(postId));
  return http.delete(postPath(postId));
}

/** POST /community/posts/{id}/like — 누를 때마다 켜고 꺼요 */
export function toggleCommunityLike(postId: string): Promise<CommunityReaction> {
  if (apiConfig.useMock) return mock('communityLike', () => mockServer.like(postId));
  return http.post(`${postPath(postId)}/like`);
}

/** POST /community/posts/{id}/scrap — 라운지 저장함에 담기 · 빼기 */
export function toggleCommunityScrap(postId: string): Promise<CommunityReaction> {
  if (apiConfig.useMock) return mock('communityScrap', () => mockServer.scrap(postId));
  return http.post(`${postPath(postId)}/scrap`);
}

/** GET /community/posts/{id}/likers — 좋아요 누른 사람 (보는 기준은 글 상세와 같아요: 못 보는 글은 404) */
export function fetchCommunityLikers(postId: string, { signal }: Opts = {}): Promise<CommunityLikers> {
  if (apiConfig.useMock) return mock('communityLikers', () => mockServer.likers(postId));
  return http.get(`${postPath(postId)}/likers`, { signal });
}

/** GET /community/posts/{id}/comments — 최상위 최신순 + 답글 */
export function fetchCommunityComments(postId: string, { signal }: Opts = {}): Promise<CommunityCommentList> {
  if (apiConfig.useMock) return mock('communityComments', () => mockServer.comments(postId));
  return http.get(`${postPath(postId)}/comments`, { signal, query: { page: 1, size: COMMUNITY_COMMENT_PAGE } });
}

/** POST /community/posts/{id}/comments — parentId 를 주면 그 댓글의 답글 */
export function addCommunityComment(postId: string, content: string, parentId: string | null = null): Promise<CommunityComment> {
  if (apiConfig.useMock) return mock('communityAddComment', () => mockServer.addComment(postId, content, parentId));
  return http.post(`${postPath(postId)}/comments`, { content, parentId: parentId == null ? null : Number(parentId) });
}

/** PUT /community/posts/{id}/comments/{commentId} — 내 댓글 고치기 */
export function editCommunityComment(postId: string, commentId: string, content: string): Promise<CommunityComment> {
  if (apiConfig.useMock) return mock('communityEditComment', () => mockServer.editComment(postId, commentId, content));
  return http.put(`${postPath(postId)}/comments/${encodeURIComponent(commentId)}`, { content });
}

/** DELETE /community/posts/{id}/comments/{commentId} — 내 댓글 지우기 (답글이 있으면 '삭제된 댓글'로 남아요) */
export function deleteCommunityComment(postId: string, commentId: string): Promise<void> {
  if (apiConfig.useMock) return mock('communityDeleteComment', () => mockServer.deleteComment(postId, commentId));
  return http.delete(`${postPath(postId)}/comments/${encodeURIComponent(commentId)}`);
}

/** POST /community/posts/{id}/comments/{commentId}/like — 댓글 하트 켜고 끄기 */
export function toggleCommunityCommentLike(postId: string, commentId: string): Promise<CommunityComment> {
  if (apiConfig.useMock) return mock('communityCommentLike', () => mockServer.likeComment(postId, commentId));
  return http.post(`${postPath(postId)}/comments/${encodeURIComponent(commentId)}/like`);
}
