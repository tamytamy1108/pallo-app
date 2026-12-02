import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useBackQuit } from '@/components/lesson/use-back-quit';

import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { DevSkip } from '@/components/dev-skip';
import { Pressable } from '@/components/ui/pressable';
import { CloseIcon, SpeakerIcon } from '@/components/lesson/icons';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { COUNT, ProgressBar } from '@/components/lesson/lesson-top';
import { PText } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { findStep34 } from '@/data/lessons34';
import { stopSpeaking } from '@/lib/tts';
import { isDone, stepKey } from '@/state/progress';

import { leave34, useSoundToggle, useStepFinish, type StepCtx } from '../finish';

export type PageApi = {
  soundOff: boolean;
  finish: (score?: { right: number; total: number } | null) => void;
  /** 위 진행 막대: 끝낸 수 · 전체 수 (다 끝내면 done = total) */
  progress: (done: number, total: number) => void;
  /** 단계를 끝내는 버튼: 구역이 끝나면 '완료하기', 아니면 '다음' */
  doneLabel: string;
};

/**
 * 단계 화면 틀: 위 줄은 문제 진행기와 같아요 — 왼쪽 X · 진행 막대 · n/N · 오른쪽 소리 버튼 (단계 이름은 화면 읽기에만).
 * 화면마다 api.progress(끝낸 수, 전체 수) 로 막대를 채워요.
 * 내용은 children(api) — 다 하면 api.finish() 로 축하 화면.
 */
export function StudyShell({ ctx, title, children }: { ctx: StepCtx; title: string; children: (api: PageApi) => ReactNode }) {
  const { soundOff, toggleSound } = useSoundToggle();
  const { finish, celebrate } = useStepFinish(ctx);
  const [prog, setProg] = useState({ done: 0, total: 1 });
  // X: 모든 레벨처럼 '정말 그만할까요?' 를 먼저 물어요
  const [quit, setQuit] = useState(false);
  useBackQuit(() => setQuit((q) => !q), !celebrate);
  const progress = useCallback((done: number, total: number) => setProg((p) => (p.done === done && p.total === total ? p : { done, total })), []);
  const n = Math.max(1, prog.total);
  const doneLabel = useMemo(() => {
    const all = findStep34(ctx.lv, ctx.step.id)?.all ?? [];
    return all.filter((s) => s.stage === ctx.step.stage && s.id !== ctx.step.id).every((s) => isDone(stepKey(ctx.lv, ctx.unit, s.id))) ? '완료하기' : '다음';
  }, [ctx.lv, ctx.unit, ctx.step.id, ctx.step.stage]);
  // 다 하면 읽던 소리부터 멈추고 축하 화면으로
  const finishQuiet: PageApi['finish'] = (sc) => {
    stopSpeaking();
    finish(sc);
  };
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.top} accessibilityLabel={title}>
        <Pressable onPress={() => (celebrate ? leave34() : setQuit(true))} accessibilityRole="button" accessibilityLabel="그만하기" style={styles.icon} hitSlop={6}>
          <CloseIcon />
        </Pressable>
        <ProgressBar value={prog.done / n} />
        {/* 단계 화면은 '끝낸 수 / 전체' (별표 2개면 2/3 · 예전엔 +1 해서 3/3 으로 보였어요 · 2026-12-02) — 한 장짜리 화면은 숫자 없이 */}
        {prog.total > 1 ? (
          <PText style={styles.count}>
            {Math.min(prog.done, n)}/{n}
          </PText>
        ) : null}
        <Pressable
          onPress={toggleSound}
          accessibilityRole="switch"
          accessibilityLabel="소리 끄기"
          accessibilityState={{ checked: soundOff }}
          style={StyleSheet.flatten([styles.icon, soundOff && styles.off])}
          hitSlop={6}>
          <SpeakerIcon off={soundOff} color={soundOff ? '#5B4BA8' : Colors.ink} />
        </Pressable>
      </View>
      <View style={styles.flex}>{children({ soundOff, finish: finishQuiet, progress, doneLabel })}</View>
      {!celebrate ? <DevSkip onFinish={() => finishQuiet(null)} /> : null}
      {celebrate}
      <LessonModal
        open={quit}
        img="purple"
        title="정말 그만할까요?"
        desc="여기까지 한 건 저장돼요"
        yes="계속하기"
        no="그만하기"
        onYes={() => setQuit(false)}
        onNo={() => {
          setQuit(false);
          stopSpeaking();
          leave34();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  off: { backgroundColor: '#E6DEFA' },
  count: COUNT,
});
