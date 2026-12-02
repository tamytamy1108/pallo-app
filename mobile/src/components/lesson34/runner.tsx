import { useEffect, useMemo, useRef, useState } from 'react';
import { useBackQuit } from '@/components/lesson/use-back-quit';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { DevSkip } from '@/components/dev-skip';
import { LessonTop } from '@/components/lesson/lesson-top';
import { Peek } from '@/components/lesson/peek';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { showToast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { findStep34 } from '@/data/lessons34';
import { haptic, sfx } from '@/lib/feedback';
import { setNoSpeak, useLearnPrefs } from '@/state/learn-prefs';
import { clearPos, getStepData, isDone, savePos, setStepData, stepKey, useSavedPos } from '@/state/progress';
import { stopSpeaking } from '@/lib/tts';

import { MatchBlock } from './blocks/match';
import { ChooseBlock, ExplainBlock, ScoreBlock } from './blocks/misc';
import { ExprsBlock } from './blocks/exprs';
import { BuildBlock } from './blocks/build';
import { FillBlock } from './blocks/fill';
import { PickBlock } from './blocks/pick';
import { SayBlock } from './blocks/say';
import { leave34, useSoundToggle, useStepFinish, type StepCtx } from './finish';
import { RunnerCtx, type Runner } from './frame';
import { dropRun, loadRun, saveRun } from './store';
import type { LogItem, Task34 } from './types';
import { RoadBar } from './ui';

/**
 * Lv.3 · 4 코너 진행기 (프로토타입 openTasks · tkRender · tkNext · tkClose).
 * 한 화면에 문제 하나 · 위 줄 X · 진행 막대 · n/전체 · 소리 · 그만두면 멈춘 곳 저장 · 다 풀면 축하 화면.
 */
export function TaskRunner({ ctx, kick, build }: { ctx: StepCtx; kick: string; build: () => Task34[] }) {
  const key = stepKey(ctx.lv, ctx.unit, ctx.step.id);
  const savedPos = useSavedPos(key);
  const [snap] = useState(() => {
    // 앞 화면에서 [처음부터]를 골랐으면 멈춘 곳을 버리고 새로 (다시 묻지 않아요)
    if (ctx.resume === 'restart') {
      dropRun(key);
      clearPos(key);
      return undefined;
    }
    if (savedPos == null) return undefined;
    const run = loadRun(key);
    if (run) return run;
    // 문제 목록(함수가 들어 있어요)은 기기에 못 남겨요 → 앱을 다시 켰으면 처음 목록에서 멈춘 번호부터
    const tasks = build();
    return savedPos > 0 && savedPos < tasks.length ? { tasks, i: savedPos, res: {} } : undefined;
  });
  const [tasks, setTasksState] = useState<Task34[]>(() => snap?.tasks ?? build());
  // 끼워 넣은 문제를 바로 '다음'에서 볼 수 있게 지금 목록을 ref 에도 둬요 (고르고 바로 다음으로 넘어가요)
  const tasksRef = useRef(tasks);
  const setTasks = (next: Task34[] | ((list: Task34[]) => Task34[])) => {
    tasksRef.current = typeof next === 'function' ? next(tasksRef.current) : next;
    setTasksState(tasksRef.current);
  };
  const [i, setI] = useState(snap?.i ?? 0);
  const [nonce, setNonce] = useState(0);
  const [askResume, setAskResume] = useState(!!snap && ctx.resume !== 'resume');
  const [askQuit, setAskQuit] = useState(false);
  // 위 작은 안내 줄은 빼요 — 블록이 바꾸는 안내(setKick)는 받기만 해요
  const [, setKickOver] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  // 보라 팔로 빼꼼: 2문제 연속 맞히면 응원 · 처음 틀리면 안내 (Lv.1·2 와 같은 규칙)
  const [peek, setPeek] = useState<{ n: number; line: [string, string] } | null>(null);
  const showPeek = (line: [string, string]) => setPeek((p) => ({ n: (p?.n ?? 0) + 1, line }));
  const res = useRef<Record<number, boolean>>(snap?.res ?? {});
  // 답 기록 (DEBATE 점수 · MVP 가 써요): 기기에 남겨서 이어 하기 · 앱을 다시 켠 뒤에도 앞 라운드가 빠지지 않게 (2026-12-02)
  const logKey = `${key}:logs`;
  const [firstLogs] = useState<LogItem[]>(() => {
    if (snap) return getStepData<LogItem[]>(logKey) ?? [];
    setStepData(logKey, []);
    return [];
  });
  const logs = useRef<LogItem[]>(firstLogs);
  const score = useRef<{ right: number; total: number } | null>(null);
  const { noSpeak } = useLearnPrefs();
  const { soundOff, toggleSound } = useSoundToggle();
  const { finish, celebrate, finished } = useStepFinish(ctx);
  useBackQuit(() => setAskQuit((q) => !q), !finished);
  const t = tasks[Math.min(i, tasks.length - 1)];
  const last = i >= tasks.length - 1;
  // 이 단계를 끝내면 구역(예습 · 본학습 · 복습)이 끝나나요? → 마지막 버튼 '완료하기', 아니면 '다음'
  const zoneEnd = useMemo(() => {
    const all = findStep34(ctx.lv, ctx.step.id)?.all ?? [];
    return all.filter((s) => s.stage === ctx.step.stage && s.id !== ctx.step.id).every((s) => isDone(stepKey(ctx.lv, ctx.unit, s.id)));
  }, [ctx.lv, ctx.unit, ctx.step.id, ctx.step.stage]);

  useEffect(() => () => stopSpeaking(), []);

  // 문제를 넘길 때마다 멈춘 곳을 남겨요 — 그만하기 없이 앱이 꺼져도 다시 켜면 이 번호부터
  useEffect(() => {
    if (i <= 0 || i >= tasks.length) return;
    saveRun(key, { tasks, i, res: res.current });
    savePos(key, i);
  }, [i, tasks, key]);

  const done = () => {
    // '맞혔어요'는 정답이 있는 문제(고르기 · 짝 맞추기 · 카드 맞추기)만 세요. 말하기만 있는 코너(DEBATE · FOLLOW-UP · FINAL …)는 포인트만 (2026-12-02)
    const T = tasksRef.current;
    const isQuiz = (x?: Task34) => !!x && ((x.type === 'pick' && x.ans >= 0) || x.type === 'match' || x.type === 'build');
    const r = Object.entries(res.current)
      .filter(([k]) => isQuiz(T[Number(k)]))
      .map(([, v]) => v);
    finish(r.length ? { right: r.filter(Boolean).length, total: r.length } : null);
  };
  const next = () => {
    stopSpeaking();
    setKickOver(null);
    if (i >= tasksRef.current.length - 1) {
      done();
      return;
    }
    setI(i + 1);
  };

  const rt: Runner = useMemo(
    () => ({
      soundOff,
      noSpeak,
      toggleNoSpeak: () => {
        // 켜고 끄면 지금 문제를 처음부터 (프로토타입 NS_RE)
        stopSpeaking();
        setNoSpeak(!noSpeak);
        sfx('toggle');
        setNonce((n) => n + 1);
      },
      goLabel: last && zoneEnd ? '완료하기' : '다음',
      last,
      next,
      // 연속으로 맞혀도 보라 팔로는 안 띄워요: 결과 띠에 이미 팔로가 있어서 두 마리가 겹쳐요 (2026-12-02)
      // 문제마다 마지막 결과 (고르기 · 단어 카드는 처음 시도로 넘겨 줘요 — 말하기는 다시 말해 채우면 맞힌 것)
      mark: (ok) => {
        res.current = { ...res.current, [i]: ok };
      },
      peek: showPeek,
      combo,
      setCombo,
      // 같은 라운드를 '한 번 더' 하면 그 라운드는 마지막 답만 남겨요 (라운드 수 · because 수가 부풀지 않게)
      log: (x) => {
        logs.current = x.deb ? [...logs.current.filter((y) => !(y.deb && y.k === x.k)), x] : [...logs.current, x];
        setStepData(logKey, logs.current);
      },
      logs: () => logs.current,
      insert: (add) => setTasks((list) => [...list.slice(0, i + 1), ...add, ...list.slice(i + 1)]),
      replaceRest: (add) => setTasks((list) => [...list.slice(0, i + 1), ...add]),
      setScore: (right, total) => {
        score.current = { right, total };
      },
      setKick: setKickOver,
      again: () => setNonce((n) => n + 1),
      source: ctx.source,
      lv: ctx.lv,
      bestKey: key,
      phrases: ctx.phrases,
    }),
    // next 는 i · tasks 가 바뀌면 새로 만들어져요
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [soundOff, noSpeak, last, combo, i, tasks, ctx.source, ctx.lv, ctx.phrases, key],
  );

  // X → '정말 그만할까요?' → 그만하면 슬픈 소리 + 멈춘 곳 저장
  const quit = () => {
    setAskQuit(false);
    sfx('quit');
    haptic('warning');
    stopSpeaking();
    if (i > 0 && i < tasks.length) {
      saveRun(key, { tasks, i, res: res.current });
      savePos(key, i);
      showToast('여기까지 저장했어요');
    }
    leave34();
  };
  const left = tasks.length - i;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <LessonTop index={i} total={tasks.length} soundOff={soundOff} onToggleSound={toggleSound} onClose={() => setAskQuit(true)} />
      <RunnerCtx.Provider value={rt}>
        <View style={styles.flex}>
          {/* 라운드 길 (DEBATE): 문제마다 머리말이 바뀌는 대신 지금 어디인지 늘 같은 자리에 */}
          {'road' in t && t.road != null ? <RoadBar cur={t.road} names={'roadNames' in t ? t.roadNames : undefined} /> : null}
          {/* 소리 켜고 끄기로는 다시 그리지 않아요 (쓰던 예문 · 빈칸 칩 · 타이머가 처음으로 돌아가던 문제 · 2026-12-02) — 말하기가 어려워요는 문제 모양이 바뀌어서 다시 그려요 */}
          <Block key={`${i}:${nonce}:${noSpeak ? 1 : 0}`} task={t} />
        </View>
      </RunnerCtx.Provider>
      <Peek n={peek?.n ?? 0} line={peek?.line ?? null} bottom={PEEK_BOTTOM} />
      {/* 그만하기 · 이어 하기 창: 모든 레벨 같은 아래 카드 (Lv.0~2 진행기 · 단계 화면과 같은 LessonModal · 2026-12-02) */}
      <LessonModal
        open={askQuit && !finished}
        img="purple"
        title="정말 그만할까요?"
        desc={left <= 1 ? '마지막 문제만 남았어요!' : `${left}문제만 더 하면 끝나요`}
        yes="계속하기"
        no="그만하기"
        onYes={() => setAskQuit(false)}
        onNo={quit}
      />
      <LessonModal
        open={askResume && !askQuit}
        img="yellow"
        title="이어서 할까요?"
        desc={`${snap?.i ?? 0}/${snap?.tasks.length ?? 0}까지 했어요`}
        yes="이어서 하기"
        no="처음부터 하기"
        onYes={() => setAskResume(false)}
        onNo={() => {
          dropRun(key);
          clearPos(key);
          res.current = {};
          logs.current = [];
          setStepData(logKey, []);
          setTasks(build());
          setI(0);
          setNonce((n) => n + 1);
          setAskResume(false);
        }}
      />
      {!finished ? <DevSkip onNext={next} onFinish={done} /> : null}
      {celebrate}
    </SafeAreaView>
  );
}

function Block({ task }: { task: Task34 }) {
  switch (task.type) {
    case 'say':
      return <SayBlock task={task} />;
    case 'pick':
      return <PickBlock task={task} />;
    case 'match':
      return <MatchBlock task={task} />;
    case 'explain':
      return <ExplainBlock task={task} />;
    case 'choose':
      return <ChooseBlock task={task} />;
    case 'score':
      return <ScoreBlock task={task} />;
    case 'exprs':
      return <ExprsBlock task={task} />;
    case 'fill':
      return <FillBlock task={task} />;
    case 'build':
      return <BuildBlock task={task} />;
  }
}

/** 아래 고정 칸(버튼 · 마이크) 위쪽 빈 곳에서 나와요 */
const PEEK_BOTTOM = 150;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  flex: { flex: 1, overflow: 'hidden' },
});
