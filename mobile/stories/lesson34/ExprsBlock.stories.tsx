import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { userEvent, within } from 'storybook/test';

import { ExprsBlock } from '@/components/lesson34/blocks/exprs';

import { freshDevice } from '../_support/fresh-device';
import { taskOf, withRunner } from './_runner';

/** 표현마다 카드 하나 · 아래 고정 칸 하나에 내 예문 쓰기 (TOPIC 이야기하기 마지막 · My Story 와 같은 짜임) — 표현이 들어간 4단어 이상이면 카드가 켜져요. 3개 넘으면 [예문 n개 완성] → AI 검수 */
const task = taskOf(3, 'ttalk', 3, 'exprs');

/** 칸마다 쓸 예문 — 맞춤법이 틀린 문장(교정) · 쉬운 말(업그레이드) 하나씩 섞음 */
const MINE = ['The word was on the tip of my tongue all day.', 'i play it cool when i am nervous', 'I think I sneak a peek at my phone too much.', 'I always dodge hard questions at work.'];

/** 칸에 글 넣기 (RN-web 칸은 userEvent.type 이 상태까지 안 닿을 때가 있어서 값 + input 이벤트로) */
const put = async (label: string, text: string) => {
  const el = (await within(document.body).findByLabelText(label)) as HTMLTextAreaElement | HTMLInputElement;
  el.focus();
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set?.call(el, text);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 120));
};

const fill = (n: number, review = false) => async () => {
  const c = within(document.body);
  for (let i = 0; i < n; i++) {
    // 카드를 눌러 그 표현으로 · 아래 칸에 써요
    await userEvent.click((await c.findAllByText(task.items[i][0]))[0]);
    await put(`${task.items[i][0]} 예문`, MINE[i]);
  }
  if (review) await userEvent.click(c.getByRole('button', { name: /완성/ }));
};

const meta = {
  title: 'Lesson34/ExprsBlock',
  component: ExprsBlock,
  decorators: [withRunner],
  beforeEach: freshDevice(),
  args: { task },
  parameters: { runner: { soundOff: true, noSpeak: true } },
} satisfies Meta<typeof ExprsBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 빈 칸 6개 · 버튼 꺼짐 '예문 0/3' */
export const Default: Story = {};
/** 다른 카드 고르기 — 보라 테두리 · 지문 예문 칸이 그 카드로 옮겨 가요 */
export const PickThird: Story = { play: async () => void (await userEvent.click((await within(document.body).findAllByText(task.items[2][0]))[0])) };
/** 두 칸 켜짐 · 아직 모자라요 */
export const Partial: Story = { play: fill(2) };
/** 세 칸 이상 — [예문 4개 완성] */
export const Ready: Story = { play: fill(4) };
/** AI 검수 화면 — 칸마다 교정 · 더 자연스럽게 · 지문에서는 */
export const Review: Story = { play: fill(4, true) };
/** 고칠 곳 없는 검수 — '완벽해요!' */
export const ReviewPerfect: Story = {
  play: async () => {
    const c = within(document.body);
    const good = ['The word was on the tip of my tongue all day.', 'She tried to play it cool at the party.', 'He tried to sneak a peek at the answers.'];
    for (let i = 0; i < 3; i++) {
      await userEvent.click((await c.findAllByText(task.items[i][0]))[0]);
      await put(`${task.items[i][0]} 예문`, good[i]);
    }
    await userEvent.click(c.getByRole('button', { name: /완성/ }));
  },
};
/** 말하기 모드에서 세 칸을 채운 뒤 — 나머지 카드도 아래 마이크로 말할 수 있어요 */
export const VoiceAfterThree: Story = {
  parameters: { runner: { soundOff: true, noSpeak: false } },
  play: async () => {
    const c = within(document.body);
    await userEvent.click(await c.findByText('쓰기'));
    await fill(3)();
    await userEvent.click(c.getByText('말하기'));
  },
};
/** 엉터리 예문 — 표현만 넣고 나머지는 알아볼 수 없는 말이면 카드가 안 켜지고 아래에 '알아볼 수 있는 영어 문장으로 써요' */
export const ReviewNonsense: Story = {
  play: async () => {
    const c = within(document.body);
    const bad = ['on the tip of my tongue asdf qwer zxcv', 'play it cool lkj poi mnb', 'sneak a peek hjk uyt rew'];
    for (let i = 0; i < 3; i++) {
      await userEvent.click((await c.findAllByText(task.items[i][0]))[0]);
      await put(`${task.items[i][0]} 예문`, bad[i]);
    }
    const go = c.getByRole('button', { name: /예문/ });
    if (!go.getAttribute('aria-disabled')) await userEvent.click(go);
  },
};
/** 쓰는 칸을 누르면 — 모든 레슨 답 칸 같은 노랑 · 주황 테두리 */
export const Focused: Story = { play: async () => void (await userEvent.click(await within(document.body).findByLabelText(`${task.items[0][0]} 예문`))) };
