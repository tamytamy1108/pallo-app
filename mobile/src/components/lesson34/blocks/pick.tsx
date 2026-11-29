import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { FeedbackBand, useFinalMiss } from '@/components/lesson/feedback-band';
import { SpeakerIcon } from '@/components/lesson/icons';
import { ASK_EXTRA, BulbButton, L } from '@/components/lesson/lesson-ui';
import { Shake } from '@/components/lesson/shake';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { GOOD_REACTIONS } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { WordHead } from '@/components/lesson/word-head';

import { Body, Foot, useRunner } from '../frame';
import { AnsCards, TopPart } from '../parts';
import { Ring, useCountdown } from '../ring';
import { pickOne, shuffle } from '../text';
import type { PickTask, SayTask } from '../types';
import { CardHead, FootRow, GoBtn, MarkBtn, Msg, NoSpeakToggle, Spk, SUB, sayEn } from '../ui';

/** 처음 틀렸을 때 말풍선 (짧은 응원) — 띠에는 할 일 · 남은 기회를 적어요 */
const RETRY_CHEER = ['아깝다!', '거의 다 왔어요!', '괜찮아요!', '조금만 더!', '앗, 아쉬워요!'];
const RETRY_TIP = ['다시 골라 봐요', '뜻을 한 번 더 떠올려 봐요', '남은 보기를 잘 살펴봐요'];

/**
 * 고르기 (프로토타입 TKV.pick): 뜻 · O/X · 듣고 고르기 · 빈칸 · 말하기 대신 고르기(alt) · 제한 시간.
 * 처음 틀리면 그 보기만 지우고 한 번 더 — 두 번째도 틀리면 정답 문장이 카드로 날아와요.
 * from: 말하기 문제(say)를 대신할 때, 그 문제의 머리 · 말풍선 · 카드를 그대로 보여요.
 */
export function PickBlock({ task, from }: { task: PickTask; from?: SayTask }) {
  const rt = useRunner();
  // 소리 끄기: 듣고 고르기 → 글자 보고 고르기
  const t = task.play && task.readAlt && rt.soundOff ? task.readAlt : task;
  return <PickInner key={t === task ? 'a' : 'b'} t={t} from={from} />;
}

function PickInner({ t, from }: { t: PickTask; from?: SayTask }) {
  const rt = useRunner();
  const { soundOff } = rt;
  const [order] = useState(() => (t.keep ? t.opts.map((_, i) => i) : shuffle(t.opts.map((_, i) => i))));
  const [sel, setSel] = useState<number | null>(null);
  const [miss, setMiss] = useState<number[]>([]);
  const [rx] = useState(() => pickOne(GOOD_REACTIONS));
  // 두 번 틀리면: 답은 노란 칸으로 보이니 띠에는 짧은 응원만
  const miss2 = useFinalMiss();
  const [retryTip, setRetryTip] = useState(RETRY_TIP[0]);
  const [hintOn, setHintOn] = useState(false);
  const cd = useCountdown();
  const timed = !!t.limit && !rt.noSpeak;
  const done = sel != null;
  const right = done && (t.ans < 0 ? sel >= 0 : sel === t.ans);
  const answer = typeof t.sayAns === 'string' ? t.sayAns : t.opts[t.ans];
  const showCards = done && !right && t.ans >= 0 && !t.noCards;
  const missRef = useRef(miss);
  useEffect(() => {
    missRef.current = miss;
  });

  useEffect(() => {
    if (t.play && !soundOff) {
      const tm = setTimeout(() => sayEn(t.play ?? '', false, 0.85), 300);
      return () => clearTimeout(tm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!timed || !t.limit) return;
    cd.start(t.limit, () => {
      // 시간이 끝나면 정답 공개 (프로토타입처럼 점수에는 넣지 않아요)
      setSel(-1);
      rt.setCombo(0);
      sfx('wrong');
      haptic('warning');
    });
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
      setRetryTip(pickOne(RETRY_TIP));
      rt.peek([pickOne(RETRY_CHEER), '한 번 더 해 봐요']);
      if (t.combo) rt.setCombo(0);
      sfx('wrong');
      haptic('error');
      return;
    }
    cd.stop();
    setSel(k);
    if (t.ans >= 0) rt.mark(ok);
    if (t.combo) rt.setCombo(ok && !missRef.current.length ? rt.combo + 1 : 0);
    rt.log({ k: t.kick ?? '', v: t.opts[k], ok });
    sfx(ok ? 'correct' : 'wrong');
    haptic(ok ? 'success' : 'error');
    if (t.then) {
      const add = t.then(k, ok);
      if (add.length) rt.insert(add);
    }
  };

  const head = from ?? t;
  return (
    <>
      <Body toEnd={showCards || undefined}>
        {/* 시계는 맨 위 (모든 시간 제한 화면 같은 자리) */}
        {timed && !done ? <Ring left={cd.left ?? t.limit ?? 0} total={t.limit ?? 1} label="남은 시간" /> : null}
        <TopPart head={head.head} ask={from?.ask} card={from?.card} soundOff={soundOff} />
        {t.q ? (
          <View style={styles.card}>
            {t.q.big ? (
              // 단어 줄: 왼쪽 단어 · 맨 오른쪽 끝에 저장 · 소리 버튼
              <WordHead
                title={t.q.big}
                right={
                  t.mark || t.q.en ? (
                    <>
                      {t.mark ? <MarkBtn en={t.mark[0]} ko={t.mark[1]} source={rt.source} /> : null}
                      {t.q.en ? <Spk text={t.q.en} soundOff={soundOff} /> : null}
                    </>
                  ) : undefined
                }
              />
            ) : t.mark || t.q.en ? (
              <CardHead>
                {t.mark ? <MarkBtn en={t.mark[0]} ko={t.mark[1]} source={rt.source} /> : null}
                {t.q.en ? <Spk text={t.q.en} soundOff={soundOff} /> : null}
              </CardHead>
            ) : null}
            {t.q.ex ? (
              <View style={styles.ex}>
                <PText style={styles.exEn}>{t.q.ex[0]}</PText>
                <PText style={styles.exKo} color={SUB}>
                  {t.q.ex[1]}
                </PText>
              </View>
            ) : null}
            {t.q.blank ? <PText style={styles.blank}>{t.q.blank}</PText> : null}
            {!t.q.big && !t.q.ex && !t.q.blank && t.q.en ? <PText style={styles.sent}>{t.q.en}</PText> : null}
            {t.q.ko ? <PText style={styles.ko}>{t.q.ko}</PText> : null}
            {t.hint && hintOn ? (
              <View style={styles.hint}>
                <PText style={styles.hintT}>힌트 · 지문의 이 부분을 다시 읽어 봐요</PText>
                <PText style={styles.hintB}>{t.hint[0]}</PText>
                <PText style={styles.hintT} color={SUB}>
                  {t.hint[1]}
                </PText>
              </View>
            ) : null}
          </View>
        ) : null}
        {t.play && !soundOff ? (
          <Pressable onPress={() => sayEn(t.play ?? '', false, 0.85)} accessibilityRole="button" accessibilityLabel="다시 듣기" style={({ pressed }) => [styles.play, pressed && styles.playOn]}>
            <SpeakerIcon size={24} />
          </Pressable>
        ) : null}
        <View style={t.ox ? styles.ox : styles.opts}>
          {order.map((i) => {
            const isRight = done && (i === t.ans || (t.ans < 0 && i === sel));
            const isWrong = (done && i === sel && !right) || miss.includes(i);
            return (
              <Pressable
                key={i}
                disabled={done || miss.includes(i)}
                onPress={() => choose(i)}
                accessibilityRole="button"
                accessibilityLabel={t.opts[i]}
                accessibilityState={{ selected: sel === i, disabled: done || miss.includes(i) }}
                style={t.ox ? styles.oxCell : undefined}>
                {({ pressed }) => (
                  <Shake on={isWrong}>
                    <View style={StyleSheet.flatten([styles.opt, t.ox && styles.oxOpt, isRight && styles.right, isWrong && styles.wrong, pressed && !done && styles.optOn])}>
                      <PText style={t.ox ? styles.oxT : styles.optT} color={isWrong ? L.noInk : Colors.ink}>
                        {t.opts[i]}
                      </PText>
                    </View>
                  </Shake>
                )}
              </Pressable>
            );
          })}
        </View>
        {showCards && answer ? <AnsCards sentence={answer} soundOff={soundOff} /> : null}
      </Body>
      <Foot>
        {/* 전구 힌트: 모든 레벨처럼 아래 오른쪽, 따로 한 줄 */}
        {t.hint && !done ? (
          <View style={styles.bulbRow}>
            <BulbButton on={hintOn} disabled={hintOn} label="힌트 · 지문에서 찾기" onPress={() => setHintOn(true)} />
          </View>
        ) : null}
        {done ? (
          <>
            <FeedbackBand
              kind={right ? 'good' : 'bad'}
              en={right ? rx[0] : sel === -1 ? 'Time’s up!' : miss2[0]}
              ko={t.explain ? t.explain : right ? '정답이에요' : sel === -1 ? '' : miss2[1]}
              soundOff={soundOff}
            />
            <FootRow>
              <GoBtn label={rt.goLabel} onPress={rt.next} />
            </FootRow>
          </>
        ) : miss.length ? (
          <FeedbackBand kind="retry" en="Not quite!" ko={`${retryTip} · 기회가 한 번 남았어요`} soundOff={soundOff} />
        ) : from ? (
          <NoSpeakToggle on={rt.noSpeak} onPress={rt.toggleNoSpeak} />
        ) : t.footMsg ? (
          <Msg text={t.footMsg} style={styles.footMsg} />
        ) : null}
      </Foot>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  ex: { backgroundColor: '#F6F1E4', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 3, marginTop: 6 },
  exEn: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 21.75 },
  exKo: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  sent: { fontFamily: Font.display, fontSize: 19, lineHeight: 27.55, letterSpacing: -0.3 },
  blank: { fontFamily: Font.body900, fontSize: 18, lineHeight: 28, letterSpacing: -0.3 },
  ko: { fontFamily: Font.body900, fontSize: 20, lineHeight: 28, letterSpacing: -0.3 },
  play: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', width: 56, height: 56, borderRadius: 28, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.sky, boxShadow: `0px 4px 0px ${Colors.ink}` },
  playOn: { transform: [{ translateY: 3 }], boxShadow: `0px 1px 0px ${Colors.ink}` },
  // 질문 → 보기: ASK_GAP (모든 레벨 같아요 · 질문 카드가 없을 때도)
  opts: { gap: 10, marginTop: ASK_EXTRA },
  ox: { flexDirection: 'row', gap: 12, marginTop: ASK_EXTRA },
  oxCell: { flex: 1 },
  opt: { minHeight: 54, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, boxShadow: `0px 4px 0px ${Colors.ink}`, justifyContent: 'center', marginBottom: 4 },
  oxOpt: { minHeight: 96, alignItems: 'center' },
  optOn: { transform: [{ translateY: 3 }], boxShadow: `0px 1px 0px ${Colors.ink}` },
  right: { backgroundColor: Colors.yellow },
  // 오답: 모든 레벨 같은 빨간 점선 + 빨간 글씨
  wrong: { backgroundColor: L.noBg, borderColor: L.noRed, borderStyle: 'dashed', boxShadow: 'none', transform: [{ translateY: 4 }] },
  optT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21.75 },
  oxT: { fontFamily: Font.display, fontSize: 40, lineHeight: 48 },
  hint: { padding: 12, borderRadius: 14, backgroundColor: '#FFF6BF', gap: 3 },
  hintT: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  hintB: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19 },
  footMsg: { paddingBottom: 6 },
  bulbRow: { alignItems: 'flex-end', marginBottom: 10 },
});
