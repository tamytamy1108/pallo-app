import { Image } from "expo-image";
import { rememberMode, startMode } from "@/state/answer-mode";
import { aiBetter } from "@/api/ai";
import { coach, pickNatural, plainOf, samePlain, type Shown } from "@/lib/ai-coach";
import { useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import { HugView } from "@/components/ui/hug-text";
import { GrowInput } from "@/components/ui/grow-input";
import { WrongText } from "@/components/lesson/fix-text";
import { ANSWER_FIELD, BODY_TOP, BulbButton } from "@/components/lesson/lesson-ui";
import { Pressable } from "@/components/ui/pressable";
import { PText } from "@/components/ui/text";
import { showToast } from "@/components/ui/toast";
import { speechProblemAction } from "@/components/lesson/speech-problem";
import { Font } from "@/constants/fonts";
import { Colors, ScrollEnd } from "@/constants/theme";
import type { Lv4Unit } from "@/data/lessons34";
import { sfx } from "@/lib/feedback";
import { SPEECH_PROBLEM_TEXT, useSpeech } from "@/lib/speech";
import { BubbleSpeaker, TalkFeedback } from "@/components/lesson/chat";
import { Waiting } from "@/components/lesson/talk-view";
import { TimeBar } from "@/components/lesson/time-bar";
import { useLearnPrefs } from "@/state/learn-prefs";
import { stepKey } from "@/state/progress";

import type { StepCtx } from "../finish";
import { answers, dropFree2, setFree2, setTalk } from "../store";
import { withBack } from "./dtalk";
import { jaOf } from "../parts";
import { aiFix, naturalOf, notEnglish, nrm, words } from "../text";
import { FootRow, GoBtn, MicKey, MissionCard, ModeTabs, SUB, sayEn } from "../ui";
import { Intro, PFoot, Stats } from "./common";
import type { PageApi } from "./study-shell";
import { stopSpeaking } from '@/lib/tts';

export const PPL_IMG = {
  Aiden: require("@/assets/images/lesson34/aiden.jpg"),
  Logan: require("@/assets/images/lesson34/logan.jpg"),
} as const;
const escRx = (x: string) =>
  x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[’']/g, "['’]");

/** FREE TALK 1:1 대화 설정 (프로토타입 mkFree2): 질문 1 · 4 · 5번 + 꼬리 질문 · SAY IT BETTER 2개 미션 */
function free2Of(D: Lv4Unit) {
  const F = D.free;
  const ups = D.better.map(([, up]) => up);
  const lines: [string, string, 1?][] = [
    [`${F[0].bg} ${F[0].en}`, F[0].ko],
    [
      "Why do you think so? Can you give me an example?",
      "왜 그렇게 생각해요? 예를 들어 줄래요?",
    ],
    [`${F[3].bg} ${F[3].en}`, F[3].ko],
    [
      "Interesting. How is that different from what most people think?",
      "흥미롭네요. 보통 사람들 생각과 어떻게 달라요?",
    ],
    [F[4].en, F[4].ko],
    [
      "Great points! You upgraded your English with SAY IT BETTER expressions.",
      "좋아요! SAY IT BETTER 표현으로 말을 업그레이드했어요.",
      1,
    ],
  ];
  return {
    who: "Aiden" as const,
    title: "FREE TALK · 1:1",
    lines,
    // 질문마다 30초 — 시간이 끝나면 다음 질문으로 (모든 시계 최대 30초 · 사용자 결정 2026-12-02)
    turnSec: 30,
    follow: {
      min: 10,
      en: "Interesting! Can you develop that a bit more? Why?",
      ko: "흥미롭네요! 조금 더 이어서 말해 줄래요? 왜요?",
    },
    // 미션 판정: 데이터의 핵심 구(넷째 칸)로 — 없으면 예전처럼 업그레이드 문장의 2~4번째 낱말 (둥근 따옴표는 곧은 따옴표로 맞춰 봐요)
    checks: D.better.map(([, up, , core]): [string, RegExp] => [
      up.replace(/[.]$/, ""),
      new RegExp(core ?? escRx(up.replace(/[’]/g, "'").split(" ").slice(1, 4).join(" ")), "i"),
    ]),
    mission: {
      need: 2,
      label: "SAY IT BETTER",
      en: `Before we wrap up, say that again with a SAY IT BETTER expression, like “${ups[0].replace(/[.]$/, "")}” or “${ups[1].replace(/[.]$/, "")}”.`,
      ko: "마무리 전에, SAY IT BETTER 표현으로 다시 말해 봐요.",
    },
    chips: ups,
    /** 힌트: 평소에 하는 말 → SAY IT BETTER 표현 (미션 목록과 겹치지 않게 · 2026-12-02) */
    pairs: D.better.map(([plain, up]) => [plain, up] as [string, string]),
  };
}

type Msg = {
  me?: boolean;
  en: string;
  ko?: string;
  /** 고친 문장 (dtalk 와 같은 교정 · 실제 앱은 AI) */
  fixed?: string;
  /** 고친 갈래 (맞춤법 · 문법 · 대문자 · 문장부호) + 고친 자리 */
  why?: string;
  /** 이렇게 말해 봐요 · 더 자연스러운 문장 */
  better?: string;
  /** 더 좋은 답변 예시: SAY IT BETTER 표현을 안 썼을 때 아직 안 쓴 표현 문장 */
  example?: string;
  /** 이 말에서 쓴 SAY IT BETTER 표현 */
  ups?: string[];
  /** 영어가 아니거나 알아볼 수 없는 답 — 교정 대신 짧은 안내 */
  nudge?: string;
};
type Mode = "say" | "write";

/**
 * 본학습 FREE TALK · 1:1 (프로토타입 STEP_VIEW.chat → renderChat · 대본 대화 — 실제 앱은 `/ai/talk`).
 * 질문당 1분 · 단답(10단어 미만)이면 꼬리 질문 · SAY IT BETTER 표현 2개 미션 (못 채우면 끝나기 전 다시 말할 기회 2번).
 */
export function FreeTalk1({
  ctx,
  D,
  api,
}: {
  ctx: StepCtx;
  D: Lv4Unit;
  api: PageApi;
}) {
  const [C] = useState(() => free2Of(D));
  const { noSpeak } = useLearnPrefs();
  // 끝내지 않은 대화는 이어서 (보낼 때마다 저장 · AI 대화 DAILY TOPIC 과 같아요 · 2026-12-02)
  const snapKey = stepKey(ctx.lv, ctx.unit, "free2");
  const [snap] = useState(() => answers().free2?.[snapKey]);
  const [log, setLog] = useState<Msg[]>(() =>
    snap
      ? withBack(snap.log as Msg[], { en: "Welcome back! Let’s pick up where we left off." })
      : [
          // Lv.4 는 한국어 해석 없이 (AI 말도 영어만)
          { en: C.lines[0][0] },
        ],
  );
  const [i, setI] = useState(snap?.i ?? 0);
  const [fuDone, setFuDone] = useState<Record<number, 1>>(snap?.fuDone ?? {});
  const [mtry] = useState(snap?.mtry ?? 0);
  // 질문마다 영어가 아닌 답은 한 번만 다시 묻고, 또 그러면 다음으로 넘어가요 (끝없이 같은 질문 반복 방지 · 2026-12-02)
  const [badDone, setBadDone] = useState<Record<number, 1>>(snap?.badDone ?? {});
  const [done, setDone] = useState(false);
  // 이 대화에서 이미 보여 준 '자연스럽게 말하기' · 더 좋은 답변 예시 — 같은 문장을 두 번 보여 주지 않아요 (사용자 요청 2026-12-07)
  const [shown] = useState<Shown>(() => new Set((snap?.log ?? []).flatMap((m: Msg) => [m.better, m.example].flatMap((x) => (x ? [plainOf(x)] : [])))));
  useEffect(() => {
    if (done || !log.some((m) => m.me)) return;
    setFree2(snapKey, { log: log.filter((m) => !m.en.startsWith("Welcome back!")), i, fuDone, mtry, badDone });
  }, [snapKey, done, log, i, fuDone, mtry, badDone]);
  const [cm, setCm] = useState<Mode>(() => (startMode(noSpeak) === "write" ? "write" : "say"));
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState(false);
  const [turnEnd, setTurnEnd] = useState(0);
  const [now, setNow] = useState(0);
  // 위 막대 · 숫자: 아래 '답한 질문 n/3' 과 같은 수 (예전엔 AI 말 줄 수 0/6 이라 아래와 달랐어요 · 2026-12-02)
  const { progress } = api;
  useEffect(() => progress(done ? 3 : Math.min(3, Math.ceil(i / 2)), 3), [progress, done, i]);
  const sendRef = useRef<(v: string) => void>(() => {});
  // 첫 질문이 길면 뒤집은 목록이 아래부터 보여서 질문 윗부분이 잘려요 → 처음 한 번은 맨 위(첫 질문 시작)부터 (사용자 요청 2026-12-02)
  const listRef = useRef<FlatList<Msg> | null>(null);
  const shownTop = useRef(false);
  const speech = useSpeech({
    onText: (text) => setDraft(text),
    onEnd: (text) => {
      if (text.trim()) sendRef.current(text.trim());
    },
    onProblem: (p) => showToast(SPEECH_PROBLEM_TEXT[p], speechProblemAction(p)),
  });

  // 이 질문 남은 시간 (질문이 올 때마다 1분)
  useEffect(() => {
    const t0 = Date.now();
    const tick = setInterval(() => setNow(Date.now()), 500);
    const first = setTimeout(() => {
      setTurnEnd(t0 + C.turnSec * 1000);
      setNow(Date.now());
    }, 0);
    const tm = setTimeout(() => sayEn(snap ? log[log.length - 1].en : C.lines[0][0], api.soundOff, 0.95, undefined, C.who), 280);
    return () => {
      clearInterval(tick);
      clearTimeout(first);
      clearTimeout(tm);
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mine = log
    .filter((m) => m.me)
    .map((m) => m.en)
    .join(" ");
  const checks = C.checks.map(([label, re]) => ({
    label,
    on: re.test(nrm(mine)),
  }));
  const nOn = checks.filter((c) => c.on).length;

  // 새 말이 오면(내 답 · 상대 말) 위를 보고 있었어도 맨 아래 새 말로 (뒤집은 목록의 0 = 맨 아래 · 사용자 요청 2026-12-02)
  const toNewest = () => setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }), 60);
  const push = (en: string, ko?: string) => {
    setLog((l) => [...l, { en, ko }]);
    toNewest();
    setTurnEnd(Date.now() + C.turnSec * 1000);
    // Aiden 은 남자 목소리
    setTimeout(() => sayEn(en, api.soundOff, 0.95, undefined, C.who), 280);
  };
  const send = (v: string) => {
    sfx("send");
    setDraft("");
    toNewest();
    // 영어가 아니거나 알아볼 수 없는 답: 가짜 교정 대신 짧은 안내 + 같은 질문을 다시 (다음으로 안 넘어가요)
    // 일본어 대화면 영어 규칙으로 거르지 않고 한국어만 (2026-12-07)
    const ja = jaOf(C.lines[i]?.[0]);
    const bad = ja ? (/[가-힣]/.test(v) ? "ko" : null) : notEnglish(v);
    if (bad && badDone[i]) {
      // 두 번째로 영어가 아니면: 교정 없이 다음 질문으로
      const nudged: Msg = { me: true, en: v, nudge: "다음 질문은 영어 문장으로 답해 봐요" };
      advance([...log, nudged], v, true);
      return;
    }
    if (bad) {
      setBadDone({ ...badDone, [i]: 1 });
      setLog((l) => [
        ...l,
        { me: true, en: v, nudge: bad === "ko" ? "영어 문장으로 답해 봐요" : "영어 문장으로 다시 말해 봐요" },
      ]);
      const q = [...log].reverse().find((m) => !m.me)?.en ?? C.lines[i][0];
      push(
        bad === "ko"
          ? `Could you try that in English? Even one short sentence is okay! ${q}`
          : `Sorry, I didn’t quite get that. Could you say it again? ${q}`,
      );
      return;
    }
    // 답 교정 (DAILY TALK 와 같은 규칙 — 실제 앱은 AI) + 더 자연스러운 문장 + 쓴 SAY IT BETTER 표현
    const msg: Msg = { me: true, en: v };
    const F = aiFix(v, []);
    if (F.changed) {
      msg.fixed = F.text;
      const tag = F.tags.join(" · ") || "문장 다듬기";
      msg.why = F.edits.length ? `${tag} · ${F.edits.join(" · ")}` : tag;
    }
    const hit = C.checks.filter(([, re]) => re.test(nrm(v))).map(([label]) => label);
    if (hit.length) msg.ups = hit;
    const said = nrm([...log.filter((m) => m.me).map((m) => m.en), v].join(" "));
    // 표현을 안 썼으면: 아직 안 쓴 SAY IT BETTER 표현으로 더 좋은 답변 예시 (사용자 요청 2026-12-01)
    // 너무 짧은 답(4단어 미만)에는 예시를 붙이지 않아요 — 내 답과 상관없는 문장처럼 보여서 (2026-12-02)
    const next = hit.length || words(v) < 4 ? undefined : C.checks.find(([, re]) => !re.test(said));
    // 자연스럽게 말하기는 늘: 규칙으로 다듬은 문장 → 아직 안 보여 준 SAY IT BETTER 문장 (예시에 넣을 표현 · 내 말 · 바른 문장과 다른 것 · 사용자 요청 2026-12-07)
    const nat = pickNatural([ja ? null : naturalOf(F.text)?.text, ...C.chips.filter((u) => !next || !samePlain(u, next[0]))], shown, [v, msg.fixed]);
    if (nat) msg.better = nat;
    const q = [...log].reverse().find((m) => !m.me)?.en ?? C.lines[i][0];
    const lang = ja ? { lang: "ja" } : {};
    // AI 교정 (/ai/feedback): 규칙 교정 위에서 AI 가 더 고치면(kind fix) 바른 문장을 바꾸고 → 그 바른 문장에서 자연스럽게 말하기(kind better)
    // → 다듬은 답에 그 표현을 넣은 예시 (서버가 없으면 규칙: 다듬은 답 + 표현 · 2026-12-07)
    // 바른 문장은 AI 가 내 말 그대로를 읽어 문장 전체 흐름으로 정해요 — 고칠 게 없다고 하면 낱말 규칙 교정을 거둬요 (2026-12-09 · AI 를 못 쓰면 규칙 교정한 판에서 이어 가요)
    void coach({ text: v, fallback: msg.fixed, ja, question: q, stepId: "free2" }, shown)
      .then(async (c) => {
        const fixed = c.fixed && !samePlain(c.fixed, v) ? c.fixed : c.byAi ? undefined : msg.fixed;
        const better = (c.better && !samePlain(c.better, v) ? c.better : null) ?? (msg.better && !samePlain(msg.better, fixed) ? msg.better : undefined);
        // 이미 보여 준 문장은 AI 문장으로 바뀌어도 다시 쓰지 않아요 (한 번 본 예시는 또 안 나오게 · 검토 반영 2026-12-07)
        let example: string | undefined;
        if (next) {
          const up = `${next[0]}.`;
          const r = await aiBetter({ kind: "better", text: better ?? fixed ?? v, question: q, keywords: [[next[0], "", up]], stepId: "free2", ...lang });
          // 규칙 교정의 'For example,' 이음말은 표현 문장과 어색해서 'Honestly,' 로
          const ex = r.better.trim().replace(" For example, ", " Honestly, ");
          // 자연스럽게 말하기 · 바른 문장 · 내 말 · 이미 보여 준 문장과 같으면 빼요
          example = pickNatural([ex], shown, [v, fixed, better]) ?? undefined;
        }
        if (fixed === msg.fixed && better === msg.better && !example) return;
        setLog((l) =>
          l.map((m) =>
            m === msg
              ? { ...m, ...(fixed !== msg.fixed ? { fixed, why: fixed ? c.why.join(" · ") || m.why || "문장 다듬기" : undefined } : {}), better, ...(example ? { example } : {}) }
              : m,
          ),
        );
      })
      .catch(() => {});
    advance([...log, msg], v, false);
  };
  /** 다음 줄로: 단답이면 꼬리 질문 한 번 → 다음 질문 → 마지막이면 표현 미션 확인 후 끝 */
  const advance = (nextLog: Msg[], v: string, skipFollow: boolean) => {
    setLog(nextLog);
    // 단답이면 다음으로 안 넘어가고 꼬리 질문 (한 질문에 한 번) — 표현 미션으로 다시 말하는 중이면(mtry) 꼬리 질문을 끼우지 않아요
    if (!skipFollow && mtry === 0 && words(v) < C.follow.min && !fuDone[i]) {
      setFuDone({ ...fuDone, [i]: 1 });
      push(C.follow.en);
      return;
    }
    const nx = C.lines[i + 1];
    const endNow = !nx || !!nx[2];
    // 표현 미션을 못 채워도 붙잡지 않아요 — 예전엔 끝나기 전에 다시 말하게 했는데 너무 길었어요 (사용자 결정 2026-12-02)
    setI(i + 1);
    if (nx) push(nx[0]);
    if (endNow) {
      setDone(true);
      dropFree2(snapKey);
      sfx("correct");
      setTalk(
        stepKey(ctx.lv, ctx.unit, "free2"),
        nextLog.filter((m) => m.me).map((m) => m.en),
      );
    }
  };
  useEffect(() => {
    sendRef.current = send;
  });

  const left = Math.round((turnEnd - now) / 1000);
  // 이 질문 시간(30초)이 끝나면: 내 차례였으면 다음 질문으로 넘어가요 — 답한 질문 3개를 다 못 채워도 붙잡지 않게 (사용자 결정 2026-12-02)
  const overAt = useRef(0);
  useEffect(() => {
    if (done || noSpeak || !turnEnd || left > 0 || overAt.current === turnEnd) return;
    const mineTurn = log.length > 0 && !log[log.length - 1].me;
    if (!mineTurn) return;
    overAt.current = turnEnd;
    // 화면을 그리는 중이 아니라 다음 차례에 (시계 tick 처럼)
    const tm = setTimeout(() => {
      speech.stop();
      setDraft("");
      showToast("시간이 끝나서 다음 질문으로 넘어가요");
      advance(log, "", true);
    }, 0);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, done, noSpeak, turnEnd]);
  return (
    <>
      {/* 시계는 맨 위 (사용자 결정 2026-11-29: 시계 → 질문 → 내 차례 '…' 순서) */}
      {!done && !noSpeak && turnEnd ? (
        <View style={st.clock}>
          {/* 시간이 끝나도 글 안내 없이 빈 시계(0:00)만 — 보고 바로 알 수 있게 (사용자 요청 2026-12-01) */}
          <TimeBar left={Math.max(0, left)} total={C.turnSec} label="이 질문 남은 시간" />
        </View>
      ) : null}
      {/* 대화는 아래에서부터 쌓여요 (뒤집은 목록 — 새 말이 늘 보이게) */}
      <FlatList
        ref={listRef}
        inverted
        onContentSizeChange={() => {
          if (shownTop.current || log.length !== 1) return;
          shownTop.current = true;
          // 뒤집은 목록의 '끝' = 화면 맨 위
          requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: false }));
        }}
        data={log.slice().reverse()}
        keyExtractor={(_m, k) => String(log.length - k)}
        style={st.flex}
        contentContainerStyle={st.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <View style={st.tail}>
            {/* 내 차례: 모든 레벨 AI 대화와 같은 '…' 말풍선 */}
            {!done && log.length && !log[log.length - 1].me ? <Waiting /> : null}
            {/* 미션 표현을 누르면 입력칸에 들어가요 (쓰기로 바뀌어요) */}
            <MissionCard
              title={`${C.mission.label} 미션`}
              sub={done ? undefined : "표현을 넣어서 답해 보세요 · 누르면 입력칸에 들어가요"}
              done={nOn}
              need={C.mission.need}
              items={checks.map((c) => ({ t: c.label, on: c.on }))}
              onPick={
                done
                  ? undefined
                  : (t) => {
                      sfx("tap");
                      speech.stop();
                      setDraft((d) => (d.trim() ? `${d.trim()} ` : "") + t);
                      setCm("write");
                    }
              }
            />
            {done ? (
              <>
                <Stats
                  items={[
                    [String(log.filter((m) => m.me).length), "내 발화"],
                    [String(words(mine)), "단어"],
                    [`${nOn}/${checks.length}`, "SAY IT BETTER"],
                  ]}
                />
                {/* 쓴 표현은 위 미션 칸 체크로 보여요 ('잘 썼어요: …' 줄은 빼요 · 사용자 결정 2026-12-02) */}
                {nOn ? null : <Intro text="다음엔 SAY IT BETTER 표현 하나 넣기" />}
              </>
            ) : null}
          </View>
        }
        renderItem={({ item: m }) =>
          m.me ? (
            <View style={st.meRow}>
              <HugView style={st.meB}>
                {/* 틀린 낱말은 분홍 밑줄 (아래 바른 문장에선 초록) */}
                <WrongText text={m.en} fixed={m.fixed} style={[st.msgT, { color: Colors.white }]} />
              </HugView>
              {/* 내 말 아래 피드백: DAILY TALK 와 같은 연보라 상자 (칭찬 · 고친 문장 · 더 좋은 말) */}
              {m.nudge ? (
                <View style={st.nudge}>
                  <PText style={st.nudgeT} color="#5B4BA8">
                    {m.nudge}
                  </PText>
                </View>
              ) : (
                <TalkFeedback
                  said={m.en}
                  praise={m.ups ? ["Great answer!", `SAY IT BETTER 표현을 썼어요 · ${m.ups.join(", ")}`] : undefined}
                  fixed={m.fixed}
                  why={m.why}
                  better={m.better}
                  example={m.example ? { label: "더 좋은 답변 예시 · SAY IT BETTER", en: m.example, marks: C.checks.map(([, re]) => re) } : undefined}
                />
              )}
            </View>
          ) : (
            <View style={st.aiRow}>
              <Image source={PPL_IMG.Aiden} style={st.av} contentFit="cover" />
              <View style={st.flex}>
                <PText style={st.who} color={SUB}>
                  {C.who}
                </PText>
                {/* 말풍선은 가장 긴 줄에 맞춰요 — 양옆 간격이 같게 (웹 · 2026-12-08) */}
                <HugView style={StyleSheet.flatten([st.aiB, !api.soundOff && st.aiBSpk])}>
                  <PText style={st.msgT}>{m.en}</PText>
                  {m.ko ? (
                    <PText style={st.msgK} color={SUB}>
                      {m.ko}
                    </PText>
                  ) : null}
                  {!api.soundOff ? <BubbleSpeaker onPress={() => sayEn(m.en, false, 0.95, undefined, C.who)} /> : null}
                </HugView>
              </View>
            </View>
          )
        }
      />
      {/* 키보드가 올라오면 아래 칸(쓰기 칸 · 보내기)이 키보드 바로 위로 같이 올라가요 (DAILY TALK 대화 화면과 같아요) */}
      <PFoot keyboard>
        {done ? (
          <FootRow>
            <GoBtn label={api.doneLabel} onPress={() => api.finish()} />
          </FootRow>
        ) : (
          <>
            {hint ? (
              <View style={st.exs}>
                {/* 평소 말(회색) → 더 좋은 표현(보라) · 누르면 표현이 쓰기 칸에 */}
                {C.pairs.map(([plain, c]) => (
                  <Pressable
                    key={c}
                    onPress={() => {
                      setDraft((d) => (d.trim() ? `${d.trim()} ` : "") + c);
                      setCm("write");
                      setHint(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${plain} 대신 ${c}`}
                    style={st.ex}
                  >
                    <PText style={st.exPlain} color={SUB}>
                      {plain}
                    </PText>
                    <PText style={st.exT} color={Colors.purple}>
                      {`→ ${c}`}
                    </PText>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={st.hrow}>
              {/* 얼마나 남았는지: 질문 3개 (DAILY TOPIC '답한 질문 n/3' 과 같은 줄 · 2026-12-02) */}
              <PText style={st.cnt} color={SUB}>
                {`답한 질문 ${Math.min(3, Math.ceil(i / 2))}/3`}
              </PText>
              <BulbButton on={hint} label="표현 힌트" onPress={() => setHint((h) => !h)} />
            </View>
            <ModeTabs<"voice" | "write">
              list={[
                ["voice", "말하기"],
                ["write", "쓰기"],
              ]}
              cur={cm === "say" ? "voice" : "write"}
              onPick={(k) => {
                speech.stop();
                setCm(k === "voice" ? "say" : "write");
                rememberMode(k);
              }}
            />
            {/* 다른 학습 화면(말하기 · 쓰기 단계)과 같은 아래 칸: 넓은 마이크 키 / 입력칸 + 넓은 노랑 보내기 */}
            {cm === "say" ? (
              <>
                {/* 입력칸은 말하기 · 쓰기 모두 처음부터 (모든 말하기 · 쓰기 화면 같은 규칙) — 말하기는 들린 말이 여기 적혀요 */}
                <GrowInput answer
                  value={draft}
                  editable={false}
                  multiline
                  placeholder={speech.listening ? "듣고 있어요…" : "마이크를 누르고 말하면 여기에 적혀요"}
                  placeholderTextColor="#B9B2A3"
                  style={st.ta}
                  accessibilityLabel="내 답"
                />
                <MicKey
                  label="눌러서 말하기"
                  live="다 말했어요"
                  on={speech.listening}
                  onPress={() =>
                    speech.listening ? speech.stop() : void speech.start(C.chips)
                  }
                />
              </>
            ) : (
              <>
                <GrowInput answer
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  placeholder="영어로 답해 보세요"
                  placeholderTextColor="#B9B2A3"
                  style={st.ta}
                  accessibilityLabel="내 답"
                />
                <FootRow>
                  <GoBtn label="보내기" disabled={!draft.trim()} onPress={() => send(draft.trim())} />
                </FootRow>
              </>
            )}
          </>
        )}
      </PFoot>
    </>
  );
}

const Gap = () => <View style={st.gap} />;

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // 뒤집은 목록이라 flex-end 가 화면 위쪽: 말이 적을 때도 위에서부터 쌓여요 (시계 바로 아래)
  // 뒤집은 목록(inverted)이라 paddingTop 이 화면 맨 아래 · paddingBottom 이 맨 위예요.
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 미션 칸이 덮이지 않게 (2026-12-07)
  body: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: ScrollEnd, paddingBottom: BODY_TOP, gap: 10 },
  chat: { gap: 10 },
  gap: { height: 10 },
  introWrap: { paddingBottom: 10 },
  tail: { gap: 10, paddingTop: 10 },
  aiRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    paddingRight: 35,
  },
  av: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: Colors.ink,
  },
  who: {
    fontFamily: Font.body800,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 2,
  },
  aiBSpk: { paddingRight: 48 },
  clock: { paddingHorizontal: 20, paddingTop: BODY_TOP },
  aiB: {
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: Colors.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 6,
  },
  msgT: { fontFamily: Font.body700, fontSize: 15, lineHeight: 21.75 },
  msgK: {
    fontFamily: Font.body600,
    fontSize: 12,
    lineHeight: 17.4,
    marginTop: 3,
  },
  say2: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    marginTop: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  say2T: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  meRow: { alignItems: "flex-end", paddingLeft: 38, gap: 4 },
  // 영어 안내: TalkFeedback 상자와 같은 연보라 바탕
  nudge: { alignSelf: "flex-end", maxWidth: "90%", paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "#F3EFFB" },
  nudgeT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  meB: {
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: Colors.ink,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 6,
  },
  turn: {
    fontFamily: Font.body800,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: "center",
  },
  turnB: { fontFamily: Font.display, fontSize: 13, lineHeight: 18 },
  exs: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  ex: {
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 14,
    // 힌트 칩: 키워드 알약과 같은 연보라 (DAILY TALK 와 같아요)
    borderWidth: 1.5,
    borderColor: Colors.purple,
    backgroundColor: "#F1ECFB",
  },
  exT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
  exPlain: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  hrow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cnt: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  said: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22, textAlign: "center", paddingHorizontal: 8 },
  ta: ANSWER_FIELD,
});
