import { answerNote } from '@/components/lesson/answer-check';
import { FeedbackChip, FixText, onlyContractions, WrongText } from '@/components/lesson/fix-text';
import { useBackQuit } from '@/components/lesson/use-back-quit';
import { useEffect, useRef, useState } from 'react';
import { rememberMode, startMode } from '@/state/answer-mode';
import { StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { CheckIcon, RefreshIcon } from '@/components/lesson/icons';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { ANSWER_FIELD, BulbButton, GhostButton, MicButton, ModeTabs, SpeakerButton, YellowButton } from '@/components/lesson/lesson-ui';
import { StudyLayout } from '@/components/lesson/study-layout';
import { StudyTop } from '@/components/lesson/study-top';
import { say, stopSay, useSoundToggle } from '@/components/lesson/voice';
import { showToast } from '@/components/ui/toast';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { patRe, type LessonData } from '@/data/lessons';
import { sfx } from '@/lib/feedback';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { useSpeech } from '@/lib/speech';
import { isJaText } from '@/lib/study-lang';
import { coach, pickNatural, plainOf, samePlain, useShown, type Shown } from '@/lib/ai-coach';
import { unreadable } from '@/lib/words';
import { useLearnPrefs } from '@/state/learn-prefs';

const CH_SEC = 30;
const randomIndex = (n: number) => Math.floor(Math.random() * n);
type Graded = { used: boolean[]; words: number; sec: number; timeUp: boolean };

/**
 * 30초 말하기 챌린지 (프로토타입 STEP_VIEW.chal): 상황 카드 → [시작] → 30초 동안 말하기(또는 쓰기) → 오늘 패턴 사용 체크 + 모범 답
 * → [모범 답 따라 말하고 완료] (말하기가 어려우면 [완료]). 시간이 끝나면 마이크를 멈추고 칸을 잠가요 → 쓴 게 있으면 바로 채점.
 */
export function ChalView({ D, title, onShadow, onFinish, onLeave }: { D: LessonData; title: string; onShadow: (model: string, sit: string) => void; onFinish: () => void; onLeave: () => void }) {
  const { noSpeak } = useLearnPrefs();
  const sound = useSoundToggle();
  const [ci, setCi] = useState(() => randomIndex(D.chal.length));
  const [cmPick, setCm] = useState<'voice' | 'write'>(() => startMode(noSpeak));
  const [started, setStarted] = useState(false);
  const [over, setOver] = useState(false);
  const [graded, setGraded] = useState<Graded | null>(null);
  // 채점하면 아래에 생긴 결과(쓴 패턴 · 모범 답)까지 내려가요 (2026-12-02)
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (!graded) return;
    const tm = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 200);
    return () => clearTimeout(tm);
  }, [graded]);
  const [text, setText] = useState('');
  const [left, setLeft] = useState(CH_SEC);
  const [hint, setHint] = useState(false);
  const [quit, setQuit] = useState(false);
  // 이 챌린지에서 이미 보여 준 자연스럽게 말하기 (한 번 더 · 다른 상황에서 같은 문장을 또 보여 주지 않게)
  const shown = useShown();
  useBackQuit(() => setQuit((q) => !q), !graded);
  const textRef = useRef('');
  useEffect(() => {
    textRef.current = text;
  }, [text]);
  const [sit, model] = D.chal[ci];
  const speech = useSpeech({ onText: (t) => setText(t) });
  // 시계는 말하기면 마이크가 듣기 시작할 때(또는 첫 글자가 적힐 때)부터 — 권한 창 · 마이크 버튼 누르는 시간까지 빼지 않게
  const [ticking, setTicking] = useState(false);
  // 마이크를 쓸 수 없으면(권한 거절 · 기기에 없음) 처음부터 쓰기로 — 말하기 탭에 멈춰 있지 않게
  const cm = cmPick === 'voice' && (speech.problem === 'denied' || speech.problem === 'unavailable') ? 'write' : cmPick;
  const voice = cm === 'voice';
  // 그리는 중에 바로 맞춰요 (React '그리는 동안 상태 고치기' — 효과를 거치지 않게)
  if (started && !ticking && (!voice || speech.listening || text.trim())) setTicking(true);
  // live: 답할 수 있는 동안 (입력칸 · 마이크) · run: 시계가 도는 동안
  const live = started && !over && !graded;
  const run = live && ticking;

  const grade = (timeUp: boolean, raw = text) => {
    const ans = raw.trim();
    if (!ans) {
      showToast(voice ? '마이크를 누르고 말해 보세요' : '영어로 적어 주세요');
      return;
    }
    speech.stop();
    // 알아볼 수 없는 답(한국어 · 자판 두드리기 · 웃음)은 패턴을 쓴 걸로 치지 않아요 — 다른 자유 답 화면과 같은 규칙 (2026-12-04)
    const used = D.patterns.map((p) => !unreadable(ans, isJaText(model)) && patRe(p).test(ans.replace(/[’]/g, "'")));
    sfx(used.some(Boolean) ? 'correct' : 'tap');
    setGraded({ used, words: ans.split(/\s+/).filter(Boolean).length, sec: CH_SEC - Math.max(0, left), timeUp });
  };
  const gradeRef = useRef(grade);
  useEffect(() => {
    gradeRef.current = grade;
  });

  // 1초씩 줄어요 · 0이면 마이크를 멈추고 칸을 잠가요 → 쓴 게 있으면 채점
  useEffect(() => {
    if (!run) return;
    const iv = setInterval(() => {
      setLeft((l) => {
        const n = l - 1;
        if (n <= 0) {
          clearInterval(iv);
          // 마이크를 멈춘 뒤 마지막 말이 받아 적힐 틈을 두고 채점해요
          speech.stop();
          sfx('tap');
          setTimeout(() => {
            if (textRef.current.trim()) gradeRef.current(true, textRef.current);
            else setOver(true);
          }, 450);
        }
        return Math.max(0, n);
      });
    }, 1000);
    return () => clearInterval(iv);
    // speech.stop 은 ref 로만 움직여요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const reset = (next?: number) => {
    speech.stop();
    stopSay();
    if (next != null) setCi(next);
    setStarted(false);
    setOver(false);
    setGraded(null);
    setText('');
    setLeft(CH_SEC);
    setTicking(false);
  };
  const start = () => {
    reset();
    setStarted(true);
    sfx('big');
  };
  const nextSit = () => reset((ci + 1) % D.chal.length);
  const nUsed = graded ? graded.used.filter(Boolean).length : 0;

  const foot = graded ? (
    // 결과 리액션: 다른 단계와 같은 띠 + 붙은 버튼 (카드는 위에 그대로)
    <FeedbackBand
      kind={nUsed ? 'good' : 'bad'}
      en={graded.timeUp && !nUsed ? "Time's up!" : nUsed ? (nUsed >= 2 ? 'Great job!' : 'Nice try!') : 'Not quite!'}
      ko={nUsed ? BAND_KO.good : BAND_KO.bad}>
      <View style={styles.row}>
        <GhostButton label="한 번 더" onPress={() => reset()} style={styles.flex} />
        <GhostButton label="다른 상황" onPress={nextSit} style={styles.flex} />
      </View>
      <YellowButton label={noSpeak ? '완료하기' : '모범 답 따라 말하고 완료'} onPress={() => (noSpeak ? onFinish() : onShadow(model, sit))} />
    </FeedbackBand>
  ) : (
    <>
      {/* 힌트 버튼은 아래 조작 묶음 맨 위 오른쪽 (AI 대화 · 고르기와 같은 자리) — 누르면 위에 힌트 칸이 열려요 */}
      <View style={styles.hrow}>
        <BulbButton
          on={hint}
          label="힌트 · 오늘의 패턴"
          onPress={() => {
            setHint((h) => !h);
          }}
        />
      </View>
      <ModeTabs
        tabs={[
          ['voice', '말하기'],
          ['write', '쓰기'],
        ]}
        value={cm}
        onChange={(m) => {
          speech.stop();
          setCm(m);
          rememberMode(m);
        }}
      />
      {voice && speech.problem && live ? (
        <SpeechProblemLine problem={speech.problem} style={styles.problem} color={Colors.inkSub} />
      ) : null}
      {/* 입력칸은 말하기 · 쓰기 모두 처음부터 (모든 말하기 · 쓰기 화면 같은 규칙) — 말하기는 들린 말이 여기 적혀요 · 순서: 탭 → 입력칸 → 마이크 → 버튼 */}
      <GrowInput answer
        value={text}
        onChangeText={setText}
        multiline
        editable={live && !voice}
        placeholder={!started ? `시작을 누르고 영어로 ${voice ? '말해' : '적어'} 보세요` : voice ? (speech.listening ? '듣고 있어요…' : '마이크를 누르고 말하면 여기에 적혀요') : '영어로 적어 보세요'}
        placeholderTextColor="#9A93A6"
        style={StyleSheet.flatten([styles.ta, !live && styles.taOff, live && !voice && styles.taOn])}
        accessibilityLabel="내 답"
      />
      {live && voice && (
        <MicButton
          listening={speech.listening}
          label="눌러서 말하기"
          disabled={!speech.available}
          onPress={() => {
            // 다 말하면 마이크를 한 번 더 눌러 멈춰요 → 말한 게 있으면 바로 채점 ('다 말했어요' 버튼 없이)
            if (speech.listening) {
              speech.stop();
              setTimeout(() => {
                if (textRef.current.trim()) gradeRef.current(false, textRef.current);
              }, 350);
            } else {
              stopSay();
              void speech.start(D.patterns.map((p) => p.short));
            }
          }}
        />
      )}
      {/* 말하기는 마이크가 끝내기 버튼 (다시 누르면 채점) · 쓰기만 [확인] · '다른 상황'은 위 상황 카드 안 */}
      {!started || over ? <YellowButton label={over ? '한 번 더' : '시작'} onPress={start} /> : !voice ? <YellowButton label="확인" onPress={() => grade(false)} /> : null}
    </>
  );

  return (
    <View style={styles.flex}>
      <StudyTop title={title} done={graded ? 1 : 0} total={1} soundOff={sound.soundOff} onToggleSound={sound.toggle} onClose={() => (graded ? onLeave() : setQuit(true))} timer={{ start: 0, limit: CH_SEC, left }} />
      <StudyLayout foot={foot} scrollRef={scroll}>
        <View style={styles.sit}>
          {/* 상황 번호 + 바꾸기를 한 알약으로: 누르면 다음 상황 (보라 동그라미 새로고침) */}
          <View style={styles.sitTop}>
            <Pressable onPress={nextSit} disabled={!!graded} accessibilityRole="button" accessibilityLabel={`상황 카드 ${ci + 1}/${D.chal.length}, 눌러서 다른 상황으로 바꾸기`} style={styles.other} hitSlop={8}>
              <PText style={styles.otherT}>
                상황 {ci + 1}/{D.chal.length}
              </PText>
              {!graded ? (
                <View style={styles.otherIc}>
                  <RefreshIcon size={14} color={Colors.white} />
                </View>
              ) : null}
            </Pressable>
          </View>
          <PText style={styles.sitB}>{sit}</PText>
          <PText style={styles.sitS}>
            오늘의 패턴을 하나 이상 넣어 {CH_SEC}초 동안 {voice ? '말해' : '적어'} 보세요.
          </PText>
        </View>
        {graded && text.trim() ? (
          // 채점 뒤: 내가 쓴(말한) 답을 위 카드로 (입력칸은 아래에서 빠져요)
          <View style={styles.mine}>
            <FeedbackChip kind="mine" />
            {/* 틀린 낱말은 분홍 형광펜 · 아래 바른 문장 · 자연스럽게 말하기 (말하기 블록 · 대화와 같은 칸 · 2026-12-04) */}
            <ChalNote key={text.trim()} text={text.trim()} model={model} sit={sit} known={[model, ...D.patterns.map((p) => p.short)]} shown={shown} />
          </View>
        ) : null}
        {over && !graded && (
          <View style={styles.over}>
            <PText style={styles.overB} color="#B4233A">
              시간이 끝났어요
            </PText>
            <PText style={styles.overS} color={Colors.inkSub}>
              {voice ? '말한 내용이 없어요' : '적은 내용이 없어요'} · 다시 해 볼까요?
            </PText>
          </View>
        )}
        {hint && !graded && (
          <View style={styles.hint}>
            <PText style={styles.kick2} color={Colors.inkSub}>
              힌트 · 오늘의 패턴
            </PText>
            {D.patterns.map((p) => (
              <View key={p.id}>
                <PText style={styles.hintB}>{p.p}</PText>
                <PText style={styles.hintS} color={Colors.inkSub}>
                  {p.m}
                </PText>
              </View>
            ))}
          </View>
        )}
        {graded && (
          <>
            {graded.timeUp && (
              <PText style={styles.tup} color="#B4233A">
                시간이 끝나서 여기까지 채점했어요
              </PText>
            )}
            <View style={styles.used}>
              <PText style={styles.kick2} color={Colors.inkSub}>
                사용한 오늘의 패턴 {nUsed}/{graded.used.length}
              </PText>
              {D.patterns.map((p, i) => (
                <View key={p.id} style={styles.usedRow}>
                  <View style={StyleSheet.flatten([styles.usedI, graded.used[i] ? styles.usedOn : styles.usedOff])}>{graded.used[i] ? <CheckIcon size={13} /> : null}</View>
                  <PText style={styles.usedT} color={graded.used[i] ? Colors.ink : '#8C8597'}>
                    {p.p}
                  </PText>
                </View>
              ))}
              <PText style={styles.qko} color={Colors.inkSub}>
                {nUsed >= 2 ? '패턴을 자연스럽게 섞었어요!' : nUsed === 1 ? '다음엔 패턴 하나를 더 넣어 봐요.' : '모범 답처럼 패턴을 넣어 봐요.'} · 단어 {graded.words}개 · {graded.sec}초
              </PText>
            </View>
            {/* 모범 답: 보라 머리띠 + 오늘의 패턴은 노란 형광펜 · 듣기는 둥근 하늘색 버튼 */}
            <View style={styles.model}>
              <View style={styles.modelH}>
                <PText style={styles.modelN} color={Colors.white}>
                  모범 답
                </PText>
                {!sound.soundOff && (
                  <SpeakerButton onPress={() => say(model)} size={40} tone="sky" label="모범 답 듣기" />
                )}
              </View>
              <View style={styles.modelB}>
                <PText style={styles.modelT}>
                  {markPatterns(model, D.patterns.map((p) => p.short)).map((part, k) =>
                    part.hit ? (
                      <PText key={k} style={styles.modelHit}>
                        {part.t}
                      </PText>
                    ) : (
                      part.t
                    ),
                  )}
                </PText>
              </View>
            </View>
          </>
        )}
      </StudyLayout>
      <LessonModal
        open={quit}
        img="purple"
        title="정말 그만할까요?"
        desc="다음에는 처음부터 해요"
        yes="계속하기"
        no="그만하기"
        onYes={() => setQuit(false)}
        onNo={() => {
          setQuit(false);
          sfx('quit');
          speech.stop();
          onLeave();
        }}
      />
    </View>
  );
}

/**
 * 챌린지 내 답 칸: 내 답(틀린 낱말 분홍) + 바른 문장 + 자연스럽게 말하기, 알아볼 수 없는 답이면 한 줄 안내.
 * AI 코너 공통 규칙 (2026-12-07 · lib/ai-coach): 규칙 교정을 먼저 보여 주고, AI 바른 문장 · 자연스럽게 말하기가 오면 바꿔요.
 * 자연스럽게 말하기는 늘 — AI → 규칙(levelUp) → 모범 답 순서로, 바른 문장 · 내 답 · 이 챌린지에서 이미 보여 준 문장은 빼요.
 */
function ChalNote({ text, model, sit, known, shown }: { text: string; model: string; sit: string; known: string[]; shown: Shown }) {
  const ja = isJaText(model);
  const note = answerNote(text, [model], known, ja);
  // AI 바른 문장 — AI 가 문장 전체를 읽고 정하면 그걸로 (null = 고칠 게 없음 · 아직 없으면 undefined → 규칙 교정 · 2026-12-09)
  const [aiFixed, setAiFixed] = useState<string | null | undefined>(undefined);
  const fixed = aiFixed !== undefined ? aiFixed : note.fixed;
  // 줄여 말하기(I would → I'd)만 다르면 빼요 (대화 · 말하기 블록과 같은 약속 · 영어만 — 일본어는 samePlain 으로 비교)
  const natOf = (cands: (string | null | undefined)[], fx: string | null, done: Shown) =>
    pickNatural(
      cands.filter((c) => !c || ja || !onlyContractions(fx ?? text, c)),
      done,
      [fx, text],
    );
  // 처음 그릴 땐 고르기만 (보여 준 것으로 적는 건 아래 효과에서 — 그리는 중엔 shown 을 바꾸지 않아요)
  const [nat, setNat] = useState(() => natOf([note.nat?.text, model], note.fixed, new Set(shown)));
  const natNow = useRef(nat);
  useEffect(() => {
    natNow.current = nat;
    if (nat) shown.add(plainOf(nat));
  }, [nat, shown]);
  useEffect(() => {
    if (note.bad) return;
    let live = true;
    void coach({ text, ja, question: sit, stepId: 'chal' }, shown).then((r) => {
      if (!live) return;
      const fx = r.byAi ? r.fixed : (r.fixed ?? note.fixed);
      if (r.byAi || r.fixed) setAiFixed(fx);
      if (r.better && !samePlain(r.better, fx) && (ja || !onlyContractions(fx ?? text, r.better))) setNat(r.better);
      // AI 바른 문장이 지금 자연스럽게 말하기와 같아지면(또는 아직 없으면) 다음 후보로 —
      // AI 가 문장 전체를 읽고 정했으면 규칙 교정에서 나온 자연스럽게 말하기(note.nat)는 빼요 (2026-12-09)
      else if (!natNow.current || samePlain(natNow.current, fx) || (r.byAi && samePlain(natNow.current, note.nat?.text))) setNat(natOf(r.byAi ? [model] : [note.nat?.text, model], fx, shown));
    });
    return () => {
      live = false;
    };
    // 답 하나에 한 번만 (채점 뒤 내 답은 바뀌지 않아요)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <>
      <WrongText text={text} fixed={fixed ?? undefined} style={styles.mineT} />
      {note.bad ? (
        <View style={styles.gram}>
          <PText style={styles.gramK} color={WRONG_INK}>
            {note.bad === 'ko' ? (isJaText(model) ? '일본어 문장이 아니에요' : '영어 문장이 아니에요') : '알아볼 수 없는 말이에요'}
          </PText>
          <PText style={styles.gramW} color={Colors.inkSub}>
            {isJaText(model) ? '일본어 문장으로 답해 봐요' : '영어 문장으로 답해 봐요'}
          </PText>
        </View>
      ) : null}
      {fixed ? (
        <View style={styles.gram}>
          <FeedbackChip kind="fix" />
          <FixText text={fixed} from={text} style={styles.gramT} />
        </View>
      ) : null}
      {nat ? (
        <View style={styles.gram}>
          <FeedbackChip kind="nat" />
          <FixText text={nat} from={fixed ?? text} grammar={fixed ?? undefined} tone="lilac" style={styles.gramT} />
        </View>
      ) : null}
    </>
  );
}

/** 알아볼 수 없는 답 안내 글자 (말하기 블록 GrammarNote 와 같은 분홍) */
const WRONG_INK = '#C2416B';

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  flex2: { flex: 2, minWidth: 0 },
  row: { flexDirection: 'row', gap: 10 },
  hrow: { flexDirection: 'row', justifyContent: 'flex-end' },
  sit: { marginTop: 10, gap: 6, padding: 18, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.rosePink, boxShadow: '4px 4px 0 #1E1A2B' },
  sitTop: { flexDirection: 'row' },
  other: { height: 32, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 3, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.lavender },
  otherT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 16 },
  otherIc: { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.purple, alignItems: 'center', justifyContent: 'center' },
  sitB: { fontFamily: Font.body900, fontSize: 19, lineHeight: 27, letterSpacing: -0.3 },
  sitS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 18 },
  ta: ANSWER_FIELD,
  taOff: { opacity: 0.55 },
  taOn: { backgroundColor: Colors.white },
  over: { gap: 2, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 2, borderColor: '#C2416B', borderRadius: 22, backgroundColor: '#FFF1F3', alignItems: 'center' },
  overB: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  overS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  // 힌트 칸: 다른 힌트와 같은 연노랑 · 테두리 · 그림자 없음 (사용자 결정 2026-12-03)
  hint: { gap: 6, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#FFF4B8' },
  kick2: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  hintB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  hintS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 17 },
  tup: { textAlign: 'center', fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  used: { gap: 8, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: '4px 4px 0 #1E1A2B' },
  usedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  usedI: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  usedOn: { borderColor: Colors.ink, backgroundColor: Colors.yellow },
  usedOff: { borderColor: '#B9B2A3' },
  usedT: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  qko: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  model: { marginTop: 2, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: '4px 4px 0 #1E1A2B', overflow: 'hidden' },
  modelH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, paddingLeft: 16, paddingRight: 10, backgroundColor: Colors.purple, borderBottomWidth: 2, borderBottomColor: Colors.ink },
  modelN: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  modelB: { gap: 8, paddingTop: 14, paddingBottom: 14, paddingHorizontal: 16 },
  modelT: { fontFamily: Font.body800, fontSize: 17, lineHeight: 27, color: Colors.ink },
  modelHit: { fontFamily: Font.body900, backgroundColor: Colors.yellow },
  mine: { gap: 4, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 18, backgroundColor: '#FBF8F1' },
  mineK: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  mineT: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22, color: Colors.ink },
  // 바른 문장 · 자연스럽게 말하기 칸: 말하기 블록(lesson34 say GrammarNote)과 같은 점선 위 칸
  gram: { gap: 6, marginTop: 4, paddingTop: 10, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#E4DCCB' },
  gramK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  gramT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
  gramW: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
});

/** 모범 답에서 오늘의 패턴 부분 찾기 ("It doesn't / isn't" → It doesn't · isn't) — 형광펜 칠할 곳 */
function markPatterns(text: string, shorts: string[]) {
  const keys = [...new Set(shorts.flatMap((x) => x.split('/')).map((x) => x.replace(/\+.*$/, '').trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!keys.length) return [{ t: text, hit: false }];
  const esc = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]");
  const re = new RegExp(`(${keys.map(esc).join('|')})`, 'gi');
  return text
    .split(re)
    .filter(Boolean)
    .map((t) => ({ t, hit: keys.some((k) => new RegExp(`^${esc(k)}$`, 'i').test(t)) }));
}
