import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { setMockOptions } from '@/api/mock';
import { queryKeys } from '@/api/queries';
import { StudyMap } from '@/components/home/study-map';
import { chestKey, markChestOpened } from '@/state/chest';
import { markDone, savePos, setLastStep, stepKey } from '@/state/progress';

import { padded } from '../_support/padded';
import { homeDevice, levelStepIds, unitStepKeys } from './_home';

const doneFirst = (n: number) => () => unitStepKeys(1, 1).slice(0, n).forEach((k) => markDone(k));

/**
 * 홈 스터디 맵 — 계절 장식(봄 · 여름 · 가을 · 겨울 · 크리스마스 11.22~12.31) · 진도(끝낸 정류장) · 지금 정류장(캐릭터) ·
 * 보상 상자(잠김 → 열 수 있음 → 열었음) · 비회원 잠긴 챕터. 진도는 라이브러리와 같은 기록(state/progress).
 */
const meta = {
  title: 'Home/StudyMap',
  component: StudyMap,
  decorators: [padded],
  globals: { userKind: 'member' },
} satisfies Meta<typeof StudyMap>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 처음 — Lv.1 1과 · 첫 정류장 · 계절은 기기 날짜 */
export const Default: Story = { beforeEach: homeDevice() };
export const Spring: Story = { beforeEach: homeDevice({ season: 'spring' }) };
export const Summer: Story = { beforeEach: homeDevice({ season: 'summer' }) };
export const Autumn: Story = { beforeEach: homeDevice({ season: 'autumn' }) };
export const Winter: Story = { beforeEach: homeDevice({ season: 'winter' }) };
/** 크리스마스 — 짙은 초록 · 별 · 전구 가랜드 · 눈 언덕 */
export const Christmas: Story = { beforeEach: homeDevice({ season: 'xmas' }) };
/** 새해 (1월 1일 ~ 31일) — 밝은 파티: HAPPY NEW YEAR 글자 깃발 · 팝 불꽃 · 떠오르는 풍선 · 색종이 · 연도 숫자 풍선 */
export const NewYear: Story = { beforeEach: homeDevice({ season: 'newyear' }, doneFirst(2)) };
/** 새해 · 다 끝냄 — 캐릭터가 상자 옆 (언덕 장식과 겹치지 않는지) */
export const NewYearAllDone: Story = { beforeEach: homeDevice({ season: 'newyear' }, doneFirst(99)) };
/** 크리스마스 · 다 끝냄 — 캐릭터가 상자 옆 (눈 언덕 · 나무와 겹치지 않는지) */
export const ChristmasAllDone: Story = { beforeEach: homeDevice({ season: 'xmas' }, doneFirst(99)) };

/** 3단계 끝냄 — 넷째 정류장에 캐릭터 */
export const InProgress: Story = { beforeEach: homeDevice({ season: 'spring' }, doneFirst(3)) };
/** 마지막으로 연 단계(대화문)에 멈춤 — 맵이 그 정류장에서 시작 */
export const ResumeLast: Story = {
  beforeEach: homeDevice({ season: 'spring' }, () => {
    doneFirst(1)();
    setLastStep(1, 1, 'dlg');
    savePos(stepKey(1, 1, 'dlg'), 3, 9);
  }),
};
/** 다 끝냄 — 보상 상자 '열 수 있어요' */
export const AllDone: Story = { beforeEach: homeDevice({ season: 'spring' }, doneFirst(99)) };
/** 상자까지 연 과 — 열린 상자 (상자 기록은 이 탭을 새로고침할 때까지 남음) */
export const ChestOpened: Story = {
  beforeEach: homeDevice({ season: 'spring' }, () => {
    doneFirst(99)();
    markChestOpened(chestKey(1, 1));
  }),
};

/** Lv.1 교재에 세트가 셋 열린 경우 (가짜 서버는 1과만 열려 있어요) */
const lv1Sets = { level: 1, units: ['Cafe Complaint', 'Operation Cookbook', 'Hotel Check-in'].map((setName, i) => ({ textbookId: 'tb-lv1', textbookTitle: 'Pattern English', setNumber: i + 1, setName })) };
/** 열린 과가 여럿 — 칩 줄 · 다음 과 버튼 (맵이 다음 칩으로) */
export const ManyChapters: Story = { parameters: { queries: [[queryKeys.studyMap(1), lv1Sets]] }, beforeEach: homeDevice({ season: 'spring' }) };
/** 비회원 — 둘째 챕터부터 자물쇠 */
export const Guest: Story = { globals: { userKind: 'guest' }, parameters: { queries: [[queryKeys.studyMap(1), lv1Sets]] }, beforeEach: homeDevice({ season: 'spring' }) };

/* ───────── 과 목록 (GET /study-map) 상태별 ───────── */

/** Lv.3 토픽형 — 가짜 서버 교재(앱 과에 이어진 것만) · 라이브러리와 같은 '1회' · 정류장을 누르면 시작 창 */
export const Level3: Story = {
  beforeEach: homeDevice({ season: 'autumn' }, () => setLastStep(3, 101, levelStepIds(3)[0])),
};
/** Lv.4 토론형 — 1회 · 2회 (라이브러리와 같은 순서 · 이름) */
export const Level4: Story = {
  beforeEach: homeDevice({ season: 'winter' }, () => setLastStep(4, 101, levelStepIds(4)[0])),
};
/** Lv.4 다 끝냄 — 캐릭터가 보상 상자 옆에서 기다려요 · 다음 회 버튼 */
export const Level4AllDone: Story = {
  beforeEach: homeDevice({ season: 'winter' }, () => {
    setLastStep(4, 101, levelStepIds(4)[0]);
    unitStepKeys(4, 101).forEach((k) => markDone(k));
  }),
};
/** 서버 교재가 앱 과에 이어지지 않으면 맵에서 빠져요 (눌러도 들어갈 레슨이 없어서) */
export const Level3UnknownBooks: Story = {
  parameters: { queries: [[queryKeys.studyMap(3), { level: 3, units: [{ textbookId: 'tb-x', textbookTitle: 'Not In App Yet', setNumber: 1, setName: 'x' }] }]] },
  beforeEach: homeDevice({ season: 'autumn' }, () => setLastStep(3, 101, levelStepIds(3)[0])),
};
/** 이 레벨에 앱 공개 교재가 없음 — 맵 대신 안내 */
export const EmptyLevel: Story = {
  parameters: { queries: [[queryKeys.studyMap(1), { level: 1, units: [] }]] },
  beforeEach: homeDevice({ season: 'spring' }),
};
/** 과 목록을 못 받음 — 다시 시도 */
export const LoadError: Story = {
  beforeEach: homeDevice({ season: 'spring' }, () => {
    setMockOptions({ fail: ['studyMap'] });
    return () => setMockOptions({ fail: [] });
  }),
};
