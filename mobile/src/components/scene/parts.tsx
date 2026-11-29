import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { offerChallenge } from '@/lib/chal-offer';
import { Pressable } from '@/components/ui/pressable';
import { Appear } from '@/components/ui/appear';
import { MemberAvatar } from '@/components/character/member-avatar';
import { staffLookOf } from '@/data/staff-looks';
import { FeedbackBand } from '@/components/lesson/feedback-band';
import { L, YellowButton } from '@/components/lesson/lesson-ui';
import { StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { useLearnPrefs } from '@/state/learn-prefs';
import { toggleExpression, useIsSaved } from '@/state/expressions';
import { LayerModal } from '@/components/ui/sheet-stack';
import { isJaText } from '@/lib/study-lang';
import { speak } from '@/lib/tts';

import { Check, Mark, Spk, XMark } from './icons';

/* 상황 장면 화면들이 같이 쓰는 작은 부품 (프로토타입 #study 의 .st-* · .ls-fb 모양) */

export const PINK_INK = '#C2416B'; // 오답 글자 (프로토타입 #C2416B)
export const SUB = Colors.inkSub;
/** 틀린 보기 글자 (스터디 맵 고르기와 같은 색) */
const WRONG_OPT_INK = '#A3243C';

/* ---------- 듣기 (프로토타입 sayEn · CAST_VOICE: 사람마다 높낮이 · 빠르기) ---------- */
const VOICE: Record<string, { pitch: number; rate: number }> = {
  Lily: { pitch: 1.18, rate: 1.0 },
  Sonya: { pitch: 0.98, rate: 0.95 },
  Aiden: { pitch: 1.06, rate: 1.0 },
  Logan: { pitch: 0.82, rate: 0.93 },
};

/** 영어로 읽어 주기. 소리 끄기면 읽지 않아요 (onEnd 는 불러요) */
export function useSay() {
  const { noListen } = useLearnPrefs();
  return (text: string, rate = 0.95, who?: string, onEnd?: () => void) => {
    if (noListen) {
      if (onEnd) setTimeout(onEnd, 300);
      return;
    }
    const v = who ? VOICE[who] : undefined;
    // 다 읽었거나 저절로 끊기거나 오류면 onEnd (우리가 멈추거나 다른 소리가 끼어들면 안 불러요)
    speak(text, { rate: rate * (v?.rate ?? 1), pitch: v?.pitch, onEnd: (why) => why !== 'cancelled' && why !== 'replaced' && onEnd?.() });
  };
}

/* ---------- 아래로만 지는 잉크 그림자 (box-shadow: 0 Npx 0 ink) — 자리를 차지하지 않아요 (CSS 처럼) ---------- */
export function Drop({
  dy = 4,
  dx = 0,
  radius,
  shadow = Colors.ink,
  style,
  children,
}: {
  dy?: number;
  dx?: number;
  radius: number;
  shadow?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={style}>
      {dy || dx ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: dy, left: dx, right: -dx, bottom: -dy, borderRadius: radius, backgroundColor: shadow }]} /> : null}
      {children}
    </View>
  );
}

/** 누르면 그림자 자리로 내려앉는 판 (프로토타입 .press / :active translateY) */
export function PressDrop({
  onPress,
  dy = 4,
  dx = 0,
  radius,
  disabled,
  style,
  inner,
  children,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityState,
  hitSlop,
}: {
  onPress?: () => void;
  dy?: number;
  dx?: number;
  radius: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  inner: StyleProp<ViewStyle>;
  children: ReactNode;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'radio' | 'tab';
  accessibilityState?: { selected?: boolean; checked?: boolean; disabled?: boolean };
  hitSlop?: number;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={style} accessibilityRole={accessibilityRole} accessibilityLabel={accessibilityLabel} accessibilityState={accessibilityState} hitSlop={hitSlop}>
      {({ pressed }) => (
        <View>
          {!pressed && (dy || dx) ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: dy, left: dx, right: -dx, bottom: -dy, borderRadius: radius, backgroundColor: Colors.ink }]} /> : null}
          <View style={[inner, pressed && { transform: [{ translateX: dx }, { translateY: dy }] }]}>{children}</View>
        </View>
      )}
    </Pressable>
  );
}

/* ---------- 작은 위 글씨 (.st-kick2) ---------- */
export const Kick = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={style}>
    <PText style={styles.kick} color={SUB}>
      {children}
    </PText>
  </View>
);

/* ---------- 둥근 듣기 · 저장 버튼 (.ls-spk · .ls-mk 32px) ---------- */
export function SpeakRound({ text, who, size = 32, bg = '#BFE4EC', rate = 0.92 }: { text: string; who?: string; size?: number; bg?: string; rate?: number }) {
  const { noListen } = useLearnPrefs();
  const say = useSay();
  if (noListen) return null; // 소리 끄기면 듣기 버튼이 사라져요
  return (
    <Pressable onPress={() => say(text, rate, who)} accessibilityRole="button" accessibilityLabel="듣기" hitSlop={6} style={[styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
      <Spk size={size < 34 ? 15 : 17} />
    </Pressable>
  );
}

/** 내 표현함 저장 (toggleExpression) — 동그라미(.ls-mk) · 네모(.st-ib) */
export function SaveBtn({ en, ko, source, shape = 'round' }: { en: string; ko: string; source: string; shape?: 'round' | 'square' }) {
  const on = useIsSaved(en);
  const toggle = () => {
    const saved = toggleExpression({ en, ko, source });
    sfx(saved ? 'save' : 'tap');
    if (saved) offerChallenge(en);
    haptic('select');
  };
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={on ? '저장 빼기' : '내 표현함에 저장'}
      accessibilityState={{ selected: on }}
      hitSlop={6}
      style={[shape === 'round' ? styles.round : styles.square, { backgroundColor: on ? Colors.yellow : Colors.white }]}>
      <Mark on={on} />
    </Pressable>
  );
}

/** 네모 듣기 버튼 (.st-ib 36px · 결과 목록) */
export function SpeakSquare({ text }: { text: string }) {
  const { noListen } = useLearnPrefs();
  const say = useSay();
  if (noListen) return null;
  return (
    <Pressable onPress={() => say(text, 0.92)} accessibilityRole="button" accessibilityLabel="듣기" hitSlop={4} style={[styles.square, { backgroundColor: Colors.white }]}>
      <Spk />
    </Pressable>
  );
}

/* ---------- 보기 — 스터디 맵 고르기(lesson/pick-task)와 같은 모양 ---------- */
export type OptState = 'idle' | 'right' | 'wrong' | 'done';

/**
 * 보기 하나: 아래 테두리가 두꺼운 눌리는 칸. 누르면 내려앉고, 정답은 노랑 · 틀린 보기는 빨강 점선 (+ 좌우로 흔들림).
 * 색 · 크기는 스터디 맵 고르기(lesson/pick-task .opt)와 같아요 — 두 곳을 같이 바꿔요.
 */
export function Opt({ label, sub, state, onPress }: { label: string; sub?: string; state: OptState; onPress: () => void }) {
  const still = useReducedMotion();
  const shake = useSharedValue(0);
  useEffect(() => {
    // optNo: 틀리면 좌우로 흔들려요 (.45초)
    if (state !== 'wrong' || still) return;
    shake.set(withSequence(withTiming(-7, { duration: 90 }), withTiming(7, { duration: 90 }), withTiming(-4, { duration: 90 }), withTiming(4, { duration: 90 }), withTiming(0, { duration: 90, easing: Easing.out(Easing.quad) })));
  }, [state, still, shake]);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));
  const wrong = state === 'wrong';
  const right = state === 'right';
  const locked = state !== 'idle';
  return (
    <Animated.View style={moved}>
      <Pressable onPress={onPress} disabled={locked} accessibilityRole="button" accessibilityLabel={sub ? `${label} ${sub}` : label} accessibilityState={{ disabled: locked, selected: right }}>
        {({ pressed }) => (
          <View style={StyleSheet.flatten([styles.opt, pressed && !locked && styles.optDown, right && styles.optRight, wrong && styles.optWrong])}>
            <PText style={styles.optText} color={wrong ? WRONG_OPT_INK : Colors.ink}>
              {label}
            </PText>
            {sub ? (
              <Appear kind="rise">
                <PText style={styles.optKo} color="#5A5368">
                  {sub}
                </PText>
              </Appear>
            ) : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** 연속 정답 응원 팔로: 정답 띠 + 버튼(아래 고정 칸) 위에서 나와요 */
export const CHEER_BOTTOM = 200;

/* ---------- 정답 · 오답 띠 + 다음 버튼 — 스터디 맵과 같은 띠(lesson/feedback-band) ---------- */
export function FeedbackFoot({ ok, title, sub, say, ko, source, next, onNext }: { ok: boolean; title: string; sub: string; say?: string; ko?: string; source: string; next: string; onNext: () => void }) {
  const speak = useSay();
  const { noListen } = useLearnPrefs();
  return (
    <FeedbackBand kind={ok ? 'good' : 'bad'} en={title} ko={sub} soundOff={noListen} say={say ? () => speak(say, 0.92) : undefined} save={say ? <SaveBtn en={say} ko={ko ?? ''} source={source} /> : null}>
      <YellowButton label={next} onPress={onNext} />
    </FeedbackBand>
  );
}

/** 처음 틀렸을 때 아래 띠: 'Not quite!' · 한 번 더 (스터디 맵 고르기와 같은 말) */
export const RetryFoot = () => <FeedbackBand kind="retry" en="Not quite!" ko="한 번 더 골라 봐요 · 기회가 한 번 남았어요" />;

/** 아래 고정 큰 버튼 (#stBody .st-foot .btn — 높이 54 · 둥글기 27 · 테두리 2.5 · 그림자 0 5) */
export function BigBtn({ label, onPress, color = Colors.yellow, disabled, icon, textColor = Colors.ink }: { label: string; onPress: () => void; color?: string; disabled?: boolean; icon?: ReactNode; textColor?: string }) {
  return <StudyButton label={label} onPress={onPress} disabled={disabled} bg={color} textColor={textColor} left={icon} />;
}

/** 화면 아래 고정 칸 (.st-foot): 위로 크림색이 번지며 본문을 덮어요 */
export function Foot({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.foot, { paddingBottom: 16 + insets.bottom }]}>
      <LinearGradient pointerEvents="none" colors={['rgba(251,246,234,0)', Colors.cream]} style={styles.footFade} />
      {children}
    </View>
  );
}

/* ---------- 결과 (.st-score · .st-res) ---------- */
export function ScoreCard({ kick, right, total, note, img }: { kick: string; right: number; total: number; note?: string; img?: boolean }) {
  return (
    <Drop dx={4} dy={4} radius={22}>
      <View style={styles.score}>
        {img ? <Image source={require('@/assets/characters/c-upright-yellow.png')} style={styles.scoreImg} contentFit="contain" /> : null}
        <PText style={styles.kick} color={SUB}>
          {kick}
        </PText>
        <PText style={styles.scoreNum}>
          {right}
          <PText style={styles.scoreOf}> / {total}</PText>
        </PText>
        {note ? (
          <PText style={styles.qko} color={SUB}>
            {note}
          </PText>
        ) : null}
      </View>
    </Drop>
  );
}

export function ResultRow({ ok, en, ko, head, source }: { ok: boolean; en: string; ko: string; head?: string; source: string }) {
  return (
    <View style={[styles.res, !ok && styles.resNo]}>
      <View style={[styles.resOk, !ok && { backgroundColor: '#F6D3DC' }]}>{ok ? <Check size={14} /> : <XMark size={12} />}</View>
      <View style={styles.flex}>
        {head ? (
          <PText style={styles.resHead} color={SUB}>
            {head}
          </PText>
        ) : null}
        <PText style={styles.resEn}>
          {en}
        </PText>
        <PText style={styles.resKo} color={SUB}>
          {ko}
        </PText>
      </View>
      <SpeakSquare text={en} />
      <SaveBtn en={en} ko={ko} source={source} shape="square" />
    </View>
  );
}

/* ---------- 사람 얼굴 (프로토타입 PPL · assets/ppl) ---------- */
const PPL: Record<string, number> = {
  Lily: require('@/assets/images/scene/ppl/lily.jpg'),
  Sonya: require('@/assets/images/scene/ppl/sonya.jpg'),
  Logan: require('@/assets/images/scene/ppl/logan.jpg'),
  Aiden: require('@/assets/images/scene/ppl/aiden.jpg'),
};

/** 얼굴 사진 — 없는 사람은 색 동그라미 + 첫 글자 (.st-av) */
/**
 * 직원 얼굴: 교재 인물 그림이 있으면 그 그림(Logan · Lily …), 없으면 직업에 맞춰 꾸민 팔로로 (data/staff-looks).
 * 꾸밈을 안 정해 둔 직원은 그 이름의 팔로로 (이름으로 늘 같은 꾸밈 · data/my memberAvatar).
 */
export function Avatar({ who, role, size }: { who: string; role?: string; size: number; color?: string }) {
  const src = PPL[who];
  if (src) return <Image source={src} style={[styles.av, { width: size, height: size, borderRadius: size / 2 }]} contentFit="cover" contentPosition={{ top: '12%', left: '50%' }} accessibilityLabel={who} />;
  return <MemberAvatar name={who} size={size} av={role ? staffLookOf(who, role) : undefined} />;
}

/* ---------- 그만할까요? (프로토타입 stQuitAsk · .ls-m) ---------- */
export function QuitSheet({ open, onStay, onQuit }: { open: boolean; onStay: () => void; onQuit: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <LayerModal visible={open} transparent animationType="fade" onRequestClose={onStay} statusBarTranslucent>
      <View style={[styles.quitDim, { paddingBottom: 16 + insets.bottom }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onStay} accessibilityLabel="계속하기" />
        <Drop dy={6} radius={26} style={styles.full}>
        <View style={styles.quitCard} accessibilityRole="alert" accessibilityLabel="정말 그만할까요?">
          <Image source={require('@/assets/characters/c-purple-standard-3d.png')} style={styles.quitImg} contentFit="contain" />
          <PText style={styles.quitTitle}>정말 그만할까요?</PText>
          <PText style={styles.quitMsg} color={SUB}>
            여기까지 한 건 저장돼요
          </PText>
          <View style={styles.full}>
            <BigBtn label="계속하기" onPress={onStay} />
          </View>
          <Pressable onPress={onQuit} accessibilityRole="button" accessibilityLabel="그만하기" style={styles.skip}>
            <PText style={styles.skipText}>그만하기</PText>
          </Pressable>
        </View>
        </Drop>
      </View>
    </LayerModal>
  );
}

/** 배열 섞기 (프로토타입 stShuffle) */
export function shuffle<T>(a: readonly T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

/** 프로토타입 REACT_BY[0] (영어) */
export const REACT_GOOD: [string, string][] = [
  ['Nailed it!', '완벽하게 해냈어요!'],
  ['Spot on!', '딱 맞았어요!'],
  ['You got it!', '맞혔어요!'],
  ['Way to go!', '잘했어요, 바로 그거예요!'],
  ["That's exactly right!", '정확히 맞아요!'],
];
/** 일본어 상황 맵 칭찬 */
export const REACT_GOOD_JA: [string, string][] = [
  ['完璧！', '완벽하게 해냈어요!'],
  ['その通り！', '딱 맞았어요!'],
  ['正解です！', '맞혔어요!'],
  ['よくできました！', '잘했어요, 바로 그거예요!'],
  ['すごい！', '정말 잘했어요!'],
];
/** 문장(sample)이 일본어면 일본어 칭찬 */
export const reactGoodFor = (sample: string) => (isJaText(sample) ? REACT_GOOD_JA : REACT_GOOD);

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  full: { alignSelf: 'stretch' },
  kick: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  round: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  square: { width: 36, height: 36, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  opt: { minHeight: 54, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2.5, borderColor: Colors.ink, borderBottomWidth: 6, backgroundColor: Colors.white, justifyContent: 'center' },
  optDown: { borderBottomWidth: 2.5, marginTop: 3.5 },
  // 정답: 레슨 고르기와 같은 노란 칸
  optRight: { backgroundColor: Colors.yellow, borderBottomWidth: 2.5, marginTop: 3.5 },
  optWrong: { backgroundColor: L.noBg, borderColor: L.noRed, borderStyle: 'dashed', borderBottomWidth: 2.5, marginTop: 3.5, opacity: 0.8 },
  optText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  optKo: { marginTop: 3, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 12.5 * 1.4 },
  foot: { paddingTop: 12, paddingHorizontal: 16, gap: 8, backgroundColor: Colors.cream },
  footFade: { position: 'absolute', left: 0, right: 0, top: -22, height: 22 },
  score: { paddingVertical: 20, paddingHorizontal: 16, alignItems: 'center', gap: 4, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white },
  scoreImg: { width: 110, height: 100 },
  scoreNum: { fontFamily: Font.display, fontSize: 46, lineHeight: 46 * 1.1 },
  scoreOf: { fontFamily: Font.display, fontSize: 18 },
  qko: { fontFamily: Font.body700, fontSize: 13, lineHeight: 13 * 1.5, textAlign: 'center' },
  res: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 14, paddingRight: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  resNo: { borderStyle: 'dashed' },
  resOk: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  resHead: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  resEn: { fontFamily: Font.body800, fontSize: 14, lineHeight: 14 * 1.4 },
  resKo: { marginTop: 1, fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  av: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  quitDim: { flex: 1, justifyContent: 'flex-end', padding: 16, backgroundColor: 'rgba(30,26,43,0.45)' },
  quitCard: { alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingBottom: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 26, backgroundColor: Colors.white },
  quitImg: { width: 104, height: 104, marginTop: -52 },
  quitTitle: { fontFamily: Font.body900, fontSize: 20, lineHeight: 28 },
  quitMsg: { marginBottom: 10, fontFamily: Font.body700, fontSize: 14, lineHeight: 20 },
  skip: { alignSelf: 'stretch', height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 20 },
});
