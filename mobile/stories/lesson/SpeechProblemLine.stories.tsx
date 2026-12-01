import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Platform, StyleSheet, View } from 'react-native';

import { MicButton } from '@/components/lesson/lesson-ui';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { Font } from '@/constants/fonts';
import { SPEECH_PROBLEM_TEXT, type SpeechProblem } from '@/lib/speech';

import { padded } from '../_support/padded';

/**
 * 말하기가 안 될 때 마이크 위 안내 줄 — 까닭마다 고치는 방법을 알려 줘요.
 * 권한 문제(denied)만 '설정 열기' 버튼이 붙어요. 웹에는 설정 화면이 없어서 폰에서만 보여요.
 * (안내 글은 폰 · 웹이 조금 달라요. 스토리북은 웹이라 웹 글이 보여요)
 */
const meta = {
  title: 'Lesson/SpeechProblemLine',
  component: SpeechProblemLine,
  args: { problem: 'denied', style: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 } },
  argTypes: { problem: { control: 'select', options: Object.keys(SPEECH_PROBLEM_TEXT) } },
  decorators: [padded],
} satisfies Meta<typeof SpeechProblemLine>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 폰처럼 보기: 이 스토리 동안만 Platform 을 iOS 로 */
const asPhone = () => {
  const real = Platform.OS;
  Object.defineProperty(Platform, 'OS', { get: () => 'ios', configurable: true });
  return () => Object.defineProperty(Platform, 'OS', { get: () => real, configurable: true });
};

/** 권한을 안 줬을 때 (폰) — 설정 열기 버튼 + 꺼진 마이크 */
export const Denied: Story = {
  beforeEach: asPhone,
  render: (a) => (
    <View style={styles.col}>
      <SpeechProblemLine {...a} />
      <MicButton listening={false} disabled onPress={() => {}} />
    </View>
  ),
};

/** 까닭별 안내 모두 */
export const All: Story = {
  render: (a) => (
    <View style={styles.col}>
      {(Object.keys(SPEECH_PROBLEM_TEXT) as SpeechProblem[]).map((p) => (
        <SpeechProblemLine key={p} {...a} problem={p} />
      ))}
    </View>
  ),
};

const styles = StyleSheet.create({ col: { gap: 18, alignItems: 'center' } });
