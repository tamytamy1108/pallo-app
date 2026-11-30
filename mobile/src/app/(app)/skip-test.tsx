import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { apiErrorMessage, isNotFound } from '@/api/errors';
import { basicLessonQuery, jaLessonQuery, patternLessonQuery, unit34Query } from '@/api/queries';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { TaskRunner, type TaskScore } from '@/components/lesson/task-runner';
import { leaveLesson } from '@/components/lesson/use-step-finish';
import { Screen } from '@/components/screen';
import { SafeAreaView } from '@/components/ui/safe-area';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { isJaLevel, JA_LEVELS } from '@/data/ja/levels';
import type { Task } from '@/data/lessons';
import { STAGES } from '@/data/mock';
import { SKIP_TEST_PASS, skipTest0, skipTestJa, skipTestPassed, skipTestTasks } from '@/data/skip-test';
import { skipTest34 } from '@/data/skip-test34';
import { haptic, sfx } from '@/lib/feedback';
import { holdStudyLang, setStudyLang } from '@/lib/study-lang';
import { passSkipTest } from '@/state/skip-test';

/**
 * 구간 건너뛰기 레벨 테스트 (홈 스터디 맵 → 건너뛰기 시트 → [테스트 보고 건너뛰기]). 주소: /skip-test?lv=1&unit=1&stage=0
 * 모든 레벨: Lv.1 · 2 · Lv.0 · 일본어 (data/skip-test) · Lv.3 · 4 (data/skip-test34). 그 과 콘텐츠로 10문제 → 처음 고른 답으로 8개 이상이면 통과 → 홈으로 돌아가 그 구역까지 완료 · 축하 화면.
 * 떨어지면 [다시 보기] (새 문제) · [그만하기]. 중간에 그만하면 남기지 않아요.
 */
export default function SkipTestScreen() {
  const p = useLocalSearchParams<{ lv?: string; unit?: string; stage?: string }>();
  const lv = Number(p.lv ?? 1) || 0;
  const unit = Number(p.unit ?? 1) || 1;
  const stage = Math.min(Math.max(Number(p.stage ?? 0) || 0, 0), STAGES.length - 1);
  if (isJaLevel(lv)) return <JaTest lv={lv} unit={unit} stage={stage} />;
  if (lv === 0) return <Basic0Test unit={unit} stage={stage} />;
  if (lv === 3 || lv === 4) return <Test34 lv={lv} unit={unit} stage={stage} />;
  return <PatternTest lv={lv} unit={unit} stage={stage} />;
}

type At = { unit: number; stage: number };

/** Lv.1 · 2 */
function PatternTest({ lv, unit, stage }: At & { lv: number }) {
  const q = useQuery(patternLessonQuery(lv, unit));
  return <Loaded q={q}>{(D) => <SkipTest lv={lv} unit={unit} stage={stage} make={() => skipTestTasks(D, stage)} />}</Loaded>;
}

/** Lv.0 */
function Basic0Test({ unit, stage }: At) {
  const q = useQuery(basicLessonQuery(unit));
  return <Loaded q={q}>{(D) => <SkipTest lv={0} unit={unit} stage={stage} make={() => skipTest0(D, stage)} />}</Loaded>;
}

/** Lv.3 · 4 */
function Test34({ lv, unit, stage }: At & { lv: 3 | 4 }) {
  const q = useQuery(unit34Query(lv, unit));
  return <Loaded q={q}>{(U) => <SkipTest lv={lv} unit={unit} stage={stage} make={() => skipTest34(U, stage)} />}</Loaded>;
}

/** 일본어: 문제 화면이 그릴 때 언어를 읽어서 첫 화면부터 일본어로 · 나가면 영어로 (lessonja 와 같아요) */
function JaTest({ lv, unit, stage }: At & { lv: number }) {
  const q = useQuery(jaLessonQuery(lv, unit));
  setStudyLang('ja');
  useEffect(() => holdStudyLang('ja'), []);
  return <Loaded q={q}>{(D) => <SkipTest lv={lv} unit={unit} stage={stage} make={() => skipTestJa(D, stage)} />}</Loaded>;
}

/** 과 콘텐츠 받는 중 · 못 받음 · 없음(준비 중) → 받으면 children */
function Loaded<T>({ q, children }: { q: UseQueryResult<T>; children: (data: T) => ReactNode }) {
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
  return <Frame>{children(q.data)}</Frame>;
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

function SkipTest({ lv, unit, stage, make }: At & { lv: number; make: () => Task[] }) {
  const [round, setRound] = useState(0);
  const [tasks, setTasks] = useState(make);
  const [failed, setFailed] = useState<TaskScore | null>(null);
  const label = STAGES[stage].label;

  const done = (s: TaskScore) => {
    if (skipTestPassed(s.right)) {
      passSkipTest({ lv, unit, stage });
      leaveLesson();
      return;
    }
    sfx('quit');
    haptic('warning');
    setFailed(s);
  };

  return (
    <>
      <TaskRunner key={round} skey={`skiptest:${lv}:${unit}:${stage}`} kick={`${label}까지 건너뛰기 테스트`} tasks={tasks} source={`${levelName(lv)} ${unit} · 레벨 테스트`} test onDone={done} onLeave={leaveLesson} />
      <LessonModal
        open={!!failed}
        img="purple"
        title="아쉬워요!"
        desc={`${tasks.length}문제 중 ${failed?.right ?? 0}개 맞혔어요 · ${SKIP_TEST_PASS}개 맞히면 ${label}까지 건너뛰어요`}
        yes="다시 보기"
        no="그만하기"
        onYes={() => {
          setFailed(null);
          setTasks(make());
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

/** 표현 저장 출처에 쓰는 레벨 이름 (Lv.1 · 일본어 Lv.0) */
const levelName = (lv: number) => (isJaLevel(lv) ? `일본어 ${JA_LEVELS.find((L) => L.lv === lv)?.lab ?? ''}` : `Lv.${lv}`);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: Colors.cream },
});
