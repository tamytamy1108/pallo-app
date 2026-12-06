import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useShake } from './shake';

import { Pressable } from '@/components/ui/pressable';
import { WrongBadge } from '@/components/lesson/word-card';
import { ASK_EXTRA, GhostButton, YellowButton } from '@/components/lesson/lesson-ui';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { TaskLayout, useTask } from '@/components/lesson/task-layout';
import { showToast } from '@/components/ui/toast';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { capSec, TimeBar } from '@/components/lesson/time-bar';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { MatchTask as Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { shuffled } from '@/lib/words';
import { getBest, setBest } from '@/state/progress';
import { MarkStats } from '@/components/lesson/mark-stats';
import { RaceCard } from '@/components/lesson/race-result';
import { sayTapped } from '@/components/lesson/voice';
import { studyLangKo } from '@/lib/study-lang';

/**
 * 짝 맞추기 타임어택 (프로토타입 TKV.match): 표현 ↔ 뜻, 30초 · 연속으로 맞히면 콤보 · 최고 기록.
 * 맞은 짝은 노랑으로 내려앉고, 틀린 짝은 분홍 점선. 결과: n / 전체 · 별 · 걸린 시간 · 최고 콤보 · 틀린 짝.
 */
/**
 * 짝 맞추기 결과 리액션 제목 · 한 줄 (모든 레벨 · 상황 Word Bank 같은 규칙).
 * 한 줄은 다른 띠처럼 짧게(16자 안) — 그래도 최고 기록은 결과 화면 어디에도 없어서 여기에 남겨요 (사용자 확인 2026-12-01).
 */
export const matchHead = (all: boolean, sec: number, prev: number | null | undefined): [string, string] =>
  all && prev && sec < prev
    ? [`${sec}초 신기록!`, `지난 기록 ${prev}초를 깼어요`]
    : all && prev
      ? [`${sec}초`, `내 최고 기록 ${prev}초`]
      : all
        ? ['첫 기록!', BAND_KO.good]
        : ["Time's up!", prev ? `내 최고 기록 ${prev}초` : BAND_KO.bad];

export function MatchTask({ task, recordKey }: { task: Task; recordKey: string }) {
  const { mark, next, again, goLabel } = useTask();
  const P = task.pairs;
  const N = P.length;
  // 최대 30초 (lesson/time-bar MAX_SEC)
  const time = capSec(task.time || 30);
  const [Lo] = useState(() => shuffled(N));
  // 오른쪽 뜻은 같은 줄에 짝이 오지 않게 섞어요 (몇 쌍이 그냥 옆에 놓여 있으면 맞추는 재미가 없어요)
  const [Ro] = useState(() => {
    let r = shuffled(N);
    for (let t = 0; t < 12 && N > 2 && r.some((v, k) => v === Lo[k]); t += 1) r = shuffled(N);
    return r;
  });
  const [done, setDone] = useState<Record<number, true>>({});
  const [sel, setSel] = useState<number | null>(null);
  const [bad, setBad] = useState<{ l: number; r: number } | null>(null);
  const [left, setLeft] = useState(time);
  const [end, setEnd] = useState<null | { sec: number; nDone: number; best: number; miss: number }>(null);
  const combo = useRef(0);
  const [comboN, setComboN] = useState(0);
  const best = useRef(0);
  const miss = useRef(0);
  const t0 = useRef(0);
  useEffect(() => {
    t0.current = now();
  }, []);
  const nDone = Object.keys(done).length;

  // 카드가 보인 뒤에 시계가 돌아요 (MatchBoard onShown)
  const [shown, setShown] = useState(false);
  // 1초마다 시계 · 0이 되면 끝
  useEffect(() => {
    if (end || !shown) return;
    const iv = setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          clearInterval(iv);
          setEnd((e) => e ?? { sec: time, nDone: -1, best: best.current, miss: miss.current });
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [end, time, shown]);

  const pickL = (i: number) => {
    sfx('tap');
    sayTapped(P[i]?.[0] ?? '');
    setBad(null);
    setSel(i);
  };
  const pickR = (j: number) => {
    if (sel == null) {
      showToast(`왼쪽 ${studyLangKo()}를 먼저 골라요`);
      return;
    }
    if (j === sel) {
      const nd = { ...done, [j]: true as const };
      setDone(nd);
      combo.current += 1;
      best.current = Math.max(best.current, combo.current);
      setComboN(combo.current);
      setSel(null);
      setBad(null);
      sfx('correct');
      haptic('select');
      if (Object.keys(nd).length === N) {
        // 마지막 짝도 노랗게 잠깐 보여 준 뒤 결과로
        const sec = secondsSince(t0.current);
        const b = best.current;
        const m = miss.current;
        setTimeout(() => setEnd({ sec, nDone: N, best: b, miss: m }), 650);
      }
    } else {
      miss.current += 1;
      combo.current = 0;
      setComboN(0);
      setBad({ l: sel, r: j });
      setSel(null);
      sfx('wrong');
      haptic('error');
    }
  };

  if (end) return <MatchResult task={task} recordKey={recordKey} sec={end.sec} nDone={end.nDone < 0 ? nDone : end.nDone} best={end.best} miss={end.miss} mark={mark} next={next} again={again} goLabel={goLabel} />;

  return (
    <TaskLayout foot={null}>
      <MatchBoard
        left={left}
        total={time}
        combo={comboN}
        pairs={P}
        leftOrder={Lo}
        rightOrder={Ro}
        leftState={(i) => (done[i] ? 'ok' : bad?.l === i ? 'bad' : sel === i ? 'sel' : 'idle')}
        rightState={(i) => (done[i] ? 'ok' : bad?.r === i ? 'bad' : 'idle')}
        onLeft={pickL}
        onRight={pickR}
        onShown={() => {
          t0.current = now();
          setShown(true);
        }}
      />
    </TaskLayout>
  );
}

/** 짝 맞추기 안내 한 줄 — 모든 레벨 · 상황 맵 Word Bank 같은 말 (Lv.0 은 앞에 품사 묶음) */

export type MatchCardState = 'idle' | 'sel' | 'ok' | 'bad';

/**
 * 짝 맞추기 판: 시계 → 짝 카드 (안내 문구 없음 · 모든 짝 맞추기 같게 · 사용자 결정 2026-12-03). 스터디 맵 짝 맞추기 · 상황 맵 Word Bank 가 같이 써요.
 * 데이터 · 시계 · 점수는 부르는 쪽이 갖고, 여기는 그리기만.
 */
export function MatchBoard({
  left,
  total,
  combo,
  pairs,
  leftOrder,
  rightOrder,
  leftState,
  rightState,
  onLeft,
  onRight,
  onShown,
}: {
  left: number;
  total: number;
  combo: number;
  pairs: readonly (readonly [string, string])[];
  leftOrder: number[];
  rightOrder: number[];
  leftState: (i: number) => MatchCardState;
  rightState: (i: number) => MatchCardState;
  onLeft: (i: number) => void;
  onRight: (i: number) => void;
  /** 카드 자리를 다 재고 카드가 보이면 한 번 (시계는 이때부터 · 재는 동안 시간이 줄지 않게) */
  onShown?: () => void;
}) {
  // 카드 자리는 고르기 답 버튼과 같은 규칙 (use-thumb-gap): 시계 → 카드 ASK_GAP + 엄지 여백 · 판이 길면 +0
  // 화면이 다 올라온 뒤 재고(settle), 잰 자리는 [한 번 더]에도 그대로 써요 (첫 판만 높이가 다르던 일 · 2026-12-02)
  const { ref: gridRef, onLayout: measureGrid, gap: thumbGap, measuring } = useThumbGap({ settle: true, key: 'match-board' });
  const shownCb = useRef(onShown);
  useEffect(() => {
    shownCb.current = onShown;
  });
  useEffect(() => {
    if (!measuring) shownCb.current?.();
  }, [measuring]);
  return (
    <>
      <TimeBar
        left={left}
        total={total}
        label="남은 시간"
        trailing={
          <View style={styles.combo}>
            <PText style={styles.comboText} color={Colors.yellow}>
              x{combo}
            </PText>
          </View>
        }
      />
      <View ref={gridRef} onLayout={measureGrid} pointerEvents={measuring ? 'none' : 'auto'} style={StyleSheet.flatten([styles.grid, { marginTop: ASK_EXTRA + thumbGap }, measuring && styles.measuring])}>
        <View style={styles.col}>
          {leftOrder.map((i) => (
            <Card key={i} text={pairs[i]?.[0] ?? ''} en state={leftState(i)} onPress={() => onLeft(i)} />
          ))}
        </View>
        <View style={styles.col}>
          {rightOrder.map((i) => (
            <Card key={i} text={pairs[i]?.[1] ?? ''} state={rightState(i)} onPress={() => onRight(i)} />
          ))}
        </View>
      </View>
    </>
  );
}

const now = () => Date.now();
const secondsSince = (t: number) => Math.max(1, Math.round((Date.now() - t) / 1000));

function Card({ text, en = false, state, onPress }: { text: string; en?: boolean; state: MatchCardState; onPress: () => void }) {
  const a = useShake(state === 'bad');
  const ok = state === 'ok';
  return (
    <Pressable onPress={onPress} disabled={ok} accessibilityRole="button" accessibilityLabel={text} accessibilityState={{ selected: state === 'sel', disabled: ok }}>
      {({ pressed }) => (
        <Animated.View style={a}>
          <View style={StyleSheet.flatten([styles.mc, state === 'sel' && styles.mcSel, ok && styles.mcOk, state === 'bad' && styles.mcBad, pressed && !ok && styles.mcDown])}>
            {/* 두 줄까지 · 긴 표현은 글자를 줄여요 (세 줄이 되면 왼쪽 · 오른쪽 카드 줄이 엇갈렸어요 · 2026-12-03) */}
            <PText style={[en ? styles.mcEn : styles.mcKo, text.length > 22 && styles.mcLong]} numberOfLines={2} color={ok ? Colors.matchOkInk : state === 'bad' ? Colors.matchBadInk : Colors.ink}>
              {text}
            </PText>
            {state === 'bad' && <WrongBadge />}
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

function MatchResult({
  task,
  recordKey,
  sec,
  nDone,
  best,
  miss,
  mark,
  next,
  again,
  goLabel,
}: {
  task: Task;
  recordKey: string;
  sec: number;
  nDone: number;
  best: number;
  miss: number;
  mark: (ok: boolean, once?: boolean) => void;
  next: () => void;
  again: () => void;
  goLabel: string;
}) {
  const N = task.pairs.length;
  const all = nDone === N;
  // 기록은 처음 그릴 때 한 번만 (지난 기록과 비교한 뒤 새 기록이면 남겨요)
  const [rec] = useState(() => {
    const key = `${recordKey}:${task.id}`;
    const prev = getBest(key);
    if (all && (!prev || sec < prev)) setBest(key, sec);
    return prev;
  });
  useEffect(() => {
    mark(all);
    sfx(all ? 'correct' : 'wrong');
    // 한 번만 기록해요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const head = matchHead(all, sec, rec);
  return (
    <TaskLayout
      foot={
        // 결과 리액션: Lv.3·4 · 상황 Word Bank 와 같은 띠 ('Time's up!' 같은 제목 + 한 줄)
        <FeedbackBand kind={all ? 'good' : 'bad'} en={head[0]} ko={head[1]}>
          <View style={styles.row}>
            <GhostButton label="한 번 더" onPress={again} />
            <YellowButton label={goLabel} onPress={next} style={styles.flex} />
          </View>
        </FeedbackBand>
      }>
      <View style={styles.res}>
        <RaceCard nDone={nDone} N={N} all={all} timeUp={!all} />
        <MarkStats
          items={[
            { key: 'sec', tone: 'sky', value: <><Count to={sec} delay={470} />초</>, label: '걸린 시간' },
            { key: 'run', tone: 'yellow', value: <><Count to={best} delay={590} />개</>, label: '연속 정답', a11y: `연속 정답 ${best}개` },
            { key: 'miss', tone: 'pink', value: <Count to={miss} delay={710} />, label: '틀린 짝', a11y: `틀린 짝 ${miss}` },
          ]}
        />
      </View>
    </TaskLayout>
  );
}

function useCount(to: number, delay: number) {
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still || !to) return;
    let raf = 0;
    const t0 = Date.now() + delay;
    const step = () => {
      const k = Math.max(0, Math.min(1, (Date.now() - t0) / 650));
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, still]);
  return still || !to ? to : n;
}

/** 세어 올라가는 숫자. 이 글자만 다시 그려지도록 따로 떼었어요 (결과 화면 전체가 매 프레임 다시 그려지지 않게) */
function Count({ to, delay }: { to: number; delay: number }) {
  return <>{useCount(to, delay)}</>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: 10 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { minWidth: 66, fontFamily: Font.display, fontSize: 24, lineHeight: 30, fontVariant: ['tabular-nums'] },
  bar: { flex: 1, height: 14, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#F1EBDC', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: Colors.rosePink, borderRightWidth: 2, borderColor: Colors.ink },
  combo: { height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  comboText: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  grid: { flexDirection: 'row', gap: 10 },
  measuring: { opacity: 0 },
  col: { flex: 1, gap: 7 },
  mc: { minHeight: 56, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 18, borderWidth: 2.5, borderColor: Colors.ink, borderBottomWidth: 6.5, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  mcDown: { borderBottomWidth: 2.5, marginTop: 4 },
  mcSel: { backgroundColor: Colors.yellow },
  mcOk: { backgroundColor: Colors.matchOk, borderColor: Colors.matchOkLine, borderBottomWidth: 2.5, marginTop: 4, opacity: 0.72 },
  mcBad: { backgroundColor: Colors.matchBad, borderColor: Colors.matchBadLine, borderStyle: 'dashed', borderBottomWidth: 2.5, marginTop: 4 },
  mcEn: { fontFamily: Font.display, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  mcKo: { fontFamily: Font.body900, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  mcLong: { fontSize: 13, lineHeight: 17 },
  footMsg: { textAlign: 'center', fontFamily: Font.body800, fontSize: 13, lineHeight: 20 },
  res: { alignItems: 'center', gap: 8, paddingTop: 30 },
  resChar: { width: 130, height: 83 },
  resCharTilt: { width: 130, height: 95 },
  rn: { fontFamily: Font.display, fontSize: 44, lineHeight: 54, letterSpacing: -1 },
  stars: { flexDirection: 'row', gap: 6 },
  rs: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 10 },
  rt: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 6, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, boxShadow: '3px 3px 0 #1E1A2B' },
  t1: { backgroundColor: '#E3EAF8' },
  t2: { backgroundColor: Colors.yellow }, // 기울기(-2deg)는 FadeUp rotate 로
  t3: { backgroundColor: '#FBE1E8' },
  ic: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  icInk: { backgroundColor: Colors.ink },
  rtNum: { fontFamily: Font.display, fontSize: 19, lineHeight: 24, fontVariant: ['tabular-nums'] },
  rtLabel: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 15 },
  endWrap: { gap: 12, paddingTop: 8 },
  endRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  endChar: { width: 88, height: 70, marginBottom: -2 },
  endMsg: { flex: 1, fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
});

/** 짝 카드 모양 (테두리 2.5 · 아래 6.5 · 맞은 짝은 .72 로 옅게) — Lv.3·4 짝 맞추기(lesson34/blocks/match)도 같은 값 */
export const MATCH_CARD = { card: styles.mc, down: styles.mcDown, sel: styles.mcSel, ok: styles.mcOk, bad: styles.mcBad, en: styles.mcEn, ko: styles.mcKo, long: styles.mcLong };
