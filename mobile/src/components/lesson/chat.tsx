import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { editsOnly, FeedbackChip, FixText, onlyContractions } from '@/components/lesson/fix-text';
import { CheckIcon } from '@/components/lesson/icons';
import { Avatar, SaveButton, SpeakerButton } from '@/components/lesson/lesson-ui';
import { HugView } from '@/components/ui/hug-text';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { isJaText } from '@/lib/study-lang';
import { almostWord } from '@/lib/words';

/**
 * 대화 말풍선 (프로토타입 .st-msg · .ft-lily · .ft-me): 상대는 왼쪽 얼굴 + 흰 말풍선(영어 · 뜻 · 듣기), 나는 오른쪽 잉크 말풍선.
 * 새로 들어온 말은 살짝 떠오르며 (wcIn).
 */
export function GuestMsg({ who, en, ko, showWho = false, soundOff, onSay, fresh = false }: { who: string; en: string; ko?: string; showWho?: boolean; soundOff: boolean; onSay: () => void; fresh?: boolean }) {
  return (
    <In fresh={fresh} style={styles.msg}>
      <Avatar name={who} size={40} />
      <View style={styles.msgCol}>
        {showWho ? (
          <PText style={styles.who} color={Colors.inkSub}>
            {who}
          </PText>
        ) : null}
        <HugView style={StyleSheet.flatten([styles.b, !soundOff && styles.bSpk])}>
          <PText style={styles.bEn}>{en}</PText>
          {ko ? (
            <PText style={styles.bKo} color={Colors.inkSub}>
              {ko}
            </PText>
          ) : null}
          {!soundOff && <BubbleSpeaker onPress={onSay} />}
        </HugView>
      </View>
    </In>
  );
}

/** 말풍선 안 오른쪽 위 하늘색 듣기 버튼 (모든 레벨 AI · 질문 말풍선 같은 자리 · 모양은 공용 SpeakerButton) — 말풍선에 paddingRight 48 을 주고 넣어요 */
export function BubbleSpeaker({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.say} pointerEvents="box-none">
      <SpeakerButton onPress={onPress} tone="sky" label="다시 듣기" />
    </View>
  );
}

/**
 * 내 말 아래 피드백 (모든 레벨 AI 대화 같은 모양): 연보라 상자 하나에 칭찬(초록 한 줄) + 고치기(고친 문장 · 이유 · 더 좋은 말).
 * My Story 오타 제안과 같은 연보라 바탕이에요. 없는 줄은 빼요.
 */
/**
 * 내 말 아래 피드백 이름 (2026-12-02 정리): 틀린 곳 고침 = '바른 문장' · 더 자연스러운 말 = '자연스럽게 말하기' · tip = 코칭 한 줄(앞 이름 없이)
 */
export function TalkFeedback({ said, praise, fixed, why, better, tip, example }: { said?: string; praise?: [string, string?]; fixed?: string; why?: string; better?: string; tip?: string; /** marks: 특히 좋은 표현 자리 — 노랑 형광펜 (2026-12-02) */ example?: { label: string; en: string; marks?: RegExp[] } }) {
  // 줄여 말하기만 다르면 자연스럽게 말하기는 빼요
  const showBetter = !!better && !onlyContractions(fixed ?? said ?? '', better);
  if (!praise && !fixed && !showBetter && !tip && !example) return null;
  return (
    // 바깥은 자리 · 90% · 나타나는 움직임, 안은 칸 모양 — 칸이 가장 긴 줄에 맞게 (양옆 간격 같게 · 웹 2026-12-08)
    <In fresh style={styles.fbOut}>
      <HugView style={styles.fb}>
      {/* 칭찬은 문장 전체가 맞을 때만 — 바른 문장이 있으면 초록 칭찬 대신 회색 'Almost!' (쓴 키워드 · 표현 줄은 그대로 · 2026-12-10) */}
      {praise && fixed ? (
        <View style={styles.fbRow}>
          <PText style={styles.fbGood} color={Colors.ink}>
            {almostWord(isJaText(said ?? fixed))}
            {praise[1] ? <PText style={styles.fbSub} color="#6E6585">{` · ${praise[1]}`}</PText> : null}
          </PText>
        </View>
      ) : praise ? (
        <View style={styles.fbRow}>
          <CheckIcon size={12} color="#2F6B2A" />
          <PText style={styles.fbGood} color="#2F6B2A">
            {praise[0]}
            {praise[1] ? <PText style={styles.fbSub} color="#4F7F4A">{` · ${praise[1]}`}</PText> : null}
          </PText>
        </View>
      ) : null}
      {fixed ? (
        <View style={styles.fbFix}>
          <FeedbackChip kind="fix" />
          {/* 고친 낱말은 초록 (said = 내가 한 말) */}
          <FixText text={fixed} from={said} style={styles.fbB} />
          {/* 어떻게 고쳤나만 (cuz → because · dont → don't) — 갈래 이름(줄임말 · 맞춤법 …)은 빼요 */}
          {editsOnly(why).length ? (
            <PText style={styles.fbSub} color="#6E6585">
              {editsOnly(why).join(' · ')}
            </PText>
          ) : null}
        </View>
      ) : null}
      {/* 자연스럽게 말하기 (2026-12-02): 바른 문장과 같은 모양(이름 한 줄 + 문장) · 얇은 선으로 나눠요.
          새로 바뀐 곳만 라일락 형광펜(초록은 다시 칠하지 않아요) · 줄여 말하기(it's)만 바뀌었으면 안 보여요 */}
      {showBetter ? (
        <View style={[styles.fbFix, fixed ? styles.fbLine : null]}>
          <View style={styles.fbNat}>
            <FeedbackChip kind="nat" />
          </View>
          <FixText text={better ?? ''} from={fixed ?? said} tone="lilac" style={styles.fbB} />
        </View>
      ) : null}
      {tip ? (
        <PText style={styles.fbSub} color="#5B4BA8">
          {tip}
        </PText>
      ) : null}
      {/* 더 좋은 답변 예시 (쓸 표현을 넣은 문장) */}
      {example ? (
        <View style={styles.fbEx}>
          <PText style={styles.fbK} color="#8478B5">
            {example.label}
          </PText>
          <PText style={styles.fbB}>
            {hlParts(example.en, example.marks).map((p, i) =>
              p.on ? (
                <PText key={i} style={[styles.fbB, styles.fbHl]}>
                  {p.t}
                </PText>
              ) : (
                p.t
              ),
            )}
          </PText>
        </View>
      ) : null}
      </HugView>
    </In>
  );
}

/** 문장을 형광펜 조각으로 나눠요 (정규식에 걸린 곳만 on · 겹치면 앞 것) */
function hlParts(text: string, marks: RegExp[] = []): { t: string; on: boolean }[] {
  const hits: [number, number][] = [];
  marks.forEach((re) => {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    let m: RegExpExecArray | null;
    while ((m = g.exec(text))) {
      if (!m[0].length) break;
      hits.push([m.index, m.index + m[0].length]);
    }
  });
  hits.sort((a, b) => a[0] - b[0]);
  const out: { t: string; on: boolean }[] = [];
  let pos = 0;
  hits.forEach(([a, b]) => {
    if (a < pos) return;
    if (a > pos) out.push({ t: text.slice(pos, a), on: false });
    out.push({ t: text.slice(a, b), on: true });
    pos = b;
  });
  if (pos < text.length) out.push({ t: text.slice(pos), on: false });
  return out;
}

export function MyMsg({ children, saved, onSave, fresh = false }: { children: ReactNode; saved?: boolean; onSave?: () => void; fresh?: boolean }) {
  return (
    <In fresh={fresh} style={styles.me}>
      {onSave ? <MarkButton saved={!!saved} onPress={onSave} /> : null}
      <HugView style={styles.meB}>{children}</HugView>
    </In>
  );
}

/** 작은 표현 저장 (.ft-mk · .wc-mk) */
export function MarkButton({ saved, onPress }: { saved: boolean; onPress: () => void }) {
  return (
    <SaveButton saved={saved} onPress={onPress} />
  );
}

function In({ fresh, style, children }: { fresh: boolean; style: object; children: ReactNode }) {
  const still = useReducedMotion();
  const p = useSharedValue(fresh && !still ? 0 : 1);
  useEffect(() => {
    if (fresh && !still) p.set(withTiming(1, { duration: 320, easing: Easing.bezier(0.16, 1, 0.3, 1) }));
  }, [fresh, still, p]);
  const a = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: (1 - p.get()) * 10 }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  // 눈에 잘 들어오게 (2026-12-02): 연보라 테두리 · 문장은 진한 잉크
  // 칸은 '내 답' 칸과 같은 베이지 바탕 + 베이지 테두리 (2026-12-02)
  fbOut: { alignSelf: 'flex-end', maxWidth: '90%' },
  fb: { gap: 8, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 14, backgroundColor: '#FBF8F1', borderWidth: 1.5, borderColor: Colors.line },
  fbRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  fbGood: { flexShrink: 1, fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  fbFix: { gap: 1 },
  fbEx: { gap: 1 },
  fbHl: { backgroundColor: '#FFF1A8' },
  fbK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  fbB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20, color: Colors.ink },
  fbSub: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  fbNat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // 바른 문장과 자연스럽게 말하기 사이 얇은 선
  fbLine: { borderTopWidth: 1, borderTopColor: Colors.line, paddingTop: 8 },
  flex1: { flex: 1, minWidth: 0 },
  fbBetter: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.ink },
  msg: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '90%' },
  msgCol: { flexShrink: 1, minWidth: 0 },
  who: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15, marginBottom: 2 },
  b: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 18, borderBottomLeftRadius: 6, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  bSpk: { paddingRight: 48 },
  bEn: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22 },
  bKo: { marginTop: 3, fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  say: { position: 'absolute', top: 8, right: 8 },
  me: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '90%' },
  meB: { flexShrink: 1, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 18, borderBottomRightRadius: 6, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.ink },
});
