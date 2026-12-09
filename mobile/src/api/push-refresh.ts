/**
 * 알림 종류(백엔드 PushNotificationType) → 서버에서 바뀌었을 데이터를 다시 받게 해요.
 * 승인 · 반려처럼 다른 사람(관리자 · 호스트)이 서버에서 바꾼 것은 받아 둔 캐시에 안 보여서 — 탭 화면은 한 번 그려진 채 남아요.
 *
 * 부르는 곳 (세 군데 모두 같은 규칙):
 * - 앱을 보는 중 푸시가 옴 (api/use-foreground-push.tsx)
 * - OS 알림을 눌러 앱을 엶 (api/use-push-open.tsx)
 * - 알림함 줄을 누름 (app/(app)/notifications.tsx)
 *
 * 무효화만 해요: 지금 보이는 화면의 쿼리는 바로 다시 받고, 나머지는 다음에 열 때 받아요.
 */
import { queryKeys } from './queries';
import { queryClient } from './query-client';

const refresh = (...keys: readonly (readonly unknown[])[]) => keys.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));

export function refreshForPush(type: unknown) {
  switch (type) {
    // 배지 받음 — 알림 팝업(축하 시트) · 마이 탭 배지 칸 · 개수
    case 'BADGE':
      return refresh(queryKeys.myPopups, queryKeys.badgesAll, queryKeys.myPage);
    // 보상 아이템 받음 — 알림 팝업(받은 창) · 내 리워드 보상 칸 · 가진 것(꾸미기)
    case 'REWARD':
      return refresh(queryKeys.myPopups, queryKeys.myRewards, queryKeys.myAvatar);
    // 포인트 · 스파크 받음(번개 · 정기 모임 참여) — 스파크 잔액 · 모으기 내역 · 마이 숫자 · 이번 주 포인트
    case 'SPARK':
      return refresh(queryKeys.mySparks, queryKeys.myPage, queryKeys.myPoints);
    // 이벤트 제안 확정 · 반려 — '내가 제안한 이벤트' 카드 상태와 (확정이면 새로 열린) 이벤트 목록
    case 'EVENT_PROPOSAL':
      return refresh(queryKeys.eventProposals, queryKeys.events);
    // 신청한 이벤트 변경 · 취소 — 이벤트 목록 · 상세 · 마이 › 내 모임 · 마이 숫자
    case 'EVENT':
      return refresh(queryKeys.events, ['me', 'meets'], queryKeys.myPage);
    // 챌린지 개설 결정 · 참여 신청 결과 — 라운지 챌린지 탭(상세 · 순위 포함) · 마이 숫자
    case 'CHALLENGE':
      return refresh(queryKeys.challengesAll, queryKeys.myPage);
    // 동아리 설립 결정 · 가입 흐름 — 라운지 번개 · 동아리 탭 · 동아리 상세 · 마이 › 내 모임
    case 'CLUB':
      return refresh(queryKeys.meetLoungeAll, ['clubs'], ['me', 'meets'], queryKeys.myPage);
    // 번개 참여 신청 결과 · 빈자리 · 관리자 조치 / 참여 신청 도착(호스트) — 라운지 번개 탭 · 번개 상세 · 신청 목록 · 마이 › 내 모임
    case 'HANGOUT':
    case 'HANGOUT_JOIN_REQUEST':
      return refresh(queryKeys.meetLoungeAll, ['hangouts'], queryKeys.myHangoutJoinRequests, ['me', 'meets'], queryKeys.myPage);
    // 연기 · 수업 변경 · 지점 이동 신청 결과 — 신청 내역 · 신청서 · 마이 · 이용권 (모두 ['me'] 아래)
    case 'DEFERRAL_REQUEST':
    case 'COURSE_CHANGE_REQUEST':
    case 'BRANCH_TRANSFER_REQUEST':
      return refresh(queryKeys.me);
    // 지점 연동 요청 결과 — /me(회원 등급) · 연동 요약(대기 · 반려) · 내 연동 요청 · 알림 팝업(반려) (모두 ['me'] 아래)
    case 'BRANCH_LINK_REQUEST':
      return refresh(queryKeys.me);
    // 호스트 인증 결과 — /me(호스트 여부) · 라운지 번개 · 동아리 탭
    case 'HOST_CERTIFICATION':
      return refresh(queryKeys.me, queryKeys.meetLoungeAll);
    default:
      return;
  }
}
