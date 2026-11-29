import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { apiErrorMessage, isNotFound } from '@/api/errors';
import { patternLessonQuery } from '@/api/queries';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { TaskRunner, type TaskScore } from '@/components/lesson/task-runner';
import { leaveLesson } from '@/components/lesson/use-step-finish';
import { Screen } from '@/components/screen';
import { SafeAreaView } from '@/components/ui/safe-area';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { LessonData } from '@/data/lessons';
import { STAGES } from '@/data/mock';
import { SKIP_TEST_PASS, skipTestPassed, skipTestTasks } from '@/data/skip-test';
import { haptic, sfx } from '@/lib/feedback';
import { passSkipTest } from '@/state/skip-test';

/**
 * 구간 건너뛰기 레벨 테스트 (홈 스터디 맵 → 건너뛰기 시트 → [테스트 보고 건너뛰기]). 주소: /skip-test?lv=1&unit=1&stage=0
 * 그 과 콘텐츠로 10문제 (data/skip-test) → 처음 고른 답으로 8개 이상이면 통과 → 홈으로 돌아가 그 구역까지 완료 · 축하 화면.
 * 떨어지면 [다시 보기] (새 문제) · [그만하기]. 중간에 그만하면 남기지 않아요.
 */
export default function SkipTestScreen() {
  const p = useLocalSearchParams<{ lv?: string; unit?: string; stage?: string }>();
  const lv = Number(p.lv ?? 1) || 1;
  const unit = Number(p.unit ?? 1) || 1;
  const stage = Math.min(Math.max(Number(p.stage ?? 0) || 0, 0), STAGES.length - 1);
  const q = useQuery(patternLessonQuery(lv, unit));
  if (q.isPending)
    return (
      <Frame>
        <LoadingState />
      </Frame>
    );
  if (q.isError && !isNotFound(q.error))
    return (
      <Frame>
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      </Frame>
    );
  if (!q.data)
    return (
      <Screen title="준비 중">
        <PText>교재 데이터가 들어오면 테스트를 볼 수 있어요.</PText>
      </Screen>
    );
  return (
    <Frame>
      <SkipTest D={q.data} stage={stage} />
    </Frame>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {children}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function SkipTest({ D, stage }: { D: LessonData; stage: number }) {
  const [round, setRound] = useState(0);
  const [tasks, setTasks] = useState(() => skipTestTasks(D, stage));
  const [failed, setFailed] = useState<TaskScore | null>(null);
  const label = STAGES[stage].label;

  const done = (s: TaskScore) => {
    if (skipTestPassed(s.right)) {
      passSkipTest({ lv: D.lv, unit: D.unit, stage });
      leaveLesson();
      return;
    }
    sfx('quit');
    haptic('warning');
    setFailed(s);
  };

  return (
    <>
      <TaskRunner key={round} skey={`skiptest:${D.lv}:${D.unit}:${stage}`} kick={`${label}까지 건너뛰기 테스트`} tasks={tasks} source={`Lv.${D.lv} ${D.unit}과 · 레벨 테스트`} test onDone={done} onLeave={leaveLesson} />
      <LessonModal
        open={!!failed}
        img="purple"
        title="아쉬워요!"
        desc={`${tasks.length}문제 중 ${failed?.right ?? 0}개 맞혔어요 · ${SKIP_TEST_PASS}개 맞히면 ${label}까지 건너뛰어요`}
        yes="다시 보기"
        no="그만하기"
        onYes={() => {
          setFailed(null);
          setTasks(skipTestTasks(D, stage));
          setRound((r) => r + 1);
        }}
        onNo={() => {
          setFailed(null);
          leaveLesson();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: Colors.cream },
});
