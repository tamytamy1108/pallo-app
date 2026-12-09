import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { userEvent, within } from 'storybook/test';

import SceneStepScreen from '@/app/(app)/scene/[id]/[step]';
import { saveQuizPos, setQuizLevel } from '@/components/scene/scene-store';
import type { QuizLevel } from '@/data/situation';
import { SCENE_CONTENT } from '@/data/situation-content';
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
/** 난이도를 iframe 주소 &lv=1|2|3 으로 (상황 맵 양식 기준 사진 찍기용) — 없거나 다른 값이면 초급 */
const urlLv = (): QuizLevel => {
  const v = Number(new URLSearchParams(window.location.search).get('lv'));
  return v === 2 || v === 3 ? v : 1;
};
const lvFromUrl = (lang: number) => () => {
  setQuizLevel(lang, urlLv());
};
/** 장면 퀴즈 문제 번호 0 … N-1 (장면 데이터 순서) */
const quizOrder = (sceneId: string) => SCENE_CONTENT[sceneId].quiz.map((_, k) => k);
/**
 * 상황 퀴즈 · 고른 문제부터 (상황 맵 양식 기준 사진 찍기용) — iframe 주소에 &lv=2&first=7 을 붙여요.
 * first 는 장면 데이터 순서로 0 부터 (first=7 → 8번째 문제) · 범위 밖이면 0.
 * &end=1 이면 마지막 문제부터 · 앞 문제 중 처음 두 문제는 틀린 것으로 (결과 화면 찍기).
 * 이어 하기 자리로 열어서 'N번 문제부터 이어서 해요' 알림이 잠깐 떠요 — 찍을 땐 알림이 사라진 뒤에 (약 3초)
 */
const pickQuiz = (lang: number, sceneId: string) => () => {
  const q = new URLSearchParams(window.location.search);
  lvFromUrl(lang)();
  const lv = urlLv();
  const all = quizOrder(sceneId);
  const last = all.length - 1;
  const want = Number(q.get('first') ?? 0);
  const first = Number.isInteger(want) && want >= 0 && want <= last ? want : 0;
  // right 는 앱이 res 로 다시 세요 (quiz.tsx 이어 하기)
  if (q.get('end') === '1') saveQuizPos(sceneId, { i: last, right: 0, order: all, res: all.slice(0, last).map((k) => k >= 2), lv });
  else saveQuizPos(sceneId, { i: 0, right: 0, order: [first, ...all.filter((k) => k !== first)], res: [], lv });
};
/** 상황 퀴즈 · 고른 문제부터 (&lv · &first · &end) */
export const QuizPick: Story = { parameters: at('exq'), beforeEach: [pickQuiz(0, 'travel-1'), fixedShuffle] };
/** 상황 퀴즈 · 일본어 · 고른 문제부터 */
export const QuizJaPick: Story = { parameters: at('exq', 'ja-travel-1'), beforeEach: [pickQuiz(1, 'ja-travel-1'), fixedShuffle] };
/** 장면 롤플레이 · 난이도 &lv (섞는 순서 고정) */
export const FlowLv: Story = { parameters: at('flow'), beforeEach: [lvFromUrl(0), fixedShuffle] };
/** 장면 롤플레이 · 일본어 · 난이도 &lv */
export const FlowJaLv: Story = { parameters: at('flow', 'ja-travel-1'), beforeEach: [lvFromUrl(1), fixedShuffle] };
/** Word Bank · 난이도 &lv — 섞는 순서는 고정하지 않아요 (고정하면 단어와 뜻이 같은 줄에 나란히 서서 다 맞춘 판처럼 보여요) */
export const BankLv: Story = { parameters: at('bank'), beforeEach: lvFromUrl(0) };
/** Word Bank · 일본어 · 난이도 &lv */
export const BankJaLv: Story = { parameters: at('bank', 'ja-travel-1'), beforeEach: lvFromUrl(1) };
/** AI 미션 대화 · 난이도 &lv (섞는 순서 고정) */
export const TalkLv: Story = { parameters: at('talk'), beforeEach: [lvFromUrl(0), fixedShuffle] };
/** AI 미션 대화 · 일본어 · 난이도 &lv */
export const TalkJaLv: Story = { parameters: at('talk', 'ja-travel-1'), beforeEach: [lvFromUrl(1), fixedShuffle] };
/** 상황 퀴즈 — 멈춘 곳(7번째)부터 */
export const QuizResumed: Story = {
  parameters: at('exq'),
  beforeEach: () => saveQuizPos('travel-1', { i: 6, right: 0, order: quizOrder('travel-1'), res: [true, true, false, true, true, false], lv: 1 }),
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
