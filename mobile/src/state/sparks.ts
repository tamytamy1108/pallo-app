/**
 * 스파크 주는 규칙 한 곳 — 가짜 서버 몫이에요 (docs/frontend/api-additions.md '스파크 지급 기준').
 * 실서버가 생기면 서버가 원래 API(출석 · 단계 완료 · 모임 참여 …)를 처리하면서 장부에 쌓고, 앱은 이걸 부르지 않아요.
 * 그래서 부르는 곳도 가짜 서버 자리(mock · 기기 저장 store)예요. 같은 id 는 두 번 주지 않아요 (state/ledger).
 *
 * 주간 랭킹 TOP 3 는 주가 바뀐 뒤 처음 켤 때 state/weekly-rank 가 정산해요.
 * 앱이 못 하는 건 서버만: 프로 한 달 출석률 (+300 / +150 · 다음 달 1일 · 맡은 세션 수를 서버만 알아요).
 */
import { SPARK_ATTEND, SPARK_MEET, SPARK_MONTH_TALK, SPARK_RANK_TOP, SPARK_STREAK } from '@/data/my';

import { awardSparks, revokeReward } from './ledger';

/** 연속 학습 스파크를 주는 간격 (7일 · 14일 · 21일 …) */
export const STREAK_SPARK_EVERY = 7;

/** 받았으면 그 수, 아니면 0 — 토스트에 ' · 스파크 +40' 처럼 붙여요 */
const give = (id: string, type: Parameters<typeof awardSparks>[1], amount: number) => (awardSparks(id, type, amount) ? amount : 0);

/** 토스트 꼬리: 받았으면 ' · 스파크 +n', 아니면 '' */
export const sparkNote = (n: number) => (n > 0 ? ` · 스파크 +${n}` : '');

/** 번개 참여 확정 · 동아리 정기 모임(일정) 참석 — 모임마다 한 번 */
export const sparkMeetJoin = (meetId: string) => give(`meet:${meetId}`, 'meet', SPARK_MEET);
/** 참여 · 참석을 취소하면 도로 가져가요 (다시 참여하면 또 받아요) */
export const sparkMeetLeave = (meetId: string) => revokeReward(`meet:${meetId}`, 'sparks');

/** 달 키 'YYYY-MM' (기기 시간) */
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/**
 * 이달의 소통 — 글 · 댓글 · 모임 후기 · 프로 노트 고마워요 · 동아리 가입 인사 중 그 달 처음 하나 (멱등키 talk:{YYYY-MM} · 달마다 한 번).
 * 사용자 결정 2026-12-05: 예전 '첫 글 · 첫 인사'(한 사람 한 번)는 금방 끝나서 달마다 다시 받게 했어요.
 */
export const sparkMonthTalk = (now = new Date()) => give(`talk:${monthKey(now)}`, 'post', SPARK_MONTH_TALK);

/** 연속 학습이 7의 배수가 된 날 — 그날 한 번 (day: 'YYYY-MM-DD') */
export const sparkStreak = (streak: number, day: string) => (streak > 0 && streak % STREAK_SPARK_EVERY === 0 ? give(`streak:${day}`, 'streak', SPARK_STREAK) : 0);

/** 프로 · 스텝이 테이블 QR 로 '프로로 참여' — 세션마다 한 번 (멱등키 pro-attend:{sessionId}) */
export const sparkProCheckIn = (sessionId: string, day: string) => give(`pro-attend:${day}:${sessionId}`, 'attend', SPARK_ATTEND);

/** 주간 랭킹 TOP 3 — 주마다 한 번 (wk: 그 주 월요일 'YYYY-MM-DD' · 멱등키 rank:{wk}) */
export const sparkRankTop = (wk: string) => give(`rank:${wk}`, 'rank', SPARK_RANK_TOP);
