import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { AskBubble } from '@/components/lesson/bubbles';
import { FeedbackBand } from '@/components/lesson/feedback-band';
import { ANSWER_FIELD, BulbButton, MicButton, ModeTabs, NoSpeakToggle, YellowButton, type AnswerMode } from '@/components/lesson/lesson-ui';
import { TaskLayout, useTask } from '@/components/lesson/task-layout';
import { say, toggleNoSpeak, useDictation } from '@/components/lesson/voice';
import { makeWordBank, WordBank, wordBankText } from '@/components/lesson/word-bank';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { GOOD_REACTIONS, pickOne, type AnswerTask as Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { SPEECH_PROBLEM_TEXT } from '@/lib/speech';
import { getStepData, setStepData } from '@/state/progress';
import { studyLangKo } from '@/lib/study-lang';

/**
 * 질문에 답하기 (프로토타입 TKV.answer): 질문 듣기 · 예시 답 → 말하기(기본) · 단어 카드 · 쓰기로 내 답.
 * 답은 '처음 답변'으로 저장 → 복습 Before / After 에서 비교해요. 말하기가 어려우면 처음부터 단어 카드.
 */
export function AnswerTask({ task }: { task: Task }) {
  const { mark, next, noSpeak, soundOff, goLabel } = useTask();
  const q = task.q;
  const [mode, setMode] = useState<AnswerMode>(noSpeak ? 'card' : 'voice');
  const [wb, setWb] = useState(() => makeWordBank(q.hint, task.pool, 2));
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState<null | [string, string]>(null);
  // 프리토킹: 예시 답은 전구를 눌러야 보여요
  const [exOn, setExOn] = useState(false);
  const mic = useDictation((t) => setDraft(t));
  const text = mode === 'card' ? wordBankText(wb) : mode === 'voice' ? mic.text || draft : draft;

  const switchMode = (m: AnswerMode) => {
    mic.stop();
    setMode(m);
    setDraft('');
    mic.setText('');
    setWb(makeWordBank(q.hint, task.pool, 2));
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
    <FeedbackBand kind="good" en={saved[0]} ko="처음 답변으로 저장했어요 · 복습 Before / After에서 비교해요" soundOff={soundOff} say={() => say(draft)}>
      <YellowButton label={goLabel} onPress={next} />
    </FeedbackBand>
  ) : (
    <>
      {task.free ? (
        <View style={styles.bulbRow}>
          <BulbButton on={exOn} onPress={() => setExOn(!exOn)} label="예시 답 보기" />
        </View>
      ) : null}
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
        <PText style={styles.problem} color={Colors.inkSub}>
          {SPEECH_PROBLEM_TEXT[mic.problem]}
        </PText>
      ) : null}
      {mode === 'voice' && <MicButton listening={mic.listening} label="눌러서 말하기" disabled={!mic.available} onPress={() => mic.toggle(q.hint.split(/\s+/))} />}
      <YellowButton label="답변하기" onPress={check} disabled={!text.trim()} />
    </>
  );

  return (
    <TaskLayout foot={foot}>
      <AskBubble char="purple" en={q.en} ko={q.ko} soundOff={soundOff} onSay={() => say(q.en)} />
      {task.free ? (
        // 프리토킹: 오늘 배운 문장으로 자유롭게 · 예시 답은 전구 안에
        <>
          <PText style={styles.msg} color={Colors.inkSub}>
            오늘 배운 문장으로{' '}
            <PText style={styles.msgB} color="#C2416B">
              내 생각
            </PText>
            을 자유롭게 말해요
          </PText>
          {exOn && !saved ? (
            <View style={styles.ex}>
              <PText style={styles.exK}>예시 답</PText>
              <PText style={styles.exT}>{q.hint}</PText>
            </View>
          ) : null}
        </>
      ) : (
        <PText style={styles.msg} color={Colors.inkSub}>
          예시 답에서 단어를 바꿔{' '}
          <PText style={styles.msgB} color="#C2416B">
            내 이야기
          </PText>
          로 답해요 · 예) {q.hint}
        </PText>
      )}
      <View style={saved ? styles.locked : undefined} pointerEvents={saved ? 'none' : 'auto'}>
        {mode === 'card' ? (
          <WordBank wb={wb} onChange={setWb} locked={!!saved} />
        ) : mode === 'voice' ? (
          <View style={styles.said}>
            <PText style={styles.saidText}>{text}</PText>
          </View>
        ) : (
          <GrowInput value={draft} onChangeText={setDraft} multiline placeholder={`${studyLangKo()}로 내 이야기를 적어 보세요`} placeholderTextColor="#A39C8E" style={styles.ta} autoCapitalize="sentences" accessibilityLabel="내 답" />
        )}
      </View>
    </TaskLayout>
  );
}

const styles = StyleSheet.create({
  msg: { textAlign: 'center', fontFamily: Font.body800, fontSize: 13, lineHeight: 20 },
  msgB: { fontFamily: Font.body900, fontSize: 13, lineHeight: 20 },
  locked: { opacity: 1 },
  bulbRow: { alignItems: 'flex-end' },
  ex: { gap: 2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#FFF4B8' },
  exK: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15 },
  exT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
  said: { minHeight: 86, paddingVertical: 10, borderBottomWidth: 3, borderColor: Colors.ink },
  saidText: { fontFamily: Font.body800, fontSize: 17, lineHeight: 25 },
  ta: { ...ANSWER_FIELD },
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
});
