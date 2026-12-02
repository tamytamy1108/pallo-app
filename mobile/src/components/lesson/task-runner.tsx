import { useEffect, useRef, useState } from 'react';
import { useBackQuit } from '@/components/lesson/use-back-quit';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { AnswerTask } from '@/components/lesson/answer-task';
import { BuildTask } from '@/components/lesson/build-task';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { DevSkip } from '@/components/dev-skip';
import { LessonTop } from '@/components/lesson/lesson-top';
import { MatchTask } from '@/components/lesson/match-task';
import { OrderTask } from '@/components/lesson/order-task';
import { Peek } from '@/components/lesson/peek';
import { PickTask } from '@/components/lesson/pick-task';
import { RoleTask } from '@/components/lesson/role-task';
import { ShadowTask } from '@/components/lesson/shadow-task';
import { TaskCtx, type TaskApi } from '@/components/lesson/task-layout';
import { stopSay, useSoundToggle } from '@/components/lesson/voice';
import { showToast } from '@/components/ui/toast';
import { CHEER_STREAK, pickOne, taskLimit, type Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { clearPos, getSavedPos, getSnapshot, savePos, saveSnapshot } from '@/state/progress';
import { useLearnPrefs } from '@/state/learn-prefs';
import { getStudyLang } from '@/lib/study-lang';

/** 최종 점수: 문제마다 마지막 결과를 모아요 + 제한 시간 안에 맞힌 문제 수 (프로토타입 tkClose → LAST_SCORE) */
export type TaskScore = { right: number; total: number; timed: number; fast: number };

type Snap = { tasks: Task[]; i: number; res: Record<number, boolean>; times: Record<number, Time> };
type Time = { sec: number; lim: number; fast: boolean };

/**
 * 레슨 진행기 (프로토타입 #lesson · openTasks · tkRender): 한 화면에 문제 하나.
 * 위 줄(X · 진행 막대 · n/전체 · 문제 시계 · 소리) → 작은 회색 안내 → 문제 → 아래 버튼.
 * - X: '정말 그만할까요? · n문제만 더 하면 끝나요' → 그만하기면 슬픈 소리 + 멈춘 곳 저장
 * - 다시 열면 '이어서 할까요?' [이어서 하기 / 처음부터 시작하기]
 * - 두 번 연속 맞히면 보라 팔로가 빼꼼 응원
 */
export function TaskRunner({
  skey,
  kick,
  tasks: initial,
  source,
  resume,
  onDone,
  onLeave,
  zoneEnd = false,
  test = false,
  slow = false,
}: {
  /** 왕기초(Lv.0): 문제 제한 시간 1.5배 */
  slow?: boolean;
  /** 레벨 테스트: 처음 고른 답으로 채점 · 멈춘 곳을 남기지 않아요 (그만하면 처음부터) */
  test?: boolean;
  /** 이 단계를 끝내면 구역이 끝나요 → 마지막 버튼 '완료하기' (use-step-finish zoneEndOf) */
  zoneEnd?: boolean;
  /** 진도 키 (stepKey) — 멈춘 곳 · 최고 기록 */
  skey: string;
  kick: string;
  tasks: Task[];
  /** 표현 저장 출처 */
  source: string;
  /** 앞 화면에서 이미 골랐으면 묻지 않아요 */
  resume?: 'resume' | 'restart';
  onDone: (score: TaskScore) => void;
  onLeave: () => void;
}) {
  const { noSpeak } = useLearnPrefs();
  const sound = useSoundToggle();
  const [saved] = useState(() => {
    if (test) return null;
    if (resume === 'restart') {
      clearPos(skey);
      return null;
    }
    const s = getSnapshot<Snap>(skey);
    if (s && s.i > 0 && s.i < s.tasks.length) return s;
    // 화면 상태를 못 남긴 채 앱을 다시 켰으면: 멈춘 문제 번호부터 (같은 문제 목록)
    const at = getSavedPos(skey);
    return at != null && at > 0 && at < initial.length ? { tasks: initial, i: at, res: {}, times: {} } : null;
  });
  const [tasks, setTasks] = useState<Task[]>(saved?.tasks ?? initial);
  const [i, setI] = useState(saved?.i ?? 0);
  const [res, setRes] = useState<Record<number, boolean>>(saved?.res ?? {});
  const [times, setTimes] = useState<Record<number, Time>>(saved?.times ?? {});
  const [start, setStart] = useState(() => Date.now());
  const [nonce, setNonce] = useState(0);
  const [askResume, setAskResume] = useState(!!saved && resume !== 'resume');
  const [quit, setQuit] = useState(false);
  const [peek, setPeek] = useState<{ n: number; line: [string, string] } | null>(null);
  const [footH, setFootH] = useState(0);
  // 작은 폰(높이 740 이하)의 고르기 문제: 보라 팔로가 나올 빈 곳이 없어 마지막 보기를 가려요 → 그 문제에선 안 나와요 (아래 결과 띠가 같은 말을 해요)
  const smallScreen = useWindowDimensions().height <= 740;
  const streak = useRef(0);
  // 결과 · 시간은 그리기를 기다리지 않고 바로 읽어야 해서 ref 에도 둬요
  const resRef = useRef(res);
  const timesRef = useRef(times);
  const task = tasks[i];
  // 일본어 레슨은 늘 카드로 풀어서 영어 카드 모드와 같은 시간(1.5배)을 줘요
  const lim = taskLimit(task, noSpeak || getStudyLang() === 'ja', slow);

  // 문제를 넘길 때마다 멈춘 곳을 남겨요 — 그만하기를 누르지 않고 앱이 꺼져도(폰에서 쓸어 닫기 · 시스템 종료) 이어서 해요
  useEffect(() => {
    if (test || i <= 0 || i >= tasks.length) return;
    savePos(skey, i, tasks.length);
    saveSnapshot(skey, { tasks, i, res: resRef.current, times: timesRef.current } satisfies Snap);
  }, [i, tasks, skey, test]);

  // 안드로이드 뒤로 가기: 바로 나가지 않고 X 와 같은 '정말 그만할까요?' (멈춘 곳 저장)
  useBackQuit(() => setQuit((q) => !q), !askResume);

  const goTo = (k: number) => {
    stopSay();
    setI(k);
    setStart(Date.now());
    setNonce((n) => n + 1);
  };

  const finish = () => {
    stopSay();
    const r = Object.values(resRef.current);
    const T = Object.values(timesRef.current).filter((x) => x.lim);
    clearPos(skey);
    onDone({ right: r.filter(Boolean).length, total: r.length, timed: T.length, fast: T.filter((x) => x.fast).length });
  };

  const api: TaskApi = {
    task,
    index: i,
    total: tasks.length,
    isLast: i === tasks.length - 1,
    goLabel: i === tasks.length - 1 && zoneEnd ? '완료하기' : '다음',
    soundOff: sound.soundOff,
    noSpeak,
    source,
    mark: (ok, once) => {
      if (once && resRef.current[i] != null) return;
      const first = resRef.current[i] == null;
      if (test && !first) return;
      resRef.current = { ...resRef.current, [i]: ok };
      setRes(resRef.current);
      if (!first) return;
      const sec = Math.round((Date.now() - start) / 1000);
      timesRef.current = { ...timesRef.current, [i]: { sec, lim, fast: !!(ok && lim && sec <= lim) } };
      setTimes(timesRef.current);
      // 보라 팔로는 늘 있지 않고 가끔: 두 번 연속 맞혔을 때만 잠깐 (틀렸을 땐 오답 리액션이 이미 나와요)
      if (ok) {
        streak.current += 1;
        if (streak.current >= 2 && streak.current % 2 === 0) setTimeout(() => setPeek((p) => ({ n: (p?.n ?? 0) + 1, line: [pickOne(CHEER_STREAK), ''] })), 900);
      } else streak.current = 0;
    },
    next: () => (i + 1 >= tasks.length ? finish() : goTo(i + 1)),
    again: () => {
      stopSay();
      setStart(Date.now());
      setNonce((n) => n + 1);
    },
    insertAfter: (add) => setTasks((ts) => [...ts.slice(0, i + 1), ...add, ...ts.slice(i + 1)]),
    peek: (line) => setPeek((p) => ({ n: (p?.n ?? 0) + 1, line })),
    setFootH,
    oneTry: test,
  };

  const left = tasks.length - i;
  // 짝 맞추기는 문제 안에 큰 시계 알약이 있어서 위 작은 시계 칩은 빼요 (시계는 한 화면에 하나 · 사용자 결정 2026-11-30)
  const timer = lim && task.type !== 'match' ? { start, limit: lim, result: times[i] ? { sec: times[i].sec, fast: times[i].fast } : undefined } : null;

  return (
    <View style={styles.flex}>
      <LessonTop index={i} total={tasks.length} soundOff={sound.soundOff} onToggleSound={sound.toggle} onClose={() => setQuit(true)} timer={timer} />
      {/* 위 작은 안내 줄(오늘의 키워드 · 동사 5 · …)은 빼요 — 진행 막대 · 문제 안 설명으로 충분해요 */}
      <View style={StyleSheet.flatten([styles.flex, styles.bodyTop])}>
        <TaskCtx.Provider value={api}>
          <Block key={`${i}:${nonce}`} task={task} api={api} recordKey={skey} />
        </TaskCtx.Provider>
        {(task.type !== 'shadow' || peek) && !(smallScreen && task.type === 'pick') ? <Peek n={peek?.n ?? 0} line={peek?.line ?? null} bottom={footH + 12} /> : null}
      </View>

      <LessonModal
        open={quit}
        img="purple"
        title="정말 그만할까요?"
        desc={test ? '지금 그만하면 테스트는 처음부터 다시 봐요' : left <= 1 ? '마지막 문제만 남았어요!' : `${left}문제만 더 하면 끝나요`}
        yes="계속하기"
        no="그만하기"
        onYes={() => setQuit(false)}
        onNo={() => {
          setQuit(false);
          sfx('quit');
          haptic('warning');
          stopSay();
          if (!test && i > 0 && i < tasks.length) {
            savePos(skey, i, tasks.length);
            saveSnapshot(skey, { tasks, i, res: resRef.current, times: timesRef.current } satisfies Snap);
            showToast('여기까지 저장했어요');
          }
          onLeave();
        }}
      />
      <LessonModal
        open={askResume}
        img="yellow"
        title="이어서 할까요?"
        desc={`${i}/${tasks.length}까지 했어요`}
        yes="이어서 하기"
        no="처음부터 하기"
        onYes={() => setAskResume(false)}
        onNo={() => {
          setAskResume(false);
          clearPos(skey);
          resRef.current = {};
          timesRef.current = {};
          setRes({});
          setTimes({});
          setTasks(initial);
          goTo(0);
        }}
      />
      <DevSkip onNext={() => (i + 1 >= tasks.length ? finish() : goTo(i + 1))} onFinish={finish} />
    </View>
  );
}

function Block({ task, api, recordKey }: { task: Task; api: TaskApi; recordKey: string }) {
  switch (task.type) {
    case 'shadow':
      return (
        <ShadowTask
          task={task}
          soundOff={api.soundOff}
          noSpeak={api.noSpeak}
          source={api.source}
          onMark={(ok) => api.mark(ok)}
          onFootHeight={api.setFootH}
          onNext={api.next}
          nextLabel={api.goLabel}
        />
      );
    case 'order':
      return <OrderTask task={task} />;
    case 'role':
      return <RoleTask task={task} />;
    case 'build':
      return <BuildTask task={task} />;
    case 'match':
      return <MatchTask task={task} recordKey={recordKey} />;
    case 'answer':
      return <AnswerTask task={task} />;
    case 'pick':
      return <PickTask task={task} />;
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  kick: { paddingHorizontal: 20, marginTop: 20 },
  // 위 줄 아래 여백은 본문 BODY_PAD 하나로 (모든 레벨 같아요)
  bodyTop: { marginTop: 0 },
});
