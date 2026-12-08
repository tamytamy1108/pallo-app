import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Pressable } from "@/components/ui/pressable";
import { FeedbackBand, useFinalMiss } from "@/components/lesson/feedback-band";
import { ExCard, ExplainCard } from "@/components/lesson/pick-task";
import {
  ASK_EXTRA,
  BulbButton,
  L,
  SpeakerButton,
} from "@/components/lesson/lesson-ui";
import { Shake } from "@/components/lesson/shake";
import { PText } from "@/components/ui/text";
import { Font } from "@/constants/fonts";
import { Colors } from "@/constants/theme";
import { GOOD_REACTIONS } from "@/data/lessons";
import { haptic, sfx } from "@/lib/feedback";
import { WordHead } from "@/components/lesson/word-head";
import { useThumbGap } from "@/components/lesson/use-thumb-gap";
import { useRevealAnswer, withMark } from "@/components/ui/reveal-answer";

import { Body, Foot, useRunner } from "../frame";
import { AnsCards, TopPart } from "../parts";
import { Ring, useCountdown } from "../ring";
import { fullPhraseRe, phraseRe, pickOne, shuffle } from "../text";
import type { PickTask, SayTask } from "../types";
import { KoReveal } from "../ko-reveal";
import {
  CardHead,
  FootRow,
  GoBtn,
  MarkBtn,
  Msg,
  SkipBtn,
  Spk,
  SUB,
  sayEn,
} from "../ui";
import { stripRuby } from '@/components/ui/text';

/**
 * 고르기 (프로토타입 TKV.pick): 뜻 · O/X · 듣고 고르기 · 빈칸 · 말하기 대신 고르기(alt) · 제한 시간.
 * 처음 틀리면 그 보기만 지우고 한 번 더 — 두 번째도 틀리면 정답 문장이 카드로 날아와요.
 * from: 말하기 문제(say)를 대신할 때, 그 문제의 머리 · 말풍선 · 카드를 그대로 보여요.
 */
export function PickBlock({ task, from }: { task: PickTask; from?: SayTask }) {
  const rt = useRunner();
  // 소리 끄기: 듣고 고르기 → 글자 보고 고르기
  const t = task.play && task.readAlt && rt.soundOff ? task.readAlt : task;
  return <PickInner key={t === task ? "a" : "b"} t={t} from={from} />;
}

function PickInner({ t, from }: { t: PickTask; from?: SayTask }) {
  const rt = useRunner();
  const { soundOff } = rt;
  const [order] = useState(() =>
    t.keep ? t.opts.map((_, i) => i) : shuffle(t.opts.map((_, i) => i)),
  );
  const [sel, setSel] = useState<number | null>(null);
  const [miss, setMiss] = useState<number[]>([]);
  const [rx] = useState(() => pickOne(GOOD_REACTIONS));
  // 두 번 틀리면: 답은 노란 칸으로 보이니 띠에는 짧은 응원만
  const miss2 = useFinalMiss();
  const [hintOn, setHintOn] = useState(false);
  // 보기 자리: 다른 레벨 고르기처럼 엄지 가까이 (화면 높이로 한 번만 정해요)
  const {
    ref: optsRef,
    onLayout: measureOpts,
    gap: thumbGap,
    measuring,
    onAboveLayout,
  } = useThumbGap();
  const cd = useCountdown();
  // 고르기 시계는 '읽고 고르는' 시간이라 말하기가 어려워요 모드에서도 켜 두되 1.5배 (다른 레벨 단어 카드 모드와 같아요)
  const timed = !!t.limit;
  const limit = t.limit ? Math.round(t.limit * (rt.noSpeak ? 1.5 : 1)) : 0;
  const done = sel != null;
  const right = done && (t.ans < 0 ? sel >= 0 : sel === t.ans);
  // 의견 · 편 고르기 (정답 없음): '정답이에요' 대신 '내 생각을 골랐어요'
  const opinion = t.ans < 0;
  const answer = typeof t.sayAns === "string" ? t.sayAns : t.opts[t.ans];
  const showCards = done && !right && t.ans >= 0 && !t.noCards;
  // 아래 카드가 없을 때도 정답 칸 · 고른 칸이 결과 띠에 가리지 않게 내려 줘요 (위로는 안 올려요 · 2026-12-04)
  const reveal = useRevealAnswer(done);
  const missRef = useRef(miss);
  useEffect(() => {
    missRef.current = miss;
  });

  useEffect(() => {
    if (t.play && !soundOff) {
      const tm = setTimeout(() => sayEn(t.play ?? "", false, 0.85), 300);
      return () => clearTimeout(tm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!timed || !limit) return;
    // 화면이 다 뜬 뒤(등장 움직임 0.6초)부터 시계를 돌려요 — 보기가 나오기 전에 시간이 줄지 않게
    const go = setTimeout(() => cd.start(limit, () => {
      // 시간이 끝나면 정답 공개 · 못 맞힌 문제로 세요 (점수 전체에서 빠지면 점수가 부풀려 보여요 · 2026-12-02)
      setSel(-1);
      if (t.ans >= 0) rt.mark(false);
      rt.setCombo(0);
      sfx("wrong");
      haptic("warning");
    }), 600);
    return () => clearTimeout(go);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 틀린 뒤 정답 카드가 다 날아오면 읽어 줘요
  useEffect(() => {
    if (!showCards || !answer) return;
    const n = answer.trim().split(/\s+/).length;
    const tm = setTimeout(() => sayEn(answer, soundOff, 0.92), n * 110 + 450);
    return () => clearTimeout(tm);
  }, [showCards, answer, soundOff]);

  const choose = (k: number) => {
    const ok = t.ans < 0 || k === t.ans;
    // 처음 틀리면 그 보기만 지우고 한 번 더 (시계는 계속 돌아요)
    if (!ok && !missRef.current.length) {
      setMiss([k]);
      // 아래 띠('Not quite! 한 번 더 해 봐요')가 같은 말을 해서 보라 팔로 말풍선은 띄우지 않아요 (2026-12-02)
      if (t.combo) rt.setCombo(0);
      sfx("wrong");
      haptic("error");
      return;
    }
    cd.stop();
    setSel(k);
    // 점수는 처음 고른 답으로: 한 번 틀린 뒤 맞히면 정답 칸은 노랗게 보이지만 '맞힌 문제'로 세지 않아요 (Lv.0 · 1 · 2 와 같은 규칙)
    if (t.ans >= 0) rt.mark(ok && !missRef.current.length);
    if (t.combo) rt.setCombo(ok && !missRef.current.length ? rt.combo + 1 : 0);
    rt.log({ k: t.kick ?? "", v: t.opts[k], ok });
    // 편 고르기(정답 없음)는 맞다 · 틀리다 소리 없이 고른 소리만
    sfx(t.ans < 0 ? "pick" : ok ? "correct" : "wrong");
    haptic(t.ans < 0 ? "select" : ok ? "success" : "error");
    if (t.then) {
      const add = t.then(k, ok);
      if (add.length) rt.insert(add);
    }
    // 정답 없는 빠른 고르기: 고른 보기를 잠깐 보여 주고 바로 다음
    // 말풍선에 고른 줄이 칠해진 걸 볼 수 있게 조금 더 머물러요 (못 찾으면 전처럼 0.38초)
    const shown = (t.ask ?? from?.ask)?.en.toLowerCase().includes(t.opts[k].trim().replace(/[.!?]+$/, '').toLowerCase());
    if (t.quick && t.ans < 0) setTimeout(rt.next, shown ? 900 : 380);
  };

  const head = from ?? t;
  // 정답 없는 고르기(DEBATE 반박): 고른 줄을 위 말풍선에서 노란 형광펜으로 (사용자 요청 2026-12-03)
  const baseAsk = t.ask ?? from?.ask;
  const markedAsk = baseAsk && t.ans < 0 && sel != null && sel >= 0 ? { ...baseAsk, mark: t.opts[sel] } : baseAsk;
  // 앞에서 이미 고른 보기 (같은 기록 이름 · 이 문제는 빼고)
  const usedOpts = new Set(t.usedFrom ? rt.logs().filter((x) => x.k.startsWith(t.usedFrom ?? '') && x.k !== t.kick).map((x) => x.v) : []);
  const showLabel = !t.btns && !!t.label && !(t.play && !soundOff);
  return (
    <>
      {/* 답하면 아래에 생긴 카드(정답 문장 · 예문 · 해설)까지 내려가요 — 맞혀도 (2026-12-02) */}
      <Body toEnd={showCards || (done && (t.q?.blank || t.explain)) || undefined} scrollRef={reveal.scrollRef}>
        {/* 시계는 맨 위 (모든 시간 제한 화면 같은 자리) */}
        {timed && !done ? (
          <Ring
            left={cd.left ?? limit}
            total={limit || 1}
            label="남은 시간"
          />
        ) : null}
        {/* 고르면 시작하는 시계 (DEBATE 반박): 고르는 동안은 회색으로 멈춰 있어요 */}
        {t.waitSec && !done ? (
          <View style={styles.wait} accessibilityLabel={`${t.waitSec}초 · 고르면 시작해요`}>
            <PText style={styles.waitT} color="#A39C8E">{`0:${String(t.waitSec).padStart(2, '0')}`}</PText>
            <PText style={styles.waitL} color={SUB}>
              고르면 시작해요
            </PText>
          </View>
        ) : null}
        <TopPart
          head={head.head}
          ask={markedAsk}
          card={t.card ?? from?.card}
          soundOff={soundOff}
        />
        {t.q ? (
          <View style={styles.card}>
            {t.q.big ? (
              // 단어 줄: 왼쪽 단어 · 맨 오른쪽 끝에 저장 · 소리 버튼
              <WordHead
                title={t.q.big}
                right={
                  t.mark || t.q.en ? (
                    <>
                      {t.mark ? (
                        <MarkBtn
                          en={t.mark[0]}
                          ko={t.mark[1]}
                          source={rt.source}
                        />
                      ) : null}
                      {t.q.en ? (
                        <Spk text={t.q.en} soundOff={soundOff} />
                      ) : null}
                    </>
                  ) : undefined
                }
              />
            ) : (t.mark || t.q.en) && !t.q.blank && !(!t.q.ex && t.q.en) ? (
              <CardHead>
                {t.mark ? (
                  <MarkBtn en={t.mark[0]} ko={t.mark[1]} source={rt.source} />
                ) : null}
                {t.q.en ? <Spk text={t.q.en} soundOff={soundOff} /> : null}
              </CardHead>
            ) : null}
            {/* 예문: Lv.0~2 예문 카드 그대로 (낱말 · 표현에 노랑 형광펜) */}
            {t.q.ex ? <ExCard ex={exParts(t.q.ex, t.q.big)} /> : null}
            {/* 문장 문제: 저장 · 듣기 버튼은 문장 오른쪽 같은 줄 (따로 한 줄을 쓰면 문장이 아래로 밀려요) */}
            {!t.q.big && (t.q.blank || (!t.q.ex && t.q.en)) ? (
              <View style={styles.sentRow}>
                <PText
                  style={StyleSheet.flatten([
                    t.q.blank ? styles.blank : styles.sent,
                    styles.sentText,
                  ])}
                >
                  {t.q.blank ?? t.q.en}
                </PText>
                {/* 빈칸 문제: 듣기는 답을 읽어 버려서 없어요 · 저장은 맞힌 뒤 정답이 들어간 문장으로 */}
                {t.q.blank ? (
                  t.mark ? (
                    // 자리는 처음부터 잡아 둬요 (맞힌 뒤 버튼이 생겨도 문장 · 보기가 움직이지 않게)
                    <View
                      style={StyleSheet.flatten([
                        styles.tools,
                        !right && styles.hidden,
                      ])}
                      pointerEvents={right ? "auto" : "none"}
                      accessibilityElementsHidden={!right}
                    >
                      <MarkBtn
                        en={t.mark[0]}
                        ko={t.mark[1]}
                        source={rt.source}
                      />
                    </View>
                  ) : null
                ) : t.mark || t.q.en ? (
                  <View style={styles.tools}>
                    {t.mark ? (
                      <MarkBtn
                        en={t.mark[0]}
                        ko={t.mark[1]}
                        source={rt.source}
                      />
                    ) : null}
                    {t.q.en ? <Spk text={t.q.en} soundOff={soundOff} /> : null}
                  </View>
                ) : null}
              </View>
            ) : null}
            {t.q.big && t.q.blank ? (
              <PText style={styles.blank}>{t.q.blank}</PText>
            ) : null}
            {/* 한국어 뜻은 눌러야 보여요 (Lv.3 같은 규칙 · 2026-12-02) */}
            <KoReveal text={t.q.ko} />
            {t.hint && hintOn ? (
              <View style={styles.hint} onLayout={onAboveLayout}>
                <PText style={styles.hintT}>
                  힌트 · 지문의 이 부분
                </PText>
                <PText style={styles.hintB}>{t.hint[0]}</PText>
                <PText style={styles.hintT} color={SUB}>
                  {t.hint[1]}
                </PText>
              </View>
            ) : null}
          </View>
        ) : null}
        {t.play && !soundOff ? (
          // 듣고 고르기: Lv.1·2 와 같은 줄 — 왼쪽 질문 · 오른쪽 공용 듣기 버튼 (40 · 하늘색)
          <View style={styles.play}>
            <PText style={styles.playQ}>{t.label ?? ""}</PText>
            <SpeakerButton
              onPress={() => sayEn(t.play ?? "", false, 0.85)}
              size={40}
              tone="sky"
              label="다시 듣기"
            />
          </View>
        ) : null}
        {/* 할 일 한 줄 (뜻을 골라요 · 지문 내용에 맞는 답을 골라요 …) — 듣고 고르기는 위 듣기 줄에 있어요 (2026-12-02) */}
        {showLabel ? (
          <PText style={StyleSheet.flatten([styles.label, thumbGap ? { marginTop: ASK_EXTRA + thumbGap } : null, measuring && styles.measuring])} color={SUB}>
            {t.label}
          </PText>
        ) : null}
        {t.btns ? null : (
          <View
            ref={withMark(optsRef, reveal.mark("opts"))}
            onLayout={measureOpts}
            style={StyleSheet.flatten([
              t.ox ? styles.ox : styles.opts,
              showLabel ? styles.optsAfterLabel : thumbGap ? { marginTop: ASK_EXTRA + thumbGap } : null,
              measuring && styles.measuring,
            ])}
          >
            {order.map((i) => {
              const used = usedOpts.has(t.opts[i]);
              const isRight = done && (i === t.ans || (t.ans < 0 && i === sel));
              const isWrong = (done && i === sel && !right) || miss.includes(i);
              return (
                <Pressable
                  key={i}
                  disabled={done || miss.includes(i)}
                  onPress={() => choose(i)}
                  accessibilityRole="button"
                  accessibilityLabel={stripRuby(t.opts[i])}
                  accessibilityState={{
                    selected: sel === i,
                    disabled: done || miss.includes(i),
                  }}
                  style={t.ox ? styles.oxCell : undefined}
                >
                  {({ pressed }) => (
                    <Shake on={isWrong}>
                      <View
                        ref={isRight ? reveal.mark("ans") : done && i === sel ? reveal.mark("pick") : undefined}
                        collapsable={false}
                        style={StyleSheet.flatten([
                          styles.opt,
                          t.ox && styles.oxOpt,
                          used && !isRight && styles.used,
                          isRight && styles.right,
                          isWrong && styles.wrong,
                          pressed && !done && styles.optOn,
                        ])}
                      >
                        {/* 앞 라운드에서 이미 받아친 말: 연보라 바탕 + 작은 '이미 받아쳤어요' */}
                        {used ? (
                          <PText style={styles.usedTag} color={Colors.purple}>
                            이미 받아쳤어요
                          </PText>
                        ) : null}
                        <PText
                          style={t.ox ? styles.oxT : styles.optT}
                          color={isWrong ? L.noInk : used && !isRight ? SUB : Colors.ink}
                        >
                          {t.opts[i]}
                        </PText>
                        {t.optsKo?.[i] ? (
                          <PText style={styles.optKo} color={SUB}>
                            {t.optsKo[i]}
                          </PText>
                        ) : null}
                      </View>
                    </Shake>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
        {showCards && answer ? (
          <AnsCards sentence={answer} soundOff={soundOff} />
        ) : null}
        {/* 해설은 띠가 아니라 보기 아래 카드로 — Lv.0~2 와 같은 카드 (모든 레벨 같은 자리 · 같은 모양).
            빈칸 문제는 Lv.0~2 처럼 정답이 들어간 문장을 예문 카드로 (표현에 노랑 형광펜 · 아래 줄은 해설) */}
        {done && t.q?.blank && t.q.en && t.ans >= 0 ? (
          <ExCard ex={exParts([t.q.en, t.explain ?? ""], t.opts[t.ans])} />
        ) : done && t.explain ? (
          <ExplainCard text={t.explain} />
        ) : null}
      </Body>
      <Foot>
        {/* 전구 힌트: 모든 레벨처럼 아래 오른쪽, 따로 한 줄 */}
        {t.hint && !done ? (
          <View style={styles.bulbRow}>
            <BulbButton
              on={hintOn}
              disabled={hintOn}
              label="힌트 · 지문에서 찾기"
              onPress={() => setHintOn(true)}
            />
          </View>
        ) : null}
        {t.btns && !done ? (
          <FootRow>
            <SkipBtn label={t.opts[1] ?? ""} onPress={() => choose(1)} />
            <GoBtn label={t.opts[0]} onPress={() => choose(0)} />
          </FootRow>
        ) : done && t.quick && t.ans < 0 ? null : done ? (
          <>
            <FeedbackBand
              kind={right ? "good" : "bad"}
              en={
                opinion && right
                  ? "Good pick!"
                  : right
                    ? rx[0]
                    : sel === -1
                      ? "Time’s up!"
                      : miss2[0]
              }
              ko={
                opinion && right
                  ? "내 생각을 골랐어요"
                  : right
                    ? "정답이에요"
                    : "아쉬워요"
              }
              soundOff={soundOff}
            />
            <FootRow>
              <GoBtn label={rt.goLabel} onPress={rt.next} />
            </FootRow>
          </>
        ) : miss.length ? (
          <FeedbackBand
            kind="retry"
            en="Not quite!"
            ko="한 번 더 해 봐요"
            soundOff={soundOff}
          />
        ) : t.footMsg ? (
          <Msg text={t.footMsg} />
        ) : null}
      </Foot>
    </>
  );
}

/** 예문을 형광펜 앞 · 낱말 · 뒤로 나눠요 (hooked on → got hooked on 의 hooked on) — 못 찾으면 형광펜 없이 */
function exParts([en, ko]: [string, string], word?: string) {
  const m = word
    ? (en.match(fullPhraseRe(word)) ??
      en.match(new RegExp("\\b" + phraseRe(word).source, "i")))
    : null;
  if (!m || m.index == null) return { pre: en, hl: "", post: "", ko };
  return {
    pre: en.slice(0, m.index),
    hl: m[0],
    post: en.slice(m.index + m[0].length),
    ko,
  };
}

const styles = StyleSheet.create({
  used: { backgroundColor: Colors.lavender, borderColor: '#B9ABE0' },
  usedTag: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, marginBottom: 2 },
  wait: { height: 46, borderRadius: 23, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: '#F0E9DA', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, marginBottom: 12 },
  waitT: { fontFamily: Font.display, fontSize: 20, lineHeight: 26, fontVariant: ['tabular-nums'] },
  waitL: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 17 },
  card: { gap: 10 },
  // 질문 22 · 빈칸 문장 23 — Lv.0~2 고르기(pick-task sent) · 상황 맵 퀴즈(word)와 같아요 (디자인 통일 2026-12-03)
  sent: {
    fontFamily: Font.display,
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: -0.3,
  },
  sentRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  sentText: { flex: 1, minWidth: 0 },
  tools: { flexDirection: "row", gap: 6, paddingTop: 2 },
  blank: {
    fontFamily: Font.body900,
    fontSize: 23,
    lineHeight: 30,
    letterSpacing: -0.3,
  },
  label: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 20, marginTop: ASK_EXTRA },
  optsAfterLabel: { marginTop: 8 },
  // Lv.1·2 pick-task listenRow · sent 와 같아요
  play: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  playQ: { flex: 1, fontFamily: Font.display, fontSize: 22, lineHeight: 30 },
  // 질문 → 보기: ASK_GAP (모든 레벨 같아요 · 질문 카드가 없을 때도)
  opts: { gap: 10, marginTop: ASK_EXTRA },
  ox: { flexDirection: "row", gap: 12, marginTop: ASK_EXTRA },
  oxCell: { flex: 1 },
  // 보기 모양: Lv.0~2 고르기(pick-task)와 같아요 — 굵은 아래 테두리 · 누르면/답하면 내려앉아요
  opt: {
    minHeight: 54,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: Colors.ink,
    borderBottomWidth: 6,
    backgroundColor: Colors.white,
    justifyContent: "center",
  },
  oxOpt: { minHeight: 96, alignItems: "center" },
  optOn: { borderBottomWidth: 2.5, marginTop: 3.5 },
  right: {
    backgroundColor: Colors.yellow,
    borderBottomWidth: 2.5,
    marginTop: 3.5,
  },
  // 오답: 모든 레벨 같은 빨간 점선 + 빨간 글씨
  wrong: {
    backgroundColor: L.noBg,
    borderColor: L.noRed,
    borderStyle: "dashed",
    borderBottomWidth: 2.5,
    marginTop: 3.5,
  },
  optT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  optKo: {
    fontFamily: Font.body700,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 2,
  },
  oxT: { fontFamily: Font.display, fontSize: 34, lineHeight: 42 },
  // 힌트 칸은 다른 힌트와 같은 연노랑 · 테두리 없음 (사용자 결정 2026-12-03)
  hint: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "#FFF4B8", gap: 3 },
  hintT: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  hintB: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19 },
  measuring: { opacity: 0 },
  hidden: { opacity: 0 },
  bulbRow: { alignItems: "flex-end" },
});
