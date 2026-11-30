/**
 * FCM 메시지 → 푸시 배너 모양 (부르는 곳: api/use-foreground-push.tsx). 화면 부품 · 네이티브 모듈에 기대지 않는 순수 함수예요.
 * 서버(backend infra/push/PushExecutor)가 보내는 모양:
 * - notification.title · notification.body  배너 제목 · 한 줄
 * - data.type · data.referenceId            무엇에 대한 알림인지 (백엔드 PushNotificationType) — 갈 화면은 여기서 정해요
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
      return typeof referenceId === 'string' && referenceId ? (`/me/notes/${encodeURIComponent(referenceId)}` as Href) : '/me/notes';
    case 'USER_INQUIRY':
      return '/me/support';
    // 버그 보고 답변 — 내 보고 탭에서 그 보고의 답변을 펼쳐요
    case 'BUG_REPORT':
      return bugReportHref(referenceId);
    // 이벤트 제안 확정 · 반려 — 이벤트 탭 맨 위 '내가 제안한 이벤트' 카드에서 결과 · 매니저 메모를 봐요
    case 'EVENT_PROPOSAL':
      return '/event';
    // 배지 받음 — 배지 모두 보기 (축하 시트는 탭 화면 위에 저절로 떠요 · components/my/badge-celebrate)
    case 'BADGE':
      return '/me/badges';
    // 신고 처리 · 반려 — 설정 › 신고 내역(내가 한 신고)에서 결과 메모를 봐요
    case 'USER_REPORT':
      return '/me/settings/reports';
    // 경고 받음 — 설정 › 신고 내역 › 받은 경고
    case 'SANCTION':
      return '/me/settings/reports?tab=warn' as Href;
    // 번개 참여 신청 도착(호스트) → 참여 신청 관리 (그 번개를 맨 위에)
    case 'HANGOUT_JOIN_REQUEST':
      return (typeof referenceId === 'string' && referenceId ? `/meet/requests?id=${encodeURIComponent(referenceId)}` : '/meet/requests') as Href;
    // 번개 빈자리 알림 · 참여 신청 결과(수락 · 거절 · 만료) — 그 번개 상세
    case 'HANGOUT':
      return typeof referenceId === 'string' && referenceId ? (`/meet/${encodeURIComponent(referenceId)}` as Href) : undefined;
    // 연기 요청 · 지점 이동 요청 결과는 아직 앱 상세 화면이 없어 알림함으로
    case 'DEFERRAL_REQUEST':
    case 'BRANCH_TRANSFER_REQUEST':
      return '/notifications';
    default:
      return undefined;
  }
}

/**
 * OS 알림을 눌러 앱을 열었을 때 갈 화면 (api/use-push-open.tsx). 배너와 같은 규칙인데,
 * 갈 화면이 없는 종류(공지 · 모르는 종류)는 알림함으로 — 눌렀는데 아무 데도 안 가면 헷갈려요.
 */
export function hrefOfOpenedPush(message: Pick<PushMessage, 'data'>): Href {
  return hrefOf(message.data?.type, message.data?.referenceId) ?? '/notifications';
}

/** FCM 메시지 → 배너. 제목이 없으면(데이터만 온 푸시) 배너를 띄우지 않아요 */
export function pushToBanner(message: Pick<PushMessage, 'notification' | 'data'>): PushBannerMsg | null {
  const title = message.notification?.title?.trim();
  if (!title) return null;
  const body = message.notification?.body?.trim() || undefined;
  return { title, body, href: hrefOf(message.data?.type, message.data?.referenceId) };
}
