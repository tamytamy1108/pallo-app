import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { shakeSeq } from '../../lesson/shake';

import { Pressable } from '@/components/ui/pressable';
import { WrongBadge } from '@/components/lesson/word-card';
import { TimeBar } from '@/components/lesson/time-bar';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';

import { MATCH_CARD, matchHead } from '@/components/lesson/match-task';
import { ASK_EXTRA } from '@/components/lesson/lesson-ui';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';

import { Body, Foot, useRunner } from '../frame';
import { answers, setBest } from '../store';
import { shuffle } from '../text';
import type { MatchTask } from '../types';
import { EndNote, FootRow, GoBtn, SkipBtn, SUB } from '../ui';
import { MarkStats } from '@/components/lesson/mark-stats';
import { RaceCard } from '@/components/lesson/race-result';

/**
 * 짝 맞추기 타임어택 (프로토타입 TKV.match): 왼쪽 영어 → 오른쪽 뜻. 30초 · 콤보 · 최고 기록.
 * 고르면 들리고, 맞은 짝은 통 튀며 반짝인 뒤 초록으로 가라앉고, 틀린 짝은 양쪽이 분홍으로 번쩍이며 흔들려요. 결과: 걸린 시간 · 최고 콤보 · 틀린 짝.
 */
export function MatchBlock({ task }: { task: MatchTask }) {
  const [round, setRound] = useState(0);
  return <MatchRound key={round} task={task} onAgain={() => setRound((n) => n + 1)} />;
}

/** 시작부터 지난 초 (최소 1초) */
const since = (t0: number) => Math.max(1, Math.round((Date.now() - t0) / 1000));

function MatchRound({ task, onAgain }: { task: MatchTask; onAgain: () => void }) {
  const rt = useRunner();
  const P = task.pairs;
  const N = P.length;
  const [L] = useState(() => shuffle(P.map((_, i) => i)));
  const [R] = useState(() => shuffle(P.map((_, i) => i)));
  // 카드 자리: 다른 고르기 문제와 같은 규칙 (use-thumb-gap) — 시계 → 카드 ASK_GAP + 엄지 여백 · 판이 길면 +0
  // 화면이 다 올라온 뒤 재고(settle), 잰 자리는 [한 번 더]에도 그대로 (첫 판만 높이가 다르던 일 · 2026-12-02)
  const { ref: gridRef, onLayout: measureGrid, gap: thumbGap, measuring } = useThumbGap({ settle: true, key: 'match34' });
  const [done, setDone] = useState<Record<number, true>>({});
  const [sel, setSel] = useState<number | null>(null);
  const [combo, setCombo] = useState(0);
  const [best, setBestCombo] = useState(0);
  const [miss, setMiss] = useState(0);
  const [bad, setBad] = useState<{ l: number; r: number; n: number } | null>(null);
  const [left, setLeft] = useState(task.time);
  const [end, setEnd] = useState<null | { used: number }>(null);
  const t0 = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const nDone = Object.keys(done).length;

  // 시계는 카드가 보인 뒤에 돌아요 (자리 재는 동안 시간이 줄지 않게)
  useEffect(() => {
    if (measuring) return;
    t0.current = Date.now();
    timer.current = setInterval(() => {
      setLeft((x) => {
        if (x - 1 <= 0) {
          if (timer.current) clearInterval(timer.current);
          setEnd({ used: task.time });
        }
        return Math.max(0, x - 1);
      });
    }, 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [task.time, measuring]);

  const pickR = (j: number) => {
    if (sel == null) {
      showToast('왼쪽 영어를 먼저 골라요');
      return;
    }
    if (j === sel) {
      const next = { ...done, [j]: true as const };
      setDone(next);
      setCombo((c) => {
        setBestCombo((b) => Math.max(b, c + 1));
        return c + 1;
      });
      setSel(null);
      sfx('correct');
      haptic('select');
      if (Object.keys(next).length === N) {
        // 마지막 짝도 초록으로 잠깐 보여 준 뒤 결과로
        if (timer.current) clearInterval(timer.current);
        const used = since(t0.current);
        setTimeout(() => setEnd({ used }), 650);
      }
    } else {
      if (miss === 0) rt.peek(['한 번 더 짝지어 봐요', '']);
      setMiss((m) => m + 1);
      setCombo(0);
      setBad((b) => ({ l: sel, r: j, n: (b?.n ?? 0) + 1 }));
      setTimeout(() => setBad(null), 500);
      setSel(null);
      sfx('wrong');
      haptic('error');
    }
  };

  if (end) return <MatchResult task={task} nDone={nDone} used={end.used} best={best} miss={miss} onAgain={onAgain} />;
  return (
    <>
      <Body>
        <TimeBar
          left={left}
          total={task.time}
          label="남은 시간"
          trailing={
            <View style={styles.combo}>
              <PText style={styles.comboT} color={Colors.yellow}>{`x${combo}`}</PText>
            </View>
          }
        />
        <View ref={gridRef} onLayout={measureGrid} pointerEvents={measuring ? 'none' : 'auto'} style={StyleSheet.flatten([styles.grid, { marginTop: ASK_EXTRA + thumbGap }, measuring && styles.measuring])}>
          <View style={styles.col}>
            {L.map((i) => (
              <Tile key={i} label={P[i][0]} en ok={!!done[i]} sel={sel === i} bad={bad?.l === i ? bad.n : 0} onPress={() => {
                  sfx('tap');
                  setSel(i);
                }} />
            ))}
          </View>
          <View style={styles.col}>
            {R.map((i) => (
              <Tile key={i} label={P[i][1]} ok={!!done[i]} bad={bad?.r === i ? bad.n : 0} onPress={() => pickR(i)} />
            ))}
          </View>
        </View>
      </Body>
    </>
  );
}

/** 고르면 살짝 들려요 · 짝 맞으면 통 튀었다 가라앉는 스프링 */
const LIFT = { damping: 13, stiffness: 340, mass: 0.7 } as const;
const SETTLE = { damping: 8, stiffness: 260, mass: 0.7 } as const;
const OUT = Easing.out(Easing.quad);

/**
 * 짝 카드 .tk-mc (고름: 노랑 · 맞음: 초록 · 틀림: 빨강 흔들림)
 * - 고르면: 스프링으로 살짝 커지며 들려요
 * - 맞으면: 통 커졌다가 반짝(흰 빛) → 조금 작고 옅게 가라앉아 '끝난 짝' 이 돼요
 * - 틀리면: 레슨 1 처럼 좌우로 흔들리고 분홍 빛이 번쩍 (0.5초 뒤 원래 색)
 * 움직임 줄이기면 색만 바뀌어요.
 */
function Tile({ label, en, ok, sel, bad, onPress }: { label: string; en?: boolean; ok: boolean; sel?: boolean; bad: number; onPress: () => void }) {
  const still = useReducedMotion();
  const x = useSharedValue(0);
  const s = useSharedValue(1);
  const y = useSharedValue(0);
  const fade = useSharedValue(1);
  const flash = useSharedValue(0);
  // 틀린 짝은 0.5초 동안 빨갛게 (bad 가 0이 되면 원래대로)
  const red = bad > 0;

  // 고름 ↔ 풀림: 스프링 들림 (맞음 효과보다 먼저 두어야 맞음이 이겨요)
  useEffect(() => {
    if (still || ok) return;
    s.set(withSpring(sel ? 1.06 : 1, LIFT));
    y.set(withSpring(sel ? -3 : 0, LIFT));
  }, [sel, ok, still, s, y]);

  // 맞음: 통 → 반짝 → 가라앉기 (움직임 줄이기면 바로 옅게 — 끝난 짝은 늘 .72)
  useEffect(() => {
    if (ok && still) fade.set(0.72);
    if (!ok || still) return;
    s.set(withSequence(withTiming(1.12, { duration: 120, easing: OUT }), withSpring(0.96, SETTLE)));
    y.set(withSequence(withTiming(-6, { duration: 120, easing: OUT }), withSpring(0, SETTLE)));
    flash.set(withSequence(withTiming(0.85, { duration: 90 }), withTiming(0, { duration: 380, easing: OUT })));
    fade.set(withDelay(380, withTiming(0.72, { duration: 320 })));
  }, [ok, still, s, y, flash, fade]);

  // 틀림: 모든 코너와 같은 좌우 흔들림 + 분홍 번쩍
  useEffect(() => {
    if (!bad || still) return;
    x.set(shakeSeq());
    flash.set(withSequence(withTiming(0.7, { duration: 70 }), withTiming(0, { duration: 330, easing: OUT })));
  }, [bad, still, x, flash]);

  const move = useAnimatedStyle(() => ({ opacity: fade.get(), transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: s.get() }] }));
  const glow = useAnimatedStyle(() => ({ opacity: flash.get() }));
  return (
    <Pressable onPress={onPress} disabled={ok} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!sel, disabled: ok }}>
      {({ pressed }) => (
        <Animated.View style={move}>
          {/* 카드 모양은 Lv.0~2 · 상황 맵 짝 맞추기(MATCH_CARD)와 같아요 — 옅어지기(.72)는 위 움직임이 맡아요 */}
          <View style={[MATCH_CARD.card, sel && MATCH_CARD.sel, ok && MATCH_CARD.ok, ok && styles.okFadeByMotion, red && MATCH_CARD.bad, pressed && !ok && MATCH_CARD.down]}>
            <Animated.View pointerEvents="none" style={[styles.flash, { backgroundColor: red ? '#FF9DB1' : Colors.white }, glow]} />
            {/* 두 줄까지 · 긴 표현은 글자를 줄여요 (세 줄이 되면 왼쪽 · 오른쪽 카드 줄이 엇갈렸어요 · 2026-12-03) */}
            <PText style={[en ? MATCH_CARD.en : MATCH_CARD.ko, label.length > 22 && MATCH_CARD.long]} numberOfLines={2} color={ok ? Colors.matchOkInk : red ? Colors.matchBadInk : Colors.ink}>
              {label}
            </PText>
            {red && <WrongBadge />}
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

function MatchResult({ task, nDone, used, best, miss, onAgain }: { task: MatchTask; nDone: number; used: number; best: number; miss: number; onAgain: () => void }) {
  const rt = useRunner();
  const N = task.pairs.length;
  const all = nDone === N;
  const sec = all ? used : 0;
  const bestKey = `${rt.bestKey}:${task.id}`;
  const [prev] = useState(() => answers().best[bestKey]);
  const marked = useRef(false);
  useEffect(() => {
    if (marked.current) return;
    marked.current = true;
    rt.mark(all);
    if (all && (!prev || sec < prev)) setBest(bestKey, sec);
    sfx(all ? 'correct' : 'wrong');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [title, msg] = matchHead(all, sec, prev);
  return (
    <>
      <Body>
        <View style={styles.res}>
          <RaceCard nDone={nDone} N={N} all={all} timeUp={!all} />
          <MarkStats
            delay={500}
            items={[
              { key: 'sec', tone: 'sky', value: `${used}초`, label: '걸린 시간' },
              { key: 'run', tone: 'yellow', value: `${best}개`, label: '연속 정답' },
              { key: 'miss', tone: 'pink', value: String(miss), label: '틀린 짝' },
            ]}
          />
        </View>
      </Body>
      <Foot>
        <EndNote good={all} title={title} rest={msg}>
          <FootRow>
            <SkipBtn label="한 번 더" onPress={onAgain} />
            <GoBtn label={rt.goLabel === '완료하기' ? '완료하기' : '다음'} onPress={rt.next} />
          </FootRow>
        </EndNote>
      </Foot>
    </>
  );
}

const styles = StyleSheet.create({
  timer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { fontFamily: Font.display, fontSize: 24, lineHeight: 30, minWidth: 72, fontVariant: ['tabular-nums'] },
  bar: { flex: 1, height: 16, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#F1EBDC', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.rosePink, borderRightWidth: 2, borderColor: Colors.ink },
  combo: { height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: Colors.ink, justifyContent: 'center' },
  comboT: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  grid: { flexDirection: 'row', gap: 10 },
  measuring: { opacity: 0 },
  col: { flex: 1, gap: 7 },
  flash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 16, opacity: 0 },
  okFadeByMotion: { opacity: 1 },
  footMsg: { paddingBottom: 8 },
  res: { flex: 1, alignItems: 'center', gap: 8, paddingTop: 30 }, // 레슨 짝 맞추기 결과와 같은 자리
  stageWrap: { alignSelf: 'stretch' },
  score: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 10 },
  rn: { fontFamily: Font.display, fontSize: 52, lineHeight: 58, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  rnOf: { fontFamily: Font.display, fontSize: 26, lineHeight: 32 },
  rs: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 14 },
  rtWrap: { flex: 1 },
  rt: { alignItems: 'center', gap: 4, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 6, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, boxShadow: `3px 3px 0px ${Colors.ink}` },
  t1: { backgroundColor: '#E3EAF8' },
  t2: { backgroundColor: Colors.yellow },
  t3: { backgroundColor: '#FBE1E8' },
  ic: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  rtB: { fontFamily: Font.display, fontSize: 19, lineHeight: 23, fontVariant: ['tabular-nums'] },
  rtS: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: SUB },
});
