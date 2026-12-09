/**
 * 동아리 상세 안쪽 탭 훅 (api/club-detail.ts) — 서버 동아리(라운지에서 연 서버 id)일 때만 서버를 불러요.
 * 기기 예시 동아리 · 내가 기기에서 만든 동아리 · 가짜 서버(apiConfig.useMock)는 지금처럼 기기 상태(meet-store)로 그려요.
 * 그래서 훅마다 `remote`(= 서버 동아리 && 가짜 서버 아님)를 받아 그때만 받아요.
 *
 * 서버 모양 → 지금 화면 부품이 쓰는 모양(Member · BoardPost · Session · ChatMsg)으로 여기서 바꿔요 (화면은 그리기만).
 * 바꾸기(가입 · 나가기 · 글 · 좋아요 · 참석 …) 뒤에는 이 훅이 받은 값으로 캐시를 바꾸거나 다시 받아요.
 * 채팅은 실시간 연결이 아직 없어서, 채팅 탭이 열려 있는 동안 CHAT_POLL_MS 마다 첫 쪽을 다시 받아요.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { CLUB_REQ_SAMPLE, useMeetStore, type BoardPost, type ChatMsg } from '@/components/meet/meet-store';
import type { Member, Session } from '@/components/meet/model';
import { C, WEEK } from '@/data/meet';
import { agoLabel } from '@/lib/when';

import {
  addClubPostComment,
  answerHostHandover,
  approveClubJoin,
  attendClubMeeting,
  cancelHostHandover,
  closeClub,
  createClubMeeting,
  createClubPost,
  deleteClubMeeting,
  updateClubMeeting,
  deleteClubPost,
  deleteClubPostComment,
  fetchClubAlbum,
  fetchClubChat,
  fetchClubBoard,
  fetchClubJoinRequests,
  fetchClubMeetings,
  fetchClubMembers,
  fetchClubPostComments,
  greetClubMeeting,
  joinClub,
  kickClubMember,
  leaveClub,
  likeClubPost,
  pinClubPost,
  rejectClubJoin,
  requestHostHandover,
  sendClubChat,
  setClubMeetingVacancyAlert,
  updateClubPost,
  uploadClubBoardPhoto,
  writeClubJoinGreeting,
  type ClubBoardCategory,
  type ClubBoardPostRow,
  type ClubChatPage,
  type ClubChatRow,
  type ClubMeetingBody,
  type ClubMeetingEditBody,
  type ClubMeetingRow,
  type ClubMemberRow,
} from './club-detail';
import { liveThread } from './community';
import { endOfServer } from './hangout-fields';
import type { ClubDetail } from './meet-lounge';
import { queryKeys } from './queries';
import { uploadInOrder, uploadNewPhotos } from './upload-many';
import { useMyCode } from './use-my-code';
import { loadedOnly } from './query-client';
import { giveTalkSpark } from '@/lib/talk-spark';

/** 채팅을 다시 받는 간격 (실시간 연결 대신) */
export const CHAT_POLL_MS = 5000;

const keys = {
  members: (id: string) => ['clubs', id, 'members'] as const,
  joinRequests: (id: string) => ['clubs', id, 'join-requests'] as const,
  board: (id: string) => ['clubs', id, 'board'] as const,
  comments: (id: string, postId: number) => ['clubs', id, 'board', postId, 'comments'] as const,
  meetings: (id: string) => ['clubs', id, 'meetings'] as const,
  album: (id: string) => ['clubs', id, 'album'] as const,
  chat: (id: string) => ['clubs', id, 'chat'] as const,
};

/* ───────── 멤버 · 가입 ───────── */

/** 서버 멤버 → 화면 멤버 줄 (지점은 방장이 볼 때만 서버가 줘요 — 아니면 비워요) */
export function memberOfRow(r: ClubMemberRow, myCode: string | null): Member {
  const me = !!myCode && r.code === myCode;
  return { n: r.name, c: me ? C.y : r.host ? C.pk : C.sky, b: r.branchName ?? '', t: r.host ? (me ? '호스트 · 나' : '호스트') : me ? '나' : '', hi: '', me, uri: r.avatarPath, code: r.code };
}

/** 멤버 목록 — 나를 맨 앞에 (기기 멤버 목록과 같은 순서) */
export function useClubMembers(id: string, remote: boolean) {
  const myCode = useMyCode();
  const q = useQuery({ queryKey: keys.members(id), queryFn: ({ signal }) => fetchClubMembers(id, { signal }), enabled: remote });
  const members = useMemo(() => {
    const L = (q.data ?? []).map((r) => memberOfRow(r, myCode));
    return [...L.filter((m) => m.me), ...L.filter((m) => !m.me)];
  }, [q.data, myCode]);
  return { members, rows: q.data ?? [], isPending: remote && q.isPending, isError: remote && q.isError && !q.data, refetch: () => void q.refetch() };
}

/** 방장: 가입 신청 대기 */
export function useClubJoinRequests(id: string, enabled: boolean) {
  return useQuery({ queryKey: keys.joinRequests(id), queryFn: ({ signal }) => fetchClubJoinRequests(id, { signal }), enabled });
}

/** 기다리는 가입 신청 한 줄 (화면용) — id 는 승인 · 거절에 쓰는 멤버십 id, at 은 신청한 때 (기기 예시는 없어요) */
export type PendingJoin = { id: number; name: string; code: string; at: string | null };

/**
 * 호스트가 보는 기다리는 가입 신청 — 서버 동아리(remote)면 GET /join-requests, 기기 동아리(예시 · 가짜 서버)면
 * 기기 예시 신청(meet-store creq — 없으면 CLUB_REQ_SAMPLE, 승인 · 거절하면 빠져요). on = 호스트로 볼 때만.
 */
export function usePendingJoins(id: string, on: boolean, remote: boolean) {
  const q = useClubJoinRequests(id, on && remote);
  const local = useMeetStore((s) => s.creq[id]);
  const rows = useMemo<PendingJoin[]>(() => {
    if (!on) return [];
    if (remote) return (q.data ?? []).map((r) => ({ id: r.membershipId, name: r.name, code: r.code, at: r.joinedAt }));
    return (local ?? CLUB_REQ_SAMPLE).map((n, i) => ({ id: CLUB_REQ_SAMPLE.indexOf(n) + 1 || i + 100, name: n, code: n, at: null }));
  }, [on, remote, q.data, local]);
  return { rows, isPending: on && remote && q.isPending, isError: on && remote && q.isError, refetch: () => void q.refetch() };
}

function afterMembership(queryClient: QueryClient, id: string, d: ClubDetail) {
  queryClient.setQueryData(queryKeys.clubDetail(id), d);
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.members(id) }),
    queryClient.invalidateQueries({ queryKey: keys.joinRequests(id) }),
    queryClient.invalidateQueries({ queryKey: keys.meetings(id) }),
    queryClient.invalidateQueries({ queryKey: keys.board(id) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.meetLoungeAll }),
    queryClient.invalidateQueries({ queryKey: ['me', 'meets'] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
  ]);
}

function useMembershipMutation<V>(id: string, fn: (v: V) => Promise<ClubDetail>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: (d) => afterMembership(queryClient, id, d) });
}

/** 가입 신청 — 서버는 방장 승인제라 응답의 viewerRole 이 PENDING 이에요. greeting(선택)은 승인되면 게시판 '가입 인사' 글이 돼요 */
export const useJoinClub = (id: string) => useMembershipMutation<string | void>(id, (greeting) => joinClub(id, greeting || undefined));
/**
 * 대기 중인 가입 신청에 인사 남기기 · 바꾸기 (가입 신청 뒤 '가입 인사' 창). 승인되면 서버가 게시판 '가입 인사' 글로 올리고
 * 첫 인사 보상(+20✦)도 그때 줘요 — 지금은 받는 게 없어요.
 */
export function useWriteClubJoinGreeting(id: string) {
  return useMutation({ mutationFn: (greeting: string) => writeClubJoinGreeting(id, greeting) });
}
/** 신청 취소 · 나가기 */
export const useLeaveClub = (id: string) => useMembershipMutation<void>(id, () => leaveClub(id));
/** 방장: 가입 승인 */
export const useApproveClubJoin = (id: string) => useMembershipMutation<number>(id, (membershipId) => approveClubJoin(id, membershipId));
/** 방장: 가입 거절 (사유) */
export const useRejectClubJoin = (id: string) => useMembershipMutation<{ membershipId: number; reason: string }>(id, ({ membershipId, reason }) => rejectClubJoin(id, membershipId, reason));
/** 방장: 동아리 닫기 — 응답(닫힌 상세)으로 캐시를 바꾸고 라운지 · 내 모임을 다시 받아요 */
export const useCloseClub = (id: string) => useMembershipMutation<void>(id, () => closeClub(id));
/** 방장: 호스트 넘기기 요청 · 취소 */
export const useRequestHostHandover = (id: string) => useMembershipMutation<number>(id, (membershipId) => requestHostHandover(id, membershipId));
export const useCancelHostHandover = (id: string) => useMembershipMutation<void>(id, () => cancelHostHandover(id));
/** 받는 사람: 호스트 요청 수락 · 거절 */
export const useAnswerHostHandover = (id: string) => useMembershipMutation<boolean>(id, (accept) => answerHostHandover(id, accept));
/** 방장: 멤버 내보내기 (사유) */
export const useKickClubMember = (id: string) => useMembershipMutation<{ membershipId: number; reason: string }>(id, ({ membershipId, reason }) => kickClubMember(id, membershipId, reason));

/* ───────── 게시판 ───────── */

/**
 * 화면 글 종류 ↔ 서버 카테고리. 가입 인사 = GREETING (2026-12-03). 그 전 앱이 가입 인사로 올린 글은 서버에 '자유'(FREE)로 남아 있어
 * 그대로 '가입 인사' 칸에 보여요 (앱에 '자유' 칸이 없어요 — 고치면 GREETING 으로 바뀌어요) · 옛 '질문'은 모임 후기 칸에 보여요
 */
const KIND_OF: Record<ClubBoardCategory, BoardPost['k']> = { NOTICE: 'note', REVIEW: 'rev', GREETING: 'hi', FREE: 'hi', QUESTION: 'rev' };
export const CATEGORY_OF: Record<BoardPost['k'], ClubBoardCategory> = { note: 'NOTICE', rev: 'REVIEW', hi: 'GREETING' };

/** 서버 글을 그리는 모양 — 기기 글 모양 + 서버가 정한 값 */
export type ServerBoardPost = BoardPost & { /** 쓴 사람 회원 code (얼굴을 누르면 프로필) */ code: string; /** 쓴 사람 서버 합성 얼굴 이미지 주소 */ face: string | null; postId: number; liked: boolean; comments: number; canComment: boolean; canEdit: boolean; host: boolean; photos: string[] };

function postOfRow(r: ClubBoardPostRow): ServerBoardPost {
  return {
    id: String(r.id),
    postId: r.id,
    k: KIND_OF[r.category],
    w: r.authorName,
    code: r.authorCode,
    face: r.authorAvatarPath,
    pin: r.pinned || undefined,
    mine: r.canManage,
    ti: r.title,
    bd: r.content,
    t: agoLabel(Date.parse(r.createdAt)),
    // 기기 글은 lk 에 내 좋아요를 더해 보여 줘요 — 서버 글은 서버 수에서 내 것을 빼 두어 같은 식으로 그려요
    lk: r.likeCount - (r.liked ? 1 : 0),
    cm: [],
    liked: r.liked,
    comments: r.commentCount,
    canComment: r.canComment,
    canEdit: r.canEdit,
    host: r.authorHost,
    photos: r.imagePaths,
  };
}

export function useClubBoard(id: string, remote: boolean) {
  const q = useQuery({ queryKey: keys.board(id), queryFn: ({ signal }) => fetchClubBoard(id, { signal }), enabled: remote });
  const posts = useMemo(() => (q.data ?? []).map(postOfRow), [q.data]);
  return { posts, isPending: remote && q.isPending, isError: q.isError, refetch: () => void q.refetch() };
}

function useBoardMutation<V, R>(id: string, fn: (v: V) => Promise<R>, extra: (qc: QueryClient) => Promise<unknown> = () => Promise.resolve()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: keys.board(id) }), queryClient.invalidateQueries({ queryKey: keys.album(id) }), extra(queryClient)]),
  });
}

/** 글 하나에 붙일 수 있는 사진 수 (백엔드 ClubBoardPost.MAX_PHOTOS) */
export const CLUB_BOARD_MAX_PHOTOS = 10;

/**
 * 글쓰기 (공지 · 필독은 방장만 — 서버가 403). photos = 고른 사진(기기 uri) — 한 장씩 올린 뒤 그 path 로 글을 보내요 (사진첩에도 모여요).
 * 이달의 소통 스파크는 서버가 커밋 뒤 주고 알림(푸시 SPARK)으로 알려요 — 응답에 sparks 는 없어요
 */
export const useCreateClubPost = (id: string) =>
  useBoardMutation<{ k: BoardPost['k']; title: string; content: string; pinned: boolean; photos?: string[] }, ClubBoardPostRow>(id, async (v) => {
    const imagePaths = await uploadInOrder(v.photos ?? [], uploadClubBoardPhoto);
    const row = await createClubPost(id, { category: CATEGORY_OF[v.k], title: v.title, content: v.content, pinned: v.pinned, imagePaths });
    return row;
  });
/** 서버가 준 사진 주소인지 (고칠 때 그대로 두는 사진 — 다시 올리지 않아요). 기기 사진은 file: · blob: · content: · data: */

/** 글 고치기 (쓴 사람만) — 새로 고른 사진만 올리고, 그대로 둔 사진은 받은 주소 그대로 보내요. 필독은 그대로 */
export const useEditClubPost = (id: string) =>
  useBoardMutation<{ postId: number; k: BoardPost['k']; title: string; content: string; photos: string[] }, ClubBoardPostRow>(id, async (v) => {
    const imagePaths = await uploadNewPhotos(v.photos, uploadClubBoardPhoto);
    return updateClubPost(id, v.postId, { category: CATEGORY_OF[v.k], title: v.title, content: v.content, imagePaths });
  });

/**
 * 게시판 캐시를 먼저 바꾸는 바꾸기 (필독 · 좋아요 · 지우기) — 누르는 순간 화면이 바뀌고, 실패하면 되돌려요 (오류 토스트는 부른 쪽).
 * 끝나면 게시판을 다시 받아요. album: 사진첩도 바뀌는 것(글 지우기)만 사진첩도 다시 받아요.
 * 게시판 키 아래에 댓글 키가 있어서 exact — 열린 댓글 창 받기는 건드리지 않아요
 */
function useBoardOptimistic<V, R>(id: string, fn: (v: V) => Promise<R>, edit: (rows: ClubBoardPostRow[], v: V) => ClubBoardPostRow[], album = false) {
  const queryClient = useQueryClient();
  const key = keys.board(id);
  return useMutation({
    mutationFn: fn,
    onMutate: async (v: V) => {
      await queryClient.cancelQueries({ queryKey: key, exact: true, ...loadedOnly });
      const before = queryClient.getQueryData<ClubBoardPostRow[]>(key);
      if (before) queryClient.setQueryData<ClubBoardPostRow[]>(key, edit(before, v));
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) queryClient.setQueryData(key, ctx.before);
    },
    onSettled: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: key, exact: true }), album ? queryClient.invalidateQueries({ queryKey: keys.album(id) }) : null]),
  });
}

/** 필독 글은 맨 위에 (필독끼리는 순서 그대로 — 게시판 화면 pinsFirst 와 같아요) */
const pinnedFirst = (L: ClubBoardPostRow[]) => [...L.filter((x) => x.pinned), ...L.filter((x) => !x.pinned)];

export const usePinClubPost = (id: string) =>
  useBoardOptimistic(id, (v: { postId: number; pinned: boolean }) => pinClubPost(id, v.postId, v.pinned), (L, v) => pinnedFirst(L.map((x) => (x.id === v.postId ? { ...x, pinned: v.pinned } : x))));
/** 좋아요 — 하트 · 수를 바로 바꿔요 (사진첩은 그대로라 게시판만 다시 받아요) */
export const useLikeClubPost = (id: string) =>
  useBoardOptimistic(
    id,
    (v: { postId: number; on: boolean }) => likeClubPost(id, v.postId, v.on),
    (L, v) => L.map((x) => (x.id === v.postId && x.liked !== v.on ? { ...x, liked: v.on, likeCount: Math.max(0, x.likeCount + (v.on ? 1 : -1)) } : x)),
  );
/** 글 지우기 — 줄을 바로 빼요. 글 사진이 사진첩에서도 빠져서 사진첩도 다시 받아요 */
export const useDeleteClubPost = (id: string) =>
  useBoardOptimistic(id, (postId: number) => deleteClubPost(id, postId), (L, postId) => L.filter((x) => x.id !== postId), true);

/** 글 댓글 (댓글 창이 열렸을 때만) — 화면 댓글 모양으로 */
export function useClubPostComments(id: string, postId: number | null) {
  const q = useQuery({
    queryKey: keys.comments(id, postId ?? 0),
    queryFn: ({ signal }) => fetchClubPostComments(id, postId ?? 0, { signal }),
    enabled: postId != null,
  });
  // 서버는 지운 댓글도 남겨 보내요 — 지운 답글 · 답글 없는 지운 댓글은 빼고, 답글이 남은 지운 댓글은 안내 문구 줄로만 (liveThread)
  const comments = useMemo(
    () =>
      (q.data?.rows ?? []).flatMap(({ comment, replies }) => {
        const thread = liveThread(comment, replies);
        if (!thread) return [];
        const x = thread.head;
        return [
          {
            id: x.id,
            author: x.authorNickname,
            authorCode: x.authorCode,
            avatar: x.authorAvatarPath,
            text: x.isDeleted ? '삭제된 댓글이에요' : x.content,
            time: agoLabel(Date.parse(x.createdAt)),
            // 내 댓글은 서버 판정(isMine)만 — 닉네임은 겹칠 수 있어서 이름이 같다고 남의 댓글에 수정 · 삭제가 뜨면 안 돼요
            mine: !x.isDeleted && x.isMine,
            replies: thread.replies.map((y) => ({ id: y.id, author: y.authorNickname, authorCode: y.authorCode, avatar: y.authorAvatarPath, text: y.content, time: agoLabel(Date.parse(y.createdAt)), mine: y.isMine })),
          },
        ];
      }),
    [q.data],
  );
  return { comments, isPending: postId != null && q.isPending, isError: postId != null && q.isError, refetch: () => void q.refetch() };
}

/** 댓글 지우기 — 글의 댓글 수도 바뀌어서 게시판도 다시 받아요 */
export function useDeleteClubPostComment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { postId: number; commentId: string }) => deleteClubPostComment(id, v.postId, v.commentId),
    onSuccess: (_d, v) =>
      Promise.all([queryClient.invalidateQueries({ queryKey: keys.comments(id, v.postId) }), queryClient.invalidateQueries({ queryKey: keys.board(id) })]),
  });
}

export function useAddClubPostComment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { postId: number; content: string }) => addClubPostComment(id, v.postId, v.content),
    // 이달의 소통 스파크는 훅에서 — 부른 쪽 mutate 의 onSuccess 는 빠르게 두 번 보내면 앞의 것이 안 불려요 (점검 2026-12-07)
    onSuccess: (_r, v) => {
      giveTalkSpark();
      return Promise.all([queryClient.invalidateQueries({ queryKey: keys.comments(id, v.postId) }), queryClient.invalidateQueries({ queryKey: keys.board(id) })]);
    },
  });
}

/* ───────── 정기 모임 ───────── */

/** 서버 회차를 그리는 모양 — 기기 회차 모양 + 참석자 · 주소 · 참석할 수 있는지 */
export type ServerSession = Session & { meetingId: number; people: Member[]; address: string | null; canAttend: boolean; full: boolean; /** 내 빈자리 알림 */ vacancyAlert: boolean };

const DAY_MS = 864e5;

function sessionOfRow(r: ClubMeetingRow, i: number, myCode: string | null): ServerSession {
  const d = new Date(r.meetDate + 'T00:00');
  const t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  const tm = r.meetTime.slice(0, 5);
  // 자정 끝은 서버 '00:00' → 화면 '24:00' (보낼 때는 club-detail 이 다시 '00:00' 으로)
  const end = r.meetEndTime ? endOfServer(r.meetEndTime) : undefined;
  return {
    id: 'm' + r.id,
    meetingId: r.id,
    k: Math.round((d.getTime() - t0.getTime()) / DAY_MS),
    label: `${d.getMonth() + 1}.${d.getDate()}(${WEEK[d.getDay()]}) ${tm}${end ? '~' + end : ''}`,
    // 정원 없는 옛 회차는 지금 인원보다 넉넉히 (마감으로 보이지 않게)
    cap: r.capacity ?? r.participantCount + 1,
    cur: r.participantCount,
    me: r.attending,
    day: d.getDate(),
    mon: d.getMonth() + 1,
    no: i + 1,
    wd: WEEK[d.getDay()],
    tm,
    th: r.topic,
    made: r.host,
    place: r.placeName,
    memo: r.memo ?? undefined,
    end,
    people: r.participants.map((p) => {
      const me = !!myCode && p.code === myCode;
      return { n: p.name, c: me ? C.y : p.host ? C.pk : C.sky, b: '', t: p.host ? (me ? '호스트 · 나' : '호스트') : me ? '나' : '', hi: p.greeting ?? '', me, uri: p.avatarPath, code: p.code };
    }),
    address: r.placeAddress,
    canAttend: r.canAttend,
    full: r.full,
    vacancyAlert: r.vacancyAlert,
  };
}

/** 다가오는 회차 — soon: 4주 안 4개(홈) · all: 12주 안 12개(전체 일정) */
export function useClubSessions(id: string, remote: boolean) {
  const myCode = useMyCode();
  const q = useQuery({ queryKey: keys.meetings(id), queryFn: ({ signal }) => fetchClubMeetings(id, { signal }), enabled: remote });
  const { refetch } = q;
  return useMemo(() => {
    const L = (q.data ?? []).map((r, i) => sessionOfRow(r, i, myCode));
    return {
      soon: L.filter((s) => s.k < 29).slice(0, 4),
      all: L.filter((s) => s.k < 91).slice(0, 12),
      isPending: remote && q.isPending,
      // 한 번도 못 받았을 때만 (받아 둔 일정이 있으면 그대로 보여요)
      isError: remote && q.isError && !q.data,
      refetch: () => void refetch(),
    };
  }, [q.data, myCode, remote, q.isPending, q.isError, refetch]);
}

function useMeetingMutation<V, R>(id: string, fn: (v: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: keys.meetings(id) }), queryClient.invalidateQueries({ queryKey: ['me', 'meets'] })]),
  });
}

/** 방장: 일정 만들기 */
export const useCreateClubMeeting = (id: string) => useMeetingMutation<ClubMeetingBody, ClubMeetingRow>(id, (b) => createClubMeeting(id, b));
/** 만든 사람: 한 회차 고치기 */
export const useUpdateClubMeeting = (id: string) =>
  useMeetingMutation<{ meetingId: number; body: ClubMeetingEditBody }, ClubMeetingRow>(id, (v) => updateClubMeeting(id, v.meetingId, v.body));
/** 만든 사람: 일정 취소 (참석자에게 서버가 알려요) — 회차를 바로 빼고, 실패하면 되돌려요 */
export function useDeleteClubMeeting(id: string) {
  const queryClient = useQueryClient();
  const key = keys.meetings(id);
  return useMutation({
    mutationFn: (meetingId: number) => deleteClubMeeting(id, meetingId),
    onMutate: async (meetingId: number) => {
      await queryClient.cancelQueries({ queryKey: key, ...loadedOnly });
      const before = queryClient.getQueryData<ClubMeetingRow[]>(key);
      if (before) queryClient.setQueryData<ClubMeetingRow[]>(key, before.filter((r) => r.id !== meetingId));
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) queryClient.setQueryData(key, ctx.before);
    },
    onSettled: () => Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ['me', 'meets'] })]),
  });
}

/** 서버가 돌려준 회차 한 줄로 목록의 그 줄만 바꿔요 (목록을 다시 받지 않게) */
const putMeetingRow = (queryClient: QueryClient, id: string, row: ClubMeetingRow) =>
  queryClient.setQueryData<ClubMeetingRow[]>(keys.meetings(id), (L) => L?.map((r) => (r.id === row.id ? row : r)));

/**
 * 참석 · 참석 취소 — 참석자 · 인원은 서버가 정해서(정원 · 마감) 미리 바꾸지 않고, 돌려받은 줄을 그 자리에 넣어요.
 * 내 모임(마이)은 다시 받아요
 */
export function useAttendClubMeeting(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { meetingId: number; on: boolean }) => attendClubMeeting(id, v.meetingId, v.on),
    onSuccess: (row) => {
      putMeetingRow(queryClient, id, row);
      return queryClient.invalidateQueries({ queryKey: ['me', 'meets'] });
    },
  });
}

/** 회차 인사말 남기기 · 지우기(빈 글) */
export const useGreetClubMeeting = (id: string) => useMeetingMutation<{ meetingId: number; greeting: string }, ClubMeetingRow>(id, (v) => greetClubMeeting(id, v.meetingId, v.greeting));
/** 빈자리 알림 켜기 · 끄기 — 누르는 순간 그 회차 줄의 알림을 바꾸고, 실패하면 되돌려요 */
export function useClubMeetingVacancyAlert(id: string) {
  const queryClient = useQueryClient();
  const key = keys.meetings(id);
  return useMutation({
    mutationFn: (v: { meetingId: number; on: boolean }) => setClubMeetingVacancyAlert(id, v.meetingId, v.on),
    onMutate: async (v: { meetingId: number; on: boolean }) => {
      await queryClient.cancelQueries({ queryKey: key, ...loadedOnly });
      const before = queryClient.getQueryData<ClubMeetingRow[]>(key);
      if (before) queryClient.setQueryData<ClubMeetingRow[]>(key, before.map((r) => (r.id === v.meetingId ? { ...r, vacancyAlert: v.on } : r)));
      return { before };
    },
    onSuccess: (row) => putMeetingRow(queryClient, id, row),
    onError: (_e, _v, ctx) => {
      if (ctx?.before) queryClient.setQueryData(key, ctx.before);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/* ───────── 사진첩 ───────── */

export function useClubAlbum(id: string, remote: boolean) {
  const q = useQuery({ queryKey: keys.album(id), queryFn: ({ signal }) => fetchClubAlbum(id, { signal }), enabled: remote });
  return { album: q.data, isPending: remote && q.isPending, isError: q.isError, refetch: () => void q.refetch() };
}

/* ───────── 채팅 ───────── */

const hm = (d: Date) => `${d.getHours() < 12 ? '오전' : '오후'} ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
const dayLine = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`;

/** 서버 메시지(최신부터) → 화면 채팅 줄(오래된 것부터 · 날이 바뀌면 날짜 줄) */
function chatOfRows(rows: ClubChatRow[]): ChatMsg[] {
  const out: ChatMsg[] = [];
  let last = '';
  [...rows].reverse().forEach((m) => {
    const d = new Date(m.createdAt);
    const day = dayLine(d);
    if (day !== last) {
      out.push({ day });
      last = day;
    }
    out.push({ n: m.authorName, code: m.authorCode, host: m.host, x: m.content, t: hm(d), me: m.mine, at: d.getTime() });
  });
  return out;
}

/** 채팅 — live 면(채팅 탭이 열려 있으면) 주기적으로 다시 받아요. 더 오래된 쪽은 loadOlder */
export function useClubChatServer(id: string, remote: boolean, live: boolean) {
  const q = useInfiniteQuery({
    queryKey: keys.chat(id),
    queryFn: ({ pageParam, signal }) => fetchClubChat(id, pageParam, { signal }),
    initialPageParam: null as number | null,
    getNextPageParam: (last: ClubChatPage) => last.nextBefore,
    enabled: remote,
    refetchInterval: live ? CHAT_POLL_MS : false,
  });
  const msgs = useMemo(() => chatOfRows((q.data?.pages ?? []).flatMap((p) => p.items)), [q.data]);
  return {
    msgs,
    isPending: remote && q.isPending,
    isError: q.isError,
    hasOlder: !!q.hasNextPage,
    loadingOlder: q.isFetchingNextPage,
    loadOlder: () => void q.fetchNextPage(),
    refetch: () => void q.refetch(),
  };
}

type ChatData = InfiniteData<ClubChatPage, number | null>;

/** 첫 쪽(최신 쪽) 맨 앞 메시지만 바꿔요 — 서버 쪽은 최신부터라 맨 앞이 가장 새 메시지예요 */
const editFirstPage = (d: ChatData | undefined, f: (items: ClubChatRow[]) => ClubChatRow[]): ChatData | undefined =>
  d && d.pages.length ? { ...d, pages: [{ ...d.pages[0], items: f(d.pages[0].items) }, ...d.pages.slice(1)] } : d;

/** 임시 메시지 id — 서버 id 는 양수라 음수로 겹치지 않게 (ClubChatRow.id 가 숫자예요) */
let tempChatSeq = 0;

/**
 * 메시지 보내기 — 보내는 순간 내 말풍선을 임시 줄로 먼저 넣고, 답이 오면 서버 줄로 바꾸고, 실패하면 빼요.
 * 채팅은 몇 초마다 다시 받아서(CHAT_POLL_MS) 먼저 받는 중인 것을 멈춰요 — 안 그러면 늦게 온 답이 임시 줄을 덮어요
 */
export function useSendClubChat(id: string) {
  const queryClient = useQueryClient();
  const myCode = useMyCode();
  const key = keys.chat(id);
  return useMutation({
    mutationFn: (content: string) => sendClubChat(id, content),
    onMutate: async (content: string) => {
      await queryClient.cancelQueries({ queryKey: key, ...loadedOnly });
      const temp: ClubChatRow = { id: -++tempChatSeq, authorCode: myCode ?? '', authorName: '', host: false, mine: true, content, createdAt: new Date().toISOString() };
      queryClient.setQueryData<ChatData>(key, (d) => editFirstPage(d, (items) => [temp, ...items]));
      return { tempId: temp.id };
    },
    // 그새 다시 받은 답이 임시 줄을 덮었으면(서버 줄이 아직 없으면) 앞에 넣어요
    onSuccess: (row, _v, ctx) =>
      queryClient.setQueryData<ChatData>(key, (d) =>
        editFirstPage(d, (items) => (items.some((x) => x.id === ctx?.tempId) ? items.map((x) => (x.id === ctx?.tempId ? row : x)) : items.some((x) => x.id === row.id) ? items : [row, ...items])),
      ),
    onError: (_e, _v, ctx) => queryClient.setQueryData<ChatData>(key, (d) => editFirstPage(d, (items) => items.filter((x) => x.id !== ctx?.tempId))),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
