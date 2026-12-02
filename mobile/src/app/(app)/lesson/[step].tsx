import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from '@/components/ui/safe-area';

import { apiErrorMessage, isNotFound } from '@/api/errors';
import { lessonContentId } from '@/api/learn';
import { patternLessonQuery } from '@/api/queries';
import { AiTalkView } from '@/components/lesson/ai-talk-view';
import { DevSkip } from '@/components/dev-skip';
import { Celebrate } from '@/components/lesson/celebrate';
import { ChalView } from '@/components/lesson/chal-view';
import { SitView } from '@/components/lesson/sit-view';
import { StoryView } from '@/components/lesson/story-view';
import { TalkView } from '@/components/lesson/talk-view';
import { TaskRunner } from '@/components/lesson/task-runner';
import { leaveLesson, useStepFinish, zoneEndOf } from '@/components/lesson/use-step-finish';
import { Screen } from '@/components/screen';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { bankTasks, chalFinishTasks, dialogueTasks, patternTasks, speakItems, speakQuizTasks, stepDef, stepTitle, STEP_DEFS, storyTasks, type LessonData, type StepDef, type Task } from '@/data/lessons';
import { setLastStep, stepKey } from '@/state/progress';
import { ChapterGate } from '@/components/common/member-lock';
import { unitChipAt } from '@/data/library';
import { isFreeLesson } from '@/state/access';

/**
 * 레슨 화면 (프로토타입 #lesson 진행기 · #study 단계 화면). 주소: /lesson/[step]?lv=1&unit=1
 * - 예습(오늘의 패턴 · 대화문 · Bank)은 한 화면에 한 문제 진행기
 * - 본학습 · 복습(상황 활동 · My Story · AI 프리토킹(서버 AI) · 스피킹 퀴즈 · 챌린지)은 단계 화면 → 끝에 진행기로 이어지기도 해요
 * - 다 끝내면 완료(축하) 화면. resume=resume|restart: 앞 화면(과 화면 팝업)에서 이미 고른 경우
 * 과 콘텐츠는 18 `GET /lessons/:id` (id = '레벨-과') 로 받아요. 같은 과의 다른 단계로 가면 받아 둔 값을 그대로 써요.
 */
function LessonScreen() {
  const p = useLocalSearchParams<{ step: string; lv?: string; unit?: string; resume?: string }>();
  const lv = Number(p.lv ?? 1) || 1;
  const unit = Number(p.unit ?? 1) || 1;
  const step = stepDef(p.step);
  const q = useQuery({ ...patternLessonQuery(lv, unit), enabled: !!step });
  if (step && q.isPending) return <LessonState><LoadingState /></LessonState>;
  if (step && q.isError && !isNotFound(q.error))
    return (
      <LessonState>
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      </LessonState>
    );
  const D = q.data;
  if (!D || !step) {
    return (
      <Screen title="준비 중">
        <PText>교재 데이터가 들어오면 열려요.</PText>
      </Screen>
    );
  }
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <StepScreen key={`${lv}:${unit}:${step.id}`} D={D} step={step} resume={p.resume === 'resume' || p.resume === 'restart' ? p.resume : undefined} />
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

/** 과 콘텐츠를 받는 중 · 못 받았을 때 (레슨 화면과 같은 바탕) */
function LessonState({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {children}
    </SafeAreaView>
  );
}

function StepScreen({ D, step, resume }: { D: LessonData; step: StepDef; resume?: 'resume' | 'restart' }) {
  const { finish, cel, goHome, goNext, goNextUnit } = useStepFinish(D.lv, D.unit, step, STEP_DEFS);
  const skey = stepKey(D.lv, D.unit, step.id);
  // 홈 스터디 맵이 마지막으로 연 단계에서 시작해요
  useEffect(() => setLastStep(D.lv, D.unit, step.id), [D.lv, D.unit, step.id]);
  const source = `Lv.${D.lv} ${D.unit}과 · ${stepTitle(step, D)}`;
  // 단계 화면 끝에 이어지는 진행기 (My Story 문장 순서 · 따라 읽기, 챌린지 모범 답 따라 말하기)
  const [tail, setTail] = useState<{ kick: string; tasks: Task[] } | null>(null);
  // AI 프리토킹을 할 수 없을 때(준비 중 · 오늘 횟수 다 씀) 교재 대본 대화로 이 단계를 끝내요
  const [practice, setPractice] = useState(false);
  const runnerTasks = useMemo<{ kick: string; tasks: Task[] } | null>(() => {
    if (step.id === 'pat') return { kick: '오늘의 패턴', tasks: patternTasks(D) };
    if (step.id === 'dlg') return { kick: '대화문', tasks: dialogueTasks(D) };
    if (step.id === 'bank') return { kick: D.bankName, tasks: bankTasks(D) };
    if (step.id === 'quiz') return { kick: '스피킹 퀴즈', tasks: speakQuizTasks(speakItems(D)) };
    return null;
  }, [D, step.id]);
  const run = tail ?? runnerTasks;
  // 버튼 규칙: 이 단계로 구역이 끝나면 '완료하기', 아니면 '다음'
  const doneLabel = zoneEndOf(D.lv, D.unit, step, STEP_DEFS) ? '완료하기' : '다음';

  let body;
  if (run) {
    body = <TaskRunner key={tail ? 'tail' : 'main'} skey={skey} kick={run.kick} tasks={run.tasks} source={source} resume={tail ? 'restart' : resume} onDone={(s) => finish(s)} onLeave={leaveLesson} zoneEnd={zoneEndOf(D.lv, D.unit, step, STEP_DEFS)} />;
  } else if (step.id === 'sit' && D.scene) {
    body = <SitView D={D} skey={skey} source={source} onFinish={(s) => finish(s)} onLeave={leaveLesson} doneLabel={doneLabel} />;
  } else if (step.id === 'sit' && D.act) {
    // Lv.2 상황 역할극 (프로토타입 미션 대화 renderChat): 상황 카드 · 차례마다 미션 · 미션 통과 수가 점수 · 마지막에 상대 마무리 한마디
    const A = D.act;
    const n = A.turns.length;
    body = (
      <TalkView
        patterns={D.patterns}
        C={{ who: A.who, lines: A.lines, replies: A.replies, missions: A.turns, intro: { me: A.me, text: A.intro }, close: A.lines[n] ?? null, hintStep: true }}
        title={D.actTitle}
        source={source}
        onFinish={(s) => finish(s)}
        onLeave={leaveLesson}
        doneLabel={doneLabel}
      />
    );
  } else if (step.id === 'talk' && practice) {
    // AI 대화 대신 교재 대본 대화 (질문만 · 마무리 인사는 끝 화면에)
    const qs = D.talk.lines.filter((l) => /[?？]\s*$/.test(l[0]));
    const close = D.talk.lines.find((l) => !/[?？]\s*$/.test(l[0])) ?? null;
    body = <TalkView patterns={D.patterns} C={{ who: D.talk.who, lines: qs, replies: D.talk.replies, turns: 3, close }} title={stepTitle(step, D)} source={source} onFinish={(s) => finish(s)} onLeave={leaveLesson} doneLabel={doneLabel} />;
  } else if (step.id === 'talk') {
    // AI 프리토킹: 서버 AI 와 대화 (한 과 하루 3번). 첫 질문 · 지시는 교재 세트(D.book)에 등록된 것, 교재 대본은 주제 참고용 예시 질문
    body = (
      <AiTalkView
        book={D.book ?? null}
        lessonId={lessonContentId(D.lv, D.unit)}
        who={D.talk.who}
        // 예시 질문은 물음표로 끝나는 줄만 (마무리 인사가 질문으로 섞이지 않게)
        sampleQuestions={D.talk.lines.map((l) => l[0]).filter((q) => /[?？]\s*$/.test(q)).slice(0, 8)}
        patterns={D.patterns}
        title={stepTitle(step, D)}
        source={source}
        onFinish={(s) => finish(s)}
        onLeave={leaveLesson}
        doneLabel={doneLabel}
        onPractice={() => setPractice(true)}
      />
    );
  } else if (step.id === 'story') {
    body = <StoryView D={D} skey={`${skey}:story`} onParagraph={(para) => setTail({ kick: 'My Story', tasks: storyTasks(para) })} onLeave={leaveLesson} />;
  } else if (step.id === 'chal') {
    body = <ChalView D={D} title={stepTitle(step, D)} onShadow={(model, sit) => setTail({ kick: '30초 챌린지 · 모범 답 따라 말하기', tasks: chalFinishTasks(model, sit) })} onFinish={() => finish(null)} onLeave={leaveLesson} />;
  } else {
    body = (
      <Screen title="준비 중">
        <PText>이 단계는 다음에 만들어요.</PText>
      </Screen>
    );
  }

  return (
    <>
      {body}
      {/* 개발용 넘기기 (진행기가 아닌 화면: 상황 활동 · My Story · 30초 챌린지 · 대화 화면은 자체 단추) — 이 단계를 바로 끝내요 */}
      {!run && !cel && ((step.id === 'sit' && D.scene) || step.id === 'story' || step.id === 'chal') ? <DevSkip onFinish={() => finish(null)} /> : null}
      {cel ? <Celebrate visible result={cel.result} onHome={goHome} onNext={goNext} onNextUnit={goNextUnit} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: Colors.cream },
});

/** 비회원은 교재마다 첫 과(회)만 (components/common/member-lock ChapterGate · state/access isFreeLesson) */
export default function LessonScreenGate() {
  const p = useLocalSearchParams<{ lv?: string; unit?: string }>();
  const lv = Number(p.lv ?? 1) || 1;
  const no = Number(p.unit ?? 1);
  return (
    <ChapterGate free={isFreeLesson(lv, no)} label={unitChipAt(lv, no)}>
      <LessonScreen />
    </ChapterGate>
  );
}
