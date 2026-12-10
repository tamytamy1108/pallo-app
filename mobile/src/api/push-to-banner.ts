/**
 * FCM 메시지 → 푸시 배너 모양 (부르는 곳: api/use-foreground-push.tsx). 화면 부품 · 네이티브 모듈에 기대지 않는 순수 함수예요.
 * 서버(backend infra/push/PushExecutor)가 보내는 모양:
 * - notification.title · notification.body  배너 제목 · 한 줄
 * - data.type · data.referenceId            무엇에 대한 알림인지 (백엔드 PushNotificationType) — 갈 화면은 여기서 정해요
 * - data.notificationId                      상세형 알림(display DETAIL)일 때만 — 있으면 type 대신 그 알림 상세(/notifications/[id])로
 * - data.actorName · data.actorAvatarPath   누가 한 일인지 (좋아요 · 댓글 · 초대) — 있으면 앱 아이콘 대신 그 사람 얼굴
 *   (서버 푸시엔 아직 안 실려요 — 알림함 줄은 목록 응답 actor 로 얼굴을 그려요 · api/notifications)
 */
import type { Href } from 'expo-router';

import type { PushBannerMsg } from '@/components/ui/push-banner';
import type { PushMessage } from '@/lib/push';

/** 버그 보고 답변 알림 → 마이 › 버그 보고 '내 보고' 탭에서 그 보고를 펼친 채로 (알림함 meta BUG_REPORT 도 같은 곳) */
export function bugReportHref(reportId?: unknown): Href {
  const open = typeof reportId === 'string' && reportId ? `&open=${encodeURIComponent(reportId)}` : '';
  return `/me/support?view=bug&tab=list${open}` as Href;
}

/** 알림 종류 → 누르면 갈 화면. 모르는 종류 · 종류 없음이면 누르면 닫히기만 (알림함 줄도 같은 규칙 · use-notifications.ts) */
export function hrefOf(type: unknown, referenceId: unknown): Href | undefined {
  switch (type) {
    case 'PROS_NOTE':
    // 프로: 내 노트에 고마워요 · 감사 인사가 왔어요 — 서버는 PROS_NOTE 로 보내요(알림 종류 PROS_NOTE_THANKED · PROS_NOTE_MESSAGE_RECEIVED).
    // 아래 두 이름은 예전 제안이라 서버가 보내지 않아요 (가짜 서버 예시 호환으로만 남김) — 그 보낸 노트로
    case 'PROS_NOTE_THANKS':
    case 'PROS_NOTE_MESSAGE':
      return typeof referenceId === 'string' && referenceId ? (`/me/notes/${encodeURIComponent(referenceId)}` as Href) : '/me/notes';
    case 'USER_INQUIRY':
      return '/me/support';
    // 버그 보고 답변 — 내 보고 탭에서 그 보고의 답변을 펼쳐요
    case 'BUG_REPORT':
      return bugReportHref(referenceId);
    // 이벤트 제안 확정 · 반려 — 이벤트 탭 맨 위 '내가 제안한 이벤트' 카드에서 결과 · 매니저 메모를 봐요
    case 'EVENT_PROPOSAL':
      return '/event';
    // 신청한(주최한) 이벤트의 날짜 · 장소 · 참가비가 바뀜 · 취소됨 — 그 이벤트 상세 (취소 · 삭제됐으면 상세가 '찾을 수 없어요')
    case 'EVENT':
      return (typeof referenceId === 'string' && referenceId ? `/events/${encodeURIComponent(referenceId)}` : '/event') as Href;
    // 챌린지 개설 승인 · 반려 · 일시 중지 · 종료(개설자) — 라운지 챌린지 탭 (열 때 챌린지 목록을 다시 받아요 · lounge.tsx)
    case 'CHALLENGE':
      return '/lounge?tab=chal' as Href;
    // 동아리 설립 결정 · 가입 흐름 — 그 동아리 상세 (방장은 비활성 동아리도 볼 수 있어요)
    case 'CLUB':
      return (typeof referenceId === 'string' && referenceId ? `/club/${encodeURIComponent(referenceId)}` : '/lounge?tab=meet') as Href;
    // 배지 받음 — 배지 모두 보기 (축하 시트는 탭 화면 위에 저절로 떠요 · components/my/badge-celebrate)
    case 'BADGE':
      return '/me/badges';
    // 보상 아이템 받음 — 내 리워드 › 보상 칸 (받은 창은 앱 어디서든 저절로 떠요 · components/my/reward-sheet)
    case 'REWARD':
      return '/me/rewards?tab=rewards' as Href;
    // 포인트 · 스파크 받음 — 내 리워드 › 스파크 칸
    case 'SPARK':
      return '/me/rewards?tab=sparks' as Href;
    // 신고 처리 · 반려 — 설정 › 신고 내역(내가 한 신고)에서 결과 메모를 봐요
    case 'USER_REPORT':
      return '/me/settings/reports';
    // 경고 받음 — 설정 › 신고 내역 › 받은 경고
    case 'SANCTION':
      return '/me/settings/reports?tab=warn' as Href;
    // 번개 참여 신청 도착(호스트) → 참여 신청 관리 (그 번개를 맨 위에)
    case 'HANGOUT_JOIN_REQUEST':
      return (typeof referenceId === 'string' && referenceId ? `/meet/requests?id=${encodeURIComponent(referenceId)}` : '/meet/requests') as Href;
    // 번개 빈자리 알림 · 참여 신청 결과(수락 · 거절 · 만료) · 관리자 조치(일시 중지 · 폐쇄 · 재개) — 그 번개 상세
    case 'HANGOUT':
      return typeof referenceId === 'string' && referenceId ? (`/meet/${encodeURIComponent(referenceId)}` as Href) : undefined;
    // 연기 · 수업 변경 · 지점 이동 신청 결과 — 마이 › 내 스터디 (신청 내역에서 승인 · 반려 · 사유를 봐요)
    case 'DEFERRAL_REQUEST':
    case 'COURSE_CHANGE_REQUEST':
    case 'BRANCH_TRANSFER_REQUEST':
      return '/me/study';
    // 지점 연동 요청 승인 · 반려 — 설정 › 내 지점 (연동된 지점 · 연동 이력 · 반려면 [다시 요청하기])
    case 'BRANCH_LINK_REQUEST':
      return '/me/settings/branch';
    // 내일 첫 스터디(서버 FIRST_STUDY_REMINDER) — 홈 출석 카드(첫 스터디 카드)
    case 'STUDY':
      return '/home';
    // 호스트 인증 승인 · 반려 — 라운지 번개 · 동아리 탭 (호스트가 되면 바로 열 수 있게)
    case 'HOST_CERTIFICATION':
      return '/lounge?tab=meet' as Href;
    default:
      return undefined;
  }
}

/** 알림 상세 화면 (상세형 알림 · 알림함 줄과 푸시가 같은 곳) */
export function notificationDetailHref(id: string): Href {
  return `/notifications/${encodeURIComponent(id)}` as Href;
}

/**
 * 푸시가 갈 화면 — 상세형 알림(서버가 data.notificationId 를 실어요)이면 그 알림 상세, 아니면 종류(type) 규칙(hrefOf).
 * 옛 서버 푸시엔 notificationId 가 없어서 지금처럼 type 으로 가요.
 */
function hrefOfPush(data: PushMessage['data']): Href | undefined {
  const id = data?.notificationId;
  if (typeof id === 'string' && id) return notificationDetailHref(id);
  return hrefOf(data?.type, data?.referenceId);
}

/**
 * OS 알림을 눌러 앱을 열었을 때 갈 화면 (api/use-push-open.tsx). 배너와 같은 규칙인데,
 * 갈 화면이 없는 종류(공지 · 모르는 종류)는 알림함으로 — 눌렀는데 아무 데도 안 가면 헷갈려요.
 */
export function hrefOfOpenedPush(message: Pick<PushMessage, 'data'>): Href {
  return hrefOfPush(message.data) ?? '/notifications';
}

/** data.actorName · data.actorAvatarPath → 배너 얼굴 (사람이 한 일 · 이름이 없으면 앱 아이콘) */
function actorOf(data: PushMessage['data']): PushBannerMsg['actor'] {
  const name = typeof data?.actorName === 'string' ? data.actorName.trim() : '';
  if (!name) return undefined;
  const path = typeof data?.actorAvatarPath === 'string' && data.actorAvatarPath ? data.actorAvatarPath : null;
  return { name, avatarPath: path };
}

/** FCM 메시지 → 배너. 제목이 없으면(데이터만 온 푸시) 배너를 띄우지 않아요 */
export function pushToBanner(message: Pick<PushMessage, 'notification' | 'data'>): PushBannerMsg | null {
  const title = message.notification?.title?.trim();
  if (!title) return null;
  const body = message.notification?.body?.trim() || undefined;
  return { title, body, href: hrefOfPush(message.data), actor: actorOf(message.data) };
}
