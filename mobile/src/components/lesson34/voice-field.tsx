import { useRef } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { MicIcon } from '@/components/lesson/icons';
import { speechProblemAction } from '@/components/lesson/speech-problem';
import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { showToast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { haptic } from '@/lib/feedback';
import { SPEECH_PROBLEM_TEXT, useSpeech } from '@/lib/speech';

/**
 * 쓰기 칸 + 칸 안 마이크 버튼 (2026-12-02 · 소리 버튼과 같은 동그라미): 칸이 여러 개인 화면(표현으로 예문 만들기 · Before / After)도 말로 풀 수 있게.
 * 마이크를 누르면 듣기 시작 · 들린 말이 그 칸 뒤에 이어 적혀요 · 다시 누르면 멈춰요. 쓰기는 그대로 돼요.
 */
export function VoiceField({
  value,
  onChangeText,
  placeholder,
  style,
  label,
  hints = [],
  onFocus,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  style: StyleProp<TextStyle>;
  label: string;
  /** 잘 알아듣게 넘기는 낱말 (그 칸의 표현) */
  hints?: string[];
  /** 칸을 누르면 (화면이 이 칸을 키보드 · 아래 버튼 위로 올릴 때) */
  onFocus?: () => void;
}) {
  // 듣기 시작할 때 칸에 있던 글 — 들린 말은 그 뒤에 붙여요
  const base = useRef('');
  const speech = useSpeech({
    onText: (text) => onChangeText(joinText(base.current, text)),
    onProblem: (p) => showToast(SPEECH_PROBLEM_TEXT[p], speechProblemAction(p)),
  });
  const on = speech.listening;
  const press = () => {
    haptic('tap');
    if (on) return speech.stop();
    base.current = value;
    void speech.start(hints);
  };
  return (
    <View>
      <GrowInput answer
        value={value}
        onChangeText={onChangeText}
        placeholder={on ? '듣는 중…' : placeholder}
        placeholderTextColor="#A39C8E"
        multiline
        autoCapitalize="sentences"
        style={[style, styles.room]}
        accessibilityLabel={label}
        onFocus={onFocus}
      />
      {/* 칸 안 오른쪽 아래 마이크 버튼: 소리 버튼과 같은 32px 동그라미 (흰 바탕 · 듣는 중엔 분홍) */}
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={on ? '말하기 멈추기' : '말로 적기'} accessibilityState={{ selected: on }} hitSlop={6} style={styles.micAt}>
        {({ pressed }) => (
          <View style={StyleSheet.flatten([styles.mic, on && styles.micOn, (pressed || on) && styles.micDown])}>
            <MicIcon size={16} color={on ? Colors.white : Colors.ink} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

const joinText = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(' ');

const styles = StyleSheet.create({
  // 글이 버튼 밑으로 안 들어가게 오른쪽을 비워요
  room: { paddingRight: 50 },
  micAt: { position: 'absolute', right: 8, bottom: 8 },
  // 모양은 소리 버튼(SpeakerButton)과 같아요: 검은 테두리 2 · 아래 4 · 누르면 아래 2
  mic: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderBottomWidth: 4, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: Colors.rosePink },
  micDown: { borderBottomWidth: 2, marginTop: 2 },
});
