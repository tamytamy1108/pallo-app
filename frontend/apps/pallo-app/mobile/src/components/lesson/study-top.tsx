import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { CloseIcon } from '@/components/lesson/icons';
import { COUNT, ProgressBar, SoundButton, TimePill, type LessonTimer } from '@/components/lesson/lesson-top';
import { PText } from '@/components/ui/text';

/**
 * 단계 화면 위 줄: 왼쪽 X · 진행 막대 · n/N · 오른쪽 소리 버튼 — 문제 진행기 위 줄(LessonTop)과 같은 모양이에요.
 * done = 끝낸 수 · total = 전체 수 (다 끝내면 done = total). 이름(title)은 화면 읽기에만 써요.
 * timer: 시간 제한 단계(30초 챌린지)는 문제 진행기와 같은 위 줄 시계 알약
 */
export function StudyTop({ title, done, total, soundOff, onToggleSound, onClose, timer }: { title?: string; done: number; total: number; soundOff: boolean; onToggleSound: () => void; onClose: () => void; timer?: LessonTimer | null }) {
  const n = Math.max(1, total);
  return (
    <View style={styles.top} accessibilityLabel={title}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="그만하고 과 화면으로" style={styles.iconBtn} hitSlop={6}>
        <CloseIcon />
      </Pressable>
      <ProgressBar value={done / n} />
      {/* 한 장짜리는 '1/1' 대신 숫자 없이 (레슨 위 줄 LessonTop 과 같은 규칙 · 2026-12-02) */}
      {total > 1 ? (
        <PText style={styles.count}>
          {Math.min(done + 1, n)}/{n}
        </PText>
      ) : null}
      {timer && timer.limit > 0 ? <TimePill timer={timer} /> : null}
      <SoundButton off={soundOff} onPress={onToggleSound} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  count: COUNT,
});
