import { useEffect, useRef, useState } from 'react';
import { rememberMode, startModeWithCard } from '@/state/answer-mode';
import { StyleSheet, View } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { AskBubble } from '@/components/lesson/bubbles';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { ANSWER_FIELD, ASK_EXTRA, BulbButton, MicButton, ModeTabs, TaskMsg, YellowButton, type AnswerMode } from '@/components/lesson/lesson-ui';
import { TaskLayout, useTask } from '@/components/lesson/task-layout';
import { say, useDictation } from '@/components/lesson/voice';
import { makeWordBank, WordBank, wordBankText } from '@/components/lesson/word-bank';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { GOOD_REACTIONS, pickOne, type AnswerTask as Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { getStepData, setStepData } from '@/state/progress';
import { getStudyLang, studyLangKo } from '@/lib/study-lang';
import { answerProblem, tidyAnswer } from '@/components/lesson/answer-check';
import { onlyContractions } from '@/components/lesson/fix-text';
import { levelUp } from '@/components/lesson/level-up';
import { coach, pickNatural, plainOf, samePlain, useShown } from '@/lib/ai-coach';

/**
 * 질문에 답하기 (프로토타입 TKV.answer): 질문 듣기 · 예시 답 → 말하기(기본) · 단어 카드 · 쓰기로 내 답.
 * 답은 '처음 답변'으로 저장 → 복습 Before / After 에서 비교해요. 말하기가 어려우면 처음부터 단어 카드.
 */
export function AnswerTask({ task }: { task: Task }) {
  const { mark, next, noSpeak, soundOff, goLabel } = useTask();
  const q = task.q;
  const [modePick, setMode] = useState<AnswerMode>(() => (noSpeak ? 'card' : startModeWithCard()));
  const [wb, setWb] = useState(() => makeWordBank(q.hint, task.pool, 2));
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState<null | [string, string]>(null);
  // 말하기 · 쓰기 답이 문장이 아닐 때 안내 (한 번 더) — 두 번째도 그러면 그대로 받고 예시 답을 보여 줘요
  const [tip, setTip] = useState<string | null>(null);
  const [tipN, setTipN] = useState(0);
  // 받은 답이 맞힌 답인지 (영어 문장 아님 · 두 번 다 못 채우면 false)
  const [okAns, setOkAns] = useState(true);
  // 프리토킹: 예시 답은 전구를 눌러야 보여요
  const [exOn, setExOn] = useState(false);
  // 받은 답 아래 바른 문장 · 자연스럽게 말하기 (AI 코너 공통 규칙 2026-12-07 · lib/ai-coach) — 규칙 결과를 먼저, AI 결과가 오면 바꿔요
  const [note, setNote] = useState<{ fixed: string | null; nat: string | null } | null>(null);
  const shown = useShown();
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
    setTip(null);
  };
  const check = () => {
    const v = text.trim();
    if (!v) return;
    mic.stop();
    // 말하기 · 쓰기: 내 문장이니 정답과 같을 필요는 없지만, 알아볼 수 있는 영어 문장(두 단어 이상)이어야 해요 (asdf · 한 단어 · 한글은 다시)
    // 일본어 과정도 같은 규칙 (한국어 · 웃음 · 장난 글자는 다시) — 예전엔 일본어면 검사를 건너뛰었어요 (2026-12-04)
    const why = mode === 'card' ? null : answerProblem(v, getStudyLang() === 'ja');
    if (why && tipN < 1) {
      setTip(why);
      setTipN(1);
      sfx('wrong');
      haptic('error');
      return;
    }
    setTip(null);
    setOkAns(!why);
    const a = getStepData<string[]>(task.key) ?? [];
    a[task.qi] = v;
    setStepData(task.key, a);
    setDraft(v);
    if (mode !== 'card') coachAnswer(v, !why);
    setSaved(pickOne(GOOD_REACTIONS));
    mark(!why);
    sfx(why ? 'wrong' : 'correct');
    haptic(why ? 'error' : 'success');
    if (why) setExOn(true);
  };
  /**
   * 쓴 답을 바르게 고친 모양 (맞춤법 · 문법 · 일본어는 fixJa) — 대소문자 · 끝 문장부호만 다르면 안 보여 줘요 (마침표만 붙인 바른 문장 없이).
   * 자연스럽게 말하기는 늘: AI → 규칙(levelUp) → 예시 답 순서로, 바른 문장 · 내 답 · 이미 보여 준 문장은 빼요.
   */
  /** 지금 AI 교정을 기다리는 답 */
  const coachFor = useRef('');
  const coachAnswer = (v: string, ok: boolean) => {
    const ja = getStudyLang() === 'ja';
    const tidy = tidyAnswer(v, [q.en, q.hint], ja);
    const fixed = samePlain(tidy, v) ? null : tidy;
    // 줄여 말하기(I would → I'd)만 다르면 빼요 (영어만 — 일본어는 samePlain 으로 비교)
    const fresh = (c: string | null | undefined, fx: string | null) => !!c && (ja || !onlyContractions(fx ?? v, c));
    const natOf = (fx: string | null) => pickNatural([levelUp(v, fx ?? v, [q.hint], { ja })?.text, q.hint].filter((c) => fresh(c, fx)), shown, [fx, v]);
    const nat = natOf(fixed);
    setNote({ fixed, nat });
    // 알아볼 수 없는 답은 AI 에 보내지 않아요 (예시 답을 보여 줘요)
    if (!ok) return;
    // shown 은 넘기지 않아요 — AI 문장을 화면이 쓸지 정한 다음에 적어요 (안 쓴 문장이 '보여 준 것'으로 막히지 않게 · 검토 반영 2026-12-07)
    coachFor.current = v;
    void coach({ text: v, ja, question: q.en, stepId: 'answer' }).then((r) => {
      // 그 사이 다른 답을 냈으면 늦게 온 결과는 버려요
      if (coachFor.current !== v) return;
      // AI 가 문장 전체를 읽고 정했으면 그 판단대로 (고칠 게 없으면 바른 문장 없이 · 낱말 규칙으로 되돌리지 않아요 · 2026-12-09)
      const fx = r.byAi ? r.fixed : (r.fixed ?? fixed);
      const better = r.better && !samePlain(r.better, fx) && fresh(r.better, fx) && !shown.has(plainOf(r.better)) ? r.better : null;
      if (better) shown.add(plainOf(better));
      setNote({ fixed: fx, nat: better ?? (nat && !samePlain(nat, fx) ? nat : natOf(fx)) });
    });
  };

  const foot = saved ? (
    okAns ? (
      <FeedbackBand kind="good" en={saved[0]} ko={BAND_KO.good} soundOff={soundOff} say={() => say(draft)}>
        <YellowButton label={goLabel} onPress={next} />
      </FeedbackBand>
    ) : (
      <FeedbackBand kind="bad" en="Let's try it like this!" ko="예시 답을 봐요">
        <YellowButton label={goLabel} onPress={next} />
      </FeedbackBand>
    )
  ) : (
    <>
      {tip ? <FeedbackBand kind="retry" en="Not quite!" ko={BAND_KO.retry} /> : null}
      {/* 답은 처음부터 보이지 않게 — 막히면 전구를 눌러 예시 답을 봐요 (프리토킹 · 카드 답 모두) */}
      <View style={styles.bulbRow}>
        <BulbButton on={exOn} onPress={() => setExOn(!exOn)} label="예시 답 보기" />
      </View>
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
        <GrowInput answer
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
      <YellowButton label="확인" onPress={check} disabled={mode === 'card' ? wb.picked.length < ansWords.length : !text.trim()} />
    </>
  );

  return (
    <TaskLayout foot={foot}>
      <AskBubble char="purple" en={q.en} ko={q.ko} soundOff={soundOff} onSay={() => say(q.en)} />
      {/* 예시 답(정답 문장)은 전구를 눌렀을 때만 */}
      {exOn ? (
        <View style={styles.ex}>
          <PText style={styles.exK}>예시 답</PText>
          <PText style={styles.exT}>{q.hint}</PText>
        </View>
      ) : null}
      {/* 다시 답할 때 이유 한 줄 (띠 한국어는 모든 레벨 같은 말이라 이유는 여기에) */}
      {tip && !saved ? (
        <View style={styles.tipRow}>
          <TaskMsg>{tip}</TaskMsg>
        </View>
      ) : null}
      {/* 단어 카드: 내 문장이 아니라 예시 답을 카드로 맞춰요 — 처음에 알려 줘요 */}
      {mode === 'card' && !saved ? (
        <View style={styles.tipRow}>
          <TaskMsg>예시 답을 카드로 맞춰요</TaskMsg>
        </View>
      ) : null}
      <View style={StyleSheet.flatten([styles.answer, saved && styles.locked])} pointerEvents={saved ? 'none' : 'auto'}>
        {mode === 'card' ? (
          <WordBank wb={wb} onChange={setWb} onTap={tapCard} hintId={hintId} shake={shake} locked={!!saved} />
        ) : saved ? (
          // 쓰기로 답한 뒤: 내 답을 위에 남겨요 (입력칸은 아래에서 빠져요)
          <View style={styles.said}>
            <PText style={styles.saidText}>{draft}</PText>
            {note?.fixed ? (
              <PText style={styles.tidy} color={Colors.inkSub}>
                {`바른 문장 · ${note.fixed}`}
              </PText>
            ) : null}
            {note?.nat ? (
              <PText style={styles.tidy} color={Colors.inkSub}>
                {`자연스럽게 말하기 · ${note.nat}`}
              </PText>
            ) : null}
          </View>
        ) : null}
      </View>
      {/* 답한 뒤: 예시 답도 보여 줘요 (내 답과 비교 · 전구를 안 눌렀어도) */}
      {saved && !exOn && mode !== 'card' ? (
        <View style={styles.ex}>
          <PText style={styles.exK}>예시 답</PText>
          <PText style={styles.exT}>{q.hint}</PText>
        </View>
      ) : null}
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
  tipRow: { marginTop: 10 },
  tidy: { marginTop: 6, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19 },
  ta: ANSWER_FIELD,
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
});
