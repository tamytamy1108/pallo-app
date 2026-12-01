import { Linking, Platform, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import type { ToastAction } from '@/components/ui/toast';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { SPEECH_PROBLEM_TEXT, type SpeechProblem } from '@/lib/speech';

/*
 * 말하기가 안 될 때 마이크 위에 띄우는 안내 한 줄.
 * 권한을 안 줘서 막힌 경우(denied)는 우리 앱 설정 화면으로 바로 보내는 '설정 열기' 버튼을 함께 보여요.
 * (받아쓰기 · Google 앱 같은 다른 설정 화면은 폰이 앱에서 바로 열지 못하게 해서 글로만 안내해요)
 */

/** 앱에서 설정을 열어 고칠 수 있는 안내인지 (웹은 설정 화면이 없어요) */
const canOpenSettings = (problem: SpeechProblem) => problem === 'denied' && Platform.OS !== 'web';

const openSettings = () => void Linking.openSettings();

/** 토스트로 안내하는 화면용: 설정을 열 수 있으면 토스트에 '설정 열기' 버튼을 달아요 */
export function speechProblemAction(problem: SpeechProblem): ToastAction | undefined {
  return canOpenSettings(problem) ? { label: '설정 열기', onPress: openSettings } : undefined;
}

type Props = {
  problem: SpeechProblem;
  /** 화면마다 쓰던 안내 글 모양 그대로 */
  style: StyleProp<TextStyle>;
  color?: string;
};

export function SpeechProblemLine({ problem, style, color = Colors.inkSub }: Props) {
  const fixable = canOpenSettings(problem);
  return (
    <View style={styles.box}>
      <PText style={[style, styles.text, fixable && styles.textLeft]} color={color} accessibilityLiveRegion="polite">
        {SPEECH_PROBLEM_TEXT[problem]}
      </PText>
      {fixable ? (
        <Pressable onPress={openSettings} accessibilityRole="button" hitSlop={10} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <PText style={styles.linkText} color={Colors.purple}>
            설정 열기
          </PText>
        </Pressable>
      ) : null}
    </View>
  );
}

/* 바로 위 '말하기가 어려워요' 줄(NoSpeakToggle)과 같은 연한 칸 */
const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', minHeight: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.42)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8 },
  text: { flexShrink: 1 },
  textLeft: { flex: 1, textAlign: 'left' },
  link: { paddingVertical: 2 },
  pressed: { opacity: 0.6 },
  linkText: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 17, textDecorationLine: 'underline' },
});
