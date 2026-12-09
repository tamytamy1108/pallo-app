/**
 * 내 배지 — `GET /app/api/v2/me/badges` (백엔드 MobileBadgeV2Controller).
 * 배지는 서버가 활동(번개 참여 확정 · 동아리 정식 멤버 · 한 글 좋아요 수)에 맞춰 주고, 받으면 인앱 알림 + 푸시(type BADGE)가 와요.
 * 새 배지 축하 시트는 알림 팝업(api/my-popups — GET /me/popups 의 BADGE)이 띄우고 본 것으로 남겨요.
 *
 * 받는 조건(conditionType · threshold) · 진행(progress)은 배지 상세의 '받는 방법'에 써요 — 서버에 더해 달라고 한 칸이에요
 * (docs/frontend/api-additions.md A36). 아직 안 오면 화면은 설명 글만 보여요.
 *
 * 가짜 서버는 예시 배지(data/my MY_BADGES)를 그대로 줘요.
 */
import { MY_BADGES, type BadgeConditionType } from '@/data/my';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type MyBadge = {
  /** 배지 코드 — 알림 referenceId · 본 것으로 보낼 때 쓰는 키 */
  code: string;
  name: string;
  description: string;
  /** 256×256 투명 배경 PNG */
  imageUrl: string | null;
  earned: boolean;
  /** 받은 시각 — 못 받았으면 null */
  earnedAt: string | null;
  /** 달성 조건 유형 (A36) — 없으면 받는 방법을 설명 글로만 */
  conditionType?: BadgeConditionType | null;
  /** 기준 숫자 (A36) */
  threshold?: number | null;
  /** 지금 내 값 (A36) — 번개 참여 수 · 가장 좋아요 많은 글의 좋아요 수 등. 서버가 아직 셀 수 없으면 null */
  progress?: number | null;
};

const mockBadges = (): MyBadge[] =>
  MY_BADGES.map((b) => ({
    code: b.code,
    name: b.name,
    description: b.desc,
    imageUrl: null,
    earned: b.on,
    earnedAt: b.earnedAt ?? null,
    conditionType: b.cond?.type ?? null,
    threshold: b.cond?.threshold ?? null,
    progress: b.cond?.progress ?? null,
  }));

/** GET /me/badges — 배지 모두 보기 (앱에 보이는 배지 전부 + 받은 배지, 콘솔 순서) */
export function fetchMyBadges({ signal }: Opts = {}): Promise<MyBadge[]> {
  if (apiConfig.useMock) return mock('myBadges', mockBadges);
  return http.get('/me/badges', { signal });
}

