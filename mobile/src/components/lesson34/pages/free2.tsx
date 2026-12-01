import { Image } from "expo-image";
import { rememberMode, startMode } from "@/state/answer-mode";
import { aiBetter } from "@/api/ai";
import { useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import { GrowInput } from "@/components/ui/grow-input";
import { WrongText } from "@/components/lesson/fix-text";
import { ANSWER_FIELD, BODY_TOP, BulbButton } from "@/components/lesson/lesson-ui";
import { Pressable } from "@/components/ui/pressable";
import { PText } from "@/components/ui/text";
import { showToast } from "@/components/ui/toast";
import { speechProblemAction } from "@/components/lesson/speech-problem";
import { Font } from "@/constants/fonts";
import { Colors } from "@/constants/theme";
import type { Lv4Unit } from "@/data/lessons34";
import { sfx } from "@/lib/feedback";
import { SPEECH_PROBLEM_TEXT, useSpeech } from "@/lib/speech";
import { BubbleSpeaker, TalkFeedback } from "@/components/lesson/chat";
import { Waiting } from "@/components/lesson/talk-view";
import { TimeBar } from "@/components/lesson/time-bar";
import { useLearnPrefs } from "@/state/learn-prefs";
import { stepKey } from "@/state/progress";

import type { StepCtx } from "../finish";
import { setTalk } from "../store";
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
    turnSec: 60,
    follow: {
      min: 10,
      en: "Interesting! Can you develop that a bit more? Why?",
      ko: "흥미롭네요! 조금 더 이어서 말해 줄래요? 왜요?",
    },
    checks: ups.map((up): [string, RegExp] => [
      up.replace(/[.]$/, ""),
      new RegExp(escRx(up.split(" ").slice(1, 4).join(" ")), "i"),
    ]),
    mission: {
      need: 2,
      label: "SAY IT BETTER",
      en: `Before we wrap up, say that again with a SAY IT BETTER expression, like “${ups[0].replace(/[.]$/, "")}” or “${ups[1].replace(/[.]$/, "")}”.`,
      ko: "마무리 전에, SAY IT BETTER 표현으로 다시 말해 봐요.",
    },
    chips: ups,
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
  const [log, setLog] = useState<Msg[]>(() => [
    // Lv.4 는 한국어 해석 없이 (AI 말도 영어만)
    { en: C.lines[0][0] },
  ]);
  const [i, setI] = useState(0);
  const [fuDone, setFuDone] = useState<Record<number, 1>>({});
  const [mtry, setMtry] = useState(0);
  const [done, setDone] = useState(false);
  const [cm, setCm] = useState<Mode>(() => (startMode(noSpeak) === "write" ? "write" : "say"));
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState(false);
  const [turnEnd, setTurnEnd] = useState(0);
  const [now, setNow] = useState(0);
  // 위 막대: AI가 묻는 말 수 중 몇 번째
  const { progress } = api;
  useEffect(() => progress(done ? C.lines.length : Math.min(i, C.lines.length), C.lines.length), [progress, done, i, C.lines.length]);
  const sendRef = useRef<(v: string) => void>(() => {});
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
    const tm = setTimeout(() => sayEn(C.lines[0][0], api.soundOff, 0.95, undefined, C.who), 280);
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

  const push = (en: string, ko?: string) => {
    setLog((l) => [...l, { en, ko }]);
    setTurnEnd(Date.now() + C.turnSec * 1000);
    // Aiden 은 남자 목소리
    setTimeout(() => sayEn(en, api.soundOff, 0.95, undefined, C.who), 280);
  };
  const send = (v: string) => {
    sfx("send");
    setDraft("");
    // 영어가 아니거나 알아볼 수 없는 답: 가짜 교정 대신 짧은 안내 + 같은 질문을 다시 (다음으로 안 넘어가요)
    const bad = notEnglish(v);
    if (bad) {
      setLog((l) => [
        ...l,
        { me: true, en: v, nudge: bad === "ko" ? "영어 문장으로 답해 봐요" : "알아들을 수 있는 영어 문장으로 다시 말해 봐요" },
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
    const N = naturalOf(F.text);
    if (N) msg.better = N.text;
    const hit = C.checks.filter(([, re]) => re.test(nrm(v))).map(([label]) => label);
    if (hit.length) msg.ups = hit;
    else {
      // 표현을 안 썼으면: 아직 안 쓴 SAY IT BETTER 표현으로 더 좋은 답변 예시 (사용자 요청 2026-12-01)
      // 내 답을 다듬고 그 표현을 넣은 예시를 AI 가 만들어요 (서버가 없으면 규칙: 다듬은 답 + 표현)
      const said = nrm([...log.filter((m) => m.me).map((m) => m.en), v].join(" "));
      const next = C.checks.find(([, re]) => !re.test(said));
      const q = [...log].reverse().find((m) => !m.me)?.en ?? C.lines[i][0];
      if (next) {
        const up = `${next[0]}.`;
        void aiBetter({ kind: "better", text: msg.better ?? F.text, question: q, keywords: [[next[0], "", up]], stepId: "free2" }).then((r) => {
          // 규칙 교정의 'For example,' 이음말은 표현 문장과 어색해서 'Honestly,' 로
          const ex = r.better.replace(" For example, ", " Honestly, ");
          setLog((l) => l.map((m) => (m === msg ? { ...m, example: ex } : m)));
        });
      }
    }
    const nextLog = [...log, msg];
    setLog(nextLog);
    // 단답이면 다음으로 안 넘어가고 꼬리 질문 (한 질문에 한 번)
    if (words(v) < C.follow.min && !fuDone[i]) {
      setFuDone({ ...fuDone, [i]: 1 });
      push(C.follow.en);
      return;
    }
    const nx = C.lines[i + 1];
    const endNow = !nx || !!nx[2];
    // 표현 미션: 끝나기 전에 기준을 못 채우면 한 번 더 기회 (최대 2번)
    if (endNow) {
      const all = nrm(
        nextLog
          .filter((m) => m.me)
          .map((m) => m.en)
          .join(" "),
      );
      const used = C.checks.filter(([, re]) => re.test(all)).length;
      if (used < C.mission.need && mtry < 2) {
        setMtry(mtry + 1);
        push(C.mission.en);
        return;
      }
    }
    setI(i + 1);
    if (nx) push(nx[0]);
    if (endNow) {
      setDone(true);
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
        inverted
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
            <MissionCard title={`${C.mission.label} 미션`} done={nOn} need={C.mission.need} items={checks.map((c) => ({ t: c.label, on: c.on }))} />
            {done ? (
              <>
                <Stats
                  items={[
                    [String(log.filter((m) => m.me).length), "내 발화"],
                    [String(words(mine)), "단어"],
                    [`${nOn}/${checks.length}`, "KEY 표현"],
                  ]}
                />
                <Intro
                  text={
                    nOn
                      ? `잘 썼어요: ${checks
                          .filter((c) => c.on)
                          .map((c) => c.label)
                          .join(", ")}.`
                      : "다음엔 KEY 표현을 하나 넣어 말해 봐요."
                  }
                />
              </>
            ) : null}
          </View>
        }
        renderItem={({ item: m }) =>
          m.me ? (
            <View style={st.meRow}>
              <View style={st.meB}>
                {/* 틀린 낱말은 분홍 밑줄 (아래 바른 문장에선 초록) */}
                <WrongText text={m.en} fixed={m.fixed} style={[st.msgT, { color: Colors.white }]} />
              </View>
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
                  better={m.example ? undefined : m.better}
                  example={m.example ? { label: "더 좋은 답변 예시 · SAY IT BETTER", en: m.example } : undefined}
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
                <View style={StyleSheet.flatten([st.aiB, !api.soundOff && st.aiBSpk])}>
                  <PText style={st.msgT}>{m.en}</PText>
                  {m.ko ? (
                    <PText style={st.msgK} color={SUB}>
                      {m.ko}
                    </PText>
                  ) : null}
                  {!api.soundOff ? <BubbleSpeaker onPress={() => sayEn(m.en, false, 0.95, undefined, C.who)} /> : null}
                </View>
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
                {C.chips.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => {
                      setDraft((d) => (d.trim() ? `${d.trim()} ` : "") + c);
                      setCm("write");
                      setHint(false);
                    }}
                    accessibilityRole="button"
                    style={st.ex}
                  >
                    <PText style={st.exT} color={Colors.purple}>
                      {c}
                    </PText>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={st.hrow}>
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
                <GrowInput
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
                <GrowInput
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
  body: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: 20, gap: 10 },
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
  hrow: { flexDirection: "row", justifyContent: "flex-end" },
  said: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22, textAlign: "center", paddingHorizontal: 8 },
  ta: ANSWER_FIELD,
});
