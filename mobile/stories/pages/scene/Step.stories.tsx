import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { userEvent, within } from 'storybook/test';

import SceneStepScreen from '@/app/(app)/scene/[id]/[step]';
import { saveQuizPos, setQuizLevel } from '@/components/scene/scene-store';
import type { QuizLevel } from '@/data/situation';
import { setNoListen, setNoSpeak } from '@/state/learn-prefs';

import { LOADING_FOREVER } from '../../_support/api';
import { freshDevice } from '../../_support/fresh-device';
import { pickedAll } from '../../scene/_scene';

/**
 * 상황 장면 단계 화면 (/scene/[id]/[단계]) — 미션 익히기 · 장면 롤플레이 · Word Bank · 상황 퀴즈 · AI 미션 대화.
 * 말하기(마이크)는 기기 음성 인식이라 웹에선 쓰기/고르기로 본다. 끝내면 축하 화면 → 다음 단계 또는 장면 화면.
 */
const at = (step: string, id = 'travel-1') => ({ route: { params: { id, step }, pathname: `/scene/${id}/${step}` } });
/**
 * 문제 순서 · 보기 순서를 늘 같게 — 스크린샷 · QA 가 매번 같은 화면을 봐요.
 * 섞는 순서만 고정해요: 첫 문제가 직원 말풍선 문제인 건 지금 장면 데이터 순서 덕이라, 데이터가 바뀌면 QA(story-sitmap-quiz-bubble-*)가 '말풍선이 안 보여요'로 알려 줘요
 */
const fixedShuffle = () => {
  const real = Math.random;
  Math.random = () => 0;
  return () => {
    Math.random = real;
  };
};
const tapFirst = (name: RegExp | string) => async () => {
  await userEvent.click((await within(document.body).findAllByRole('button', { name }))[0]);
};

const meta = {
  title: 'Pages/Scene/Step',
  component: SceneStepScreen,
  beforeEach: freshDevice(() => pickedAll()),
  parameters: at('mis'),
} satisfies Meta<typeof SceneStepScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 미션 익히기 (내 레벨 문장 듣고 따라 말하기) */
export const Mission: Story = {};
/** 미션 익히기 · Lv.2 문장 */
export const MissionLevel2: Story = { beforeEach: () => setQuizLevel(0, 2) };
/** 미션 익히기 · 일본어 (위에 상황 한 줄만 · 미션 이름 없음) */
export const MissionJa: Story = { parameters: at('mis', 'ja-travel-1') };
/** 미션 익히기 · 고급 문장 (영어) */
export const MissionHigh: Story = { beforeEach: () => setQuizLevel(0, 3) };
/** 미션 익히기 · 일본어 중급 (일본어는 언어 1) */
export const MissionJaLevel2: Story = { parameters: at('mis', 'ja-travel-1'), beforeEach: () => setQuizLevel(1, 2) };
/** 미션 익히기 · 일본어 고급 */
export const MissionJaHigh: Story = { parameters: at('mis', 'ja-travel-1'), beforeEach: () => setQuizLevel(1, 3) };
/** 장면 롤플레이 (직원 말에 대답 고르기) */
export const Flow: Story = { parameters: at('flow') };
/** Word Bank 30초 타임어택 */
export const Bank: Story = { parameters: at('bank') };
/** 상황 퀴즈 — 난이도 하, 첫 문제부터 바로 (고르기 화면 없음) */
export const Quiz: Story = { parameters: at('exq') };
/** 상황 퀴즈 — 처음 기기에서도 바로 하 */
export const QuizFirstVisit: Story = { parameters: at('exq'), beforeEach: freshDevice() };
/** 상황 퀴즈 — 난이도 상 (직원 말 듣고 대답) */
export const QuizHigh: Story = { parameters: at('exq'), beforeEach: [() => setQuizLevel(0, 3), fixedShuffle] };
/** 상황 퀴즈 · 중급 (상황 줄 + 직원 말풍선 · 흰 칸 없이) */
export const QuizLevel2: Story = { parameters: at('exq'), beforeEach: [() => setQuizLevel(0, 2), fixedShuffle] };
/** 상황 퀴즈 · 일본어 중급 */
export const QuizJaLevel2: Story = { parameters: at('exq', 'ja-travel-1'), beforeEach: [() => setQuizLevel(1, 2), fixedShuffle] };
/** 상황 퀴즈 · 일본어 고급 */
export const QuizJaHigh: Story = { parameters: at('exq', 'ja-travel-1'), beforeEach: [() => setQuizLevel(1, 3), fixedShuffle] };
/**
 * 상황 퀴즈 · 고른 문제부터 (상황 맵 양식 기준 사진 찍기용) — iframe 주소에 &lv=2&first=7 을 붙여요.
 * &end=1 이면 마지막(15번째) 문제부터 · 앞 14문제 중 처음 두 문제는 틀린 것으로 (결과 화면 찍기)
 */
const pickQuiz = (lang: number, sceneId: string) => () => {
  const q = new URLSearchParams(window.location.search);
  const lv = Number(q.get('lv') ?? 1) as QuizLevel;
  const first = Number(q.get('first') ?? 0);
  const all = Array.from({ length: 15 }, (_, k) => k);
  setQuizLevel(lang, lv);
  if (q.get('end') === '1') saveQuizPos(sceneId, { i: 14, right: 12, order: all, res: all.slice(0, 14).map((k) => k >= 2), lv });
  else saveQuizPos(sceneId, { i: 0, right: 0, order: [first, ...all.filter((k) => k !== first)], res: [], lv });
};
export const QuizPick: Story = { parameters: at('exq'), beforeEach: [pickQuiz(0, 'travel-1'), fixedShuffle] };
export const QuizJaPick: Story = { parameters: at('exq', 'ja-travel-1'), beforeEach: [pickQuiz(1, 'ja-travel-1'), fixedShuffle] };
/** 상황 퀴즈 — 멈춘 곳(7번째)부터 */
export const QuizResumed: Story = {
  parameters: at('exq'),
  beforeEach: () => saveQuizPos('travel-1', { i: 6, right: 4, order: Array.from({ length: 15 }, (_, k) => k), res: [true, true, false, true, true, false], lv: 1 }),
};
/** 상황 퀴즈 — 보기 하나 고름 (맞거나 틀린 띠) */
export const QuizAnswered: Story = {
  parameters: at('exq'),
  play: async () => {
    const opts = await within(document.body).findByLabelText('보기');
    await userEvent.click(within(opts).getAllByRole('button')[0]);
  },
};
/** AI 미션 대화 */
export const Talk: Story = { parameters: at('talk') };
/** AI 미션 대화 — 말하기가 어려워요(쓰기로 시작) */
export const TalkWrite: Story = { parameters: at('talk'), beforeEach: () => setNoSpeak(true) };
/** AI 미션 대화 — 예시 보기 펼침 */
export const TalkExample: Story = { parameters: at('talk'), play: tapFirst('예시 보기') };
/** 소리 끔 — 듣기 버튼이 사라져요 */
export const SoundOff: Story = { parameters: at('flow'), beforeEach: () => setNoListen(true) };
/** 다른 맵 (카페 1 · 롤플레이) */
export const OtherMap: Story = { parameters: at('flow', 'cafe-1') };
/** 없는 단계 — '곧 열려요' */
export const UnknownStep: Story = { parameters: at('nope') };
/** 콘텐츠가 없는 장면 — '곧 열려요' */
export const Soon: Story = { parameters: at('mis', 'travel-4') };
/** 비회원 · 퀘스트 2 — 잠금 */
export const GuestLocked: Story = { globals: { userKind: 'guest' }, parameters: at('mis', 'travel-2') };
export const Loading: Story = { parameters: { api: { delayMs: LOADING_FOREVER } } };
export const Error: Story = { parameters: { api: { fail: ['maps'] } } };
