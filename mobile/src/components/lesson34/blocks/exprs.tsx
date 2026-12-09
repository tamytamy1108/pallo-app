import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';

import { KeyboardLiftView } from '@/components/ui/keyboard-lift';

import { MicButton, ModeTabs } from '@/components/lesson/lesson-ui';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { useDictation } from '@/components/lesson/voice';
import { rememberMode, startMode } from '@/state/answer-mode';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

import { Body, Foot, useRunner } from '../frame';
import { BetterBox, jaOf, TopPart, UpgradeCard } from '../parts';
import { coach, pickNatural, samePlain, useShown, type CoachResult } from '@/lib/ai-coach';
import { aiFix, junkWith, naturalOf, phraseRe, upgradeOf, words } from '../text';
import type { ExprsTask } from '../types';
import { CardHead, EndNote, FootRow, GoBtn, Msg, Spk, SUB } from '../ui';
import { ANSWER_FIELD } from '@/components/lesson/lesson-ui';
import { Appear } from '@/components/ui/appear';
import { useFocusRing } from '@/components/ui/grow-input';

import { WrongText } from '@/components/lesson/fix-text';

/**
 * 표현마다 카드 하나 · 그 표현을 넣어 내 예문 만들기 (프로토타입 TKV.exprs · v503).
 * Lv.1 · 2 My Story 와 같은 짜임 (2026-12-02): 카드는 보기만(내 예문 베이지 칸) · 쓰기는 아래 고정 칸 하나 (말하기 · 쓰기 탭).
 * 지금 쓰는 카드는 보라 테두리 · 카드를 누르면 아래 칸으로 (쓰기 = 키보드 · 말하기 = 바로 듣기).
 * 카드는 다 써도 흰 그대로 (My Story 처럼). 표현이 들어가고 4단어 이상인 카드가 need 개 이상이면 아래 버튼이 켜져요.
 */
export function ExprsBlock({ task: t }: { task: ExprsTask }) {
  const rt = useRunner();
  const [v, setV] = useState<Record<number, string>>({});
  // 지금 쓰는 표현 · 말하기/쓰기 (앱을 켜 둔 동안 고른 탭 유지)
  const [cur, setCur] = useState(0);
  const [modePick, setMode] = useState<'voice' | 'write'>(() => startMode(rt.noSpeak));
  const input = useRef<TextInputInstance | null>(null);
  // 포커스: 모든 레슨 답 칸 같은 노랑 · 주황 테두리 (브라우저 기본 테두리 대신 · 2026-12-02)
  const ring = useFocusRing({ onFocus: () => showCard(cur) }, true, true);
  // 지금 쓰는 카드가 아래 쓰기 칸 · 키보드에 가리지 않게: 카드 자리(본문 안 y)를 재 두고 그 카드가 위쪽에 오게 올려요 (My Story 와 같아요)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const gridY = useRef(0);
  const cardY = useRef<Record<number, number>>({});
  const showCard = (i: number, wait = 300) => {
    setTimeout(() => {
      const y = cardY.current[i];
      if (y != null) scroll.current?.scrollTo({ y: Math.max(0, gridY.current + y - 80), animated: true });
    }, wait);
  };
  // 다 쓰면 검수 화면: 칸마다 교정 · 더 좋은 문장 · 지문 예문
  const [review, setReview] = useState(false);
  // AI 교정 (경험 말하기 · Before/After · 팔로로 대화와 같은 /ai/feedback · 2026-12-02): 칸 번호 → AI 바른 문장 · 자연스럽게 말하기
  // (전엔 kind better 결과를 바른 문장으로 써서 키워드 예문을 덧붙인 문장이 '바른 문장'에 떴어요 — 바른 문장은 kind fix, 자연스럽게 말하기는 kind better · 2026-12-07)
  const [aiB, setAiB] = useState<Record<number, CoachResult>>({});
  // 이 화면에서 이미 보여 준 자연스럽게 말하기 — 칸마다 같은 문장이 또 나오지 않게
  const shown = useShown();
  // 켜지는 카드: 표현이 들어가고 · 4단어 이상 · 엉터리(dodge asdf qwer)가 아닌 영어 문장 (2026-12-02)
  const good = (i: number, x: string) => phraseRe(t.items[i][0]).test(x) && words(x) >= 4 && !junkWith(x, t.items[i][0]);
  const ok = (i: number) => good(i, v[i] ?? '');
  // 지금 칸이 왜 아직 안 켜졌는지 (아래 칸 바로 위 한 줄)
  const whyNot = (i: number) => {
    const x = (v[i] ?? '').trim();
    if (!x || good(i, x)) return '';
    if (!phraseRe(t.items[i][0]).test(x)) return `‘${t.items[i][0]}’ 넣어서 써요`;
    if (words(x) < 4) return `${4 - words(x)}단어 더 · 4단어 이상`;
    return '알아볼 수 있는 영어 문장으로 써요';
  };
  const n = t.items.filter((_, i) => ok(i)).length;
  const type = (i: number, text: string) => {
    const was = ok(i);
    const next = { ...v, [i]: text };
    setV(next);
    if (!was && good(i, text)) sfx('pick');
  };
  const firstEmpty = (from: Record<number, string>, after: number) => {
    const order = t.items.map((_, i) => (after + 1 + i) % t.items.length);
    return order.find((i) => !good(i, from[i] ?? ''));
  };
  const mic = useDictation((said) => {
    const x = said.trim();
    if (!x) return;
    const i = cur;
    const next = { ...v, [i]: x };
    type(i, x);
    const nx = firstEmpty(next, i);
    if (nx != null && nx !== i) setCur(nx);
  });
  const mode = modePick === 'voice' && (mic.problem === 'denied' || mic.problem === 'unavailable') ? 'write' : modePick;
  const pickCard = (i: number) => {
    setCur(i);
    if (mode === 'write') {
      setTimeout(() => input.current?.focus(), 30);
      return;
    }
    showCard(i, 60);
    if (!mic.available) return;
    if (mic.listening) return mic.stop();
    mic.toggle([t.items[i][0]]);
  };
  // 카드를 고르거나 다음 카드로 넘어가면 (키보드가 올라온 뒤) 그 카드를 보이게
  useEffect(() => {
    if (!review) showCard(cur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur]);
  const done = () => {
    mic.stop();
    rt.mark(true);
    rt.log({ k: t.kick, v: Object.values(v).join(' '), ok: true });
    sfx('correct');
    setReview(true);
    t.items.forEach(([w, m, ex], i) => {
      const mine = (v[i] ?? '').trim();
      if (!mine || junkWith(mine, w)) return;
      // 바른 문장은 AI 가 내 문장 전체를 읽고 정해요 (내 말 그대로 보내요 · 고칠 게 없다면 그대로) → 바른 문장에서 AI 자연스럽게 말하기.
      // AI 를 못 쓸 때만 규칙 교정 (없으면 규칙으로 다듬은 문장 · 지문 예문 · 내 말 · 이미 보여 준 문장은 빼요 · 2026-12-09 문장 전체 흐름)
      const F = aiFix(mine, []);
      const ja = jaOf(w);
      void coach({ text: mine, fallback: F.changed ? F.text : undefined, ja, question: `Make a sentence with “${w}”.`, keywords: [[w, m, ex]], stepId: 'exprs' }).then((c) => {
        const fixed = c.byAi ? (c.fixed && !samePlain(c.fixed, mine) ? c.fixed : null) : c.fixed && !samePlain(c.fixed, mine) ? c.fixed : F.changed ? F.text : null;
        const better = pickNatural([c.better, ja ? null : naturalOf(fixed ?? mine)?.text], shown, [mine, fixed, ex]);
        setAiB((a) => ({ ...a, [i]: { byAi: c.byAi, fixed, why: c.fixed ? c.why : c.byAi ? [] : F.why, better } }));
      });
    });
  };
  if (review) {
    const rows = t.items.map(([w, m, ex], i) => ({ i, w, m, ex, mine: (v[i] ?? '').trim() })).filter((r) => r.mine);
    // 고칠 문장: AI 가 고쳤거나(없으면 규칙 교정) 엉터리 문장
    const fixOf = (r: (typeof rows)[number]) => (junkWith(r.mine, r.w) ? null : aiB[r.i] ? aiB[r.i].fixed : aiFix(r.mine, []).changed ? aiFix(r.mine, []).text : null);
    const fixN = rows.filter((r) => fixOf(r) || junkWith(r.mine, r.w)).length;
    return (
      <>
        <Body>
          <TopPart soundOff={rt.soundOff} />
          <Msg text="AI가 내 예문을 검수했어요" />
          {rows.map((r, k) => {
            const F = aiFix(r.mine, []);
            const fx = fixOf(r);
            const junk = junkWith(r.mine, r.w);
            // AI 가 고칠 게 없다고 하면 규칙 교정한 판이 아니라 내 말에서 (2026-12-09)
            const up = junk ? null : upgradeOf(fx ?? (aiB[r.i]?.byAi ? r.mine : F.text));
            const used = phraseRe(r.w).test(r.mine);
            const nat = junk ? null : aiB[r.i]?.better;
            return (
              <Appear key={r.w} kind="tkRise" delay={k * 90}>
                <View style={styles.rv}>
                  <View style={styles.head}>
                    <PText style={styles.w}>{r.w}</PText>
                    <PText style={styles.m} color={SUB}>
                      {r.m}
                    </PText>
                  </View>
                  {/* 내 답: 모든 레벨 같은 베이지 칸 */}
                  <View style={styles.mineBox}>
                    <CardHead mine />
                    {/* 틀린 낱말 분홍 밑줄 (아래 바른 문장 초록과 짝) */}
                    <WrongText text={r.mine} fixed={fx ?? undefined} light style={styles.mine} />
                  </View>
                  {!used ? <Note k="표현 넣기" color="#C2416B" bg="#FBE1E8" text={`‘${r.w}’ 없이 썼어요`} /> : null}
                  {/* AI가 고친 문장: 모든 레벨 같은 보라 칸 */}
                  {junk ? (
                    <Note k="다시 써 봐요" color="#C2416B" bg="#FBE1E8" text="알아볼 수 없는 말이 섞여 있어요" />
                  ) : fx ? (
                    <BetterBox kind="fix" r={{ kind: 'better', better: fx, why: aiB[r.i]?.why ?? F.why }} soundOff={rt.soundOff} from={r.mine} />
                  ) : used ? (
                    <Note k="좋아요" color="#2F6B2A" bg="#EAF6E7" text="고칠 곳이 없어요" />
                  ) : null}
                  {/* 자연스럽게 말하기: 바른 문장에서 AI 가 다듬은 문장 (바른 문장과 따로 · 2026-12-07) */}
                  {nat ? <BetterBox kind="nat" r={{ kind: 'better', better: nat, why: [] }} soundOff={rt.soundOff} from={fx ?? r.mine} /> : null}
                  {up ? <UpgradeCard from={up.from} to={up.to} ko={up.ko} soundOff={rt.soundOff} source={rt.source} /> : null}
                  {r.ex ? <Note k="지문에서는" color={SUB} bg={Colors.cream} text={r.ex} soundOff={rt.soundOff} /> : null}
                </View>
              </Appear>
            );
          })}
        </Body>
        <Foot>
          <EndNote good={fixN === 0} rest={fixN === 0 ? `완벽해요! 예문 ${rows.length}개 모두 맞아요` : `좋아요! 고친 문장 ${fixN}개`}>
            <FootRow>
              <GoBtn label={rt.goLabel} onPress={rt.next} />
            </FootRow>
          </EndNote>
        </Foot>
      </>
    );
  }
  const [w0] = t.items[cur];
  return (
    // 아이폰: 키보드가 올라오면 아래 쓰기 칸도 같이 올라가요 (말하기 · 1:1 대화와 같아요)
    <KeyboardLiftView>
      <Body scrollRef={scroll}>
        <TopPart soundOff={rt.soundOff} />
        <View style={styles.grid} onLayout={(e) => (gridY.current = e.nativeEvent.layout.y)}>
          {t.items.map(([w, m, ex], i) => {
            const mine = (v[i] ?? '').trim();
            const now = i === cur;
            return (
              <Pressable key={w} onLayout={(e) => (cardY.current[i] = e.nativeEvent.layout.y)} onPress={() => pickCard(i)} accessible={false} style={StyleSheet.flatten([styles.box, now && styles.boxNow])}>
                {/* My Story 카드와 같은 짜임 (2026-12-02): 번호 · 표현 · 듣기 → 뜻 → 내 예문 칸 → (지금 카드만) 지문 예문 점선 칸 */}
                <View style={styles.head}>
                  <PText style={styles.n}>{i + 1}</PText>
                  <PText style={styles.w}>{w}</PText>
                  <Spk text={w} soundOff={rt.soundOff} />
                </View>
                <PText style={styles.m} color={SUB}>
                  {m}
                </PText>
                {/* 내 예문: 카드에서는 보기만 · 쓰기는 아래 칸 */}
                <View style={StyleSheet.flatten([styles.ans, now && styles.ansNow])}>
                  <PText style={styles.ansText} color={mine ? Colors.ink : '#A39C8E'}>
                    {mine || (now ? '아래 칸에 예문을 써요' : '예문')}
                  </PText>
                </View>
                {ex && now ? (
                  // 지문 예문: 지금 쓰는 카드에만 (쓸 때 참고 · 다른 카드는 짧게 · 사용자 결정 2026-12-02) · 점선 칸 안 맨 위에 작은 이름표 (Before / After 의 'BEFORE · 예습 때' 칸처럼)
                  <View style={styles.exChip}>
                    <PText style={styles.exLabel} color={SUB}>
                      지문 예문
                    </PText>
                    <PText style={styles.exText}>{ex}</PText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Body>
      <Foot>
        <ModeTabs
          tabs={[
            ['voice', '말하기'],
            ['write', '쓰기'],
          ]}
          value={mode}
          onChange={(m) => {
            mic.stop();
            setMode(m);
            rememberMode(m);
            if (m === 'write') setTimeout(() => input.current?.focus(), 60);
          }}
        />
        {mode === 'voice' && mic.problem ? <SpeechProblemLine problem={mic.problem} style={styles.problem} color={SUB} /> : null}
        {/* 아래 고정 칸 하나: 어느 표현인지는 안내 문구로 (지금 카드는 보라 테두리) */}
        <TextInput
          ref={input}
          value={mode === 'voice' && mic.listening ? mic.text : (v[cur] ?? '')}
          editable={mode === 'write'}
          onChangeText={(x) => type(cur, x)}
          onFocus={ring.onFocus}
          onBlur={ring.onBlur}
          onSubmitEditing={() => {
            const nx = firstEmpty(v, cur);
            if (nx != null && nx !== cur) setCur(nx);
          }}
          placeholder={mode === 'voice' ? (mic.listening ? '듣고 있어요…' : `${w0} · 마이크를 누르고 말해요`) : `${w0} 를 넣어 4단어 이상`}
          placeholderTextColor="#A39C8E"
          returnKeyType="next"
          blurOnSubmit={false}
          style={StyleSheet.flatten([styles.input, ring.ringStyle])}
          accessibilityLabel={`${w0} 예문`}
        />
        {whyNot(cur) ? (
          <PText style={styles.why} color="#C2416B">
            {whyNot(cur)}
          </PText>
        ) : null}
        {/* 말하기: 빈 카드가 남아 있으면 마이크는 늘 (3개를 채운 뒤에도 나머지 카드를 말할 수 있게 · 2026-12-02) — 3개가 넘으면 완성 버튼도 함께 */}
        {mode === 'voice' && n < t.items.length ? <MicButton listening={mic.listening} label="눌러서 말하기" disabled={!mic.available} onPress={() => mic.toggle([w0])} /> : null}
        {mode === 'write' || n >= t.need ? (
          <FootRow>
            <GoBtn label={n >= t.need ? `예문 ${n}개 완성` : `예문 ${n}/${t.need}`} disabled={n < t.need} onPress={done} />
          </FootRow>
        ) : null}
      </Foot>
    </KeyboardLiftView>
  );
}

/** 검수 한 줄 (이름 · 문장 · 듣기) */
function Note({ k, text, color, bg, soundOff }: { k: string; text: string; color: string; bg: string; soundOff?: boolean }) {
  return (
    <View style={StyleSheet.flatten([styles.note, { backgroundColor: bg }])}>
      <View style={styles.noteT}>
        <PText style={styles.noteK} color={color}>
          {k}
        </PText>
        <PText style={styles.noteB}>{text}</PText>
      </View>
      {soundOff !== undefined ? <Spk text={text} soundOff={soundOff} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { gap: 12 },
  // 카드: My Story 질문 카드와 같은 모양 (둥글기 22 · 그림자 4)
  box: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, padding: 16, gap: 6, boxShadow: `4px 4px 0 ${Colors.ink}` },
  // 지금 쓰는 카드: 보라 테두리 (My Story 와 같아요)
  boxNow: { borderColor: Colors.purple, boxShadow: '4px 4px 0 #493087' },
  ans: { minHeight: 44, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1' },
  ansNow: { borderColor: Colors.purple, borderStyle: 'dashed' },
  ansText: { fontFamily: Font.body700, fontSize: 15, lineHeight: 21 },
  why: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  n: { fontFamily: Font.display, fontSize: 15, lineHeight: 21, color: Colors.ink },
  w: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 22, fontFamily: Font.body900 },
  m: { fontSize: 13, lineHeight: 19, fontFamily: Font.body700 },
  // 쓰기 칸: 모든 레벨 같은 모양 (흰 바탕 · 얇은 베이지 테두리)
  input: { ...ANSWER_FIELD, minHeight: 52 },
  // 지문 예문 칸: 점선 테두리 · 위에 이름표 · 아래 문장
  exLabel: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15 },
  exChip: { gap: 2, marginTop: 2, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#C9C2B2' },
  exText: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  rv: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, padding: 14, gap: 8, boxShadow: `3px 3px 0 ${Colors.ink}`, marginBottom: 4 },
  mineBox: { gap: 4, paddingVertical: 10, paddingHorizontal: 16, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 18, backgroundColor: '#FBF8F1' },
  mine: { fontFamily: Font.body800, fontSize: 16, lineHeight: 24.8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12 },
  noteT: { flex: 1, gap: 2 },
  noteK: { fontSize: 11.5, lineHeight: 16, fontFamily: Font.body900 },
  noteB: { fontSize: 14.5, lineHeight: 21, fontFamily: Font.body800 },
});
