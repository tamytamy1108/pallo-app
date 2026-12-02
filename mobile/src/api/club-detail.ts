/**
 * 동아리 상세 안쪽 탭 (백엔드 /app/api/v2/clubs/{id}/… — MobileClubMember · Board · BoardComment · Meeting · AlbumChat V2 컨트롤러).
 * - 멤버: `GET /members` · `GET /join-requests`(방장) · `POST /members` 가입 신청 · `DELETE /members/me` 신청 취소 · 나가기
 *   · 방장 `POST /join-requests/{membershipId}/approve` · `/reject` · `POST /members/{membershipId}/kick` (사유)
 * - 게시판: `GET · POST /board-posts` · `PUT /board-posts/{postId}` 고치기(쓴 사람) · `PUT /board-posts/{postId}/pin` · `POST · DELETE /board-posts/{postId}/likes` · `DELETE /board-posts/{postId}`
 *   · 댓글 `GET · POST /board-posts/{postId}/comments` · `DELETE /board-posts/{postId}/comments/{commentId}` · 글 사진 `POST /uploads/images/club-board-photo`
 * - 정기 모임: `GET · POST /meetings` · `DELETE /meetings/{meetingId}` · `POST /meetings/{meetingId}/participants` · `DELETE …/participants/me`
 * - 사진첩: `GET /photos` (게시판 사진 모음) · 채팅: `GET · POST /chat-messages` (실시간 아님 — 훅이 주기적으로 다시 받아요)
 * 가입 · 나가기 · 승인 · 거절 · 내보내기는 바뀐 동아리 상세(ClubDetail)를 돌려줘요.
 * 가짜 서버(apiConfig.useMock)일 때는 서버 동아리가 없어서(예시 동아리는 기기 데이터) 훅이 이 함수들을 부르지 않아요.
 */
import { uploadClubPhoto } from './club-create';
import { http } from './client';
import type { CommunityComment, CommunityCommentList } from './community';
import type { ClubDetail } from './meet-lounge';

type Opts = { signal?: AbortSignal };

const clubPath = (id: string) => `/clubs/${encodeURIComponent(id)}`;

/** 동아리 멤버 한 줄 — 백엔드 ClubMemberV2Response */
export type ClubMemberRow = {
  membershipId: number;
  code: string;
  name: string;
  avatarPath: string | null;
  host: boolean;
  /** 코호스트 (방장이 정해요 · 공지 · 정기 모임을 함께 맡아요). 옛 서버엔 없어요 */
  coHost?: boolean;
  /** 가입 신청 대기 (가입 신청 목록에서만) */
  pending: boolean;
  joinedAt: string;
};

export type ClubBoardCategory = 'NOTICE' | 'FREE' | 'QUESTION' | 'REVIEW';

/** 게시판 글 — 백엔드 ClubBoardPostV2Response */
export type ClubBoardPostRow = {
  id: number;
  category: ClubBoardCategory;
  title: string;
  content: string;
  pinned: boolean;
  authorCode: string;
  authorName: string;
  authorHost: boolean;
  likeCount: number;
  commentCount: number;
  liked: boolean;
  /** 지울 수 있어요 (쓴 사람 · 방장) */
  canManage: boolean;
  /** 고칠 수 있어요 (쓴 사람 본인만 — 아직 멤버 · 방장일 때) */
  canEdit: boolean;
  /** 좋아요 · 댓글을 남길 수 있어요 (멤버 · 방장) */
  canComment: boolean;
  createdAt: string;
  imagePaths: string[];
};

export type ClubBoardPostBody = { category: ClubBoardCategory; title: string; content: string; pinned: boolean; imagePaths: string[] };
/** 글 고치기 본문 — 필독은 따로(PUT …/pin) 바꿔요 */
export type ClubBoardPostEditBody = Omit<ClubBoardPostBody, 'pinned'>;

/** 정기 모임 한 회차 — 백엔드 ClubMeetingV2Response (날짜 'YYYY-MM-DD' · 시각 'HH:MM:SS') */
export type ClubMeetingRow = {
  id: number;
  topic: string;
  meetDate: string;
  meetTime: string;
  /** 끝 시간 'HH:MM:SS' — 안 정한 회차 · 옛 서버는 없어요 */
  meetEndTime?: string | null;
  placeName: string;
  /** 멤버 · 방장 · 참석자에게만 */
  placeAddress: string | null;
  capacity: number | null;
  memo: string | null;
  hostCode: string;
  hostName: string;
  participantCount: number;
  full: boolean;
  /** 내가 만든 회차 */
  host: boolean;
  attending: boolean;
  canAttend: boolean;
  upcoming: boolean;
  participants: { code: string; name: string; avatarPath: string | null; host: boolean }[];
};

/** 일정 만들기 본문 — repeatDates: 매주 반복으로 같이 만들 날짜 ('YYYY-MM-DD' · meetDate 말고 · 최대 30개). 서버가 한 번에 만들고 멤버에게 알림 한 건 */
export type ClubMeetingBody = {
  topic: string;
  meetDate: string;
  meetTime: string;
  meetEndTime: string | null;
  placeName: string;
  placeAddress: string | null;
  capacity: number;
  memo: string | null;
  repeatDates: string[] | null;
};
/** 한 회차 고치기 본문 — 만들기에서 반복만 뺀 칸 (매주 반복으로 만든 회차도 하나씩 고쳐요) */
export type ClubMeetingEditBody = Omit<ClubMeetingBody, 'repeatDates'>;

/** 사진첩 — 백엔드 ClubAlbumV2Response (가입 전엔 6장만) */
export type ClubAlbum = { total: number; photos: { path: string; postId: number; postTitle: string; authorName: string; createdAt: string }[] };

/** 채팅 한 줄 · 한 쪽 — 백엔드 ClubChatMessageV2Response · ClubChatPageV2Response (최신부터) */
export type ClubChatRow = { id: number; authorCode: string; authorName: string; host: boolean; mine: boolean; content: string; createdAt: string };
export type ClubChatPage = { items: ClubChatRow[]; nextBefore: number | null };

/* ───────── 멤버 ───────── */

export const fetchClubMembers = (id: string, { signal }: Opts = {}): Promise<ClubMemberRow[]> => http.get(`${clubPath(id)}/members`, { signal });
export const fetchClubJoinRequests = (id: string, { signal }: Opts = {}): Promise<ClubMemberRow[]> => http.get(`${clubPath(id)}/join-requests`, { signal });
export const joinClub = (id: string): Promise<ClubDetail> => http.post(`${clubPath(id)}/members`);
export const leaveClub = (id: string): Promise<ClubDetail> => http.delete(`${clubPath(id)}/members/me`);
export const approveClubJoin = (id: string, membershipId: number): Promise<ClubDetail> => http.post(`${clubPath(id)}/join-requests/${membershipId}/approve`);
export const rejectClubJoin = (id: string, membershipId: number, reason: string): Promise<ClubDetail> => http.post(`${clubPath(id)}/join-requests/${membershipId}/reject`, { reason });
/** 방장: 멤버를 코호스트로 정하기 · 빼기 — 정해진 · 빠진 멤버에게 서버가 알려요 */
export const setClubCoHost = (id: string, membershipId: number, on: boolean): Promise<ClubDetail> =>
  on ? http.post(`${clubPath(id)}/members/${membershipId}/co-host`) : http.delete(`${clubPath(id)}/members/${membershipId}/co-host`);
export const kickClubMember = (id: string, membershipId: number, reason: string): Promise<ClubDetail> => http.post(`${clubPath(id)}/members/${membershipId}/kick`, { reason });

/* ───────── 게시판 ───────── */

export const fetchClubBoard = (id: string, { signal }: Opts = {}): Promise<ClubBoardPostRow[]> => http.get(`${clubPath(id)}/board-posts`, { signal });
export const createClubPost = (id: string, body: ClubBoardPostBody): Promise<ClubBoardPostRow> => http.post(`${clubPath(id)}/board-posts`, body);
/** 글 고치기 (쓴 사람만 — 공지로 바꾸는 건 방장만, 서버가 403) */
export const updateClubPost = (id: string, postId: number, body: ClubBoardPostEditBody): Promise<ClubBoardPostRow> => http.put(`${clubPath(id)}/board-posts/${postId}`, body);
export const pinClubPost = (id: string, postId: number, pinned: boolean): Promise<ClubBoardPostRow> => http.put(`${clubPath(id)}/board-posts/${postId}/pin`, { pinned });
export const likeClubPost = (id: string, postId: number, on: boolean): Promise<ClubBoardPostRow> =>
  on ? http.post(`${clubPath(id)}/board-posts/${postId}/likes`) : http.delete(`${clubPath(id)}/board-posts/${postId}/likes`);
export const deleteClubPost = (id: string, postId: number): Promise<void> => http.delete(`${clubPath(id)}/board-posts/${postId}`);

/** 댓글 첫 쪽 (최상위 최신순 + 답글) — 동아리 글 댓글은 많지 않아 한 쪽(50)으로 받아요 */
export const fetchClubPostComments = (id: string, postId: number, { signal }: Opts = {}): Promise<CommunityCommentList> =>
  http.get(`${clubPath(id)}/board-posts/${postId}/comments`, { signal, query: { page: 1, size: 50 } });
export const addClubPostComment = (id: string, postId: number, content: string): Promise<CommunityComment> => http.post(`${clubPath(id)}/board-posts/${postId}/comments`, { content, parentId: null });
/** 댓글 지우기 (쓴 사람 — 서버가 판정) */
export const deleteClubPostComment = (id: string, postId: number, commentId: string): Promise<void> =>
  http.delete(`${clubPath(id)}/board-posts/${postId}/comments/${encodeURIComponent(commentId)}`);

/** 글 사진 한 장 올리기 (POST /uploads/images/club-board-photo) → 글쓰기 imagePaths 에 넣을 path */
export const uploadClubBoardPhoto = (uri: string): Promise<string> => uploadClubPhoto(uri, 'club-board-photo');

/* ───────── 정기 모임 ───────── */

/** 다가오는 회차 (이른 일정부터, 최대 30) */
export const fetchClubMeetings = (id: string, { signal }: Opts = {}): Promise<ClubMeetingRow[]> => http.get(`${clubPath(id)}/meetings`, { signal, query: { upcoming: true, limit: 30 } });
export const createClubMeeting = (id: string, body: ClubMeetingBody): Promise<ClubMeetingRow> => http.post(`${clubPath(id)}/meetings`, body);
/** 만든 사람: 한 회차 고치기 — 날짜 · 시간 · 장소가 바뀌면 서버가 참석자에게 알려요. 참석 인원은 이미 참석한 수 아래로 못 줄여요(409) */
export const updateClubMeeting = (id: string, meetingId: number, body: ClubMeetingEditBody): Promise<ClubMeetingRow> =>
  http.put(`${clubPath(id)}/meetings/${meetingId}`, body);
export const deleteClubMeeting = (id: string, meetingId: number): Promise<void> => http.delete(`${clubPath(id)}/meetings/${meetingId}`);
export const attendClubMeeting = (id: string, meetingId: number, on: boolean): Promise<ClubMeetingRow> =>
  on ? http.post(`${clubPath(id)}/meetings/${meetingId}/participants`) : http.delete(`${clubPath(id)}/meetings/${meetingId}/participants/me`);

/* ───────── 사진첩 · 채팅 ───────── */

export const fetchClubAlbum = (id: string, { signal }: Opts = {}): Promise<ClubAlbum> => http.get(`${clubPath(id)}/photos`, { signal });
export const fetchClubChat = (id: string, before: number | null, { signal }: Opts = {}): Promise<ClubChatPage> =>
  http.get(`${clubPath(id)}/chat-messages`, { signal, query: before == null ? { size: 30 } : { size: 30, before } });
export const sendClubChat = (id: string, content: string): Promise<ClubChatRow> => http.post(`${clubPath(id)}/chat-messages`, { content });
