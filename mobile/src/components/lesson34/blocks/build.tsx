import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FeedbackBand } from '@/components/lesson/feedback-band';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { AnswerCards, makeWordBank, WordBank, wordBankText } from '@/components/lesson/word-bank';
import { GOOD_REACTIONS, pickOne } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { speakLater } from '@/lib/tts';
import { normalize } from '@/lib/words';

import { Body, Foot, useRunner } from '../frame';
import { TopPart } from '../parts';
import type { BuildTask34 } from '../types';
import { FootRow, GoBtn, sayEn } from '../ui';

/**
 * 단어 카드로 더 좋은 문장 만들기 (Lv.0~2 BuildTask 와 같은 규칙 · 같은 단어 카드).
 * 처음 틀리면 맞은 앞부분만 남기고 한 번 더 — 두 번째도 틀리면 정답 문장이 카드로 날아와 읽어 줘요.
 */
export function BuildBlock({ task: t }: { task: BuildTask34 }) {
  const rt = useRunner();
  const { soundOff } = rt;
  const [wb, setWb] = useState(() => makeWordBank(t.en, t.pool, 2));
  const [tries, setTries] = useState(0);
  const [kept, setKept] = useState(0);
  const [result, setResult] = useState<null | { ok: boolean; rx: [string, string] }>(null);
  const text = wordBankText(wb);
  const { ref: thumbRef, onLayout: thumbLayout, gap: thumbGap, measuring } = useThumbGap();

  const check = () => {
    const ok = normalize(text) === normalize(t.en);
    if (!ok && !tries) {
      const key = t.en.trim().split(/\s+/).map(normalize);
      let n = 0;
      while (n < wb.picked.length && normalize(wb.toks[wb.picked[n]].w) === key[n]) n += 1;
      setWb({ ...wb, picked: wb.picked.slice(0, n) });
      setKept(n);
      setTries(1);
      if (t.combo) rt.setCombo(0);
      sfx('wrong');
      haptic('error');
      return;
    }
    setResult({ ok, rx: pickOne(GOOD_REACTIONS) });
    // 점수는 처음 맞춘 것만 (다시 맞추면 칭찬은 하지만 맞힌 문제로 세지 않아요)
    rt.mark(ok && !tries);
    if (t.combo) rt.setCombo(ok && !tries ? rt.combo + 1 : 0);
    rt.log({ k: t.kick, v: text, ok });
    sfx(ok ? 'correct' : 'wrong');
    haptic(ok ? 'success' : 'error');
    const n = t.en.split(/\s+/).length;
    // 그사이 [다음] · [정답 듣기]를 누르면 읽지 않아요 (앞 문제 문장이 새 문제 위에서 읽히지 않게)
    speakLater(() => sayEn(t.en, soundOff, 0.92), ok ? 200 : n * 110 + 450);
  };

  return (
    <>
      <Body>
        <TopPart head={t.head} card={t.card} soundOff={soundOff} />
        {/* 카드 자리: 다른 고르기 문제처럼 엄지 가까이 (use-thumb-gap) */}
        <View ref={thumbRef} onLayout={thumbLayout} style={StyleSheet.flatten([thumbGap ? { marginTop: thumbGap } : null, measuring && styles.measuring])}>
          {result && !result.ok ? <AnswerCards sentence={t.en} soundOff={soundOff} onSay={() => sayEn(t.en, false)} /> : <WordBank wb={wb} onChange={setWb} locked={!!result} />}
        </View>
      </Body>
      <Foot>
        {result ? (
          <>
            <FeedbackBand kind={result.ok ? 'good' : 'bad'} en={result.ok ? result.rx[0] : 'Almost!'} ko={result.ok ? '정답이에요' : '아쉬워요'} soundOff={soundOff} />
            <FootRow>
              <GoBtn label={rt.goLabel} onPress={rt.next} />
            </FootRow>
          </>
        ) : (
          <>
            {tries ? <FeedbackBand kind="retry" en="Not quite!" ko={kept ? '맞은 앞부분은 남겨 뒀어요' : '한 번 더 해 봐요'} soundOff={soundOff} /> : null}
            <FootRow>
              <GoBtn label="확인" onPress={check} disabled={!text} />
            </FootRow>
          </>
        )}
      </Foot>
    </>
  );
}

const styles = StyleSheet.create({
  measuring: { opacity: 0 },
});
