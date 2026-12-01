import { useEffect, useState } from 'react';
import { rememberMode, startMode } from '@/state/answer-mode';
import { StyleSheet, View } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { AskBubble } from '@/components/lesson/bubbles';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { ANSWER_FIELD, ASK_EXTRA, BulbButton, MicButton, ModeTabs, NoSpeakToggle, YellowButton, type AnswerMode } from '@/components/lesson/lesson-ui';
import { TaskLayout, useTask } from '@/components/lesson/task-layout';
import { say, toggleNoSpeak, useDictation } from '@/components/lesson/voice';
import { makeWordBank, WordBank, wordBankText } from '@/components/lesson/word-bank';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { GOOD_REACTIONS, pickOne, type AnswerTask as Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { getStepData, setStepData } from '@/state/progress';
import { studyLangKo } from '@/lib/study-lang';

/**
 * 질문에 답하기 (프로토타입 TKV.answer): 질문 듣기 · 예시 답 → 말하기(기본) · 단어 카드 · 쓰기로 내 답.
 * 답은 '처음 답변'으로 저장 → 복습 Before / After 에서 비교해요. 말하기가 어려우면 처음부터 단어 카드.
 */
export function AnswerTask({ task }: { task: Task }) {
  const { mark, next, noSpeak, soundOff, goLabel } = useTask();
  const q = task.q;
  const [modePick, setMode] = useState<AnswerMode>(() => (noSpeak ? 'card' : startMode(false)));
  const [wb, setWb] = useState(() => makeWordBank(q.hint, task.pool, 2));
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState<null | [string, string]>(null);
  // 프리토킹: 예시 답은 전구를 눌러야 보여요
  const [exOn, setExOn] = useState(false);
  const mic = useDictation((t) => setDraft(t));
  // 마이크를 쓸 수 없으면(권한 거절 · 기기에 없음) 처음부터 단어 카드로 — 말하기 탭에 멈춰 있지 않게
  const mode = modePick === 'voice' && (mic.problem === 'denied' || mic.problem === 'unavailable') ? 'card' : modePick;
  // 단어 카드: 카드마다 바로 채점 (응대 대화와 같은 규칙) — 틀린 카드는 흔들리고, 같은 칸에서 3번 틀리면 정답 카드가 반짝여요
  const [slotMiss, setSlotMiss] = useState(0);
  const [shake, setShake] = useState<{ id: number; n: number } | null>(null);
  const ansWords = q.hint.trim().split(/\s+/);
  const key = (x: string) => x.replace(/[’‘]/g, "'").toLowerCase();
  useEffect(() => {
    if (!shake) return;
    const t = setTimeout(() => setShake(null), 900);
    return () => clearTimeout(t);
  }, [shake]);
  const hintId = slotMiss >= 3 ? (wb.toks.find((tk) => !wb.picked.includes(tk.id) && key(tk.w) === key(ansWords[wb.picked.length] ?? ''))?.id ?? null) : null;
  const tapCard = (id: number) => {
    if (key(wb.toks[id].w) !== key(ansWords[wb.picked.length] ?? '')) {
      sfx('wrong');
      haptic('error');
      setSlotMiss((m) => m + 1);
      setShake((sh) => ({ id, n: (sh?.n ?? 0) + 1 }));
      return false;
    }
    setSlotMiss(0);
    return true;
  };
  const text = mode === 'card' ? wordBankText(wb) : mode === 'voice' ? mic.text || draft : draft;

  const switchMode = (m: AnswerMode) => {
    mic.stop();
    setMode(m);
    rememberMode(m);
    setDraft('');
    mic.setText('');
    setWb(makeWordBank(q.hint, task.pool, 2));
    setSlotMiss(0);
  };
  const check = () => {
    const v = text.trim();
    if (!v) return;
    mic.stop();
    const a = getStepData<string[]>(task.key) ?? [];
    a[task.qi] = v;
    setStepData(task.key, a);
    setDraft(v);
    setSaved(pickOne(GOOD_REACTIONS));
    mark(true);
    sfx('correct');
    haptic('success');
  };

  const foot = saved ? (
    <FeedbackBand kind="good" en={saved[0]} ko={BAND_KO.good} soundOff={soundOff} say={() => say(draft)}>
      <YellowButton label={goLabel} onPress={next} />
    </FeedbackBand>
  ) : (
    <>
      {/* 답은 처음부터 보이지 않게 — 막히면 전구를 눌러 예시 답을 봐요 (프리토킹 · 카드 답 모두) */}
      <View style={styles.bulbRow}>
        <BulbButton on={exOn} onPress={() => setExOn(!exOn)} label="예시 답 보기" />
      </View>
      <NoSpeakToggle on={noSpeak} onPress={toggleNoSpeak} />
      <ModeTabs
        tabs={[
          ['card', '단어 카드'],
          ['voice', '말하기'],
          ['write', '쓰기'],
        ]}
        value={mode}
        onChange={switchMode}
      />
      {mode === 'voice' && mic.problem ? (
        <SpeechProblemLine problem={mic.problem} style={styles.problem} color={Colors.inkSub} />
      ) : null}
      {/* 입력칸은 말하기 · 쓰기 모두 처음부터 (모든 말하기 · 쓰기 화면 같은 규칙) — 말하기는 들린 말이 여기 적혀요 · 단어 카드는 카드로 */}
      {mode !== 'card' ? (
        <GrowInput
          value={mode === 'voice' ? text : draft}
          onChangeText={setDraft}
          editable={mode === 'write'}
          multiline
          placeholder={mode === 'voice' ? (mic.listening ? '듣고 있어요…' : '마이크를 누르고 말하면 여기에 적혀요') : `${studyLangKo()}로 내 이야기를 적어 보세요`}
          placeholderTextColor="#A39C8E"
          style={styles.ta}
          autoCapitalize="sentences"
          accessibilityLabel="내 답"
        />
      ) : null}
      {mode === 'voice' && <MicButton listening={mic.listening} label="눌러서 말하기" disabled={!mic.available} onPress={() => mic.toggle(q.hint.split(/\s+/))} />}
      {/* 단어 카드는 문장을 다 맞춰야 답변할 수 있어요 */}
      <YellowButton label="답변하기" onPress={check} disabled={mode === 'card' ? wb.picked.length < ansWords.length : !text.trim()} />
    </>
  );

  return (
    <TaskLayout foot={foot}>
      <AskBubble char="purple" en={q.en} ko={q.ko} soundOff={soundOff} onSay={() => say(q.en)} />
      {/* 예시 답(정답 문장)은 전구를 눌렀을 때만 */}
      {exOn && !saved ? (
        <View style={styles.ex}>
          <PText style={styles.exK}>예시 답</PText>
          <PText style={styles.exT}>{q.hint}</PText>
        </View>
      ) : null}
      <View style={StyleSheet.flatten([styles.answer, saved && styles.locked])} pointerEvents={saved ? 'none' : 'auto'}>
        {mode === 'card' ? (
          <WordBank wb={wb} onChange={setWb} onTap={tapCard} hintId={hintId} shake={shake} locked={!!saved} />
        ) : saved ? (
          // 쓰기로 답한 뒤: 내 답을 위에 남겨요 (입력칸은 아래에서 빠져요)
          <View style={styles.said}>
            <PText style={styles.saidText}>{draft}</PText>
          </View>
        ) : null}
      </View>
    </TaskLayout>
  );
}

const styles = StyleSheet.create({
  // 질문 → 답 칸: ASK_GAP (모든 레벨 같아요)
  answer: { marginTop: ASK_EXTRA },
  locked: { opacity: 1 },
  bulbRow: { alignItems: 'flex-end' },
  ex: { gap: 2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#FFF4B8' },
  exK: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15 },
  exT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
  said: { minHeight: 86, paddingVertical: 10, borderBottomWidth: 3, borderColor: Colors.ink },
  saidText: { fontFamily: Font.body800, fontSize: 17, lineHeight: 25 },
  ta: { ...ANSWER_FIELD, minHeight: 72, maxHeight: 140 },
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
});
