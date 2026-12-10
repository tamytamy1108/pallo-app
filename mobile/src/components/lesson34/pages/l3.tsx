import { FeedbackChip } from '@/components/lesson/fix-text';
import { GrowthPaper } from '../blocks/news';
import { useEffect, useRef, useState } from 'react';
import { StarIcon } from '@/components/lesson/icons';
import { coach, pickNatural, useShown, type CoachResult } from '@/lib/ai-coach';
import { BetterBox, jaOf } from '../parts';
import { router } from '@/lib/router';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { ANSWER_FIELD, BODY_TOP } from '@/components/lesson/lesson-ui';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import type { Lv3Unit } from '@/data/lessons34';
import { haptic, sfx } from '@/lib/feedback';
import { stepKey } from '@/state/progress';
import { stopSpeaking } from '@/lib/tts';

import { lesson34Href, type StepCtx } from '../finish';
import { answers, setAfter, setAns, useAnswers } from '../store';
import { keywordRe, naturalOf, nrm, sentences, words } from '../text';
import { CmpBox, FootRow, GoBtn, Spk, SUB } from '../ui';
import { Passage } from '../passage';
import { KoReveal } from '../ko-reveal';
import { KeyboardLiftView } from '@/components/ui/keyboard-lift';
import { VoiceField } from '../voice-field';
import { Intro, PCard, PFoot, Stats } from './common';
import type { PageApi } from './study-shell';

type P = { ctx: StepCtx; D: Lv3Unit; api: PageApi };

/** 예습 ② TOPIC 지문 읽기 (프로토타입 STEP_VIEW.tread · 말하지 않아요 · 듣고 읽기만) */
export function TopicRead({ D, api }: P) {
  const { progress } = api;
  useEffect(() => progress(0, 1), [progress]);
  const T = D.topic;
  const hl = new RegExp(`(${T.expr.map(([x]) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]")).join('|')})`, 'i');
  return (
    <>
      <ScrollView style={st.flex} contentContainerStyle={st.body} showsVerticalScrollIndicator={false}>
        <Passage kicker="TOPIC" title={T.title} lines={T.lines} withKo soundOff={api.soundOff} hl={hl} />
      </ScrollView>
      <PFoot>
        <FootRow>
          <GoBtn
            label={api.doneLabel}
            onPress={() => {
              // 전체 듣기 중이면 소리부터 멈춰요 (축하 화면 위로 계속 읽지 않게)
              stopSpeaking();
              api.finish();
            }}
          />
        </FootRow>
      </PFoot>
    </>
  );
}

/** 예습 ④ 오늘의 질문 미리 보기: 6개 훑고 말하고 싶은 3개에 별표 (프로토타입 STEP_VIEW.pick6) — 별표는 본학습 AI 대화 순서가 돼요 */
export function Pick6({ ctx, D, api }: P) {
  const key = stepKey(ctx.lv, ctx.unit, 'pick6');
  const sel = ((useAnswers().ans[key]?.[0] as number[] | undefined) ?? []).filter((i) => i != null);
  // 위 막대: 별표한 질문 수 / 3
  const { progress } = api;
  useEffect(() => progress(Math.min(sel.length, 3), 3), [progress, sel.length]);
  const tap = (i: number) => {
    if (sel.includes(i)) setAns(key, [sel.filter((x) => x !== i)]);
    else if (sel.length >= 3) {
      showToast('3개까지 골라요');
      return;
    } else setAns(key, [[...sel, i]]);
    sfx('tap');
    haptic('select');
  };
  return (
    <>
      <ScrollView style={st.flex} contentContainerStyle={st.body} showsVerticalScrollIndicator={false}>
        <Intro text="말하고 싶은 질문 3개에 별표해요" />
        {D.daily.map((q, i) => {
          const on = sel.includes(i);
          return (
            <Pressable key={i} onPress={() => tap(i)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={q.en}>
              <PCard style={StyleSheet.flatten([st.q, on && st.qOn])}>
                <View style={StyleSheet.flatten([st.star, on && st.starOn])}>
                  <StarIcon on={on} />
                </View>
                <View style={st.flex}>
                  <PText style={st.qn} color={SUB}>{`Q${i + 1}`}</PText>
                  <PText style={st.qb}>{q.en}</PText>
                  <KoReveal text={q.ko} style={st.qe} />
                </View>
              </PCard>
            </Pressable>
          );
        })}
      </ScrollView>
      <PFoot>
        <FootRow>
          <GoBtn label={sel.length === 3 ? api.doneLabel : `별표 ${sel.length}/3`} disabled={sel.length !== 3} onPress={() => api.finish()} />
        </FootRow>
      </PFoot>
    </>
  );
}

/** 복습 Before / After: AI 대화 때 답 ↔ 지금 답 (단어 수 · 키워드 · 문장 / 답) — 프로토타입 STEP_VIEW.ba */
export function BeforeAfter({ ctx, D, api }: P) {
  const fromKey = stepKey(ctx.lv, ctx.unit, 'dtalk');
  const meKey = stepKey(ctx.lv, ctx.unit, 'ba');
  const qs = D.daily;
  const [before] = useState(() => (answers().ans[fromKey] ?? []) as (string | undefined)[]);
  // 비교할 질문: AI 대화 때 답한 질문 중 앞 3개 (필수 3개 · 보너스까지 다 다시 쓰라고 하지 않아요)
  const [idx] = useState(() => {
    const has = qs.map((_, i) => i).filter((i) => before[i]);
    return has.length ? has.slice(0, 3) : [0, 1];
  });
  // AI 대화를 안 했으면 비교할 BEFORE 가 없어요 — 위에 알려 주고, 결과엔 BEFORE · 늘어난 단어 수를 빼요
  const noBefore = !idx.some((i) => before[i]);
  const [after, setAfterLocal] = useState<string[]>(() => {
    const a = answers().after[meKey];
    return Array.isArray(a) ? a : [];
  });
  const [out, setOut] = useState<null | { a: string[] }>(null);
  // AI 가 내 답을 고친 바른 문장 + 자연스럽게 말하기 (질문 번호 → 결과 · 받는 중이면 없음 · 두 칸 따로 · 사용자 요청 2026-12-07)
  const [better, setBetter] = useState<Record<number, CoachResult>>({});
  // 이 화면에서 이미 보여 준 자연스럽게 말하기 — 질문마다 같은 예문이 또 나오지 않게
  const shown = useShown();
  // 위 막대: 다시 답한 질문 수 / 질문 수 (비교하면 다 찬 막대)
  const { progress } = api;
  const nAfter = idx.filter((i) => (after[i] ?? '').trim()).length;
  useEffect(() => progress(out ? idx.length : Math.min(nAfter, idx.length), idx.length), [progress, out, nAfter, idx.length]);
  const write = (i: number, v: string) => {
    const a = [...after];
    a[i] = v;
    setAfterLocal(a);
    setAfter(meKey, a);
  };
  const compare = () => {
    if (!idx.some((i) => after[i]?.trim())) {
      showToast('한 문장이라도 다시 답해 주세요');
      return;
    }
    const a = after.map((x) => x?.trim() ?? '');
    setOut({ a });
    setBetter({});
    idx
      .filter((i) => a[i])
      .forEach((i) => {
        const kws = qs[i].kw.map((k) => D.keywords[k]).filter(Boolean);
        const keywords = kws.length ? kws : D.keywords;
        const ja = jaOf(qs[i].en);
        // 바른 문장(AI 교정) → 그 문장에서 자연스럽게 말하기(AI) · 없으면 규칙으로 다듬은 문장 → 키워드 예문 (이미 보여 준 건 빼요)
        void coach({ text: a[i], ja, question: qs[i].en, keywords, stepId: 'ba' }, shown).then((c) => {
          const nat = c.better ?? pickNatural([ja ? null : naturalOf(c.fixed ?? a[i])?.text, ...keywords.map((k) => k[2])], shown, [a[i], c.fixed]);
          setBetter((b) => ({ ...b, [i]: { ...c, better: nat } }));
        });
      });
  };
  const view = (() => {
    if (!out) return null;
    const a = out.a;
    const all = idx.map((i) => a[i] || '').join(' ');
    const old = idx.map((i) => before[i] || '').join(' ');
    // 키워드는 AI 대화와 같은 규칙(keywordRe)으로 찾아요 — grown on · slowing down 처럼 꼴이 바뀐 것도
    const used = D.keywords.filter(([w]) => keywordRe(w).test(nrm(all))).map((k) => k[0]);
    const filled = idx.filter((i) => a[i]);
    const sAvg = Math.round(filled.reduce((n, i) => n + sentences(a[i]), 0) / Math.max(1, filled.length));
    return { all, old, used, filled, sAvg };
  })();
  // 신문에 실을 질문: 대화 때 답과 지금 답이 다 있는 첫 질문
  const growth = (() => {
    if (!out || !view || noBefore) return null;
    const i = view.filled.find((k) => before[k]);
    if (i == null) return null;
    return { unit: ctx.unit, oldW: words(view.old), newW: words(view.all), kw: view.used.length, sAvg: view.sAvg, q: qs[i].en, before: before[i] ?? '', after: out.a[i] };
  })();
  // 확인(비교)을 누르면 아래에 생긴 결과로 스르르 내려가요 (안 내리면 생긴 줄 몰라요)
  const baScroll = useRef<ScrollViewInstance>(null);
  // 칸을 누르면 그 칸이 키보드 · 아래 '확인' 에 가리지 않게 위로 올려요 (카드 자리 + 카드 안 칸 자리 · 2026-12-02)
  const cardY = useRef<Record<number, number>>({});
  const fieldY = useRef<Record<number, number>>({});
  const showField = (i: number) => {
    setTimeout(() => {
      const y = (cardY.current[i] ?? 0) + (fieldY.current[i] ?? 0);
      baScroll.current?.scrollTo({ y: Math.max(0, y - 160), animated: true });
    }, 300);
  };
  // 신문이 있으면 신문 맨 위로 (맨 끝으로 내리면 신문을 지나쳐요)
  const newsY = useRef<number | null>(null);
  useEffect(() => {
    if (!out) return;
    const tm = setTimeout(() => {
      if (newsY.current != null) baScroll.current?.scrollTo({ y: Math.max(0, newsY.current - 12), animated: true });
      else baScroll.current?.scrollToEnd({ animated: true });
    }, 160);
    return () => clearTimeout(tm);
  }, [out]);
  return (
    <>
      {/* 키보드: 아이폰은 ScrollView 자동 여백, 안드로이드는 이 칸이 키보드만큼 줄여요 (앱 공통 KeyboardLiftView · 2026-12-08) */}
      <KeyboardLiftView iosScrollInsets>
        <ScrollView ref={baScroll} style={st.flex} contentContainerStyle={st.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {noBefore ? (
            <View style={st.nobefore}>
              <PText style={st.nobeforeT} color="#B4233A">
                AI 대화를 안 해서 비교할 답이 없어요
              </PText>
              <Pressable onPress={() => { stopSpeaking(); router.replace(lesson34Href(ctx.lv, ctx.unit, 'dtalk')); }} accessibilityRole="button" accessibilityLabel="AI 대화하러 가기" hitSlop={6}>
                {({ pressed }) => (
                  <View style={[st.nobeforeBtn, pressed && st.nobeforeBtnDown]}>
                    <PText style={st.nobeforeA} color={Colors.ink}>
                      AI 대화하기
                    </PText>
                  </View>
                )}
              </Pressable>
            </View>
          ) : null}
          {idx.map((i) => (
            <PCard key={i} style={st.baQ} onLayout={(e) => (cardY.current[i] = e.nativeEvent.layout.y)}>
              <View style={st.baH}>
                <PText style={st.qnBig}>{`Q${i + 1}`}</PText>
                <Spk text={qs[i].en} soundOff={api.soundOff} />
              </View>
              <PText style={st.qb}>{qs[i].en}</PText>
              <KoReveal text={qs[i].ko} style={st.qe} />
              {before[i] ? <CmpBox label="BEFORE · 대화 때" text={before[i] ?? ''} /> : null}
              {out ? (
                <View style={st.mine} accessibilityLabel={`Q${i + 1} 내 답`}>
                  <FeedbackChip kind="mine" />
                  <PText style={st.mineT} color={out.a[i] ? Colors.ink : SUB}>
                    {out.a[i] || '(답하지 않았어요)'}
                  </PText>
                </View>
              ) : (
                <View onLayout={(e) => (fieldY.current[i] = e.nativeEvent.layout.y)}>
                  <VoiceField value={after[i] ?? ''} onChangeText={(v) => write(i, v)} onFocus={() => showField(i)} placeholder="지금 다시 답해 보세요" style={st.ta} label={`Q${i + 1} 다시 답하기`} />
                </View>
              )}
            </PCard>
          ))}
          {out && view ? (
            <>
              {/* 주간 성장 신문 (2026-12-02): 대화 때 답이 있을 때만 — 숫자 줄은 신문 아래칸에 있어서 신문이 없을 때만 따로 */}
              {growth ? (
                <View onLayout={(e) => (newsY.current = e.nativeEvent.layout.y)}>
                  <GrowthPaper g={growth} />
                </View>
              ) : (
                <Stats
                  items={[
                    [noBefore ? String(words(view.all)) : `${words(view.old)}→${words(view.all)}`, '단어 수'],
                    [String(view.used.length), '키워드'],
                    [String(view.sAvg), '문장 / 답'],
                  ]}
                />
              )}
              {view.filled.map((i) => (
                <View key={i} style={st.cmpOne}>
                  {before[i] ? <CmpBox label="BEFORE" text={before[i] ?? ''} /> : null}
                  <CmpBox label="AFTER" text={out.a[i]} after />
                  {!better[i] ? <BetterBox soundOff={api.soundOff} /> : null}
                  {better[i]?.fixed ? <BetterBox kind="fix" r={{ kind: 'better', better: better[i].fixed ?? '', why: better[i].why }} soundOff={api.soundOff} from={out.a[i]} /> : null}
                  {better[i]?.better ? <BetterBox kind="nat" r={{ kind: 'better', better: better[i].better ?? '', why: [] }} soundOff={api.soundOff} from={better[i].fixed ?? out.a[i]} /> : null}
                </View>
              ))}
              <BaNext longer={!noBefore && words(view.all) > words(view.old)} used={view.used} sAvg={view.sAvg} />
            </>
          ) : null}
        </ScrollView>
      </KeyboardLiftView>
      <PFoot>
        <FootRow>{out ? <GoBtn label={api.doneLabel} onPress={() => api.finish()} /> : <GoBtn label="확인" onPress={compare} />}</FootRow>
      </PFoot>
    </>
  );
}

/** 비교 아래 한 줄: 쓴 키워드 · 다음엔 (프로토타입 .ba-next) */
function BaNext({ longer, used, sAvg }: { longer: boolean; used: string[]; sAvg: number }) {
  const tips = [used.length ? '' : '키워드 하나 넣기', sAvg < 3 ? '이유 · 예시로 3문장' : ''].filter(Boolean);
  return (
    <PText style={st.next} color={SUB}>
      {longer ? '답이 더 길어졌어요! ' : ''}
      {used.length ? (
        <>
          {'쓴 키워드 '}
          <PText style={st.nextB}>{used.join(', ')}</PText>
        </>
      ) : null}
      {tips.length ? (
        <>
          {used.length ? ' · ' : ''}
          <PText style={st.nextB}>다음엔</PText>
          {` ${tips.join(' · ')}`}
        </>
      ) : null}
    </PText>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  nobefore: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#FDE3E8' },
  nobeforeT: { flex: 1, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  nobeforeBtn: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow },
  nobeforeBtnDown: { transform: [{ scale: 0.96 }] },
  nobeforeA: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 17 },
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: 10 },
  sit: { padding: 18, gap: 6, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: '#F2C79E', boxShadow: `4px 4px 0px ${Colors.ink}` },
  sitK: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 13 },
  sitB: { fontFamily: Font.body900, fontSize: 19, lineHeight: 27.55, letterSpacing: -0.3 },
  sitS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  tools: { flexDirection: 'row', gap: 8 },
  read: { paddingVertical: 6, paddingHorizontal: 14 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 11, paddingHorizontal: 12, marginHorizontal: -6 },
  lineTop: { borderTopWidth: 1, borderColor: Colors.line },
  lineNow: { backgroundColor: '#FFF6BF', borderRadius: 14, borderTopColor: 'transparent' },
  e: { fontFamily: Font.body700, fontSize: 15, lineHeight: 23.25 },
  hl: { backgroundColor: Colors.yellow },
  k: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75, marginTop: 2 },
  sq: { width: 36, height: 36, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  q: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14 },
  qOn: { backgroundColor: '#FFF6BF' },
  star: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  starOn: { backgroundColor: Colors.yellow },
  qn: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16 },
  qnBig: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  qb: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21.75 },
  qe: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75, marginTop: 3 },
  kws: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  kw: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  baQ: { padding: 14, gap: 8 },
  baH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ta: ANSWER_FIELD,
  // 비교한 뒤 내 답 (고칠 수 없게 · 베이지 '내 답' 칸 — Lv.0–2 와 같은 모양)
  mine: { borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1', borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  mineK: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16 },
  mineT: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22 },
  cmpOne: { gap: 10, marginTop: 8 },
  next: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginTop: 4 },
  nextB: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 20, color: Colors.ink },
});
