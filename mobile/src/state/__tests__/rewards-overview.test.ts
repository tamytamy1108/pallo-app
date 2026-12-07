/**
 * 내 리워드 화면 값 (state/rewards-overview): 스파크 모으는 방법마다 상태 · 이번 주 받은 스파크 · 포인트 순위 줄. 실행: npm test
 */
import { SPARK_GOAL } from '@/data/home';
import { SPARK_ATTEND, SPARK_MEET, SPARK_MONTH_TALK, SPARK_RANK_TOP, SPARK_STREAK } from '@/data/my';
import { REWARD } from '@/data/rewards';
import { applyAvatarCatalog, resetAvatarCatalog } from '@/state/av-catalog';
import type { RewardEvent } from '@/state/ledger';
import { rewardStatusOf } from '@/state/reward-status';
import { isRewardTab, pointOverview, rewardSticker, sparkOverview } from '@/state/rewards-overview';

// 2026-12-04 (금) · 이번 주 월요일 = 12-01
const now = new Date(2026, 11, 4, 15, 0);
const at = (d: number) => new Date(2026, 11, d, 10).getTime();
const ev = (id: string, type: RewardEvent['type'], amount: number, day: number): RewardEvent => ({ id, type, currency: 'sparks', amount, at: at(day) });
const base = { balance: 200, events: [] as RewardEvent[], now, todayDone: 0, streak: 0, weekRank: null };

describe('sparkOverview', () => {
  it('규칙 값은 data 그대로 (+10 · +100 · +50 · +40 · +20 · +150)', () => {
    expect(sparkOverview(base).ways.map((w) => w.amount)).toEqual([SPARK_GOAL, SPARK_STREAK, SPARK_ATTEND, SPARK_MEET, SPARK_MONTH_TALK, SPARK_RANK_TOP]);
  });

  it('이번 주 받은 스파크: 월요일부터만 · 쓴 것(-)은 빼요', () => {
    const events = [ev('attend:a', 'attend', 50, 2), ev('meet:m', 'meet', 40, 3), ev('attend:old', 'attend', 50, 29 - 30), { ...ev('shop', 'shop', -300, 3) }];
    const s = sparkOverview({ ...base, events });
    expect(s.weekEarned).toBe(90);
    expect(s.ways.find((w) => w.key === 'attend')?.status).toBe('이번 주 1번 받았어요');
    expect(s.ways.find((w) => w.key === 'meet')?.status).toBe('이번 주 1번 받았어요');
  });

  it('오늘 목표: 1/2개 → 받으면 오늘 받았어요', () => {
    expect(sparkOverview({ ...base, todayDone: 1 }).ways[0]).toMatchObject({ status: '오늘 1/2개', done: false, progress: { cur: 1, need: 2 } });
    const got = sparkOverview({ ...base, todayDone: 2, events: [ev('goal:2026-12-04', 'goal', SPARK_GOAL, 4)] });
    expect(got.ways[0]).toMatchObject({ status: '오늘 받았어요', done: true });
  });

  it('7일 연속: 다음 7일까지 센 날 · 오늘 받았으면 7/7', () => {
    expect(sparkOverview({ ...base, streak: 10 }).ways[1]).toMatchObject({ status: '연속 10일 · 4일 더', progress: { cur: 3, need: 7 } });
    expect(sparkOverview({ ...base, streak: 7, events: [ev('streak:2026-12-04', 'streak', SPARK_STREAK, 4)] }).ways[1]).toMatchObject({ status: '오늘 받았어요', progress: { cur: 7, need: 7 } });
  });

  it('서버 기록(장부 id 없음)도 종류 · 받은 날로 오늘 받았는지 봐요', () => {
    const s2 = sparkOverview({ ...base, todayDone: 2, streak: 7, events: [ev('DAILY_GOAL:1:0', 'goal', SPARK_GOAL, 4), ev('STUDY_STREAK:1:1', 'streak', SPARK_STREAK, 3)] });
    expect(s2.ways[0]).toMatchObject({ status: '오늘 받았어요', done: true });
    // 어제 받은 연속 학습은 오늘 것이 아니에요
    expect(s2.ways[1].done).toBe(false);
  });

  it('이달의 소통은 달마다 한 번 — 지난달 기록은 안 세요', () => {
    expect(sparkOverview(base).ways[4]).toMatchObject({ label: '이달의 소통', status: '글 · 댓글 · 후기 · 고마워요 중 한 번', done: false });
    const m = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    expect(sparkOverview({ ...base, events: [ev(`talk:${m}`, 'post', SPARK_MONTH_TALK, 1)] }).ways[4]).toMatchObject({ status: '이번 달 받았어요', done: true });
    expect(sparkOverview({ ...base, events: [ev('talk:2020-01', 'post', SPARK_MONTH_TALK, 40)] }).ways[4].done).toBe(false);
  });
});

describe('pointOverview', () => {
  it('포인트 없으면 순위 없음', () => {
    expect(pointOverview({ points: 0, rank: null, thirdPoints: 360 })).toMatchObject({ rank: null, toTop: 361, status: '이번 주 아직 포인트가 없어요' });
  });
  it('TOP 3 밖이면 3위보다 1P 더 (동점이면 내가 뒤)', () => {
    expect(pointOverview({ points: 300, rank: 5, thirdPoints: 360 })).toMatchObject({ toTop: 61, status: '지금 5위 · TOP 3까지 61P' });
  });
  it('TOP 3 안이면 남은 점수 없음', () => {
    expect(pointOverview({ points: 400, rank: 2, thirdPoints: 360 })).toMatchObject({ toTop: null, status: '지금 2위 · TOP 3 안이에요' });
  });
  it('칩마다 이번 주 모은 포인트 (GET /me/points weekWays) · 모르면 null', () => {
    expect(pointOverview({ points: 0, rank: null, thirdPoints: null }).ways.map((w) => w.week)).toEqual([null, null, null]);
    const p = pointOverview({ points: 150, rank: 4, thirdPoints: 200, ways: { STEP_COMPLETE: 100, SESSION_ATTEND: 30 } });
    expect(p.ways.map((w) => [w.key, w.week])).toEqual([['step', 100], ['attend', 30], ['speed', 0]]);
  });
  it('매주 월요일 새로 시작', () => {
    expect(pointOverview({ points: 0, rank: null, thirdPoints: null }).resetNote).toBe('매주 월요일 새로 시작해요');
  });
});

describe('isRewardTab', () => {
  it('?tab= 값 셋만', () => {
    expect(isRewardTab('sparks')).toBe(true);
    expect(isRewardTab('points')).toBe(true);
    expect(isRewardTab('rewards')).toBe(true);
    expect(isRewardTab('x')).toBe(false);
    expect(isRewardTab(undefined)).toBe(false);
  });
});

describe('모으러 가는 곳', () => {
  it('스파크 줄마다: 스터디 맵 · 출석 시트 · 라운지 번개 · 새 글 · 랭킹', () => {
    expect(sparkOverview(base).ways.map((w) => w.href)).toEqual(['/home?go=study', '/home?go=study', '/home?go=attend', '/lounge?tab=meet', '/lounge', '/me/ranking']);
  });
  it('포인트 칩마다: 스터디 맵 · 출석 시트 · 스터디 맵', () => {
    expect(pointOverview({ points: 0, rank: null, thirdPoints: null }).ways.map((w) => w.href)).toEqual(['/home?go=study', '/home?go=attend', '/home?go=study']);
  });
});

describe('보상 자세히 보기 (rewardSticker.detail)', () => {
  const st = { progress: {}, got: {}, now, weekRank: null };
  const p8 = pointOverview({ points: 180, rank: 8, thirdPoints: 360 });

  it('산타 진행 중: 칸 7개 · 4칸 채움 · 5번째가 다음 칸 · 남은 만큼 한 줄', () => {
    const k = rewardSticker(rewardStatusOf(REWARD.santa, { ...st, progress: { santa: 4 } }), p8);
    expect(k.lit).toBe(true);
    expect(k.detail.status).toEqual({ text: '진행 중', tone: 'ink' });
    expect(k.detail.condition).toBe('12월 출석 7일 · 12.1 ~ 12.31');
    const prog = k.detail.progress;
    expect(prog?.kind).toBe('count');
    if (prog?.kind !== 'count') return;
    expect(prog.boxes.filter((b) => b.done).map((b) => b.n)).toEqual([1, 2, 3, 4]);
    expect(prog.boxes.filter((b) => b.next).map((b) => b.n)).toEqual([5]);
    expect(prog.line).toBe('3일 더 출석하면 받아요 · 남은 기간 28일');
    expect(k.detail.items.map((i) => i.key)).toEqual(REWARD.santa.items);
    expect(k.detail.items.find((i) => i.bg)?.key).toBe('bg:snow');
    expect(k.detail.action).toEqual({ label: '출석하러 가기', href: '/home?go=attend' });
  });

  it('산타 받음: 받은 날 · 칸 다 채움 · 입어 보기', () => {
    const k = rewardSticker(rewardStatusOf(REWARD.santa, { ...st, got: { santa: new Date(2026, 11, 4, 9).getTime() } }), p8);
    expect(k.detail.status.text).toBe('12월 4일에 받았어요');
    const prog = k.detail.progress;
    expect(prog?.kind === 'count' && prog.boxes.every((b) => b.done && !b.next)).toBe(true);
    expect(prog?.kind === 'count' && prog.line).toBeNull();
    expect(k.detail.action).toEqual({ label: '입어 보기', href: '/me/customize?try=santa' });
  });

  it('시작 전 · 기간 끝남: 흐리게 · 상태 한 줄', () => {
    const before = rewardSticker(rewardStatusOf(REWARD.santa, { ...st, now: new Date(2026, 10, 20) }), p8);
    expect(before.lit).toBe(false);
    expect(before.detail.status.text).toBe('12.1부터 세어요');
    const ended = rewardSticker(rewardStatusOf(REWARD.santa, { ...st, progress: { santa: 5 }, now: new Date(2027, 0, 2) }), p8);
    expect(ended.lit).toBe(false);
    expect(ended.detail.status).toEqual({ text: '기간 끝남', tone: 'mute' });
    expect(ended.detail.action).toBeNull();
  });

  it('왕관: 이번 주 순위 · TOP 3 까지 포인트 · 랭킹 보기', () => {
    const k = rewardSticker(rewardStatusOf(REWARD.crown, st), p8);
    expect(k.lit).toBe(true);
    expect(k.detail.progress).toEqual({ kind: 'rank', line: '이번 주 지금 8위 · TOP 3까지 181P', ratio: 180 / 361 });
    expect(k.detail.action).toEqual({ label: '학습하러 가기', href: '/home?go=study' });
    const none = rewardSticker(rewardStatusOf(REWARD.crown, st), pointOverview({ points: 0, rank: null, thirdPoints: null }));
    expect(none.detail.progress).toEqual({ kind: 'rank', line: '이번 주 TOP 3 안에 들면 받아요', ratio: null });
    const noRank = rewardSticker(rewardStatusOf(REWARD.crown, st), pointOverview({ points: 0, rank: null, thirdPoints: 360 }));
    expect(noRank.detail.progress).toEqual({ kind: 'rank', line: '이번 주 TOP 3까지 361P', ratio: 0 });
  });

  it('금메달: 대항전 값이 없어서 조건만 (진행 없음 · 학습하러 가기) · 아이템 이름은 서버 카탈로그', () => {
    applyAvatarCatalog({
      formatVersion: 1,
      canvas: { width: 680, height: 580 },
      bodyBox: { x: 35, y: 214, width: 520, height: 332 },
      pallolos: [],
      items: [{ code: 'a-medal', slot: 'acc', name: '금메달', rarity: 'SEASON', acquisition: 'REWARD', price: 0, rewardLabel: '지점 대항전 우승 보상', version: 1, layers: [], hat: null, flipUrl: null }],
    });
    const k = rewardSticker(rewardStatusOf(REWARD.medal, st), p8);
    expect(k.detail.condition).toBe('지점 대항전 우승');
    expect(k.detail.progress).toBeNull();
    expect(k.detail.action).toEqual({ label: '학습하러 가기', href: '/home?go=study' });
    expect(k.detail.items).toEqual([{ key: 'a-medal', name: '금메달', bg: false }]);
    resetAvatarCatalog();
  });
});

describe('TOP n 은 서버 기준 숫자', () => {
  const p5 = pointOverview({ points: 300, rank: 4, thirdPoints: 360 });
  it('TOP 5 왕관: 4위면 안이에요 · 이대로면 월요일에 받아요', () => {
    const crown5 = { ...REWARD.crown, id: 'crown5', threshold: 5 };
    const st = rewardSticker(rewardStatusOf(crown5, { progress: {}, got: {}, now, weekRank: 4 }), p5);
    expect(st.line).toEqual({ text: 'TOP 5 안이에요', tone: 'purple' });
    expect(st.detail.progress).toMatchObject({ kind: 'rank', line: '이번 주 지금 4위 · 이대로면 월요일에 받아요', ratio: 1 });
    expect(st.s.note).toBe('이번 주 지금 4위 · 이대로면 월요일에 받아요');
  });
  it('TOP 2 왕관: 3위 점수로는 TOP 2 까지 몇 P 인지 몰라서 순위만', () => {
    const crown2 = { ...REWARD.crown, id: 'crown2', threshold: 2 };
    const st = rewardSticker(rewardStatusOf(crown2, { progress: {}, got: {}, now, weekRank: 4 }), p5);
    expect(st.line).toBeNull();
    expect(st.detail.progress).toMatchObject({ line: '이번 주 지금 4위', ratio: null });
    expect(st.s.note).toBe('이번 주 지금 4위 · TOP 2 안에 들면 받아요');
  });
  it('대항전: 기준 1 = 우승 · 3 = 3위 안', () => {
    const at = (r: typeof REWARD.medal) => rewardSticker(rewardStatusOf(r, { progress: {}, got: {}, now, weekRank: null }), p5).line?.text;
    expect(at(REWARD.medal)).toBe('우리 지점이 우승하면 받아요');
    expect(at({ ...REWARD.medal, threshold: 3 })).toBe('우리 지점이 3위 안에 들면 받아요');
  });
});

