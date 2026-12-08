import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AskBubble } from '@/components/lesson/bubbles';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { ASK_EXTRA, SpeakerButton, TaskMsg, YellowButton } from '@/components/lesson/lesson-ui';
import { TaskLayout, useTask } from '@/components/lesson/task-layout';
import { say } from '@/components/lesson/voice';
import { speakLater } from '@/lib/tts';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { AnswerCards, makeWordBank, WordBank, wordBankText } from '@/components/lesson/word-bank';
import { Font } from '@/constants/fonts';
import { GOOD_REACTIONS, pickOne, type BuildTask as Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { normalize } from '@/lib/words';
import { getStudyLang } from '@/lib/study-lang';
import { Prompt } from '@/components/lesson/prompt';

/**
 * 단어 카드로 문장 만들기 (프로토타입 TKV.build): 정답 단어 + 헷갈리는 단어 2개.
 * 처음 틀리면 'Not quite!' + 맞은 앞부분만 남기고 한 번 더, 두 번째도 틀리면 정답 문장이 단어 카드로 날아와 맞춰지고 읽어 줘요.
 */
export function BuildTask({ task }: { task: Task }) {
  const { mark, next, soundOff, goLabel, oneTry } = useTask();
  const [wb, setWb] = useState(() => makeWordBank(task.en, task.pool, 2));
  const [tries, setTries] = useState(0);
  const [kept, setKept] = useState(0);
  const [result, setResult] = useState<null | { ok: boolean; rx: [string, string] }>(null);
  const text = wordBankText(wb);
  const { ref: thumbRef, onLayout: thumbLayout, gap: thumbGap, measuring: thumbMeasuring, onAboveLayout } = useThumbGap();
  // 앞사람 대사(대화문 마지막 대사 만들기)는 처음에 한 번 읽어 줘요
  useEffect(() => {
    const c = task.ctx;
    if (!c || soundOff) return;
    const t = setTimeout(() => say(c.en, 0.92, c.who), 380);
    return () => clearTimeout(t);
  }, [task.ctx, soundOff]);

  const check = () => {
    const ok = normalize(text) === normalize(task.en);
    if (!ok && !tries && !oneTry) {
      // 처음 틀리면: 맞은 앞부분만 남기고 한 번 더
      const key = task.en.trim().split(/\s+/).map(normalize);
      let n = 0;
      while (n < wb.picked.length && normalize(wb.toks[wb.picked[n]].w) === key[n]) n += 1;
      setWb({ ...wb, picked: wb.picked.slice(0, n) });
      setKept(n);
      setTries(1);
      sfx('wrong');
      haptic('error');
      return;
    }
    setResult({ ok, rx: pickOne(GOOD_REACTIONS) });
    // 점수는 처음 맞춘 것만: 한 번 틀린 뒤 맞추면 칭찬은 하지만 '맞힌 문제'로 세지 않아요
    mark(ok && !tries);
    sfx(ok ? 'correct' : 'wrong');
    haptic(ok ? 'success' : 'error');
    const n = task.en.split(/\s+/).length;
    if (ok) say(task.en);
    // 정답 카드가 다 날아온 뒤 읽어요 — 그사이 [다음] · [정답 듣기]를 누르면 읽지 않아요
    else speakLater(() => say(task.en), n * 110 + 450);
  };

  const foot = result ? (
    result.ok ? (
      <FeedbackBand kind="good" en={result.rx[0]} ko={BAND_KO.good} soundOff={soundOff} say={() => say(task.en)}>
        <YellowButton label={goLabel} onPress={next} />
      </FeedbackBand>
    ) : (
      <FeedbackBand kind="bad" en="Almost!" ko={BAND_KO.bad}>
        <YellowButton label={goLabel} onPress={next} />
      </FeedbackBand>
    )
  ) : tries ? (
    <FeedbackBand kind="retry" en="Not quite!" ko={BAND_KO.retry}>
      <YellowButton label="확인" onPress={check} disabled={!text} />
    </FeedbackBand>
  ) : (
    <YellowButton label="확인" onPress={check} disabled={!text} />
  );

  return (
    <TaskLayout foot={foot}>
      {/* 앞사람 대사 (대화문 마지막 대사 만들기) — 무엇에 대답하는지 보여요 */}
      {task.ctx ? <AskBubble who={task.ctx.who} en={task.ctx.en} ko={task.ctx.ko} soundOff={soundOff} onSay={() => task.ctx && say(task.ctx.en, 0.92, task.ctx.who)} /> : null}
      <View style={styles.card}>
        {/* 문제 위 회색 안내 줄(task.label '기본 문장' · '부정하기' …)은 빼요 — 우리말 문제가 같은 말을 해요 (2026-12-03 기준) */}
        <View style={styles.koRow}>
          <View style={styles.flex}>
            <Prompt text={task.tip ? `${task.ko}\n${task.tip}` : task.ko} />
          </View>
          {/* 일본어: 만들 문장을 먼저 들어 볼 수 있어요 */}
          {!soundOff && getStudyLang() === 'ja' ? <SpeakerButton onPress={() => say(task.en, 0.85)} size={40} tone="sky" /> : null}
        </View>
      </View>
      {/* 처음 틀린 뒤 안내: 띠 대신 카드 위 작은 글 (띠 한국어는 모든 레벨 같은 BAND_KO) — 엄지 여백을 먼저 써요 */}
      {/* '한 번 더'는 아래 띠가 말해요 — 맞은 앞부분을 남겨 뒀을 때만 한 줄 */}
      {tries && !result && kept ? (
        <View onLayout={onAboveLayout}>
          <TaskMsg>{`맞은 앞 ${kept}단어는 남겨 뒀어요`}</TaskMsg>
        </View>
      ) : null}
      {/* 카드 자리는 고르기 답 버튼과 같은 규칙으로 엄지 가까이 (큰 폰만 · use-thumb-gap) */}
      <View ref={thumbRef} onLayout={thumbLayout} style={StyleSheet.flatten([thumbGap ? { marginTop: ASK_EXTRA + thumbGap } : null, thumbMeasuring && styles.measuring])}>
        {result && !result.ok ? (
          <AnswerCards sentence={task.en} soundOff={soundOff} onSay={() => say(task.en)} />
        ) : (
          <WordBank wb={wb} onChange={setWb} locked={!!result} />
        )}
      </View>
    </TaskLayout>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  cardh: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  koRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  measuring: { opacity: 0 },
});
