import { useFinalMiss } from '@/components/lesson/feedback-band';
import { sayCard } from '@/components/lesson/voice';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Peek, useStreakCheer } from '@/components/lesson/peek';
import { showToast } from '@/components/ui/toast';
import { PText } from '@/components/ui/text';
import { useJaRuby } from '@/components/ui/ja-ruby';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { sceneStepKey, tierOf, type QuizLevel, type SceneWithContent } from '@/data/situation';
import { useLearnPrefs } from '@/state/learn-prefs';
import { clearPos, savePos } from '@/state/progress';

import { useHintSteps } from '@/components/lesson/hint-steps';
import { ASK_GAP, BODY_TOP, SIT_GAP, SIT_LINE, SpeakerButton } from '@/components/lesson/lesson-ui';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { useRevealAnswer, withMark } from '@/components/ui/reveal-answer';
import { isJaText } from '@/lib/study-lang';

import { GlossLine, glossScriptOf, sceneGloss } from './gloss-line';
import { jaHints } from './ja-hints';
import { optionsOf, quizItems, type QuizItem, type QuizPart } from './quiz-items';
import { ScoreHead } from '@/components/lesson/celebrate';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { BigBtn, CHEER_BOTTOM, FeedbackFoot, Foot, Opt, reactGoodFor, ResultRow, RetryFoot, SUB, pick, shuffle, useSay, type OptState } from './parts';
import { clearQuizPos, getQuizPos, saveBest, saveQuizPos, useQuizLevel, useSetQuizLevel } from './scene-store';
import { sceneDoneLabel, StepShell, useStepFinish } from './step-frame';
import { TierPick } from './tier-pick';

type Run = { lv: QuizLevel; items: QuizItem[]; order: number[]; i: number; right: number; res: (boolean | undefined)[] };

const newRun = (scene: SceneWithContent, lv: QuizLevel): Run => {
  const items = quizItems(scene.content, lv);
  return { lv, items, order: shuffle(items.map((_, k) => k)), i: 0, right: 0, res: [] };
};

/**
 * 상황 퀴즈 (프로토타입 STEP_VIEW.choice · exq). 15문제 · 고른 레벨의 방식으로.
 * 보기는 문제 바로 아래, 아래 고정 칸에는 정답 반응 + 다음 버튼 (v479). 처음 틀리면 그 보기만 지우고 한 번 더.
 * 난이도는 장면에서 고른 하 · 중 · 상 그대로 바로 시작해요 (고르기 화면 없음).
 * 결과: 맞힌 문제 · 문제별 다시 듣기 · 저장 · 하 · 중 · 상 중 하나로 다시 풀기.
 */
export function QuizStep({ sceneId, scene }: { sceneId: string; scene: SceneWithContent }) {
  const { finish, celebrate, finished } = useStepFinish(sceneId, 'exq');
  const picked = useQuizLevel();
  const setLv = useSetQuizLevel();
  // 이어서 할 때: 지금 고른 단계(초급 · 중급 · 고급)로만 만들어요 (예전에 저장된 Lv.0 · Lv.4 형식이 다시 나오지 않게) ·
  // 맞힌 수는 문제마다 남긴 결과(res)로 다시 세요 — 답한 뒤 다음을 누르기 전에 앱이 꺼지면 같은 문제를 두 번 세던 걸 막아요 (점검 2026-12-05)
  const [resumed] = useState(() => {
    const saved = getQuizPos(sceneId, picked);
    const r = newRun(scene, picked);
    return saved && saved.order.length === r.items.length ? saved : null;
  });
  const [run, setRun] = useState<Run>(() => {
    const r = newRun(scene, picked);
    if (!resumed) return r;
    const done = resumed.order.slice(0, resumed.i);
    return { ...r, order: resumed.order, i: resumed.i, res: resumed.res, right: done.filter((k) => resumed.res[k] === true).length };
  });
  const [phase, setPhase] = useState<'q' | 'result'>('q');
  const cheer = useStreakCheer();

  useEffect(() => {
    if (resumed) {
      const t = setTimeout(() => showToast(`${run.i + 1}번 문제부터 이어서 해요`), 300);
      return () => clearTimeout(t);
    }
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const N = run.items.length;

  // 문제를 넘길 때마다 멈춘 곳을 남겨요 — 그만하기 없이 앱이 꺼져도 이어서 해요
  useEffect(() => {
    if (phase !== 'q' || run.i <= 0 || run.i >= N) return;
    saveQuizPos(sceneId, { i: run.i, right: run.right, order: run.order, res: run.res, lv: run.lv });
    savePos(sceneStepKey(sceneId, 'exq', run.lv), run.i, N);
  }, [phase, run, N, sceneId]);

  const start = (lv: QuizLevel) => {
    clearQuizPos(sceneId, lv);
    clearPos(sceneStepKey(sceneId, 'exq', lv));
    setRun(newRun(scene, lv));
    setPhase('q');
  };

  // 그만할 때 멈춘 곳 저장 (프로토타입 saveStepPos)
  const [answered, setAnswered] = useState(false);
  const onQuit = () => {
    if (phase !== 'q') return;
    const i = answered ? run.i + 1 : run.i;
    if (i <= 0 || i >= N) return;
    saveQuizPos(sceneId, { i, right: run.right, order: run.order, res: run.res, lv: run.lv });
    savePos(sceneStepKey(sceneId, 'exq', run.lv), i, N);
    showToast(`${i}/${N} 저장했어요`);
  };

  // 결과 화면에선 막대를 끝까지 (숫자는 15/15 그대로 · 막대만 80%에서 멈춰 보였어요 · 점검 2026-12-05)
  const index = phase === 'q' ? run.i : N;
  return (
    <StepShell saves sceneId={sceneId} progress={{ index, total: N }} title="상황 퀴즈" finished={finished || phase === 'result'} onQuit={onQuit} dev={{ finish: () => finish({ right: run.right, total: N }) }}>
      {phase === 'q' ? (
        <Question
          key={`${run.lv}-${run.i}`}
          scene={scene}
          item={run.items[run.order[run.i]]}
          lv={run.lv}
          last={run.i >= N - 1}
          onMiss={cheer.miss}
          onAnswered={(first) => {
            setAnswered(true);
            cheer.record(first);
            setRun((r) => {
              const res = [...r.res];
              res[r.order[r.i]] = first;
              return { ...r, right: r.right + (first ? 1 : 0), res };
            });
          }}
          onNext={() => {
            setAnswered(false);
            if (run.i + 1 >= N) {
              saveBest(sceneId, run.lv, run.right);
              clearQuizPos(sceneId, run.lv);
              // 퀘스트 화면의 '이어서 14/15' 도 지워요 (결과까지 왔으면 이어서 할 게 없어요)
              clearPos(sceneStepKey(sceneId, 'exq', run.lv));
              setPhase('result');
            } else setRun((r) => ({ ...r, i: r.i + 1 }));
          }}
        />
      ) : (
        <Result
          sceneId={sceneId}
          scene={scene}
          run={run}
          onAgain={(lv) => {
            setLv(lv);
            start(lv);
            showToast(`${tierOf(lv).name} 난이도로 같은 상황을 다시 풀어요`);
          }}
          onDone={() => finish({ right: run.right, total: N })}
        />
      )}
      {phase === 'q' ? <Peek n={cheer.peek?.n ?? 0} line={cheer.peek?.line ?? null} bottom={CHEER_BOTTOM} /> : null}
      {celebrate}
    </StepShell>
  );
}

/* ---------- 문제 한 개 ---------- */
function Question({ onMiss, scene, item, lv, last, onAnswered, onNext }: { scene: SceneWithContent; item: QuizItem; lv: QuizLevel; last: boolean; onAnswered: (first: boolean) => void; onMiss?: () => void; onNext: () => void }) {
  // 두 번 틀리면: 답은 노란 칸으로 보이니 띠에는 짧은 응원만
  const miss2 = useFinalMiss();
  const say = useSay();
  // 일본어 초급(히라가나): 보이는 모양이 같은 보기는 하나만
  const annotate = useJaRuby();
  const [opts] = useState(() => optionsOf(item, annotate?.kana ? annotate : undefined));
  // 일본어: 전구를 누를 때마다 다른 힌트 (읽기 · 뜻 · 낱말 · 문법 · 첫 마디 · 보기 읽기)
  // 화면에 이미 보이는 것(한자 읽기 · 한국어 상황 설명)은 힌트로 다시 주지 않아요 (사용자 요청 2026-12-06)
  const [hints] = useState(() => (isJaText(item.ans) ? jaHints({ c: scene.content, lv, ans: item.ans, opts, ...quizSay(item), ...shownOf(item, opts, annotate), blank: item.q?.k === 'blank' }) : []));
  const { ref: optsRef, onLayout: measureOpts, gap: thumbGap, measuring, onAboveLayout } = useThumbGap();
  const steps = useHintSteps(hints, onAboveLayout, 14, 24); // 위: 문제 칸 marginBottom 4 + body gap 10 · 아래: body gap 10 + OPTS_TOP 14
  // 답 버튼 자리: 레슨 고르기와 같이 질문 → 보기 28px + 엄지 쪽 여백 (답한 뒤에도 그 자리)

  const [miss, setMiss] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [rx] = useState(() => pick(reactGoodFor(item.ans)));
  // 답하면 정답 칸 · 고른 칸 · 해설이 아래 결과 띠에 가리지 않게 내려 줘요
  const { scrollRef: answerScrollRef, mark: markAnswer } = useRevealAnswer(!!done);

  useEffect(() => {
    if (!item.auto) return;
    // 직원 말은 이 장면 직원 목소리로 (공항 체크인 = Logan · Daniel 목소리 — 스터디 맵 인물 목소리와 같아요 · 2026-12-03)
    const t = setTimeout(() => say(item.auto ?? '', 0.92, scene.content.flow.who), 300);
    return () => clearTimeout(t);
    // 문제가 바뀔 때 한 번 (key 로 새로 그려요)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (o: string) => {
    if (done) return;
    // 누른 보기를 바로 들려줘요 (영어 · 일본어 보기만 · 한국어 뜻 보기는 조용히)
    sayCard(o);
    const ok = o === item.ans;
    if (!ok && !miss) {
      // 처음 틀리면 그 보기만 지우고 한 번 더 (oopsPop)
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
  };

  const stateOf = (o: string): OptState => {
    if (o === miss) return 'wrong';
    if (!done) return 'idle';
    if (o === item.ans) return 'right';
    if (o === done) return 'wrong';
    return 'done';
  };
  const ok = done === item.ans;
  return (
    <View style={styles.flex}>
      <ScrollView ref={answerScrollRef} style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* 문제 위 회색 안내 줄은 뺐어요 — 스터디 맵 고르기와 같게 (사용자 결정 2026-12-03) */}
        {/* 문제는 스터디 맵 고르기처럼 칸 없이 글자로 · 빈칸 문장 · 상황 설명만 흰 문장 칸에 */}
        <View style={styles.qc}>
          <View style={styles.qcTop}>
            <Part part={item.top} top revealed={!!done} />
          </View>
          {/* 직원 말풍선은 흰 칸 없이 그대로 (어느 레벨이든 · 사용자 결정 2026-12-09) — 빈칸 문장 · 상황 설명만 흰 칸 */}
          {item.q?.k === 'bubble' ? (
            <View style={styles.qcTop}>
              <Part part={item.q} revealed={!!done} />
            </View>
          ) : item.q ? (
            <View style={styles.qcQ}>
              <Part part={item.q} fill={done ? { word: done, ok } : undefined} revealed={!!done} />
            </View>
          ) : null}
        </View>
        {/* 힌트 글은 다른 문제처럼 문제 칸 바로 아래, 보기 위 */}
        {steps.cards}
        <View ref={withMark(optsRef, markAnswer('opts'))} onLayout={measureOpts} style={[styles.opts, { marginTop: OPTS_TOP + thumbGap }, measuring && styles.measuring]} accessibilityLabel="보기">
          {opts.map((o, k) => (
            // 문제를 끝내면 모든 보기에 뜻 (답하기 전엔 안 보여요 — 정답 힌트가 되니까).
            // 일본어는 문장 · 빈칸 낱말 모두 낱말별 뜻 B-2 (우리 통일 · 2026-12-04) · 영어는 아래 회색 뜻 줄 그대로
            <View key={`${k}-${o}`} ref={o === item.ans ? markAnswer('ans') : o === done ? markAnswer('pick') : undefined} collapsable={false}>
              <Opt label={o} sub={done ? item.optKo?.[o] : undefined} gloss={done ? sceneGloss(o, item.mk[0]) : undefined} script={glossScriptOf(lv)} state={stateOf(o)} onPress={() => choose(o)} />
            </View>
          ))}
        </View>
        {done && item.tip ? (
          // 설명은 스터디 맵 고르기 해설처럼 흰 카드 · 이름표 없이 (사용자 결정 2026-12-03)
          <View ref={markAnswer('tip')} style={styles.tip}>
            <PText style={styles.tipS}>{item.tip}</PText>
          </View>
        ) : null}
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
            say={item.mk[0]}
            ko={item.mk[1]}
            source={`${scene.title} · 상황 퀴즈`}
            next={last ? '결과 보기' : '다음'}
            onNext={() => {
              onNext();
            }}
          />
        </Foot>
      ) : null}
    </View>
  );
}

/** 힌트에 쓸 문제 속 일본어: 상대의 말 (Lv.4 는 글자 없이) 또는 빈칸 문장 */
/** 문제 화면에 이미 보이는 것: 일본어 글(위 칸 → 보기 순서로 그려요)의 한자 읽기가 다 달리는지 · 한국어 글 */
function shownOf(item: QuizItem, opts: string[], annotate: ReturnType<typeof useJaRuby>) {
  const drawn: string[] = [];
  const koShown: string[] = [];
  let sayReadShown = true;
  for (const p of [item.top, item.q]) {
    if (!p) continue;
    if (p.k === 'bubble') {
      if (p.hide) continue;
      sayReadShown = sayReadShown && (annotate?.allRead?.(p.line, [...drawn]) ?? false);
      drawn.push(p.line);
    } else if (p.k === 'blank') {
      for (const t of [p.before, p.after].filter(Boolean)) {
        sayReadShown = sayReadShown && (annotate?.allRead?.(t, [...drawn]) ?? false);
        drawn.push(t);
      }
    } else koShown.push(p.text);
  }
  const optsReadShown = opts.every((o, k) => annotate?.allRead?.(o, [...drawn, ...opts.slice(0, k)]) ?? false);
  return { sayReadShown, optsReadShown, koShown };
}

function quizSay(item: QuizItem) {
  const parts = [item.top, item.q];
  const bub = parts.find((p) => p?.k === 'bubble');
  if (bub?.k === 'bubble') return { say: bub.line, sayShown: !bub.hide };
  const blank = parts.find((p) => p?.k === 'blank');
  if (blank?.k === 'blank') return { say: `${blank.before}＿＿${blank.after}`, sayShown: true, sayIsQuestion: true };
  return {};
}

/** 문제 칸 하나 (.sq-word · .st-prompt · .sq-ctx · 빈칸 문장 · 말풍선) */
function Part({ part, top, fill, revealed = false }: { part: QuizPart; top?: boolean; fill?: { word: string; ok: boolean }; revealed?: boolean }) {
  const { noListen } = useLearnPrefs();
  const say = useSay();
  const rubyCtx = useJaRuby();
  const ja = rubyCtx != null;
  const script = rubyCtx?.kana ? 'kana' : 'kanji';
  switch (part.k) {
    case 'word':
      return <PText style={styles.word}>{part.text}</PText>;
    case 'prompt':
      return <PText style={styles.prompt}>{part.text}</PText>;
    case 'ctx':
      return (
        <PText style={top ? styles.ctx : [styles.ctxSub, styles.center]} color={top ? Colors.ink : SUB}>
          {part.text}
        </PText>
      );
    case 'blank':
      // 일본어 장면: 앞뒤 글을 어절마다 따로 그려요 — 한 글(PText)에 빈칸과 섞이면 요미가나 · 초급 히라가나가 안 붙어 한자가 그대로 남았어요 (2026-12-03)
      if (ja)
        return (
          <View style={styles.blankRow}>
            {part.before.split(/\s+/).filter(Boolean).map((w, i) => (
              <PText key={`b${i}`} style={styles.blankLine}>
                {w}
              </PText>
            ))}
            {fill ? (
              <PText style={[styles.blankLine, styles.fill, fill.ok ? styles.fillOk : styles.fillBad]} color={fill.ok ? Colors.ink : Colors.matchBadInk}>
                {fill.word}
              </PText>
            ) : (
              <View style={styles.blk} />
            )}
            {part.after.split(/\s+/).filter(Boolean).map((w, i) => (
              <PText key={`a${i}`} style={styles.blankLine}>
                {w}
              </PText>
            ))}
          </View>
        );
      return (
        <PText style={[styles.blankLine, styles.center]}>
          {part.before}
          {/* 답하면 고른 말이 빈칸에 들어가요 — 맞으면 노란 칸, 틀리면 빨간 칸 */}
          {fill ? (
            <PText style={[styles.fill, fill.ok ? styles.fillOk : styles.fillBad]} color={fill.ok ? Colors.ink : Colors.matchBadInk}>
              {` ${fill.word} `}
            </PText>
          ) : (
            <View style={styles.blk} />
          )}
          {part.after}
        </PText>
      );
    case 'bubble': {
      const gloss = revealed && isJaText(part.line) ? sceneGloss(part.line) : undefined;
      // Lv.4: 글자 없이 듣기만 (답한 뒤에도 그대로) — 소리를 끄면 상대의 말을 글로 보여 줘요 (정답이 아니라 질문이라서)
      const hidden = part.hide && !noListen;
      return (
        <View style={[styles.bub, noListen && styles.bubNoSpk]}>
          <PText style={styles.bubWho} color={SUB}>
            {part.who}
          </PText>
          {hidden ? (
            <PText style={styles.bubHid} color={SUB}>
              듣고 답해요 · 스피커를 눌러 다시 들어요
            </PText>
          ) : revealed && gloss ? (
            // 대답한 뒤: 일본어는 낱말별 뜻 조각 (롤플레이 · 미션 대화와 같은 규칙 · 사용자 요청 2026-12-05)
            <GlossLine sentence={part.line} chunks={gloss} script={script} size={15} />
          ) : (
            <>
              <PText style={styles.bubLine}>{part.line}</PText>
              {/* 대답한 뒤: 영어는 회색 뜻 한 줄 */}
              {revealed && part.ko ? (
                <PText style={styles.bubKo} color={SUB}>
                  {part.ko}
                </PText>
              ) : null}
            </>
          )}
          {!noListen ? (
            <View style={styles.sqSpk}>
              <SpeakerButton onPress={() => say(part.line, 0.92, part.voice ?? part.who)} label="다시 듣기" />
            </View>
          ) : null}
        </View>
      );
    }
  }
}

/* ---------- 결과 ---------- */
function Result({ sceneId, scene, run, onAgain, onDone }: { sceneId: string; scene: SceneWithContent; run: Run; onAgain: (lv: QuizLevel) => void; onDone: () => void }) {
  const N = run.items.length;
  const source = `${scene.title} · 상황 퀴즈`;
  const [ask, setAsk] = useState<QuizLevel | null>(null);
  // 닫히는 동안에도 같은 제목 — 닫자마자 제목이 비면 카드가 줄어들며 팔로 · 버튼이 차례로 내려가 보였어요
  const [shownLv, setShownLv] = useState<QuizLevel>(run.lv);
  const openAsk = (lv: QuizLevel) => {
    setShownLv(lv);
    setAsk(lv);
  };
  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={[styles.body, styles.resBody]} showsVerticalScrollIndicator={false}>
        <ScoreHead title="상황 퀴즈 완료!" right={run.right} total={N} note={run.right === N ? '하나도 안 틀렸어요!' : '틀린 문제는 아래에서 다시 들어 보세요.'} />
        <View style={styles.resList}>
          {run.order.map((k, i) => {
            const it = run.items[k];
            // 위 한 줄에 문제 번호 (결과 줄은 맞음/틀림 · 제목 · 듣기 · 저장이 한 줄 — 제목이 없으면 가운데가 비어 보여요)
            return <ResultRow key={k} head={`문제 ${i + 1}`} ok={run.res[k] === true} en={it.mk[0]} ko={it.mk[1]} source={source} gloss={sceneGloss(it.mk[0])} script={glossScriptOf(run.lv)} />;
          })}
        </View>
      </ScrollView>
      <Foot>
        {/* 하 · 중 · 상 중 하나로 같은 상황 다시 풀기 (지금 난이도가 노랑) */}
        <View style={styles.again}>
          <PText style={styles.againText}>다시 풀기</PText>
          <TierPick value={run.lv} onPick={(t) => openAsk(t.lv)} />
        </View>
        <BigBtn label={sceneDoneLabel(sceneId, 'exq', run.lv)} onPress={onDone} />
      </Foot>
      {/* 난이도를 누르면 바로 시작하지 않고 한 번 물어요 (수정 메모 3 #72 · 그만할까요? 와 같은 아래 카드) */}
      <LessonModal
        open={ask != null}
        img="yellow"
        title={`${tierOf(shownLv).name} 도전하기`}
        desc="같은 상황을 처음부터 다시 풀어요"
        yes="시작하기"
        no="취소"
        onYes={() => {
          const lv = ask;
          setAsk(null);
          if (lv != null) onAgain(lv);
        }}
        onNo={() => setAsk(null)}
        onDim={() => setAsk(null)}
      />
    </View>
  );
}

/** 질문 → 보기 = ASK_GAP (모든 문제 같아요): 본문 줄 사이 14px 에 더해요 */
const OPTS_TOP = ASK_GAP - 14;

// 위 막대 ↔ 첫 내용 간격: 모든 문제 화면 같은 BODY_TOP (스터디 맵 레슨 · 미션 익히기 · Word Bank 와 같아요 · 점검 2026-12-05)
const styles = StyleSheet.create({
  bubKo: { marginTop: 3, fontFamily: Font.body600, fontSize: 12.5, lineHeight: 18 },
  flex: { flex: 1 },
  // 옆 여백 20: 스터디 맵 문제 화면 · 아래 버튼(Foot)과 같아요 — 보기와 아래 버튼 끝이 맞아요
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: 10 },
  resBody: { paddingTop: BODY_TOP },
  // 문제는 위 막대 아래 BODY_TOP 에서 바로 — 다른 단계 · 스터디 맵 고르기와 같게 (전엔 14 더 내려와 있었어요 · 간격 점검 2026-12-07)
  qc: { gap: SIT_GAP, marginBottom: 4 },
  qcTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  // 문장 칸: 스터디 맵 예문 카드(lesson/pick-task exCard)와 같은 흰 칸 · 가운데 글자
  qcQ: { paddingVertical: 12, paddingHorizontal: 18, borderRadius: 16, backgroundColor: Colors.white },
  center: { textAlign: 'center' },
  // 글자 크기는 스터디 맵과 같게: 낱말 23 · 문제 22 (사용자 결정 2026-12-03)
  word: { flex: 1, fontFamily: Font.body900, fontSize: 23, lineHeight: 30, letterSpacing: -0.3 },
  prompt: { flex: 1, fontFamily: Font.body900, fontSize: 22, lineHeight: 30, letterSpacing: -0.3 },
  ctx: { flex: 1, ...SIT_LINE },
  ctxSub: { fontFamily: Font.body700, fontSize: 13, lineHeight: 13 * 1.5 },
  blankLine: { fontFamily: Font.body800, fontSize: 16, lineHeight: 16 * 1.6 },
  blankRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'center', columnGap: 5, rowGap: 2 },
  blk: { width: 64, height: 18, borderBottomWidth: 3, borderColor: Colors.ink },
  fill: { fontFamily: Font.body900 },
  fillOk: { backgroundColor: Colors.yellow },
  fillBad: { backgroundColor: Colors.matchBad },
  bub: { flex: 1, gap: 2, paddingVertical: 10, paddingLeft: 14, paddingRight: 44, borderWidth: 2, borderColor: Colors.ink, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4, backgroundColor: '#F3EEFF' },
  bubNoSpk: { paddingRight: 14 },
  bubWho: { fontFamily: Font.display, fontSize: 10, lineHeight: 14, letterSpacing: 0.6 },
  bubLine: { fontFamily: Font.body800, fontSize: 16, lineHeight: 16 * 1.4 },
  bubHid: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  // 듣기 버튼: 칸 안 오른쪽 · 세로 가운데 (top '50%' + 음수 margin 은 폰에서 칸 위로 삐져나와서 위아래를 채워 가운데로 · 2026-12-04)
  sqSpk: { position: 'absolute', right: 8, top: 0, bottom: 0, justifyContent: 'center' },
  opts: { gap: 10 },
  measuring: { opacity: 0 },
  tip: { marginTop: 16, borderRadius: 16, backgroundColor: Colors.white, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center' },
  tipS: { fontFamily: Font.body800, fontSize: 14, lineHeight: 14 * 1.45, textAlign: 'center' },
  resList: { gap: 8 },
  again: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 4 },
  againText: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
});
