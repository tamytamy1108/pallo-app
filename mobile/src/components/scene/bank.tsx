import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import Animated from 'react-native-reanimated';
import { Pressable } from '@/components/ui/pressable';
import { useShake } from '@/components/lesson/shake';
import { WrongBadge } from '@/components/lesson/word-card';
import { sayTapped } from '@/components/lesson/voice';
import { showToast } from '@/components/ui/toast';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { ASK_EXTRA } from '@/components/lesson/lesson-ui';
import { matchHead } from '@/components/lesson/match-task';
import { TimeBar } from '@/components/lesson/time-bar';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import type { SceneWithContent } from '@/data/situation';
import { levelWords } from '@/data/situation-content';

import { BigBtn, Foot, Kick, PressDrop, shuffle } from './parts';
import { useQuizLevel } from './scene-store';
import { StepShell, useStepFinish, sceneDoneLabel } from './step-frame';
import { MarkStats } from '@/components/lesson/mark-stats';
import { RaceCard } from '@/components/lesson/race-result';
import { langNameOf } from '@/lib/study-lang';

const TIME = 30;

type Board = { L: number[]; R: number[]; done: Record<number, true>; sel: number | null; combo: number; best: number; miss: number; bad: number | null; badL: number | null; just: number | null };
const newBoard = (n: number): Board => ({ L: shuffle([...Array(n).keys()]), R: shuffle([...Array(n).keys()]), done: {}, sel: null, combo: 0, best: 0, miss: 0, bad: null, badL: null, just: null });

/** 이 장면의 최고 기록(초) — 프로토타입 ST.best[lk:bank] */
const BEST: Record<string, number> = {};

/**
 * Word Bank 30초 타임어택 (프로토타입 runBank → TKV.match).
 * 왼쪽 영어를 누르고 맞는 뜻을 오른쪽에서 골라요. 연속으로 맞히면 콤보. 결과: 맞힌 짝 · 별 · 걸린 시간 · 최고 콤보 · 틀린 짝.
 */
export function BankStep({ sceneId, scene }: { sceneId: string; scene: SceneWithContent }) {
  // 단어 10개는 고른 난이도의 것 (초급 기본 단어 · 중급 장면 단어 · 고급 표현 · 구동사)
  const lv = useQuizLevel();
  const bankRows = levelWords(scene.content, lv).bank;
  const P = bankRows.map((b) => [b[1], b[4] ?? b[3]] as const);
  const N = P.length;
  const { finish, celebrate, finished } = useStepFinish(sceneId, 'bank');
  const [round, setRound] = useState(0);
  const [b, setB] = useState<Board>(() => newBoard(N));
  const [left, setLeft] = useState(TIME);
  const [won, setWon] = useState<number | null>(null);
  // 시계는 첫 카드를 누를 때부터 가요 (화면이 뜨자마자 가면 보기도 전에 시간이 줄어요)
  const [started, setStarted] = useState(false);
  const nDone = Object.keys(b.done).length;
  // 짝 카드는 질문 아래 여백을 두고 시작해요 (엄지에 가깝게) — 레슨 고르기와 같아요 (components/lesson/use-thumb-gap)
  // 다 맞히면 걸린 시간, 시간이 다 되면 30초
  const end = won != null ? { used: won } : left <= 0 ? { used: TIME } : null;
  const running = end == null && started;

  // 1초마다 시간이 줄어요
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [running, round]);

  const again = () => {
    setB(newBoard(N));
    setLeft(TIME);
    setWon(null);
    setStarted(false);
    setRound((r) => r + 1);
  };

  const tapLeft = (i: number) => {
    sfx('tap');
    haptic('select');
    // 일본어 장면: 낱말을 누르면 소리도 같이 (영어 장면은 그대로)
    sayTapped(P[i]?.[0] ?? '');
    setStarted(true);
    setB((s) => ({ ...s, sel: i, bad: null, badL: null, just: null }));
  };
  const tapRight = (j: number) => {
    if (b.sel == null) {
      showToast(`왼쪽 ${langNameOf(bankRows[0]?.[1])}를 먼저 골라요`);
      return;
    }
    if (j === b.sel) {
      sfx('correct');
      haptic('success');
      const done = { ...b.done, [j]: true as const };
      setB({ ...b, done, just: j, combo: b.combo + 1, best: Math.max(b.best, b.combo + 1), sel: null, bad: null, badL: null });
      if (Object.keys(done).length === N) {
        // 마지막 짝도 잠깐 보여 준 뒤 결과로
        const used = Math.max(1, TIME - left); // 걸린 시간 (초)
        setTimeout(() => setWon(used), 650);
      }
    } else {
      sfx('wrong');
      haptic('error');
      setB({ ...b, miss: b.miss + 1, combo: 0, bad: j, badL: b.sel, sel: null, just: null });
    }
  };

  return (
    <StepShell sceneId={sceneId} progress={{ index: nDone, total: N }} finished={finished || !!end} dev={{ finish: () => finish({ right: nDone, total: N }) }}>
      {end ? (
        <BankEnd key={round} sceneId={sceneId} n={nDone} N={N} used={end.used} best={b.best} miss={b.miss} onAgain={again} onDone={() => finish({ right: nDone, total: N })} />
      ) : (
        <View style={styles.flex}>
          <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <Kick>{started ? 'Word Bank · 30초 타임어택' : '왼쪽 카드를 누르면 30초가 시작돼요'}</Kick>
            <TimeBar
              left={left}
              total={TIME}
              label="남은 시간"
              trailing={
                <View style={styles.combo}>
                  <PText style={styles.comboText} color={Colors.yellow}>
                    x{b.combo}
                  </PText>
                </View>
              }
            />
            {/* 짝이 10쌍이라 엄지 쪽 여백(useThumbGap) 없이 타이머 바로 아래부터 — 여백을 두면 아래 짝이 화면 밖으로 밀려요 */}
            <View style={styles.grid}>
              <View style={styles.col}>
                {b.L.map((i) => (
                  <Card key={i} label={P[i][0]} en done={!!b.done[i]} sel={b.sel === i} bad={b.badL === i} shake={b.badL === i ? b.miss : 0} onPress={() => tapLeft(i)} />
                ))}
              </View>
              <View style={styles.col}>
                {b.R.map((i) => (
                  <Card key={i} label={P[i][1]} done={!!b.done[i]} bad={b.bad === i} shake={b.bad === i ? b.miss : 0} onPress={() => tapRight(i)} />
                ))}
              </View>
            </View>
          </ScrollView>

        </View>
      )}
      {celebrate}
    </StepShell>
  );
}

/** 짝 카드 (#lesson .tk-mc) */
function Card({ label, en, done, sel, bad, shake = 0, onPress }: { label: string; en?: boolean; done: boolean; sel?: boolean; bad?: boolean; shake?: number; onPress: () => void }) {
  // 틀리면 모든 코너와 같은 좌우 흔들림 (miss 수가 바뀔 때마다)
  const moved = useShake(shake);
  return (
    <Pressable onPress={onPress} disabled={done} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: sel, disabled: done }}>
      {({ pressed }) => (
        <Animated.View style={[done && styles.okWrap, moved]}>
          {!done && !bad && !pressed ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.mcShadow]} /> : null}
          <View style={[styles.mc, sel && !done && styles.mcSel, done && styles.mcOk, bad && styles.mcBad, (done || (pressed && !bad)) && { transform: [{ translateY: done ? 4 : 3 }] }]}>
            <PText style={[styles.mcText, en ? styles.mcEn : null]} color={done ? Colors.matchOkInk : bad ? Colors.matchBadInk : Colors.ink}>
              {label}
            </PText>
            {bad && <WrongBadge />}
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

function BankEnd({ sceneId, n, N, used, best, miss, onAgain, onDone }: { sceneId: string; n: number; N: number; used: number; best: number; miss: number; onAgain: () => void; onDone: () => void }) {
  const all = n === N;
  const [prev] = useState(() => BEST[sceneId]);
  useEffect(() => {
    if (all && (!prev || used < prev)) BEST[sceneId] = used;
  }, [all, prev, used, sceneId]);
  const head = matchHead(all, used, prev);
  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={[styles.body, styles.res]} showsVerticalScrollIndicator={false}>
        <RaceCard nDone={n} N={N} all={all} timeUp={!all} />
        <MarkStats
          items={[
            { key: 'sec', tone: 'sky', value: `${used}초`, label: '걸린 시간' },
            { key: 'run', tone: 'yellow', value: `${best}개`, label: '연속 정답' },
            { key: 'miss', tone: 'pink', value: String(miss), label: '틀린 짝' },
          ]}
        />
      </ScrollView>
      <Foot>
        {/* 결과 리액션: 레슨 짝 맞추기 결과와 같은 띠 (팔로 자리 · 제목 같아요) */}
        <FeedbackBand kind={all ? 'good' : 'bad'} en={head[0]} ko={all ? BAND_KO.good : BAND_KO.bad} />
        <View style={styles.row}>
          <PressDrop onPress={onAgain} dy={5} radius={27} inner={styles.skip} accessibilityLabel="한 번 더">
            <PText style={styles.skipText}>한 번 더</PText>
          </PressDrop>
          <View style={styles.flex}>
            <BigBtn label={sceneDoneLabel(sceneId, 'bank')} onPress={onDone} />
          </View>
        </View>
      </Foot>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24, gap: 14 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { minWidth: 62, fontFamily: Font.display, fontSize: 24, lineHeight: 30 },
  bar: { flex: 1, height: 12, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#F1EBDC', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.rosePink, borderRightWidth: 2, borderColor: Colors.ink },
  combo: { height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: Colors.ink, justifyContent: 'center' },
  comboText: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  msg: { fontFamily: Font.body800, fontSize: 13, lineHeight: 13 * 1.55, textAlign: 'center' },
  // 질문 → 짝 카드: ASK_GAP (레슨 고르기와 같아요)
  grid: { flexDirection: 'row', gap: 10, marginTop: ASK_EXTRA },
  col: { flex: 1, gap: 7 },
  mcShadow: { top: 4, bottom: -4, borderRadius: 18, backgroundColor: Colors.ink },
  okWrap: { opacity: 0.72 },
  mc: { minHeight: 56, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 18, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  mcSel: { backgroundColor: Colors.yellow },
  mcOk: { backgroundColor: Colors.matchOk, borderColor: Colors.matchOkLine },
  mcBad: { backgroundColor: Colors.matchBad, borderColor: Colors.matchBadLine, borderStyle: 'dashed' },
  mcText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 15 * 1.3, textAlign: 'center' },
  mcEn: { fontFamily: Font.display },
  res: { alignItems: 'center', gap: 8, paddingTop: 36, paddingHorizontal: 4 }, // 레슨 짝 맞추기 결과와 같은 자리 (위에서부터)
  resImg: { width: 130, height: 120 },
  rn: { fontFamily: Font.display, fontSize: 44, lineHeight: 52, letterSpacing: -1 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  star: { fontSize: 32, lineHeight: 36 },
  rs: { alignSelf: 'stretch', flexDirection: 'row', gap: 10, marginTop: 10 },
  rt: { flex: 1, alignItems: 'center', gap: 4, paddingTop: 14, paddingHorizontal: 6, paddingBottom: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18 },
  rtIc: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  rtB: { fontFamily: Font.display, fontSize: 19, lineHeight: 23 },
  rtS: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16 },
  endFb: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  endChar: { width: 88, height: 82 },
  endMsg: { flex: 1, fontFamily: Font.body800, fontSize: 15, lineHeight: 15 * 1.45 },
  row: { flexDirection: 'row', gap: 10 },
  skip: { height: 54, minWidth: 76, paddingHorizontal: 20, borderRadius: 27, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontFamily: Font.body900, fontSize: 15, lineHeight: 20 },
});
