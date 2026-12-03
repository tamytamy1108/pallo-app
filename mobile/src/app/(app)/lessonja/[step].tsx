import { useQuery } from '@tanstack/react-query';
import { LessonSoon } from '@/components/library/lesson-soon';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { apiErrorMessage, isNotFound } from '@/api/errors';
import { jaLessonQuery } from '@/api/queries';
import { ChapterGate } from '@/components/common/member-lock';
import { unitChipAt } from '@/data/library';
import { isFreeLesson } from '@/state/access';
import { Celebrate } from '@/components/lesson/celebrate';
import { TalkView } from '@/components/lesson/talk-view';
import { TaskRunner } from '@/components/lesson/task-runner';
import { leaveLesson, useStepFinish, zoneEndOf } from '@/components/lesson/use-step-finish';
import { JaRubyProvider } from '@/components/ui/ja-ruby';
import { SafeAreaView } from '@/components/ui/safe-area';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { Colors } from '@/constants/theme';
import { JA_LEVELS, JA_LV, jaDefsFor } from '@/data/ja/levels';
import type { JaStepDef } from '@/data/ja/steps';
import { jaTalkOf } from '@/data/ja/talk';
import { jaSideOf, jaTasks } from '@/data/ja/tasks';
import type { JaLessonContent } from '@/data/ja/types';
import { holdStudyLang, setStudyLang } from '@/lib/study-lang';
import { getStepData, setLastStep, stepKey } from '@/state/progress';

/**
 * 일본어 교재 레슨 화면. 주소: /lessonja/[step]?lv=10&unit=3 (레벨 코드 · data/ja/levels JA_LV)
 * 영어 레슨과 같은 진행기(TaskRunner) — 짝 맞추기 · 고르기 · 단어 카드 · 순서 맞추기 · 역할 연기 · 질문에 답하기.
 * 화면이 열려 있는 동안 공부 언어 = 일본어 (음성 인식 ja-JP · 따라 말하기는 카드로 · 일본어 목소리).
 * 과 콘텐츠는 18 `GET /lessons/:레벨코드-과` 로 받아요.
 */
function LessonJaScreen() {
  const p = useLocalSearchParams<{ step: string; lv?: string; unit?: string; resume?: string }>();
  const lv = Number(p.lv ?? 10) || 10;
  const unit = Number(p.unit ?? 1) || 1;
  const q = useQuery(jaLessonQuery(lv, unit));
  // 첫 화면부터 일본어로 그리게 (문제 화면이 그릴 때 언어를 읽어요) · 나가면 영어로
  setStudyLang('ja');
  useEffect(() => holdStudyLang('ja'), []);
  if (q.isPending) return <LessonState><LoadingState /></LessonState>;
  if (q.isError && !isNotFound(q.error))
    return (
      <LessonState>
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      </LessonState>
    );
  const D = q.data;
  const defs = D ? jaDefsFor(D) : [];
  const step = defs.find((s) => s.id === p.step);
  if (!D || !step) {
    return (
      <LessonSoon />
    );
  }
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* 초급(Lv.0 · 1): 한자 없이 히라가나 + 로마자 · 가타카나는 그대로 — 상황 맵 초급과 같아요 (사용자 결정 2026-12-03).
            히라가나 · 가타카나를 배우는 과는 로마자가 답을 알려 줘서 빼요 */}
        {D.lv <= JA_LV['1'] && D.kind !== 'kana' ? (
          <JaRubyProvider mode="kana">
            <StepScreen key={`${lv}:${unit}:${step.id}`} D={D} step={step} defs={defs} resume={p.resume === 'resume' || p.resume === 'restart' ? p.resume : undefined} />
          </JaRubyProvider>
        ) : (
          // 중급 · 고급은 교재 데이터의 요미가나 규칙 그대로 (자동 요미가나를 덧붙이지 않아요)
          <StepScreen key={`${lv}:${unit}:${step.id}`} D={D} step={step} defs={defs} resume={p.resume === 'resume' || p.resume === 'restart' ? p.resume : undefined} />
        )}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function LessonState({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {children}
    </SafeAreaView>
  );
}

function StepScreen({ D, step, defs, resume }: { D: JaLessonContent; step: JaStepDef; defs: JaStepDef[]; resume?: 'resume' | 'restart' }) {
  const { finish, cel, goHome, goNext, goNextUnit } = useStepFinish(D.lv, D.unit, step, defs);
  const skey = stepKey(D.lv, D.unit, step.id);
  useEffect(() => setLastStep(D.lv, D.unit, step.id), [D.lv, D.unit, step.id]);
  // Before / After 는 앞 단계에서 저장한 내 답을 봐요
  // Lv.4 는 私の立場 에서 고른 입장을 뒤 라운드(1R · 2R · 3R AI · ゆさぶり · 最終)가 이어 써요
  const prev = useCallback((id: string) => getStepData<string[]>(`${stepKey(D.lv, D.unit, id)}:answers`) ?? [], [D.lv, D.unit]);
  const tasks = useMemo(() => jaTasks(D, step.id, `${skey}:answers`, prev), [D, step.id, skey, prev]);
  const talk = useMemo(() => jaTalkOf(D, step.id, jaSideOf(prev)), [D, step.id, prev]);
  const lab = JA_LEVELS.find((L) => L.lv === D.lv)?.lab ?? '';
  const unitName = D.kind === 'free' || D.kind === 'debate' ? `UNIT ${D.unit}` : `${D.unit}과`;
  const source = `일본어 ${lab} ${unitName} · ${step.t}`;
  // AI 대화 단계: 영어 AI 프리토킹과 같은 대화 화면
  if (talk)
    return (
      <>
        <TalkView patterns={talk.patterns} C={talk.C} title={step.t} source={source} onFinish={(s) => finish(s)} onLeave={leaveLesson} doneLabel={zoneEndOf(D.lv, D.unit, step, defs) ? '완료하기' : '다음'} />
        {cel ? <Celebrate visible result={cel.result} onHome={goHome} onNext={goNext} onNextUnit={goNextUnit} /> : null}
      </>
    );
  if (!tasks.length)
    return (
      <LessonSoon inner />
    );
  return (
    <>
      <TaskRunner skey={skey} kick={step.t} tasks={tasks} source={source} resume={resume} onDone={(s) => finish(s)} onLeave={leaveLesson} zoneEnd={zoneEndOf(D.lv, D.unit, step, defs)} />
      {cel ? <Celebrate visible result={cel.result} onHome={goHome} onNext={goNext} onNextUnit={goNextUnit} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: Colors.cream },
});

/** 비회원은 교재마다 첫 과(회)만 (components/common/member-lock ChapterGate · state/access isFreeLesson) */
export default function LessonJaScreenGate() {
  const p = useLocalSearchParams<{ lv?: string; unit?: string }>();
  const lv = Number(p.lv ?? 10) || 10;
  const no = Number(p.unit ?? 1);
  return (
    <ChapterGate free={isFreeLesson(lv, no)} label={unitChipAt(lv, no)}>
      <LessonJaScreen />
    </ChapterGate>
  );
}
