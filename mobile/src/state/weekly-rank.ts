/**
 * 주간 랭킹 TOP 3 정산 — 가짜 서버 몫 (실서버: 주가 끝난 월요일 아침에 서버가 정산하고 spark_awarded(weekly_top3) 푸시).
 * 주가 바뀐 뒤 앱을 처음 켤 때 state/me 가 지난주 포인트를 lastWeek 로 남겨요 → 여기서 지난주 순위를 매겨
 * 1 ~ 3위면 스파크 +150 (주마다 한 번) · 처음이면 황금 왕관도 (시즌 보상 crown · 한 번만) · 알림함에 한 줄.
 * 다른 멤버 점수는 랭킹 화면과 같은 예시(data/my RANK_PEOPLE)로 매겨요.
 */
import { addNoti } from '@/components/home/noti-state';
import { RANK_TOP_N, rankPeople, SPARK_RANK_TOP } from '@/data/my';

import { deviceRewards } from './ledger';
import { getMe } from './me';
import { grantReward } from './rewards';
import { sparkRankTop } from './sparks';

/**
 * 이번 주(또는 지난주) 내 포인트가 몇 위인지 — 랭킹 화면 '이번 주' 줄과 같은 셈.
 * 동점: 실서버는 그 점수에 먼저 닿은 사람이 위 (PRD 5-5). 예시 멤버는 그 시각이 없어서 가짜 서버는 내가 나중에 닿은 걸로 쳐요 (동점이면 내가 뒤).
 */
export const weekPlaceOf = (points: number) => rankPeople('w', { name: '', branch: '', weekPoints: points }).findIndex((r) => r.me) + 1;

/**
 * 지난주 마감: TOP 3 이면 스파크 · 왕관 · 알림. 받았으면 순위(1 ~ 3), 아니면 0.
 * 같은 주는 한 번만 (장부 멱등키 rank:{wk}) — 앱을 몇 번 켜도 그대로예요.
 */
export function settleLastWeek(): number {
  if (!deviceRewards()) return 0; // 실서버: 기기 포인트 · 샘플 사람으로 순위를 매기지 않아요 (2026-12-03)
  const lw = getMe().lastWeek;
  if (!lw || lw.points <= 0) return 0;
  const place = weekPlaceOf(lw.points);
  if (place < 1 || place > RANK_TOP_N) return 0;
  if (!sparkRankTop(lw.wk)) return 0;
  const crown = grantReward('crown', { noti: false });
  addNoti({
    id: `rank-${lw.wk}`,
    kind: 'event',
    icon: 'flag',
    text: `지난주 랭킹 ${place}위! 스파크 +${SPARK_RANK_TOP}${crown ? ' · 황금 왕관' : ''}`,
    time: '방금',
    at: Date.now(),
    // 왕관을 처음 받았으면 입어 보기 · 아니면 내 리워드 › 스파크 (받은 스파크 · 이번 주)
    href: crown ? '/me/customize?try=crown' : '/me/rewards?tab=sparks',
    read: false,
  });
  return place;
}
