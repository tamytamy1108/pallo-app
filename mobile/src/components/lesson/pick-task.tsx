import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { BAND_KO, FeedbackBand, useFinalMiss } from '@/components/lesson/feedback-band';
import { ASK_EXTRA, BulbButton, FadeUp, L, SpeakerButton, YellowButton } from '@/components/lesson/lesson-ui';
import { Shake } from '@/components/lesson/shake';
import { TaskLayout, useTask } from '@/components/lesson/task-layout';
import { say } from '@/components/lesson/voice';
import { speakLater } from '@/lib/tts';
import { WordHead } from '@/components/lesson/word-head';
import { PText, stripRuby } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { GOOD_REACTIONS, pickOne, type PickTask as Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { getStepData, setStepData } from '@/state/progress';
import { shuffled } from '@/lib/words';
import { getStudyLang, hasJapanese } from '@/lib/study-lang';
import { Prompt } from '@/components/lesson/prompt';
import { useHintSteps } from '@/components/lesson/hint-steps';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { useRevealAnswer, withMark } from '@/components/ui/reveal-answer';


/**
 * 고르기 (프로토타입 TKV.pick): O/X · 듣고 고르기 · 빈칸 · 제한 시간.
 * 처음 틀리면 그 보기만 지우고 '아깝다!' 말풍선 + 'Not quite! 한 번 더', 두 번째도 틀리면 정답 보기가 노랗게 바뀌고 읽어 줘요.
 * 정답 · 오답 모양은 Lv.3·4 고르기와 같아요 (정답 노란 칸 · 'You got it!' 류 + '정답이에요' · [다음] / 오답 빨간 점선 + 흔들림).
 * 소리 끄기면 듣고 고르기 대신 글자 보고 고르기(readAlt)로 바꿔요.
 */
export function PickTask({ task: t0, fromSpeak = false }: { task: Task; fromSpeak?: boolean }) {
  const { mark, next, goLabel, soundOff, oneTry } = useTask();
  // 답 버튼은 질문 아래 여백을 두고 시작해요 (엄지에 가깝게 · 답한 뒤에도 그 자리) — components/lesson/use-thumb-gap

  const t: Task = t0.play && t0.readAlt && soundOff ? { ...t0.readAlt, type: 'pick' } : t0;
  const P = t.opts;
  const [order] = useState(() => (t.ox ? P.map((_, i) => i) : shuffled(P.length)));
  const [sel, setSel] = useState<number | null>(null);
  const [miss, setMiss] = useState<number[]>([]);
  const [rx] = useState(() => pickOne(GOOD_REACTIONS));
  // 두 번 틀리면: 답은 노란 칸으로 보이니 띠에는 짧은 응원만
  const miss2 = useFinalMiss();
  const [hintOn, setHintOn] = useState(false);
  const done = sel != null;
  // 답하면 정답 칸 · 고른 칸 · 보기 아래 예문 · 해설 카드가 아래 결과 띠에 가리지 않게 내려가요 (정답 칸이 위로 밀려나지 않게 · 2026-12-04)
  const reveal = useRevealAnswer(done);
  const right = done && (t.ans < 0 ? sel >= 0 : sel === t.ans);

  // 듣고 고르기: 처음 한 번 들려줘요 (글로는 안 보여 줘요)
  useEffect(() => {
    if (!t.play || soundOff) return;
    const tm = setTimeout(() => say(t.play ?? '', 0.85), 300);
    return () => clearTimeout(tm);
  }, [t.play, soundOff]);

  const pick = (k: number) => {
    const ok = t.ans < 0 || k === t.ans;
    if (!ok && !miss.length && !oneTry) {
      setMiss([k]);
      // 아래 띠('Not quite! 한 번 더 해 봐요')가 같은 말을 해서 보라 팔로 말풍선은 띄우지 않아요 (같은 응원이 두 번 겹치지 않게 · 2026-12-02)
      sfx('wrong');
      haptic('error');
      return;
    }
    setSel(k);
    if (t.save) {
      const a = getStepData<string[]>(t.save.key) ?? [];
      a[t.save.qi] = P[k];
      setStepData(t.save.key, a);
    }
    // 점수는 처음 고른 답으로: 한 번 틀린 뒤 맞히면 정답 칸은 노랗게 보이지만 '맞힌 문제'로 세지 않아요
    if (t.ans >= 0) mark(ok && !miss.length);
    sfx(ok ? 'correct' : 'wrong');
    haptic(ok ? 'success' : 'error');
    // 정답 보기를 읽어요 (그사이 [다음]을 누르면 읽지 않아요 · 한국어 뜻 보기는 lib/tts 가 읽지 않아요)
    if (!ok && t.ans >= 0) speakLater(() => say(P[t.ans]), P[t.ans].split(/\s+/).length * 110 + 450);
  };

  const label = goLabel;
  // 전구 힌트는 다른 레벨처럼 아래쪽 오른편에
  // 여러 가지 힌트(hints)가 있으면 같은 자리 전구가 하나씩 열어요
  const { ref: optsRef, onLayout: measureOpts, gap: thumbGap, measuring, onAboveLayout } = useThumbGap();
  const steps = useHintSteps(t.hints, onAboveLayout, 8, 28); // 위: card gap 8 · 아래: body gap 14 + opts ASK_EXTRA 14
  const bulb = done ? null : steps.has ? (
    steps.bulb
  ) : t.hint ? (
    <View style={styles.bulbRow}>
      <BulbButton on={hintOn} onPress={() => setHintOn(!hintOn)} label="힌트 · 고르는 법" />
    </View>
  ) : null;
  const foot = done ? (
    <FeedbackBand kind={right ? 'good' : 'bad'} en={right ? rx[0] : miss2[0]} ko={right ? BAND_KO.good : miss2[1]} soundOff={soundOff}>
      <YellowButton label={label} onPress={next} />
    </FeedbackBand>
  ) : miss.length ? (
    <>
      {bulb}
      <FeedbackBand kind="retry" en="Not quite!" ko={BAND_KO.retry} />
    </>
  ) : fromSpeak ? (
    <>
      {bulb}
    </>
  ) : (
    bulb
  );

  return (
    <TaskLayout foot={foot} scrollRef={reveal.scrollRef}>
      {t.head ? <WordHead title={t.head.pattern} meaning={t.head.meaning} hl={t.head.short === t.head.pattern ? 'all' : Math.max(0, t.head.pattern.indexOf(' + '))} label={`${t.head.kicker}. ${t.head.pattern}, ${t.head.meaning}`} /> : null}
      {t.head && t.hint && hintOn && !done ? (
        <View style={styles.hint}>
          <PText style={styles.hintText}>{t.hint}</PText>
        </View>
      ) : null}
      {t.q ? (
        <View style={styles.card}>
          {t.q.en ? (
            <View style={styles.sentRow}>
              <PText style={StyleSheet.flatten([styles.sent, styles.flex])}>{t.q.en}</PText>
              {!soundOff && !t.play && !t.noSay && getStudyLang() === 'ja' && hasJapanese(t.q.en) ? <SpeakerButton onPress={() => say(t.q?.en ?? '', 0.85)} size={40} tone="sky" /> : null}
            </View>
          ) : null}
          {t.q.ko ? <Prompt text={t.q.ko} /> : null}
          {steps.cards}
          {t.hint && hintOn && !done ? (
            <View style={styles.hint}>
              <PText style={styles.hintText}>{t.hint}</PText>
            </View>
          ) : null}
        </View>
      ) : null}
      {/* 듣고 고르기: 다른 고르기 문제처럼 위 왼쪽 질문 줄 — 문장 자리에 듣기 버튼 + 질문 */}
      {t.play && !soundOff && !t.q ? (
        <View style={styles.card}>
          <View style={styles.listenRow}>
            <PText style={StyleSheet.flatten([styles.sent, styles.flex])}>{t.label ?? ''}</PText>
            <SpeakerButton onPress={() => say(t.play ?? '', 0.85)} size={40} tone="sky" label="다시 듣기" />
          </View>
          {t.hint && hintOn && !done ? (
            <View style={styles.hint}>
              <PText style={styles.hintText}>{t.hint}</PText>
            </View>
          ) : null}
        </View>
      ) : null}
      <View ref={withMark(optsRef, reveal.mark('opts'))} onLayout={measureOpts} style={StyleSheet.flatten([t.ox ? styles.ox : styles.opts, thumbGap ? { marginTop: ASK_EXTRA + thumbGap } : null, measuring && styles.measuring])}>
        {order.map((i) => {
          const isRight = done && (i === t.ans || (t.ans < 0 && i === sel));
          const isWrong = (done && i === sel && !right) || miss.includes(i);
          return (
            <Pressable key={i} onPress={() => pick(i)} disabled={done || miss.includes(i)} accessibilityRole="button" accessibilityLabel={stripRuby(P[i])} style={t.ox ? styles.flex : undefined}>
              {({ pressed }) => (
                <Shake on={isWrong}>
                  <View ref={isRight ? reveal.mark('ans') : done && i === sel ? reveal.mark('pick') : undefined} collapsable={false} style={StyleSheet.flatten([styles.opt, t.ox && styles.optOx, isRight && styles.optRight, isWrong && styles.optWrong, pressed && styles.optDown])}>
                    <PText style={t.ox ? styles.oxText : styles.optText} color={isWrong ? L.noInk : Colors.ink}>
                      {P[i]}
                    </PText>
                  </View>
                </Shake>
              )}
            </Pressable>
          );
        })}
      </View>
      {done && t.explainEx ? (
        <View ref={reveal.mark('tip')} collapsable={false}>
          <ExCard ex={t.explainEx} />
        </View>
      ) : null}
      {/* 해설은 띠가 아니라 보기 바로 아래 카드로 (Lv.0 예문 카드와 같은 자리 · 모양) */}
      {done && t.explain && !t.explainEx ? (
        <View ref={reveal.mark('tip')} collapsable={false}>
          <ExplainCard text={t.explain} />
        </View>
      ) : null}
    </TaskLayout>
  );
}

/** 답을 고른 뒤 보기 바로 아래 해설 카드 (예문 카드와 같은 모양): 영어 줄 · 한국어 줄 — Lv.3 · 4 고르기도 같이 써요 */
export function ExplainCard({ text }: { text: string }) {
  const [en, ...rest] = text.split('\n');
  return (
    <FadeUp delay={120}>
      <View style={styles.exCard} accessible accessibilityLabel={`해설 · ${text}`}>
        <PText style={styles.exKo}>{en}</PText>
        {rest.length ? (
          <PText style={styles.exKo} color={Colors.inkSub}>
            {rest.join(' ')}
          </PText>
        ) : null}
      </View>
    </FadeUp>
  );
}

/** 예문 카드 (흰 바탕 · 가운데 · 그 단어 · 표현만 노랑 형광펜 + 해석) — Lv.3 · 4 KEYWORDS 예문 · 빈칸 해설도 같이 써요 */
export function ExCard({ ex }: { ex: NonNullable<Task['explainEx']> }) {
  return (
    <FadeUp delay={120}>
      <View style={styles.exCard} accessible accessibilityLabel={`예문 · ${ex.pre}${ex.hl}${ex.post}${ex.ko ? ` · ${ex.ko}` : ''}`}>
      <PText style={styles.exEn}>
        {ex.pre}
        <PText style={[styles.exEn, styles.exHl]}>{ex.hl}</PText>
        {ex.post}
      </PText>
      {ex.ko ? (
        <PText style={styles.exKo} color={Colors.inkSub}>
          {ex.ko}
        </PText>
      ) : null}
      </View>
    </FadeUp>
  );
}

const styles = StyleSheet.create({
  // 보기 단추와 헷갈리지 않게 테두리 없이 흰 바탕 · '예문' · '해설' 이름표는 없어요 (모양만으로 알아봐요 · 사용자 결정 2026-12-01)
  exCard: { marginTop: 16, borderRadius: 16, backgroundColor: Colors.white, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 18, alignItems: 'center' },
  exEn: { fontFamily: Font.body900, fontSize: 20, lineHeight: 28, color: Colors.ink, textAlign: 'center' },
  exHl: { backgroundColor: Colors.yellow },
  exKo: { marginTop: 2, fontFamily: Font.body700, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  flex: { flex: 1 },
  card: { gap: 8 },
  cardh: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  bulbRow: { alignItems: 'flex-end', marginBottom: 10 },
  hint: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#FFF4B8' },
  hintText: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 21 },
  sent: { fontFamily: Font.display, fontSize: 22, lineHeight: 30 },
  listenRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  measuring: { opacity: 0 },
  sentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  // 질문 → 보기: ASK_GAP (모든 레벨 같아요)
  opts: { gap: 10, marginTop: ASK_EXTRA },
  ox: { flexDirection: 'row', gap: 12, marginTop: ASK_EXTRA },
  opt: { minHeight: 54, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2.5, borderColor: Colors.ink, borderBottomWidth: 6, backgroundColor: Colors.white, justifyContent: 'center' },
  optOx: { minHeight: 96, alignItems: 'center' },
  optDown: { borderBottomWidth: 2.5, marginTop: 3.5 },
  optRight: { backgroundColor: Colors.yellow, borderBottomWidth: 2.5, marginTop: 3.5 },
  optWrong: { backgroundColor: L.noBg, borderColor: L.noRed, borderStyle: 'dashed', borderBottomWidth: 2.5, marginTop: 3.5 },
  optText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  oxText: { fontFamily: Font.display, fontSize: 34, lineHeight: 42 },
});
