import { useRef } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { isSurveyOther } from '@/components/event/event-model';
import type { SurveyAnswers } from '@/components/meet/meet-store';
import { Icon } from '@/components/meet/icons';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { SurveyQuestion } from '@/data/events';
import { sfx } from '@/lib/feedback';
import { useRevealNext } from '@/components/ui/form-scroll';

/** 선택 '기타' 보기 글 최대 (서버 SurveyDefinition.MAX_OPTION_LABEL) */
const OTHER_MAX = 100;
/** 선택형 끝 '기타' 보기 (allowOther 문항만) */
const OTHER = '기타';
/** '기타' 줄 key — 주최가 만든 보기 이름이 '기타'여도 겹치지 않게 */
const OTHER_KEY = '__other__';

const isOther = isSurveyOther;
/** 고른 보기 번호들 ('기타'는 빼고) */
const picksOf = (a: SurveyAnswers[number] | undefined): number[] => (isOther(a) ? a.picks : Array.isArray(a) ? a : typeof a === 'number' ? [a] : []);
/** 고른 수 — 글을 적은 '기타'도 하나로 세요 (서버와 같게 · 빈 기타는 답이 아니에요) */
const pickCount = (a: SurveyAnswers[number] | undefined) => picksOf(a).length + (isOther(a) && a.other.trim() ? 1 : 0);

/**
 * 보낼 수 있는지 (프로토타입 svDone): 필수(*) 질문에 다 답했고, 여럿 고르는 질문은 고른 수가 최소 · 최대 안인지
 * (답했으면 필수가 아니어도 최소 수를 봐요 — 서버가 400 으로 막아요)
 */
export const surveyDone = (Q: SurveyQuestion[], A: SurveyAnswers) =>
  Q.every((q, i) => {
    const a = A[i];
    if (q.t === 'text') return !q.req || (typeof a === 'string' && !!a.trim());
    const n = pickCount(a);
    if (q.t === 'multi' && n > 0 && ((q.minSel && n < q.minSel) || (q.maxSel && n > q.maxSel))) return false;
    return !q.req || n > 0;
  });

/** 내가 보낸 답을 [질문, 답] 으로 (프로토타입 svAnsText) — '기타'는 '기타 · 적은 글' */
export const surveyAnswerLines = (Q: SurveyQuestion[], A: SurveyAnswers) =>
  Q.map((q, i): [string, string] => {
    const a = A[i];
    if (q.t === 'text') return [q.q, typeof a === 'string' ? a.trim() : ''];
    const picked = picksOf(a).map((j) => q.opts[j]);
    if (isOther(a) && a.other.trim()) picked.push(`기타 · ${a.other.trim()}`);
    return [q.q, picked.join(', ')];
  }).filter(([, v]) => v);

/** 여럿 고르기 안내 — 고를 수 한도가 있으면 그 수를 (없으면 '여러 개 골라도 돼요') */
const multiHint = (q: SurveyQuestion) =>
  q.minSel && q.maxSel
    ? q.minSel === q.maxSel
      ? `${q.maxSel}개 골라요`
      : `${q.minSel}~${q.maxSel}개 골라요`
    : q.maxSel
      ? `${q.maxSel}개까지 골라요`
      : q.minSel
        ? `${q.minSel}개 이상 골라요`
        : '여러 개 골라도 돼요';

/** 신청 설문 답하기 (프로토타입 svAnsHTML · .sv-ans · .sv-a · .sv-o) */
export function SurveyForm({ questions, answers, onChange }: { questions: SurveyQuestion[]; answers: SurveyAnswers; onChange: (a: SurveyAnswers) => void }) {
  // 하나만 고르는 질문에 답하면 다음 질문이 보이게 올려 줘요
  const cards = useRef<(ViewInstance | null)[]>([]);
  // 문항마다 '기타'에 마지막으로 적은 글 — 다른 보기를 골랐다가 '기타'로 돌아와도 그대로 (답에는 고른 것만 보내요)
  const lastOther = useRef<Record<number, string>>({});
  const revealNext = useRevealNext();
  return (
    <View style={styles.wrap}>
      <View style={styles.lb}>
        <Icon name="check" size={14} color={Colors.purple} strokeWidth={2.6} />
        <PText style={styles.lbT}>신청 설문 · 주최가 준비한 질문이에요</PText>
      </View>
      {questions.map((q, i) => (
        <View
          key={q.q}
          ref={(el) => {
            cards.current[i] = el;
          }}
          collapsable={false}
          style={styles.card}>
          <PText style={styles.q}>
            {q.q}
            {q.req ? <PText style={styles.req}> *</PText> : null}
          </PText>
          {q.t === 'multi' ? <PText style={styles.small}>{multiHint(q)}</PText> : null}
          {q.t === 'text' ? (
            <GrowInput
              value={typeof answers[i] === 'string' ? (answers[i] as string) : ''}
              onChangeText={(t) => onChange({ ...answers, [i]: t })}
              placeholder="답을 적어 주세요"
              placeholderTextColor="#8C8597"
              maxLength={q.max ?? 60}
              // 길게 적어도 옆으로 밀리지 않고 줄이 바뀌어 다 보여요 (GrowInput) · 한 줄 칸은 Enter 가 닫기, 여러 줄 칸(multiline)은 줄 바꿈
              submitBehavior={q.multiline ? 'newline' : 'blurAndSubmit'}
              returnKeyType={q.multiline ? 'default' : 'done'}
              style={styles.in}
              accessibilityLabel={q.q}
            />
          ) : (
            <View accessibilityRole={q.t === 'one' ? 'radiogroup' : undefined}>
              {[...q.opts, ...(q.other ? [OTHER] : [])].map((o, j) => {
                const cur = answers[i];
                const otherRow = j === q.opts.length;
                const picks = picksOf(cur);
                const on = otherRow ? isOther(cur) : q.t === 'one' ? cur === j : picks.includes(j);
                return (
                  <Pressable
                    key={otherRow ? OTHER_KEY : o}
                    onPress={() => {
                      if (q.t === 'one') {
                        sfx('pick');
                        // '기타'는 적은 글을 남겨 둬요 (다른 보기를 골랐다 다시 와도)
                        if (isOther(cur)) lastOther.current[i] = cur.other;
                        onChange({ ...answers, [i]: otherRow ? { picks: [], other: isOther(cur) ? cur.other : (lastOther.current[i] ?? '') } : j });
                        if (!otherRow) revealNext(cards.current[i]);
                        return;
                      }
                      // 여럿 고르기: 최대 수를 넘으면 더 고르지 않아요 (서버가 400 으로 막아요)
                      if (!on && q.maxSel && picks.length + (isOther(cur) ? 1 : 0) >= q.maxSel) {
                        showToast(`${q.maxSel}개까지 고를 수 있어요`);
                        return;
                      }
                      sfx('pick');
                      if (otherRow) {
                        if (on && isOther(cur)) lastOther.current[i] = cur.other;
                        onChange({ ...answers, [i]: on ? picks : { picks, other: lastOther.current[i] ?? '' } });
                      } else {
                        const next = on ? picks.filter((x) => x !== j) : [...picks, j].sort();
                        onChange({ ...answers, [i]: isOther(cur) ? { picks: next, other: cur.other } : next });
                      }
                    }}
                    accessibilityRole={q.t === 'one' ? 'radio' : 'checkbox'}
                    accessibilityState={{ checked: on }}
                    style={styles.o}>
                    <View style={[styles.bx, q.t === 'multi' && styles.bxMulti, on && (q.t === 'one' ? styles.bxOne : styles.bxMultiOn)]}>
                      {on && q.t === 'multi' ? (
                        <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
                          <Path d="M5 12.5l4.5 4.5L19 7.5" />
                        </Svg>
                      ) : null}
                    </View>
                    <PText style={[styles.oT, on && { fontFamily: Font.body900 }]}>{o}</PText>
                  </Pressable>
                );
              })}
              {(() => {
                const cur = answers[i];
                // '기타'를 고르면 바로 아래에 직접 적는 칸
                return isOther(cur) ? (
                  <GrowInput
                    value={cur.other}
                    onChangeText={(t) => onChange({ ...answers, [i]: { ...cur, other: t } })}
                    placeholder="직접 적어 주세요"
                    placeholderTextColor="#8C8597"
                    maxLength={OTHER_MAX}
                    submitBehavior="blurAndSubmit"
                    returnKeyType="done"
                    style={styles.in}
                    accessibilityLabel={`${q.q} · 기타`}
                  />
                ) : null;
              })()}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  lb: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lbT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 19 },
  card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  q: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20.3 },
  req: { fontFamily: Font.body900, fontSize: 14.5, color: '#E5484D' },
  small: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub, marginTop: -4 },
  o: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42, paddingVertical: 4 },
  bx: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  bxMulti: { borderRadius: 7 },
  bxOne: { borderWidth: 7, borderColor: Colors.purple },
  bxMultiOn: { backgroundColor: Colors.purple, borderColor: Colors.purple },
  oT: { fontFamily: Font.body700, fontSize: 14, lineHeight: 20 },
  in: { minHeight: 48, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingHorizontal: 14, paddingTop: 13, paddingBottom: 12, lineHeight: 20, fontFamily: Font.body600, fontSize: 14, color: Colors.ink },
});
