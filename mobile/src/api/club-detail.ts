/**
 * 동아리 상세 안쪽 탭 (백엔드 /app/api/v2/clubs/{id}/… — MobileClubMember · Board · BoardComment · Meeting · AlbumChat V2 컨트롤러).
 * - 멤버: `GET /members` · `GET /join-requests`(방장) · `POST /members` 가입 신청(`{ greeting }` 선택) · `DELETE /members/me` 신청 취소 · 나가기
 *   · 대기 중 가입 인사 남기기 · 바꾸기 `PUT /members/me/greeting`(204 — 방장이 승인하면 게시판 '가입 인사' 글이 돼요)
 *   · 방장 `POST /join-requests/{membershipId}/approve` · `/reject` · `POST /members/{membershipId}/kick` (사유) · 동아리 닫기 `POST /close`
 *   · 호스트 넘기기: 방장 `POST /host-handover`(받을 멤버십 id) · `DELETE /host-handover` 취소, 받는 사람 `POST /host-handover/accept` · `/decline`
 * - 게시판: `GET · POST /board-posts` · `PUT /board-posts/{postId}` 고치기(쓴 사람) · `PUT /board-posts/{postId}/pin` · `POST · DELETE /board-posts/{postId}/likes` · `DELETE /board-posts/{postId}`
 *   · 댓글 `GET · POST /board-posts/{postId}/comments` · `DELETE /board-posts/{postId}/comments/{commentId}` · 글 사진 `POST /uploads/images/club-board-photo`
 * - 정기 모임: `GET · POST /meetings` · `DELETE /meetings/{meetingId}` · `POST /meetings/{meetingId}/participants` · `DELETE …/participants/me`
 *   · 회차 인사말 `PUT …/participants/me/greeting` · 빈자리 알림 `PUT · DELETE /meetings/{meetingId}/vacancy-alert`
 * - 사진첩: `GET /photos` (게시판 사진 모음) · 채팅: `GET · POST /chat-messages` (실시간 아님 — 훅이 주기적으로 다시 받아요)
 * 가입 · 나가기 · 승인 · 거절 · 내보내기는 바뀐 동아리 상세(ClubDetail)를 돌려줘요.
 * 가짜 서버(apiConfig.useMock)일 때는 서버 동아리가 없어서(예시 동아리는 기기 데이터) 훅이 이 함수들을 부르지 않아요.
 */
import { uploadClubPhoto } from './club-create';
import { http } from './client';
import type { CommunityComment, CommunityCommentList } from './community';
import { endToServer } from './hangout-fields';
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
  /** 가입 신청 대기 (가입 신청 목록에서만) */
  pending: boolean;
  joinedAt: string;
  /** 연동된 지점 — 방장이 볼 때만 오고, 그 밖엔 null (가입 시트 '호스트에게만 내 지점이 보여요') */
  branchName: string | null;
};

/** GREETING = 가입 인사 (2026-12-03 서버에 생겼어요 — 그 전 앱이 '가입 인사'로 올린 글은 FREE 로 남아 있어요) */
export type ClubBoardCategory = 'NOTICE' | 'FREE' | 'QUESTION' | 'REVIEW' | 'GREETING';

/** 게시판 글 — 백엔드 ClubBoardPostV2Response */
export type ClubBoardPostRow = {
  id: number;
  category: ClubBoardCategory;
  title: string;
  content: string;
  pinned: boolean;
  authorCode: string;
  authorName: string;
  /** 서버 합성 아바타 얼굴 이미지 주소 (받은 그대로) — 없으면 null 이라 이름으로 지은 얼굴 */
  authorAvatarPath: string | null;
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
  /** greeting: 회차 인사말 — 동아리 멤버 · 방장에게만 오고, 그 밖엔 null */
  participants: { code: string; name: string; avatarPath: string | null; host: boolean; greeting: string | null }[];
  /** 내가 이 회차 빈자리 알림을 켜 두었는지 (자리가 나면 한 번 알리고 꺼져요) */
  vacancyAlert: boolean;
};

/** 일정 만들기 본문 — 한 번에 한 회차 */
export type ClubMeetingBody = {
  topic: string;
  meetDate: string;
  meetTime: string;
  meetEndTime: string | null;
  placeName: string;
  placeAddress: string | null;
  capacity: number;
  memo: string | null;
};
/** 한 회차 고치기 본문 — 만들기와 같은 칸 */
export type ClubMeetingEditBody = ClubMeetingBody;

/** 사진첩 — 백엔드 ClubAlbumV2Response (가입 전엔 6장만) */
export type ClubAlbum = { total: number; photos: { path: string; postId: number; postTitle: string; authorName: string; createdAt: string }[] };

/** 채팅 한 줄 · 한 쪽 — 백엔드 ClubChatMessageV2Response · ClubChatPageV2Response (최신부터) */
export type ClubChatRow = { id: number; authorCode: string; authorName: string; host: boolean; mine: boolean; content: string; createdAt: string };
export type ClubChatPage = { items: ClubChatRow[]; nextBefore: number | null };

/* ───────── 멤버 ───────── */

export const fetchClubMembers = (id: string, { signal }: Opts = {}): Promise<ClubMemberRow[]> => http.get(`${clubPath(id)}/members`, { signal });
export const fetchClubJoinRequests = (id: string, { signal }: Opts = {}): Promise<ClubMemberRow[]> => http.get(`${clubPath(id)}/join-requests`, { signal });
/** 가입 신청 — greeting(선택, 200자)은 신청에 붙어 있다가 방장이 승인하면 게시판 '가입 인사' 글이 돼요 */
export const joinClub = (id: string, greeting?: string): Promise<ClubDetail> =>
  http.post(`${clubPath(id)}/members`, greeting ? { greeting } : undefined);
/** 대기 중인 내 가입 신청의 인사 남기기 · 바꾸기 (빈 글이면 지워요 · 대기 중이 아니면 409) */
export const writeClubJoinGreeting = (id: string, greeting: string): Promise<void> => http.put(`${clubPath(id)}/members/me/greeting`, { greeting });
export const leaveClub = (id: string): Promise<ClubDetail> => http.delete(`${clubPath(id)}/members/me`);
export const approveClubJoin = (id: string, membershipId: number): Promise<ClubDetail> => http.post(`${clubPath(id)}/join-requests/${membershipId}/approve`);
export const rejectClubJoin = (id: string, membershipId: number, reason: string): Promise<ClubDetail> => http.post(`${clubPath(id)}/join-requests/${membershipId}/reject`, { reason });
/** 방장: 동아리 닫기 — 닫히면 방장 말고는 아무도 못 봐요 (멤버에게 알림이 가요) */
export const closeClub = (id: string): Promise<ClubDetail> => http.post(`${clubPath(id)}/close`);
/** 방장: 호스트 넘기기 요청 (승인된 멤버 한 명 — 걸린 요청은 서버가 거둬요) */
export const requestHostHandover = (id: string, membershipId: number): Promise<ClubDetail> => http.post(`${clubPath(id)}/host-handover`, { membershipId });
/** 방장: 넘기기 요청 취소 (걸린 요청이 없어도 그대로) */
export const cancelHostHandover = (id: string): Promise<ClubDetail> => http.delete(`${clubPath(id)}/host-handover`);
/** 받는 사람: 수락하면 내가 호스트, 보낸 사람은 멤버가 돼요 · 거절 */
export const answerHostHandover = (id: string, accept: boolean): Promise<ClubDetail> => http.post(`${clubPath(id)}/host-handover/${accept ? 'accept' : 'decline'}`);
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
/** 끝 시간 자정은 화면 '24:00' → 서버 '00:00' (서버 LocalTime 은 24:00 을 못 읽어 400) */
const meetingBodyToServer = (body: ClubMeetingBody): ClubMeetingBody => ({ ...body, meetEndTime: body.meetEndTime ? endToServer(body.meetEndTime) : null });
export const createClubMeeting = (id: string, body: ClubMeetingBody): Promise<ClubMeetingRow> => http.post(`${clubPath(id)}/meetings`, meetingBodyToServer(body));
/** 만든 사람: 한 회차 고치기 — 날짜 · 시간 · 장소가 바뀌면 서버가 참석자에게 알려요. 참석 인원은 이미 참석한 수 아래로 못 줄여요(409) */
export const updateClubMeeting = (id: string, meetingId: number, body: ClubMeetingEditBody): Promise<ClubMeetingRow> =>
  http.put(`${clubPath(id)}/meetings/${meetingId}`, meetingBodyToServer(body));
export const deleteClubMeeting = (id: string, meetingId: number): Promise<void> => http.delete(`${clubPath(id)}/meetings/${meetingId}`);
/** 회차 인사말 남기기 · 고치기 · 지우기(빈 글) — 참석하는 사람만 (아니면 404) */
export const greetClubMeeting = (id: string, meetingId: number, greeting: string): Promise<ClubMeetingRow> =>
  http.put(`${clubPath(id)}/meetings/${meetingId}/participants/me/greeting`, { greeting });
/** 빈자리 알림 켜기 · 끄기 — 켜기는 정원이 찬 회차에 참석하지 않는 멤버만 (아니면 409) */
export const setClubMeetingVacancyAlert = (id: string, meetingId: number, on: boolean): Promise<ClubMeetingRow> =>
  on ? http.put(`${clubPath(id)}/meetings/${meetingId}/vacancy-alert`) : http.delete(`${clubPath(id)}/meetings/${meetingId}/vacancy-alert`);
export const attendClubMeeting = (id: string, meetingId: number, on: boolean): Promise<ClubMeetingRow> =>
  on ? http.post(`${clubPath(id)}/meetings/${meetingId}/participants`) : http.delete(`${clubPath(id)}/meetings/${meetingId}/participants/me`);

/* ───────── 사진첩 · 채팅 ───────── */

export const fetchClubAlbum = (id: string, { signal }: Opts = {}): Promise<ClubAlbum> => http.get(`${clubPath(id)}/photos`, { signal });
export const fetchClubChat = (id: string, before: number | null, { signal }: Opts = {}): Promise<ClubChatPage> =>
  http.get(`${clubPath(id)}/chat-messages`, { signal, query: before == null ? { size: 30 } : { size: 30, before } });
export const sendClubChat = (id: string, content: string): Promise<ClubChatRow> => http.post(`${clubPath(id)}/chat-messages`, { content });
