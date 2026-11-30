/**
 * 번개 참여 신청 알림 (알림함 › 라운지). 진짜 서버는 신청 도착 · 수락 · 거절 · 만료 때 알림함에 넣어 줘요
 * (backend PushHangoutMembershipNotifier · 13 `/me/notifications`). 가짜 서버(예시 신청 · 개발용 수락 · 거절 흉내)에서는 여기서 넣어요.
 * 누르면: 신청 도착(호스트) → 참여 신청 관리 (그 번개를 맨 위에) · 결과(신청자) → 그 번개 상세. 푸시도 같아요 (api/push-to-banner).
 */
import { addNoti } from '@/components/home/noti-state';

import { rejectPhrase, type RejectCode } from './join-rules';

/** 호스트: 내 번개에 참여 신청이 왔어요 (한 사람에 하나씩) */
export function notifyJoinRequested(meet: { id: string; title: string }, names: string[]) {
  names.forEach((name) =>
    addNoti({
      id: `req-${meet.id}-${name}`,
      kind: 'lounge',
      icon: 'bolt',
      text: `'${meet.title}' 번개에 ${name}님이 참여를 신청했어요. 수락하거나 거절해 주세요.`,
      time: '방금',
      href: `/meet/requests?id=${encodeURIComponent(meet.id)}`,
      read: false,
    }),
  );
}

type AskResult = { ok: true } | { ok: false; code: RejectCode };

export function notifyAskResult(meet: { id: string; title: string }, result: AskResult) {
  addNoti({
    id: `ask-${meet.id}-${Date.now()}`,
    kind: 'lounge',
    icon: 'bolt',
    text: result.ok
      ? `'${meet.title}' 번개 참여가 확정됐어요. 이제 장소와 주소를 볼 수 있어요.`
      : `'${meet.title}' 번개 참여 신청이 거절됐어요. ${rejectPhrase(result.code)}`,
    time: '방금',
    href: `/meet/${meet.id}`,
    read: false,
  });
}
