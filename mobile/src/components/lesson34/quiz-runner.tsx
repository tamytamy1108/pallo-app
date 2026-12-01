import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { TaskRunner } from '@/components/lesson/task-runner';
import { SafeAreaView } from '@/components/ui/safe-area';
import { Colors } from '@/constants/theme';
import { speakQuizTasks } from '@/data/lessons';
import { findStep34, type SpeakItem } from '@/data/lessons34';
import { isDone, stepKey } from '@/state/progress';

import { leave34, useStepFinish, type StepCtx } from './finish';

/**
 * Lv.3 스피킹 퀴즈: Lv.0 오늘의 퍼즐 · Lv.1 · 2 스피킹 퀴즈와 같은 문장 만들기 진행기 (한국어 보고 단어 카드 · 말하기).
 * 키워드 · 표현 문장(회차 sq)에서 8개를 섞어 뽑아요. 다 하면 Lv.3 · 4 축하 화면.
 */
export function SpeakQuizRunner({ ctx, items }: { ctx: StepCtx; items: SpeakItem[] }) {
  const { finish, celebrate } = useStepFinish(ctx);
  const [tasks] = useState(() => speakQuizTasks(items));
  const zoneEnd = useMemo(() => {
    const all = findStep34(ctx.lv, ctx.step.id)?.all ?? [];
    return all.filter((s) => s.stage === ctx.step.stage && s.id !== ctx.step.id).every((s) => isDone(stepKey(ctx.lv, ctx.unit, s.id)));
  }, [ctx.lv, ctx.unit, ctx.step.id, ctx.step.stage]);
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <TaskRunner
          skey={stepKey(ctx.lv, ctx.unit, ctx.step.id)}
          kick="스피킹 퀴즈"
          tasks={tasks}
          source={ctx.source}
          resume={ctx.resume}
          onDone={(s) => finish({ right: s.right, total: s.total })}
          onLeave={leave34}
          zoneEnd={zoneEnd}
        />
      </SafeAreaView>
      {celebrate}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: Colors.cream },
});
