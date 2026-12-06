import { useFinalMiss } from '@/components/lesson/feedback-band';
import { sayCard } from '@/components/lesson/voice';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useHintSteps } from '@/components/lesson/hint-steps';
import { ASK_GAP, BODY_TOP } from '@/components/lesson/lesson-ui';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { useRevealAnswer, withMark } from '@/components/ui/reveal-answer';
import { Peek, useStreakCheer } from '@/components/lesson/peek';
import { isJaText } from '@/lib/study-lang';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { ME } from '@/lib/tts';
import type { SceneWithContent } from '@/data/situation';
import type { Flow, Moment } from '@/data/situation-content';
import { useLearnPrefs } from '@/state/learn-prefs';

import { ScoreHead } from '@/components/lesson/celebrate';
import { useJaRuby } from '@/components/ui/ja-ruby';
import { Avatar, BigBtn, CHEER_BOTTOM, Drop, FeedbackFoot, Foot, Opt, PINK_INK, reactGoodFor, ResultRow, RetryFoot, SpeakRound, SUB, pick, shuffle, useSay, type OptState } from './parts';
import { GlossLine, glossScriptOf, sceneGloss } from './gloss-line';
import { jaHints } from './ja-hints';
import { useQuizLevel } from './scene-store';
import { StepShell, useSceneDoneLabel, useStepFinish } from './step-frame';

/** 장면 순간: 도착 → 요청 → 요청 → 돌발 → 마무리 (프로토타입 STEP_VIEW.flow 의 M) */
type Beat = Moment & { k: string; t?: string; twist?: string };
const beatsOf = (X: Flow): Beat[] => [
  { k: '도착', ...X.arrive },
  { k: '미션 1', ...X.mis[0] },
  { k: '미션 2', ...X.mis[1] },
  { ...X.twist, k: '돌발', twist: X.twist.k },
  { k: '미션 3', ...X.mis[2] },
];

/**
 * 장면 롤플레이 (프로토타입 STEP_VIEW.flow · v480).
 * 직원 말에 대답 고르기 — 보기 = 내 레벨 문장, 다른 순간 문장이 헷갈리는 보기.
 * 자막: Lv.0 · 1 한국어 / Lv.2 영어 / Lv.3 · 4 자막 없이 듣고(답하면 열려요). 소리 끄기면 영어 글자로 보여 줘요.
 */
export function FlowStep({ sceneId, scene }: { sceneId: string; scene: SceneWithContent }) {
  const X = scene.content.flow;
  const L = useQuizLevel();
  const M = beatsOf(X);
  const { finish, celebrate, finished } = useStepFinish(sceneId, 'flow');
  const [i, setI] = useState(0);
  const [res, setRes] = useState<boolean[]>([]);
  const cheer = useStreakCheer();
  const right = res.filter(Boolean).length;
  const end = i >= M.length;
  return (
    <StepShell sceneId={sceneId} progress={{ index: end ? M.length : Math.min(i, M.length - 1), total: M.length }} finished={finished || end} dev={{ next: () => setI(i + 1), finish: () => finish({ right, total: M.length }) }}>
      {end ? (
        <FlowEnd sceneId={sceneId} X={X} M={M} L={L} res={res} right={right} scene={scene} onDone={() => finish({ right, total: M.length })} />
      ) : (
        <BeatView
          key={i}
          X={X}
          M={M}
          i={i}
          L={L}
          scene={scene}
          onMiss={cheer.miss}
          onAnswered={(first) => {
            cheer.record(first);
            setRes((r) => [...r.slice(0, i), first]);
          }}
          onNext={() => setI(i + 1)}
        />
      )}
      {!end ? <Peek n={cheer.peek?.n ?? 0} line={cheer.peek?.line ?? null} bottom={CHEER_BOTTOM} /> : null}
      {celebrate}
    </StepShell>
  );
}

/** 위 진행 줄 (.fl-trk) */
function Track({ M, i }: { M: Beat[]; i: number }) {
  return (
    <View style={styles.trk} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {M.map((x, k) => (
        <View key={k} style={styles.trkItem}>
          <View style={[styles.trkBar, k < i && { backgroundColor: Colors.ink }, k === i && { backgroundColor: Colors.rosePink }]} />
          <PText style={styles.trkLabel} color={k === i ? Colors.ink : SUB}>
            {x.k}
          </PText>
        </View>
      ))}
    </View>
  );
}

/** 직원 말풍선 (.fl-bub · .fl-say) */
function StaffBubble({ X, en, ko, show, L, revealed }: { X: Flow; en: string; ko: string; show: boolean; L: number; revealed: boolean }) {
  const open = show || revealed;
  // 뜻: 초급은 처음부터 · 중급 · 고급은 대답한 뒤에 (일본어 중급에 직원 말 뜻이 끝까지 안 나왔어요 · 점검 2026-12-05)
  const koShown = L <= 1 || revealed;
  // 일본어는 뜻을 회색 줄 대신 낱말별 조각으로 (B-2 · 모든 일본어 뜻은 조각 모양)
  const gloss = open && koShown && isJaText(en) ? sceneGloss(en) : undefined;
  return (
    <View style={styles.bubRow}>
      <Avatar who={X.who} role={X.role} size={46} color={X.c} />
      <Drop dy={4} radius={18} style={styles.flex}>
        <View style={styles.say}>
          <PText style={styles.who} color={SUB}>
            {X.who} · {X.role}
          </PText>
          {gloss ? (
            <GlossLine sentence={en} chunks={gloss} script={glossScriptOf(L)} size={16} />
          ) : open ? (
            <PText style={styles.sayEn}>{en}</PText>
          ) : (
            <PText style={styles.sayHid}>듣고 대답해요</PText>
          )}
          {koShown && !gloss ? (
            <PText style={styles.sayKo} color={SUB}>
              {ko}
            </PText>
          ) : null}
          <View style={styles.sayBtn}>
            <SpeakRound text={en} who={X.who} />
          </View>
        </View>
      </Drop>
    </View>
  );
}

function BeatView({ onMiss, X, M, i, L, scene, onAnswered, onNext }: { X: Flow; M: Beat[]; i: number; L: number; scene: SceneWithContent; onAnswered: (first: boolean) => void; onMiss?: () => void; onNext: () => void }) {
  // 두 번 틀리면: 답은 노란 칸으로 보이니 띠에는 짧은 응원만
  const miss2 = useFinalMiss();
  const { noListen } = useLearnPrefs();
  const say = useSay();
  const m = M[i];
  const ans = m.lv[L];
  const ansKo = m.kos[L] ?? m.ko;
  // 보기마다 뜻: 오답 보기는 같은 대화의 다른 줄이라 그 줄의 뜻을 써요 (답이 나온 뒤 모든 보기에 · 사용자 요청 2026-12-04)
  const koOf = (o: string) => (o === ans ? ansKo : (() => { const b = M.find((x) => x.lv[L] === o); return b ? (b.kos[L] ?? b.ko) : undefined; })());
  // 직원 말 글자는 고급까지 보여요 (고급은 뜻 없이 영어만 · 빠르게 읽어 줘요 — 사용자 결정 2026-12-03). 글자 없는 듣기는 Lv.4 만
  const show = L <= 3 || noListen;
  const [opts] = useState(() => shuffle([ans, ...shuffle(M.filter((_, k) => k !== i).map((x) => x.lv[L])).slice(0, 2)]));
  // 일본어: 전구 힌트 — 직원 말 읽기 · 뜻 · 장면 낱말 · 문법 · 첫 마디 · 보기 읽기 (고급은 듣기라 낱말부터)
  // 화면에 이미 보이는 것(한자 읽기 · 한국어 돌발 설명)은 힌트로 다시 주지 않아요 (사용자 요청 2026-12-06)
  const annotate = useJaRuby();
  const [hints] = useState(() =>
    isJaText(ans)
      ? jaHints({
          c: scene.content, lv: L, say: m.staff[0], sayKo: m.staff[1], sayShown: show, sayKoShown: L <= 1, ans, opts,
          sayReadShown: annotate?.allRead?.(m.staff[0]) ?? false,
          optsReadShown: opts.every((o, k) => annotate?.allRead?.(o, [m.staff[0], ...opts.slice(0, k)]) ?? false),
          koShown: m.twist ? [m.twist] : [],
        })
      : [],
  );
  const { ref: optsRef, onLayout: measureOpts, gap: thumbGap, measuring, onAboveLayout } = useThumbGap();
  const steps = useHintSteps(hints, onAboveLayout, 10, 28); // 위: body gap 10 · 아래: body gap 10 + OPTS_TOP 18
  // 답 버튼 자리: 레슨 고르기와 같이 질문 → 보기 28px + 엄지 쪽 여백 (답한 뒤에도 그 자리)

  const [miss, setMiss] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [rx] = useState(() => pick(reactGoodFor(ans)));
  // 답하면 정답 칸 · 고른 칸(뜻 포함)이 아래 결과 띠에 가리지 않게 내려 줘요 (돌발 순간도 같아요)
  const { scrollRef: answerScrollRef, mark: markAnswer } = useRevealAnswer(!!done);

  useEffect(() => {
    const t = setTimeout(() => say(m.staff[0], L >= 3 ? 0.98 : 0.88, X.who), 350);
    return () => clearTimeout(t);
    // 순간마다 한 번 (key 로 새로 그려요)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (o: string) => {
    if (done) return;
    const ok = o === ans;
    // 처음 틀린 보기는 바로 들려줘요 (맞거나 두 번째로 틀리면 아래에서 정답을 내 목소리로 읽어요 — 겹쳐 끊기지 않게)
    if (!ok && !miss) sayCard(o);
    if (!ok && !miss) {
      setMiss(o);
      onMiss?.();
      sfx('wrong');
      haptic('error');
      return;
    }
    setDone(o);
    sfx(ok ? 'correct' : 'wrong');
    haptic(ok ? 'success' : 'error');
    onAnswered(ok && !miss);
    setTimeout(() => say(ans, 0.92, ME), ok ? 0 : 250);
  };
  const stateOf = (o: string): OptState => (o === miss ? 'wrong' : !done ? 'idle' : o === ans ? 'right' : o === done ? 'wrong' : 'done');
  const ok = done === ans;

  return (
    <View style={styles.flex}>
      <ScrollView ref={answerScrollRef} style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Track M={M} i={i} />
        {m.twist ? <PText style={styles.tw}>{m.twist}</PText> : null}
        <StaffBubble X={X} en={m.staff[0]} ko={m.staff[1]} show={show} L={L} revealed={!!done} />
        {/* 힌트 글은 다른 문제처럼 문제(직원 말) 바로 아래, 보기 위 */}
        {steps.cards}
        <View ref={withMark(optsRef, markAnswer('opts'))} onLayout={measureOpts} style={[styles.opts, { marginTop: OPTS_TOP + thumbGap }, measuring && styles.measuring]} accessibilityLabel="보기">
          {/* 낱말 뜻(B-2)은 답이 나온 뒤 모든 보기에 — 고르기 전에 보이면 답을 알려 줘요 (2026-12-04) */}
          {opts.map((o, k) => (
            <View key={`${k}-${o}`} ref={o === ans ? markAnswer('ans') : o === done ? markAnswer('pick') : undefined} collapsable={false}>
              <Opt label={o} sub={done ? koOf(o) : undefined} gloss={done ? sceneGloss(o) : undefined} script={glossScriptOf(L)} state={stateOf(o)} onPress={() => choose(o)} />
            </View>
          ))}
        </View>
      </ScrollView>
      {/* 힌트 전구는 다른 문제처럼 아래쪽 오른편 (틀린 뒤에도 그대로) */}
      {!done && (miss || steps.has) ? (
        <Foot>
          {steps.bulb}
          {miss ? <RetryFoot onReveal={() => choose(miss)} /> : null}
        </Foot>
      ) : null}
      {done ? (
        <Foot>
          <FeedbackFoot
            ok={ok}
            title={ok ? rx[0] : miss2[0]}
            sub={ok ? rx[1] : miss2[1]}
            say={ans}
            ko={ansKo}
            source={`${scene.title} · 상황 롤플레이`}
            next={i < M.length - 1 ? '다음' : '결과 보기'}
            onNext={() => {
              onNext();
            }}
          />
        </Foot>
      ) : null}
    </View>
  );
}

function FlowEnd({ sceneId, X, M, L, res, right, scene, onDone }: { sceneId: string; X: Flow; M: Beat[]; L: number; res: boolean[]; right: number; scene: SceneWithContent; onDone: () => void }) {
  const doneLabel = useSceneDoneLabel(sceneId, 'flow');
  const say = useSay();
  useEffect(() => {
    const t = setTimeout(() => say(X.end[0], 0.92, X.who), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Track M={M} i={M.length} />
        <StaffBubble X={X} en={X.end[0]} ko={X.end[1]} show L={L} revealed />
        <ScoreHead title="상황 롤플레이 완료!" right={right} total={M.length} style={styles.scoreTop} />
        <View style={styles.resList}>
          {M.map((x, k) => (
            <ResultRow key={k} ok={!!res[k]} head={`${x.k}${x.t ? ` · ${x.t}` : ''}`} en={x.lv[L]} ko={x.kos[L] ?? x.ko} source={`${scene.title} · 상황 롤플레이`} gloss={sceneGloss(x.lv[L])} script={glossScriptOf(L)} />
          ))}
        </View>
      </ScrollView>
      <Foot>
        <BigBtn label={doneLabel} onPress={onDone} />
      </Foot>
    </View>
  );
}

/** 질문 → 보기 = ASK_GAP (모든 문제 같아요): 본문 줄 사이 10px 에 더해요 */
const OPTS_TOP = ASK_GAP - 10;

// 위 막대 ↔ 첫 내용 간격: 모든 문제 화면 같은 BODY_TOP (스터디 맵 레슨 · 미션 익히기 · Word Bank 와 같아요 · 점검 2026-12-05)
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // 옆 여백 20: 스터디 맵 문제 화면 · 아래 버튼(Foot)과 같아요 — 보기와 아래 버튼 끝이 맞아요
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: 10 },
  trk: { flexDirection: 'row', gap: 6 },
  trkItem: { flex: 1, gap: 5 },
  trkBar: { height: 8, borderRadius: 4, backgroundColor: '#E2D9C7' },
  trkLabel: { textAlign: 'center', fontFamily: Font.body800, fontSize: 11, lineHeight: 15 },
  tw: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: PINK_INK },
  bubRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  say: { gap: 3, paddingTop: 10, paddingBottom: 12, paddingLeft: 14, paddingRight: 50, borderWidth: 2.5, borderColor: Colors.ink, borderTopLeftRadius: 4, borderTopRightRadius: 18, borderBottomRightRadius: 18, borderBottomLeftRadius: 18, backgroundColor: Colors.white },
  who: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15 },
  sayEn: { fontFamily: Font.body800, fontSize: 16, lineHeight: 16 * 1.4 },
  sayHid: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20, color: Colors.purple },
  sayKo: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  sayBtn: { position: 'absolute', top: 10, right: 10 },
  opts: { gap: 10 },
  measuring: { opacity: 0 },
  // Logan 말풍선과 결과 제목 사이 여백
  scoreTop: { marginTop: 16 },
  resList: { gap: 8 },
});
