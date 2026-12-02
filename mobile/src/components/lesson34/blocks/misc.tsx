import { Image } from 'expo-image';
import { StarIcon } from '@/components/lesson/icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { Appear } from '@/components/ui/appear';
import { ANSWER_FIELD, ASK_EXTRA } from '@/components/lesson/lesson-ui';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { useStill } from '@/lib/motion';
import { stopSpeaking } from '@/lib/tts';

import { Body, Foot, useRunner } from '../frame';
import { ModelCard, TopPart } from '../parts';
import { Passage } from '../passage';
import { words as countWords, phraseRe } from '../text';
import type { ChooseTask, ExplainTask, ScoreTask } from '../types';
import { FootRow, GoBtn, IMG, Msg, Rich, Spk, SUB, sayEn } from '../ui';

/** '1차 주장 → 반박 20 · 15 · 10초 → …' 를 단계로 나눠요 (단계 이름 · 끝의 'N초' 시간) · 화살표가 없으면 null */
function howSteps(title: string): { name: string; time?: string }[] | null {
  const parts = title.split(/\s*→\s*/).filter(Boolean);
  if (parts.length < 2) return null;
  return parts.map((p) => {
    const m = p.match(/^(.*?)\s+([\d\s·,]*\d\s*초)$/);
    return m ? { name: m[1], time: m[2] } : { name: p };
  });
}

/** 설명 카드 (프로토타입 TKV.explain): 규칙 · 혀 위치 · 단어 차이 · 활동 규칙 · SITUATION */
export function ExplainBlock({ task: t }: { task: ExplainTask }) {
  const rt = useRunner();
  useEffect(() => {
    if (!t.listen) return;
    const tm = setTimeout(() => sayEn(t.listen ?? '', rt.soundOff, 0.92), 300);
    return () => {
      clearTimeout(tm);
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const steps = howSteps(t.title);
  return (
    <>
      <Body>
        <TopPart head={t.head} soundOff={rt.soundOff} />
        {t.listen && t.ex?.length ? (
          // SITUATION 지문: Lv.3 지문 읽기와 같은 모양 (주황 제목 카드 · 전체 듣기 · 속도 · 흰 카드) — 번역이 없어서 한국어 단추는 없어요
          <Passage kicker="SITUATION" title={t.title} lines={t.ex} withKo={false} soundOff={rt.soundOff} />
        ) : steps ? (
          // 단계 안내 (HOW TO): 제목의 ' → ' 를 번호 단계로 나눠 한눈에 보여요
          <View style={styles.how}>
            <PText style={styles.expK} color={Colors.purple}>
              {t.k}
            </PText>
            <View style={styles.howCard} accessibilityLabel={`${steps.map((x) => x.name + (x.time ? ` ${x.time}` : '')).join(', ')} 순서로 해요`}>
              {/* 첫 번호에서 마지막 번호까지 잇는 선 */}
              <View pointerEvents="none" style={styles.howLine} />
              {steps.map((x, i) => (
                <View key={i} style={styles.howRow}>
                  <View style={styles.howNo}>
                    <PText style={styles.howNoT}>{i + 1}</PText>
                  </View>
                  <PText style={styles.howName}>{x.name}</PText>
                  {x.time ? (
                    <View style={styles.howTime}>
                      <PText style={styles.howTimeT}>{x.time}</PText>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
            {t.body ? (
              <View style={styles.howBody}>
                <PText style={styles.howBodyT}>
                  <Rich text={t.body} />
                </PText>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.exp}>
            <PText style={styles.expK} color={Colors.purple}>
              {t.k}
            </PText>
            <PText style={styles.expB}>{t.title}</PText>
            {t.body ? (
              <PText style={styles.expP}>
                <Rich text={t.body} />
              </PText>
            ) : null}
            {(t.ex ?? []).map(([en, ko], i) => (
              <View key={i} style={styles.exRow}>
                <View style={styles.flex}>
                  <PText style={styles.exEn}>{en}</PText>
                  {ko ? (
                    <PText style={styles.exKo} color={SUB}>
                      {ko}
                    </PText>
                  ) : null}
                </View>
                <Spk text={en} soundOff={rt.soundOff} />
              </View>
            ))}
          </View>
        )}
        {t.note ? <Msg text={t.note} /> : null}
      </Body>
      <Foot>
        <FootRow>
          <GoBtn label={rt.last ? rt.goLabel : t.go || '알겠어요'} onPress={rt.next} />
        </FootRow>
      </Foot>
    </>
  );
}

/** 질문 N개 중 몇 개 골라서 하기 (프로토타입 TKV.choose) */
export function ChooseBlock({ task: t }: { task: ChooseTask }) {
  const rt = useRunner();
  const [on, setOn] = useState<number[]>([]);
  const tap = (i: number) => {
    if (on.includes(i)) setOn(on.filter((x) => x !== i));
    else if (on.length < t.n) setOn([...on, i]);
    else {
      showToast(`${t.n}개까지 고를 수 있어요`);
      return;
    }
    sfx('tap');
    haptic('select');
  };
  const full = on.length === t.n;
  // 보기 자리: 다른 고르기처럼 엄지 가까이 (화면 높이로 한 번만 정해요)
  const { ref: optsRef, onLayout: measureOpts, gap: thumbGap, measuring } = useThumbGap();
  return (
    <>
      <Body>
        <TopPart head={t.head} soundOff={rt.soundOff} />
        <View ref={optsRef} onLayout={measureOpts} style={StyleSheet.flatten([styles.opts, thumbGap ? { marginTop: ASK_EXTRA + thumbGap } : null, measuring && styles.measuring])}>
          {t.items.map((q, i) => {
            const sel = on.includes(i);
            return (
              <Pressable key={i} onPress={() => tap(i)} accessibilityRole="checkbox" accessibilityState={{ checked: sel }} accessibilityLabel={q.en}>
                {({ pressed }) => (
                  <View style={StyleSheet.flatten([styles.opt, styles.optRow, sel && styles.optOn, pressed && styles.optDown])}>
                    {/* 고르는 표시: 모든 레벨 같은 별 */}
                    <View style={StyleSheet.flatten([styles.star, sel && styles.starOn])}>
                      <StarIcon on={sel} />
                    </View>
                    <View style={styles.flex}>
                      <PText style={styles.qn} color={SUB}>{`Q${i + 1}`}</PText>
                      <PText style={styles.qEn}>{q.en}</PText>
                      {q.ko ? (
                        <PText style={styles.qKo} color={SUB}>
                          {q.ko}
                        </PText>
                      ) : null}
                    </View>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </Body>
      <Foot>
        <FootRow>
          <GoBtn
            label={full ? `이 ${t.n}개로 시작` : `${t.n}개를 골라요`}
            disabled={!full}
            onPress={() => {
              rt.insert(t.make(on.slice().sort((a, b) => a - b)));
              rt.next();
            }}
          />
        </FootRow>
      </Foot>
    </>
  );
}

/** 디베이트 점수 (프로토타입 TKV.score): 논리 · 근거 · 표현 · 유창성 각 5점 + MVP 문장, 20점 → 5점 환산 */
export function ScoreBlock({ task: t }: { task: ScoreTask }) {
  const rt = useRunner();
  const [r] = useState(() => {
    const L = rt.logs().filter((x) => x.deb);
    const all = L.map((x) => x.v).join(' ');
    const cnt = (re: RegExp) => (all.match(re) || []).length;
    // 표현 전체로 찾아요 (첫 낱말만 보면 'a keepsake' 가 a 하나로, 'go too far' 가 good 으로도 맞아요 · 라운드 채점과 같은 phraseRe)
    const keyRe = t.keys.map((k) => phraseRe(k));
    const keyN = keyRe.filter((re) => re.test(all)).length;
    const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n)));
    const sc: [string, number][] = [
      ['논리', clamp(1 + cnt(/\b(because|so|therefore|that's why|if|then|which means)\b/gi) * 0.8)],
      ['근거', clamp(1 + cnt(/\b(for example|for instance|in fact|research|studies|data|percent|\d+)\b/gi) * 1.2)],
      ['표현', clamp(1 + keyN * 1.3)],
    ];
    // 유창성은 말로 답한 라운드로만 매겨요 — 다 쓰기로 했으면 칸을 빼고 15점 만점 (2026-12-02)
    const spoken = L.filter((x) => !x.typed);
    if (spoken.length) sc.push(['유창성', clamp((spoken.filter((x) => !x.late && countWords(x.v) >= 8).length / spoken.length) * 5)]);
    const sents = all.split(/(?<=[.!?])\s+/).filter((x) => countWords(x) >= 5);
    const mvp = sents
      .map((x) => ({ x, n: keyRe.filter((re) => re.test(x)).length * 3 + (/(because|for example)/i.test(x) ? 2 : 0) + Math.min(countWords(x), 20) / 10 }))
      .sort((a, b) => b.n - a.n)[0];
    const tot = sc.reduce((n, [, v]) => n + v, 0);
    return { sc, mvp: mvp?.x, tot, max: sc.length * 5, rounds: L.length, keyN };
  });
  useEffect(() => {
    rt.setScore(Math.round((r.tot / r.max) * 5), 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shown = useCountUp(r.tot, 500, 900);
  // 등급은 만점 대비 비율로 (20점 · 15점 모두)
  const pct = r.tot / r.max;
  const grade = pct >= 0.8 ? '최고의 토론!' : pct >= 0.55 ? '설득력 있었어요' : pct >= 0.35 ? '좋은 시작이에요' : '첫 토론, 잘했어요';
  return (
    <>
      <Body center>
        {/* 결과: 팔로로 → 점수가 세어 올라가요 → 네 칸이 차례로 차올라요 (사용자 요청 2026-12-01 · 가운데 배치) */}
        <View style={styles.res}>
          <Appear kind="reactHop">
            <Image source={pct >= 0.7 ? IMG.yellow : IMG.tilted} style={styles.resImg} contentFit="contain" />
          </Appear>
          <PText style={styles.resK} color={Colors.purple}>
            {r.rounds ? `DEBATE · 라운드 ${r.rounds}개` : 'DEBATE'}
          </PText>
          <View style={styles.resRow}>
            <PText style={styles.resB}>{shown}</PText>
            <PText style={styles.resOf} color={SUB}>
              {`/ ${r.max}`}
            </PText>
          </View>
          <Appear kind="rise" delay={1300}>
            <View style={styles.resPill}>
              <PText style={styles.resPillT}>{grade}</PText>
            </View>
          </Appear>
        </View>
        <View style={styles.tiles}>
          {r.sc.map(([l, v], i) => (
            <ScoreTile key={l} label={l} v={v} delay={700 + i * 180} three={r.sc.length === 3} />
          ))}
        </View>
        {r.mvp ? <ModelCard label="MVP 문장 · 오늘 가장 설득력 있던 말" en={r.mvp} soundOff={rt.soundOff} source={`${rt.source} · DEBATE MVP 문장`} /> : null}
        <PText style={styles.keyNote} color={SUB}>
          {r.keyN ? `KEY 표현 ${r.keyN}개를 썼어요` : '다음엔 KEY 표현을 하나 넣어 봐요'}
        </PText>
      </Body>
      <Foot>
        <FootRow>
          <GoBtn label={rt.goLabel} onPress={rt.next} />
        </FootRow>
      </Foot>
    </>
  );
}

/** 0 → to 로 세어 올려요 (delay 뒤 dur 동안 · 움직임 줄이기면 바로) */
function useCountUp(to: number, delay: number, dur: number) {
  const still = useStill();
  const [n, setN] = useState(still ? to : 0);
  useEffect(() => {
    if (still) return;
    const t0 = Date.now() + delay;
    const iv = setInterval(() => {
      const k = Math.max(0, Math.min(1, (Date.now() - t0) / dur));
      setN(Math.round(to * (1 - (1 - k) ** 3)));
      if (k >= 1) clearInterval(iv);
    }, 40);
    return () => clearInterval(iv);
  }, [to, delay, dur, still]);
  return n;
}

/** 점수 칸 하나: 이름 · n/5 · 다섯 칸이 하나씩 차올라요 */
/** three: 칸이 3개(쓰기로만 답해 유창성이 빠짐)면 한 줄에 셋 — 마지막 칸만 혼자 넓게 늘어나지 않게 (사용자 요청 2026-12-02) */
function ScoreTile({ label, v, delay, three }: { label: string; v: number; delay: number; three?: boolean }) {
  return (
    <Appear kind="rise" delay={delay} style={three ? [styles.tile, styles.tile3] : styles.tile}>
      <View style={styles.tileTop}>
        <PText style={styles.tileL}>{label}</PText>
        <PText style={styles.tileV}>
          {v}
          <PText style={styles.tileOf} color={SUB}>
            /5
          </PText>
        </PText>
      </View>
      <View style={styles.pips}>
        {[0, 1, 2, 3, 4].map((k) => (k < v ? <Appear key={k} kind="popIn" delay={delay + 200 + k * 90} style={StyleSheet.flatten([styles.pip, styles.pipOn])}>{null}</Appear> : <View key={k} style={styles.pip} />))}
      </View>
    </Appear>
  );
}

const styles = StyleSheet.create({
  optRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  star: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  starOn: { backgroundColor: Colors.yellow },
  flex: { flex: 1, minWidth: 0 },
  card: { gap: 10 },
  exp: { gap: 6 },
  expK: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 14 },
  expB: { fontFamily: Font.body900, fontSize: 19, lineHeight: 25.6, letterSpacing: -0.3 },
  expP: { fontFamily: Font.body700, fontSize: 14, lineHeight: 22.4 },
  how: { gap: 12 },
  howCard: { paddingVertical: 8, paddingHorizontal: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `4px 4px 0px ${Colors.ink}` },
  // 번호 동그라미(28) 가운데 · 첫 줄 가운데부터 마지막 줄 가운데까지
  howLine: { position: 'absolute', left: 16 + 13, top: 8 + 26, bottom: 8 + 26, width: 2, backgroundColor: Colors.ink },
  howRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  howNo: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.yellow, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  howNoT: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  howName: { flex: 1, minWidth: 0, fontFamily: Font.body900, fontSize: 17, lineHeight: 23, letterSpacing: -0.3 },
  howTime: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#FFF1A8' },
  howTimeT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  howBody: { paddingVertical: 14, paddingHorizontal: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `4px 4px 0px ${Colors.ink}` },
  howBodyT: { fontFamily: Font.body700, fontSize: 14.5, lineHeight: 23 },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  exEn: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  exKo: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  // 질문 → 보기: ASK_GAP · 보기 모양은 Lv.0~2 고르기(pick-task)와 같아요
  opts: { gap: 10, marginTop: ASK_EXTRA },
  measuring: { opacity: 0 },
  opt: { minHeight: 54, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2.5, borderColor: Colors.ink, borderBottomWidth: 6, backgroundColor: Colors.white, gap: 2 },
  optOn: { backgroundColor: Colors.yellow, borderBottomWidth: 2.5, marginTop: 3.5 },
  optDown: { borderBottomWidth: 2.5, marginTop: 3.5 },
  qn: { fontFamily: Font.display, fontSize: 10, lineHeight: 14 },
  qEn: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21.75 },
  qKo: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 17.5 },
  res: { alignItems: 'center', gap: 4 },
  resImg: { width: 120, height: 104, marginBottom: 4 },
  resK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
  resRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  resB: { fontFamily: Font.display, fontSize: 48, lineHeight: 56, fontVariant: ['tabular-nums'] },
  resOf: { fontFamily: Font.display, fontSize: 20, lineHeight: 26 },
  resPill: { marginTop: 4, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow },
  resPillT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '47%', flexGrow: 1, gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, boxShadow: `3px 3px 0px ${Colors.ink}` },
  tile3: { flexBasis: '30%', paddingHorizontal: 12 },
  tileTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  tileL: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  tileV: { fontFamily: Font.display, fontSize: 18, lineHeight: 22 },
  tileOf: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  pips: { flexDirection: 'row', gap: 4 },
  pip: { flex: 1, height: 8, borderRadius: 4, backgroundColor: '#EEE8DA' },
  pipOn: { backgroundColor: Colors.purple },
  keyNote: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  onair: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  blind: { fontFamily: Font.body700, fontSize: 15, lineHeight: 25.5 },
  blur: { color: 'transparent', textShadowColor: 'rgba(30,26,43,0.55)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 0 } },
  now: { backgroundColor: '#FFF1A8' },
  chat: { gap: 10 },
  meRow: { alignItems: 'flex-end' },
  meB: { maxWidth: '82%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow },
  aiRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  av: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: Font.body900, fontSize: 15, lineHeight: 20 },
  who: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, marginBottom: 2 },
  aiB: { alignSelf: 'flex-start', maxWidth: '96%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, gap: 2 },
  msgT: { fontFamily: Font.body700, fontSize: 14.5, lineHeight: 21 },
  team: { paddingVertical: 14, paddingHorizontal: 16, gap: 8, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white },
  teamK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  teamRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  teamI: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  teamT: { flex: 1, fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  ta: ANSWER_FIELD,
  readKo: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
  wb: { gap: 14, marginTop: ASK_EXTRA },
  chain: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 46 },
  rule: { height: 2, backgroundColor: '#D9D1BF' },
  pool: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
});
