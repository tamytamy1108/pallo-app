import { Image } from 'expo-image';
import { useBackQuit } from '@/components/lesson/use-back-quit';
import { rememberMode, startMode } from '@/state/answer-mode';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { GrowInput, useFocusRing } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { editsOfParts, editsOnly, FeedbackChip, FIX_GREEN, FIX_GREEN_BG, FixText, normQ, onlyContractions } from '@/components/lesson/fix-text';
import { diffWords } from '@/lib/talk';
import { SparkIcon } from '@/components/lesson/icons';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { ANSWER_FIELD, L, MicButton, ModeTabs, SpeakerButton, YellowButton } from '@/components/lesson/lesson-ui';
import { StudyLayout } from '@/components/lesson/study-layout';
import { StudyTop } from '@/components/lesson/study-top';
import { say, useDictation, useSoundToggle } from '@/components/lesson/voice';
import { showToast } from '@/components/ui/toast';
import { StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { LessonData } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { checkKeyword, type KeywordCheck } from '@/lib/words';
import { aiBetter, aiFix } from '@/api/ai';
import { naturalOf } from '@/components/lesson34/text';
import { jaNatural } from '@/lib/ja-fix';
import { pickNatural, samePlain, useShown } from '@/lib/ai-coach';
import { isJaText } from '@/lib/study-lang';
import { useLearnPrefs } from '@/state/learn-prefs';
import { getStepData, setStepData } from '@/state/progress';
import { ChipScroll } from '@/components/ui/chip-scroll';

type Saved = { pick: number | null; a: string[]; para: string };

/**
 * My Story (프로토타입 STEP_VIEW.story): 주제 칩 고르기 → 질문마다 키워드 칸(예시 키워드 2개 점선 칩)
 * → [키워드로 문단 만들기](다 채우기 전엔 흐림, 누르면 첫 빈칸으로 이동 · 강조) → 완성 문단(제목 옆 스피커로 전체 듣기)
 * → [완료하기] → 문장 순서 맞추기 → 한 문장씩 따라 읽기 (onParagraph 로 진행기에 넘겨요).
 * 키워드 검사: 입력을 멈추고 0.8초 뒤(또는 칸을 벗어날 때). 오타면 연보라 띠 + 후보 2개 + [그대로 둘게요]. 고치지 않으면 문단을 만들지 않아요.
 */
/** 문단을 '내가 쓴 키워드'와 나머지로 나눠요 (긴 키워드부터 · 대소문자 무시) — 형광펜 칠할 곳 */
function markMine(para: string, mine: string[]) {
  const keys = [...new Set(mine.map((k) => k.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!keys.length) return [{ t: para, mine: false }];
  const re = new RegExp(`(${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return para
    .split(re)
    .filter(Boolean)
    .map((t) => ({ t, mine: keys.some((k) => k.toLowerCase() === t.toLowerCase()) }));
}

export function StoryView({ D, skey, onParagraph, onLeave }: { D: LessonData; skey: string; onParagraph: (para: string) => void; onLeave: () => void }) {
  const St = D.story;
  const { noSpeak } = useLearnPrefs();
  const sound = useSoundToggle();
  const [sv, setSv] = useState<Saved>(() => getStepData<Saved>(skey) ?? { pick: null, a: [], para: '' });
  useEffect(() => setStepData(skey, sv), [skey, sv]);
  const [kmodePick, setKmode] = useState<'voice' | 'write'>(() => startMode(noSpeak));
  const firstEmpty = (a = sv.a) => {
    const k = St.qs.findIndex((_, i) => !(a[i] ?? '').trim());
    return k < 0 ? null : k;
  };
  const [kq, setKq] = useState(() => firstEmpty() ?? 0);
  const [checks, setChecks] = useState<Record<number, KeywordCheck>>({});
  const [keep, setKeep] = useState<Record<number, string>>({});
  const [flash, setFlash] = useState<{ k: number | 'chips'; n: number } | null>(null);
  const [quit, setQuit] = useState(false);
  useBackQuit(() => setQuit((q) => !q));
  const [editPara, setEditPara] = useState(false);
  // AI 교정: 다듬는 중 · 고친 이유들 ('AI 교정 · …' 줄)
  const [fixing, setFixing] = useState(false);
  const [aiWhy, setAiWhy] = useState<string[]>([]);
  // AI가 고치기 전 문단 · 고친 문단 — 문단을 손대지 않았으면 고친 낱말을 초록으로 (2026-12-02)
  const [aiChange, setAiChange] = useState<{ from: string; to: string } | null>(null);
  // 자연스럽게 말하기 (AI 코너 공통 규칙 2026-12-07): 바른 문단(from)을 더 자연스럽게 — 문단을 고쳐 쓰면 감춰요
  const [nat, setNat] = useState<{ from: string; text: string } | null>(null);
  const shown = useShown();
  const ja = isJaText(St.template);
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<Record<string, number>>({});
  const listY = useRef(0);
  // 쓰기 칸은 아래(발판) 하나 — 지금 고른 질문(kq)의 키워드를 써요 (Lv.1·2 쓰기와 같은 자리 · 같은 칸)
  const input = useRef<TextInputInstance | null>(null);
  // 키워드 칸 포커스: 모든 레슨 답 칸 같은 노랑 · 주황 테두리 (브라우저 기본 테두리 대신)
  const kwRing = useFocusRing({ onBlur: () => runCheck(kq, sv.a[kq] ?? '') }, true, true);
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const exOf = (i: number) => St.ex?.[sv.pick ?? 0]?.[i] ?? [];
  const allExOf = (i: number) => (St.ex ? St.ex.flatMap((g) => g[i] ?? []) : []);
  const ready = sv.pick != null && St.qs.every((_, i) => (sv.a[i] ?? '').trim());

  const runCheck = (i: number, v: string) => {
    const t = v.trim();
    const r: KeywordCheck = !t || keep[i] === t ? { kind: 'ok' } : checkKeyword(t, exOf(i), allExOf(i));
    setChecks((c) => ({ ...c, [i]: r }));
    return r.kind !== 'bad';
  };
  /** 주제를 아직 안 골랐으면 주제 칩으로 데려가요 (질문은 주제를 고른 뒤에 답해요) */
  const needPick = () => {
    if (sv.pick != null) return false;
    showToast('먼저 이야기 주제를 골라요');
    setFlash((f) => ({ k: 'chips', n: (f?.n ?? 0) + 1 }));
    scrollTo('chips');
    sfx('wrong');
    return true;
  };

  const setKw = (i: number, v: string) => {
    if (needPick()) return;
    setSv((s) => {
      const a = s.a.slice();
      a[i] = v;
      return { ...s, a };
    });
    runCheck(i, v);
    sfx('tap');
  };
  const scrollTo = (key: string) => {
    const y = ys.current[key];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, listY.current + y - 80), animated: true });
  };
  const go = (i: number, noScroll = false) => {
    setKq(i);
    if (!noScroll) scrollTo(`q${i}`);
  };

  const mic = useDictation((t) => {
    const v = t.trim().replace(/[.!?]$/, '');
    if (!v) return;
    const a = sv.a.slice();
    a[kq] = v;
    setKw(kq, v);
    const nx = firstEmpty(a);
    if (nx != null) go(nx);
  });
  // 마이크를 쓸 수 없으면(권한 거절 · 기기에 없음) 처음부터 쓰기로 — 말하기 탭에 멈춰 있지 않게
  const kmode = kmodePick === 'voice' && (mic.problem === 'denied' || mic.problem === 'unavailable') ? 'write' : kmodePick;

  const build = () => {
    if (needPick()) return;
    const empty = firstEmpty();
    if (empty != null) {
      showToast(`Q${empty + 1} 키워드를 채워 주세요`);
      setFlash((f) => ({ k: empty, n: (f?.n ?? 0) + 1 }));
      go(empty);
      if (kmode === 'write') setTimeout(() => input.current?.focus(), 450);
      sfx('wrong');
      return;
    }
    const badI = St.qs.map((_, i) => i).filter((i) => sv.a[i] && !runCheck(i, sv.a[i]));
    if (badI.length) {
      showToast(`Q${badI[0] + 1} 키워드를 고쳐 주세요`);
      go(badI[0]);
      if (kmode === 'write') input.current?.focus();
      return;
    }
    let k = 0;
    const ks = sv.a.filter(Boolean);
    const raw = St.template.replace(/___/g, () => ks[k++] ?? '___');
    // 키워드를 빈칸에 그대로 넣으면 문법이 어긋날 수 있어요 (afraid of dark room · because ghost) → AI 교정을 한 번 거쳐요
    setFixing(true);
    const lang = ja ? { lang: 'ja' } : {};
    void aiFix({ kind: 'fix', text: raw, question: St.ask, stepId: 'story', ...lang })
      .then((r) => {
        setSv((s) => ({ ...s, para: r.fixed }));
        setAiWhy(r.why);
        setAiChange(r.fixed !== raw ? { from: raw, to: r.fixed } : null);
        // 바른 문단에서 자연스럽게 말하기: AI(kind better) → 규칙(naturalOf · jaNatural) — 바른 문단 · 키워드 넣은 문단과 같으면 빼요
        void aiBetter({ kind: 'better', text: r.fixed, question: St.ask, keywords: [], stepId: 'story', ...lang })
          .catch(() => null)
          .then((b) => {
            const local = ja ? jaNatural(r.fixed) : (naturalOf(r.fixed)?.text ?? null);
            const cands = [b?.better, local].filter((c) => !!c && (ja || !onlyContractions(r.fixed, c)));
            const t = pickNatural(cands, shown, [r.fixed, raw]);
            setNat(t ? { from: r.fixed, text: t } : null);
          });
      })
      .finally(() => {
        setFixing(false);
        sfx('correct');
        haptic('success');
        setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 120);
      });
  };

  // 문단을 그대로 두었으면 AI가 고친 낱말 모음 (고쳐 쓰면 표시를 지워요)
  const fixedWords = new Set(
    aiChange && sv.para === aiChange.to ? diffWords(normQ(aiChange.from), normQ(aiChange.to)).flatMap((p) => (p.fix ? p.fix.split(/\s+/).map((w) => w.replace(/[.,!?"]+$/g, '')) : [])).filter(Boolean) : [],
  );

  // 바른 문장 줄: 실제로 고친 자리 (dont → doesn't) — 없으면 AI 이유 줄에서 '→' 항목
  const storyEdits = aiChange && sv.para === aiChange.to ? editsOfParts(diffWords(normQ(aiChange.from), normQ(aiChange.to))) : editsOnly(aiWhy);

  const done = () => {
    const p = sv.para.trim();
    if (/___/.test(p)) {
      showToast('빈칸(___)을 내 말로 채워 주세요');
      return;
    }
    onParagraph(p);
  };

  const foot = sv.para ? (
    <YellowButton label="완료하기" onPress={done} />
  ) : (
    <>
      <ModeTabs
        tabs={[
          ['voice', '말하기'],
          ['write', '쓰기'],
        ]}
        value={kmode}
        onChange={(m) => {
          mic.stop();
          setKmode(m);
          rememberMode(m);
          if (m === 'write') setTimeout(() => input.current?.focus(), 60);
        }}
      />
      {kmode === 'voice' && mic.problem ? (
        <SpeechProblemLine problem={mic.problem} style={styles.problem} color={Colors.inkSub} />
      ) : null}
      {/* 입력칸은 말하기 · 쓰기 모두 처음부터 (모든 말하기 · 쓰기 화면 같은 규칙) — 말하기는 들린 말이 여기 적혀요 */}
      <View style={styles.inBox}>
        <TextInput
          ref={input}
          value={kmode === 'voice' && mic.listening ? mic.text : (sv.a[kq] ?? '')}
          editable={kmode === 'write'}
          onChangeText={(v) => {
            if (needPick()) return;
            const i = kq;
            setSv((s) => {
              const a = s.a.slice();
              a[i] = v;
              return { ...s, a };
            });
            clearTimeout(timers.current[i]);
            timers.current[i] = setTimeout(() => runCheck(i, v), 800);
          }}
          onSubmitEditing={() => {
            runCheck(kq, sv.a[kq] ?? '');
            const nx = firstEmpty();
            if (nx != null && nx !== kq) go(nx);
          }}
          onFocus={kwRing.onFocus}
          onBlur={kwRing.onBlur}
          // 칸 위 질문 줄 없이, 몇 번 답인지는 안내 문구로 (지금 질문 카드는 보라 테두리로 보여요)
          placeholder={kmode === 'voice' ? (mic.listening ? '듣고 있어요…' : `Q${kq + 1} · 마이크를 누르고 키워드를 말해요`) : `Q${kq + 1} 키워드 (영어)`}
          placeholderTextColor="#A39C8E"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          blurOnSubmit={false}
          style={StyleSheet.flatten([styles.in, kwRing.ringStyle, checks[kq]?.kind === 'bad' && styles.inBad])}
          accessibilityLabel={`Q${kq + 1} 키워드`}
        />
      </View>
      {kmode === 'voice' && !ready ? (
        <MicButton listening={mic.listening} label="눌러서 말하기" disabled={!mic.available} onPress={() => mic.toggle(exOf(kq).flatMap((e) => e.split(' ')))} />
      ) : (
        <BuildButton ready={ready} busy={fixing} onPress={build} />
      )}
    </>
  );

  return (
    <View style={styles.flex}>
      <StudyTop title="My Story" done={St.qs.filter((_, i) => (sv.a[i] ?? '').trim()).length} total={St.qs.length} soundOff={sound.soundOff} onToggleSound={sound.toggle} onClose={() => setQuit(true)} />
      <StudyLayout foot={foot} scrollRef={scroll}>
        <PText style={styles.intro} color={Colors.inkSub}>
          {St.ask}
        </PText>
        <View onLayout={(e) => (ys.current.chips = e.nativeEvent.layout.y)}>
          <Flash n={flash?.k === 'chips' ? flash.n : 0}>
            <ChipScroll horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsWrap}>
              {St.options.map((o, i) => (
                <TopicChip
                  key={o}
                  label={o}
                  on={sv.pick === i}
                  onPress={() => {
                    sfx(sv.pick === i ? 'tap' : 'toggle');
                    setSv((s) => ({ ...s, pick: i }));
                  }}
                />
              ))}
            </ChipScroll>
          </Flash>
        </View>
        <View style={styles.list} onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
          {/* 주제를 고르기 전엔 질문이 흐리게 잠겨 있어요 — 누르면 주제 칩으로 */}
          {sv.pick == null ? <Pressable onPress={needPick} accessibilityRole="button" accessibilityLabel="먼저 이야기 주제를 골라요" style={styles.lock} /> : null}
          {St.qs.map(([en, ko], i) => {
            const c = checks[i];
            return (
              <View key={i} style={sv.pick == null ? styles.locked : undefined} onLayout={(e) => (ys.current[`q${i}`] = e.nativeEvent.layout.y)}>
                <Flash n={flash?.k === i ? flash.n : 0}>
                  <Pressable
                    onPress={() => {
                      // 카드를 누르면 아래 칸으로: 쓰기 = 커서 + 키보드 (올라오면 이 카드가 보이게 위로) · 말하기 = 바로 듣기 시작
                      go(i, true);
                      if (sv.pick == null) return;
                      if (kmode === 'write') {
                        input.current?.focus();
                        setTimeout(() => scrollTo(`q${i}`), 300);
                        return;
                      }
                      if (!mic.available) return;
                      // 듣는 중이면 멈추기만 (한 번 더 누르면 이 질문으로 다시 들어요)
                      if (mic.listening) return mic.stop();
                      mic.toggle(exOf(i).flatMap((e) => e.split(' ')));
                    }}
                    accessible={false} style={StyleSheet.flatten([styles.q, !sv.para && kq === i && styles.qNow])}>
                    {/* Q 번호 바로 옆에 질문 (2026-12-02) */}
                    <View style={styles.qh}>
                      <PText style={styles.qn}>Q{i + 1}</PText>
                      <PText style={styles.qen}>{en}</PText>
                      {!sound.soundOff && <SpeakerButton onPress={() => say(en)} />}
                    </View>
                    <PText style={styles.qko} color={Colors.inkSub}>
                      {ko}
                    </PText>
                    {/* 내 키워드: 카드에서는 보기만 · 쓰기는 아래 칸 (말하기면 들린 말이 여기로) */}
                    <View style={StyleSheet.flatten([styles.ans, !sv.para && kq === i && styles.ansNow, c?.kind === 'bad' && styles.inBad])}>
                      <PText style={styles.ansText} color={(sv.a[i] ?? '').trim() ? Colors.ink : '#A39C8E'} numberOfLines={1}>
                        {(sv.a[i] ?? '').trim() || (kq === i ? '아래 칸에 키워드를 채워요' : '키워드')}
                      </PText>
                    </View>
                    {c && c.kind !== 'ok' ? (
                      <Fix
                        c={c}
                        onFix={(v) => setKw(i, v)}
                        onKeep={() => {
                          setKeep((k) => ({ ...k, [i]: (sv.a[i] ?? '').trim() }));
                          setChecks((x) => ({ ...x, [i]: { kind: 'ok' } }));
                          sfx('tap');
                        }}
                      />
                    ) : null}
                    {exOf(i).length > 0 && (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ex}>
                        <PText style={styles.exLabel} color={Colors.inkSub}>
                          예시
                        </PText>
                        {exOf(i).map((w) => (
                          <Pressable
                            key={w}
                            onPress={() => {
                              const a = sv.a.slice();
                              a[i] = w;
                              setKw(i, w);
                              const nx = firstEmpty(a);
                              if (nx != null) go(nx, true);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`예시 ${w}`}
                            style={styles.exBtn}>
                            <PText style={styles.exText}>{w}</PText>
                          </Pressable>
                        ))}
                      </ScrollView>
                    )}
                  </Pressable>
                </Flash>
              </View>
            );
          })}
        </View>
        {sv.para ? (
          <View style={styles.para}>
            <View style={styles.spHead}>
              <Image source={require('@/assets/characters/c-upright-yellow.png')} style={styles.spChar} contentFit="contain" />
              <View style={styles.flex}>
                <PText style={styles.spTitle} color={Colors.purple}>
                  My Story
                </PText>
                <PText style={styles.spSub} color={Colors.inkSub}>
                  다듬어서 소리 내어 읽어 보세요
                </PText>
              </View>
              {!sound.soundOff && <SpeakerButton onPress={() => say(sv.para)} label="내 문단 듣기" tone="sky" size={40} />}
            </View>
            {editPara ? (
              <GrowInput answer
                value={sv.para}
                onChangeText={(v) => setSv((s) => ({ ...s, para: v }))}
                onBlur={() => setEditPara(false)}
                autoFocus
                multiline
                // 높이는 GrowInput 이 글에 맞춰요 (spTa minHeight 160 부터)
                style={styles.spTa}
                accessibilityLabel="내 문단"
              />
            ) : (
              // 내가 쓴 키워드(나의 표현)는 노란 형광펜 · 누르면 고쳐 쓸 수 있어요
              <Pressable onPress={() => setEditPara(true)} accessibilityRole="button" accessibilityLabel="내 문단 수정" accessibilityHint={sv.para}>
                <PText style={StyleSheet.flatten([styles.spTa, styles.spRead])}>
                  {markMine(sv.para, sv.a).map((part, k) =>
                    part.mine ? (
                      <PText key={k} style={styles.mine}>
                        {part.t}
                      </PText>
                    ) : fixedWords.size ? (
                      // AI가 고친 낱말: 초록 글씨 + 연한 초록 형광펜 (내가 쓴 키워드 노랑은 그대로)
                      part.t.split(/(\s+)/).map((w, n) =>
                        fixedWords.has(normQ(w).replace(/[.,!?"]+$/g, '')) ? (
                          <PText key={`${k}-${n}`} style={styles.aiFixed}>
                            {w}
                          </PText>
                        ) : (
                          w
                        ),
                      )
                    ) : (
                      part.t
                    ),
                  )}
                </PText>
              </Pressable>
            )}
            {/* AI가 고친 자리 (cuz → because …) — 갈래 이름(줄임말 · 맞춤법 …)은 빼요 (2026-12-02) */}
            {storyEdits.length > 0 && !editPara ? (
              <View style={[styles.typo, styles.fixBox]}>
                <FeedbackChip kind="fix" />
                <PText style={styles.ask} color="#8478B5">
                  {storyEdits.join(' · ')}
                </PText>
              </View>
            ) : null}
            {/* 자연스럽게 말하기: 바른 문장 칸과 같은 베이지 칸 · 자연스럽게 바꾼 곳은 라일락 (챌린지 · 대화와 같은 칩 · 글자) */}
            {nat && !editPara && samePlain(nat.from, sv.para) ? (
              <View style={[styles.typo, styles.fixBox]}>
                <FeedbackChip kind="nat" />
                <FixText text={nat.text} from={nat.from} tone="lilac" style={styles.natT} />
              </View>
            ) : null}
          </View>
        ) : null}
      </StudyLayout>
      <LessonModal
        open={quit}
        img="purple"
        title="정말 그만할까요?"
        desc="여기까지 한 건 저장돼요"
        yes="계속하기"
        no="그만하기"
        onYes={() => setQuit(false)}
        onNo={() => {
          setQuit(false);
          sfx('quit');
          onLeave();
        }}
      />
    </View>
  );
}

function TopicChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Pressable
      onPress={() => {
        if (!on) s.set(withSequence(withTiming(1.12, { duration: 160 }), withTiming(1, { duration: 260 })));
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}>
      {({ pressed }) => (
        <Animated.View style={[styles.chip, on && styles.chipOn, pressed && styles.chipDown, a]}>
          <PText style={styles.chipText}>{label}</PText>
        </Animated.View>
      )}
    </Pressable>
  );
}

/** 문단 만들기 버튼: 다 채우기 전엔 흐리고, 다 채우면 노랗게 살아나요 */
function BuildButton({ ready, busy = false, onPress }: { ready: boolean; busy?: boolean; onPress: () => void }) {
  const still = useReducedMotion();
  const s = useSharedValue(1);
  const was = useRef(ready);
  useEffect(() => {
    if (ready && !was.current) {
      // 움직임 줄이기면 커지지 않고 색만 바뀌어요 (프로토타입 .kw-build.wake { animation: none })
      if (!still) s.set(withSequence(withTiming(1.05, { duration: 200 }), withTiming(1, { duration: 300 })));
      sfx('toggle');
    }
    was.current = ready;
  }, [ready, s, still]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Animated.View style={a}>
      {/* 키워드를 다 채우기 전엔 공용 꺼진 모양 — 눌러도 비어 있는 칸을 알려 줘요 */}
      <StudyButton label={busy ? 'AI가 문장을 다듬는 중…' : '키워드로 문단 만들기'} onPress={busy ? () => undefined : onPress} dim={!ready} />
    </Animated.View>
  );
}

/** 오타 · 영어 아님 안내 (프로토타입 .kw-fix) */
function Fix({ c, onFix, onKeep }: { c: Exclude<KeywordCheck, { kind: 'ok' }>; onFix: (v: string) => void; onKeep: () => void }) {
  if (c.kind === 'bad')
    return (
      // 오타 안내와 같은 보라 칸 · 같은 보라 보기 버튼 (디자인 통일)
      <View style={styles.typo} accessibilityLiveRegion="polite">
        <View style={styles.tq}>
          <SparkIcon color="#9C8BDB" />
          <PText style={styles.tqText} color="#5B4BA8">
            {c.msg}
          </PText>
        </View>
        {c.fix ? (
          <>
            <PText style={styles.ask} color="#8478B5">
              이렇게 바꿔 볼까요?
            </PText>
            <View style={styles.opts}>
              <Pressable onPress={() => onFix(c.fix ?? '')} accessibilityRole="button" accessibilityLabel={`${c.fix} 로 바꾸기`} style={styles.opt}>
                <PText style={styles.optText}>{c.fix}</PText>
              </Pressable>
            </View>
          </>
        ) : null}
      </View>
    );
  return (
    <View style={styles.typo} accessibilityLiveRegion="polite">
      <View style={styles.tq}>
        <SparkIcon color="#9C8BDB" />
        <PText style={styles.tqText} color="#5B4BA8">
          오타 같아요 · <PText style={styles.tqWord}>{c.word}</PText>
        </PText>
        <Pressable onPress={onKeep} accessibilityRole="button" hitSlop={6}>
          <PText style={styles.keep} color="#8478B5">
            그대로 둘게요
          </PText>
        </Pressable>
      </View>
      <PText style={styles.ask} color="#8478B5">
        혹시 이 단어인가요?
      </PText>
      <View style={styles.opts}>
        {c.options.map((o) => (
          <Pressable key={o.word} onPress={() => onFix(o.value)} accessibilityRole="button" accessibilityLabel={o.word} style={styles.opt}>
            <PText style={styles.optText}>{o.word}</PText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** 빠진 칸 강조: 연보라로 두 번 깜빡여요 (kwNeed) */
function Flash({ n, children }: { n: number; children: React.ReactNode }) {
  const still = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!n) return;
    // 움직임 줄이기면 깜빡이지 않고 3px 테두리만 잠깐 (프로토타입 reduced-motion: outline 3px solid #9C8BDB)
    if (still) v.set(withSequence(withTiming(1, { duration: 0 }), withDelay(1600, withTiming(0, { duration: 0 }))));
    else v.set(withSequence(withTiming(1, { duration: 200 }), withTiming(0.2, { duration: 300 }), withTiming(1, { duration: 300 }), withTiming(0, { duration: 800 })));
  }, [n, v, still]);
  const a = useAnimatedStyle(() => {
    const k = v.get();
    // 꺼진 상태도 같은 모양의 투명 그림자로 — undefined 를 넘기면 웹(Reanimated processBoxShadowWeb)이 멈춰서 My Story 단계가 깨졌어요 (점검 2026-12-09)
    if (k <= 0.01) return { boxShadow: '0 0 0 0px rgba(156,139,219,0)', borderRadius: 22 };
    return { boxShadow: still ? '0 0 0 3px #9C8BDB' : `0 0 0 ${4 * k}px rgba(156,139,219,${0.9 * k})`, borderRadius: 22 };
  });
  return <Animated.View style={a}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  intro: { marginHorizontal: 2, marginTop: 8, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 21 },
  chipsWrap: { marginHorizontal: -16 },
  chips: { gap: 8, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 8 },
  chip: { minHeight: 40, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2.5, borderColor: Colors.ink, borderBottomWidth: 5.5, backgroundColor: Colors.white, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.yellow },
  chipDown: { borderBottomWidth: 2.5, marginTop: 3 },
  chipText: { fontFamily: Font.body800, fontSize: 14, lineHeight: 19 },
  list: { gap: 10 },
  locked: { opacity: 0.4 },
  lock: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 5 },
  q: { gap: 6, padding: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: '4px 4px 0 #1E1A2B' },
  qNow: { borderColor: Colors.purple, boxShadow: '4px 4px 0 #493087' },
  qh: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qn: { fontFamily: Font.display, fontSize: 15, lineHeight: 21, color: Colors.ink, alignSelf: 'flex-start', paddingTop: 5 },
  qen: { flex: 1, minWidth: 0, fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  qko: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  // 아래 쓰기 칸: 모든 레벨 같은 쓰기 칸 (ANSWER_FIELD) — 키워드라 한 줄 높이
  inBox: { gap: 6 },
  in: { ...ANSWER_FIELD, minHeight: 52, height: 52, textAlignVertical: 'center' },
  // 카드 안 내 키워드 (보기만): 베이지 '내 답' 칸
  ans: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1' },
  ansNow: { borderColor: Colors.purple, borderStyle: 'dashed' },
  ansText: { fontFamily: Font.body700, fontSize: 15, lineHeight: 21 },
  inBad: { borderColor: L.noRed, backgroundColor: '#FFF4F6' },
  ex: { alignItems: 'center', gap: 6, paddingTop: 2 },
  exLabel: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15, marginRight: 2 },
  exBtn: { height: 30, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: L.muted, justifyContent: 'center' },
  exText: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 17 },
  typo: { gap: 8, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 12, borderRadius: 14, backgroundColor: '#F3EFFB' },
  // 바른 문장 칸: 대화 피드백과 같은 베이지 바탕 + 베이지 테두리 (2026-12-02)
  fixBox: { backgroundColor: '#FBF8F1', borderWidth: 1.5, borderColor: Colors.line },
  // 자연스럽게 말하기 글자: 챌린지 · 대화 피드백 칸 글자와 같아요
  natT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
  tq: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tqText: { flex: 1, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  tqWord: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: '#5B4BA8', textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: '#E07A97' },
  keep: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, textDecorationLine: 'underline' },
  ask: { fontFamily: Font.body700, fontSize: 12, lineHeight: 16 },
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opt: { height: 34, paddingHorizontal: 16, borderRadius: 17, borderWidth: 1.5, borderColor: '#C9BDEB', borderBottomWidth: 3.5, backgroundColor: Colors.white, justifyContent: 'center' },
  optText: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 19 },
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  para: { marginTop: 6, gap: 12, paddingTop: 18, paddingHorizontal: 16, paddingBottom: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: '4px 4px 0 #1E1A2B' },
  spHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  spChar: { width: 46, height: 30 },
  spTitle: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  spSub: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  spRead: { minHeight: 160 },
  mine: { backgroundColor: Colors.yellow, fontFamily: Font.body700 },
  aiFixed: { color: FIX_GREEN, backgroundColor: FIX_GREEN_BG, fontFamily: Font.body900 },
  spTa: { minHeight: 160, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1', fontFamily: Font.body500, fontSize: 15.5, lineHeight: 26, color: Colors.ink, textAlignVertical: 'top' },
});
