import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { sayCard } from '@/components/lesson/voice';
import { showToast } from '@/components/ui/toast';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { BODY_GAP, BODY_TOP, GhostButton } from '@/components/lesson/lesson-ui';
import { matchHead, MatchBoard } from '@/components/lesson/match-task';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import type { SceneWithContent } from '@/data/situation';
import { levelWords } from '@/data/situation-content';

import { BigBtn, Foot, shuffle } from './parts';
import { useQuizLevel } from './scene-store';
import { StepShell, useSceneDoneLabel, useStepFinish } from './step-frame';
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
  const lang = langNameOf(bankRows[0]?.[1]);
  const { finish, celebrate, finished } = useStepFinish(sceneId, 'bank');
  const [round, setRound] = useState(0);
  const [b, setB] = useState<Board>(() => newBoard(N));
  const [left, setLeft] = useState(TIME);
  const [won, setWon] = useState<number | null>(null);
  // 시계는 첫 카드를 누를 때부터 가요 (화면이 뜨자마자 가면 보기도 전에 시간이 줄어요)
  const [started, setStarted] = useState(false);
  const wonTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (wonTimer.current) clearTimeout(wonTimer.current);
  }, []);
  const nDone = Object.keys(b.done).length;
  // 짝 카드는 질문 아래 여백을 두고 시작해요 (엄지에 가깝게) — 레슨 고르기와 같아요 (components/lesson/use-thumb-gap)
  // 다 맞히면 걸린 시간, 시간이 다 되면 30초
  // 이 단계에 짝 카드가 하나도 없으면 바로 끝 화면 (누를 게 없어 갇혀 있던 걸 막아요 · 점검 2026-12-05)
  const end = N === 0 ? { used: 0 } : won != null ? { used: won } : left <= 0 ? { used: TIME } : null;
  // 다 맞힌 뒤(결과로 넘어가기 전 0.65초)에도 시계는 멈춰요 — 그새 '시간 끝'이 먼저 뜨지 않게 (점검 2026-12-05)
  const running = end == null && started && nDone < N;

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
    sayCard(P[i]?.[0] ?? '');
    setStarted(true);
    setB((s) => ({ ...s, sel: i, bad: null, badL: null, just: null }));
  };
  const tapRight = (j: number) => {
    if (b.sel == null) {
      showToast(`왼쪽 ${lang}를 먼저 골라요`);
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
        wonTimer.current = setTimeout(() => setWon(used), 650);
      }
    } else {
      sfx('wrong');
      haptic('error');
      setB({ ...b, miss: b.miss + 1, combo: 0, bad: j, badL: b.sel, sel: null, just: null });
    }
  };

  return (
    <StepShell sceneId={sceneId} progress={{ index: N ? nDone / N : 0, total: 1 }} finished={finished || !!end} dev={{ finish: () => finish({ right: nDone, total: N }) }}>
      {end ? (
        <BankEnd key={round} sceneId={sceneId} n={nDone} N={N} used={end.used} best={b.best} miss={b.miss} onAgain={again} onDone={() => finish({ right: nDone, total: N })} />
      ) : (
        <ScrollView style={styles.flex} contentContainerStyle={styles.board} showsVerticalScrollIndicator={false}>
          {/* 스터디 맵 짝 맞추기와 같은 판 (시계 → 짝 카드) */}
          <MatchBoard
            left={left}
            total={TIME}
            combo={b.combo}
            pairs={P}
            leftOrder={b.L}
            rightOrder={b.R}
            leftState={(i) => (b.done[i] ? 'ok' : b.badL === i ? 'bad' : b.sel === i ? 'sel' : 'idle')}
            rightState={(i) => (b.done[i] ? 'ok' : b.bad === i ? 'bad' : 'idle')}
            onLeft={tapLeft}
            onRight={tapRight}
          />
        </ScrollView>
      )}
      {celebrate}
    </StepShell>
  );
}

function BankEnd({ sceneId, n, N, used, best, miss, onAgain, onDone }: { sceneId: string; n: number; N: number; used: number; best: number; miss: number; onAgain: () => void; onDone: () => void }) {
  const doneLabel = useSceneDoneLabel(sceneId, 'bank');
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
          {/* 스터디 맵 짝 맞추기 결과와 같은 흰 버튼 */}
          <GhostButton label="한 번 더" onPress={onAgain} />
          <View style={styles.flex}>
            <BigBtn label={doneLabel} onPress={onDone} />
          </View>
        </View>
      </Foot>
    </View>
  );
}

// 위 막대 ↔ 첫 내용 간격: 모든 문제 화면 같은 BODY_TOP (스터디 맵 레슨 · 미션 익히기 · Word Bank 와 같아요 · 점검 2026-12-05)
const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  // 짝 맞추기 판: 스터디 맵 문제 화면(TaskLayout)과 같은 여백
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  board: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: BODY_GAP },
  body: { paddingHorizontal: 16, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: 14 },
  res: { alignItems: 'center', gap: 8, paddingTop: 36, paddingHorizontal: 20 }, // 레슨 짝 맞추기 결과와 같은 자리 (위에서부터) · 양옆 20 (다른 카드와 같게 · 2026-12-04)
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
});
