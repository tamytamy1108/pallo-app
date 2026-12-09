import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { Celebrate, type CelebrateWhere } from '@/components/lesson/celebrate';

/**
 * 완료(축하) 화면 — 무대 위 팔로 (완료 화면 통일안 · 시안 3).
 * ① 단계 완료: 크림 화면 안 보라 무대 칸 · ② 구역 완료: 화면 전체가 구역 색 무대 · ③ 회차 완료: 분홍 무대 + 색종이 · ④ 레벨 완료: 밤 무대 + 발판 점프.
 * 제목은 무작위 없이 점수로 (완벽해요! · 좋아요! · 괜찮아요! · 점수 없으면 다 했어요!).
 */
const lv3Where = (pre: string, main: string, post: string, label: string, note?: string): CelebrateWhere => {
  const cells = (s: string) => [...s].map((c) => (c === 'd' ? 'done' : c === 'n' ? 'now' : c === 's' ? 'skip' : 'todo') as 'done' | 'now' | 'todo' | 'skip');
  return { groups: [{ label: '예습', cells: cells(pre) }, { label: '본학습', cells: cells(main) }, { label: '복습', cells: cells(post) }], label, note };
};

const meta = {
  title: 'Lesson/Celebrate',
  component: Celebrate,
  args: {
    visible: true,
    result: { correct: 6, total: 6, points: 5, goalDone: 1, goalTotal: 2, nextPoints: 5, where: lv3Where('ddn_', '___', '___', '예습 3/4', 'USEFUL EXPRESSIONS') },
    onHome: fn(),
    onNext: fn(),
  },
} satisfies Meta<typeof Celebrate>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ① 단계 완료 — 칸 안 보라 무대 · 팔로 제자리 통통 */
export const Step: Story = {};
/** ① 점수가 낮을 때 */
export const StepTried: Story = { args: { result: { correct: 2, total: 9, points: 5, goalDone: 1, goalTotal: 2, where: lv3Where('dn__', '___', '___', '예습 2/4', '지문 읽기') } } };
/** ① 점수 없는 단계 */
export const StepNoScore: Story = { args: { result: { correct: 0, total: 0, points: 5, goalDone: 2, goalTotal: 2, where: lv3Where('dddn', '___', '___', '예습 4/4', '질문 미리 보기') } } };
/** ① 다시 한 단계 — 포인트 없이 */
export const StepAgain: Story = { args: { result: { correct: 8, total: 9, points: 0, goalDone: 2, goalTotal: 2 } } };
/** ② 예습 완료 — 노랑 무대 · 보라 팔로 */
export const ZonePre: Story = {
  args: { result: { correct: 0, total: 0, points: 5, goalDone: 2, goalTotal: 2, tier: 'zone', zone: 'pre', title: '예습 완료!', sub: '다음은 본학습 · 지난주 단어', nextPoints: 5, where: lv3Where('dddn', '___', '___', '예습 4/4', '질문 미리 보기') } },
};
/** ② 본학습 완료 — 분홍 무대 */
export const ZoneMain: Story = {
  args: { result: { correct: 0, total: 0, points: 10, goalDone: 2, goalTotal: 2, tier: 'zone', zone: 'main', title: '본학습 완료!', sub: '다음은 복습 · 스피킹 퀴즈', nextPoints: 10, where: lv3Where('dddd', 'ddn', '___', '본학습 3/3', 'TOPIC 이야기하기') } },
};
/** 본학습 완료 · Lv.3 롤러코스터 — 팔로로 혼자 한 칸 · 출발 전 뒤로 살짝 물러났다가 올라가요 */
export const ZoneMainCoaster: Story = {
  args: { result: { correct: 0, total: 0, points: 10, goalDone: 2, goalTotal: 2, lv: 3, tier: 'zone', zone: 'main', title: '본학습 완료!', sub: '다음은 복습 · 스피킹 퀴즈', nextPoints: 10, where: lv3Where('dddd', 'ddn', '___', '본학습 3/3', 'TOPIC 이야기하기') } },
};
/** ② 복습 완료 — 하늘 무대 */
export const ZonePost: Story = {
  args: { result: { correct: 7, total: 8, points: 10, goalDone: 2, goalTotal: 2, tier: 'zone', zone: 'post', title: '복습 완료!', where: lv3Where('dddd', 'ddd', 'd_n', '복습 3/3', 'Before / After') } },
};
/** ③ 회차 완료 — 분홍 무대 · 색종이 · 집 버튼 없이 */
export const Session: Story = {
  args: { onNext: undefined, result: { correct: 0, total: 0, points: 10, goalDone: 2, goalTotal: 2, tier: 'session', title: '101회 완료!', sub: '10단계를 다 했어요', where: lv3Where('dddd', 'ddd', 'ddn', '복습 3/3', 'Before / After') } },
};
/** 회차 완료 진도: 과마다 장면이 자라요 (courseNo / courseTotal) · 5의 배수 · 마지막 과만 큰 장면, 나머지는 짧게 */
const sessionAt = (lv: number, unit: number, courseNo: number, courseTotal: number) => ({
  onNext: undefined,
  result: { correct: 0, total: 0, points: 10, goalDone: 2, goalTotal: 2, tier: 'session' as const, lv, title: `${unit}과 완료!`, sub: '10단계를 다 했어요', courseNo, courseTotal, where: lv3Where('dddd', 'ddd', 'ddn', '복습 3/3', 'Before / After') },
});
/** 일본어 과 완료 — 제목이 일본어 응원('Tammyさん、おつかれさま！' …)이에요. 띄어쓰기가 없어 한 낱말이라, 길면 줄 안에서 두 줄로 (화면 밖으로 안 나가요 · 검사 story-celebrate-ja-title) */
export const SessionJaTitle: Story = { args: sessionAt(10, 1, 1, 18) };
/** Lv.0 하늘 · 첫 과 (아침 · 짧은 장면) */
export const SessionSkyFirst: Story = { args: sessionAt(0, 1, 1, 16) };
/** Lv.0 하늘 · 10과 (노을 무렵 · 큰 장면) */
export const SessionSkyMid: Story = { args: sessionAt(0, 10, 10, 16) };
/** Lv.0 하늘 · 마지막 과 (별이 뜬 밤 · 큰 장면) */
export const SessionSkyLast: Story = { args: sessionAt(0, 16, 16, 16) };
/** Lv.1 열기구 · 7과 (산 위 · 짧은 장면) */
export const SessionBalloonMid: Story = { args: sessionAt(1, 7, 7, 20) };
/** Lv.2 관람차 · 3과 (곤돌라 1개 켜짐 · 짧은 장면) */
export const SessionWheelEarly: Story = { args: sessionAt(2, 3, 3, 20) };
/** Lv.2 관람차 · 마지막 과 (모두 켜짐 · 불꽃) */
export const SessionWheelLast: Story = { args: sessionAt(2, 20, 20, 20) };
/** Lv.3 롤러코스터 · 2/4회 (기차 2칸 · 짧은 장면) */
export const SessionCoasterMid: Story = { args: { ...sessionAt(3, 102, 2, 4), result: { ...sessionAt(3, 102, 2, 4).result, title: '102회 완료!' } } };
/** Lv.4 우주 · 마지막 회 (큰 행성에 깃발) */
export const SessionSpaceLast: Story = { args: { ...sessionAt(4, 103, 3, 3), result: { ...sessionAt(4, 103, 3, 3).result, title: '103회 완료!' } } };
/** ④ 레벨 완료 (교재 레벨만) — 밤 무대 · 금색 조명 · 발판 점프 · 배지 */
export const Level: Story = {
  args: {
    onNext: undefined,
    result: {
      correct: 0,
      total: 0,
      points: 15,
      goalDone: 2,
      goalTotal: 2,
      tier: 'level',
      title: 'Lv.2 완료!',
      sub: '교재 12과를 다 했어요',
      badge: 'Lv.2 배지',
      where: { groups: [{ label: 'Lv.2 교재', cells: [...Array(11).fill('done'), 'now'] }], label: '12/12 과', note: 'Lv.2 끝' },
    },
  },
};
/** 건너뛰기 테스트 통과 — ② 모양 · 포인트 없음 · 건너뛴 칸은 연보라 */
export const SkipPass: Story = {
  args: {
    onNext: undefined,
    result: { correct: 0, total: 0, points: 0, goalDone: 2, goalTotal: 2, tier: 'zone', zone: 'pre', title: '테스트 통과!', sub: '예습까지 건너뛰었어요 · 퀘스트 4개 완료', where: lv3Where('ssss', '___', '___', '예습까지 건너뜀') },
  },
};
/** 숨김 */
export const Hidden: Story = { args: { visible: false } };
