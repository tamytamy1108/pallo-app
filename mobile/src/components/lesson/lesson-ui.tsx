import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { Pressable } from '@/components/ui/pressable';
import { BookmarkIcon, BulbIcon, CardsIcon, KeyboardIcon, MicIcon, MicOffIcon, SpeakerIcon } from '@/components/lesson/icons';
import { STUDY_BTN, StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { useExpressionsReady } from '@/state/expressions';

/**
 * 레슨 화면 공용 부품 — 프로토타입 #lesson · #study 의 버튼 · 탭 · 말풍선 모양을 한곳에.
 * 버튼은 모두 둥근 알약(54px) + 아래 잉크 그림자, 눌리면 내려앉아요 (.ls-foot .btn · .ls-skip · .st-bigmic).
 */
/** 학습 코너 위 여백: 위 줄(X · 진행 막대) 아래 첫 내용까지 — 모든 레벨 · 모든 문제 화면 같아요 */
export const BODY_TOP = 20;
/** 문제 화면 본문 줄 사이 (TaskLayout · Lv.3·4 Body 같아요) */
export const BODY_GAP = 14;
/**
 * 질문 → 답하는 곳(고르기 보기 · 답 칸 · 순서 줄) 사이 — 모든 레벨 · 모든 문제 같아요 (2026-11-30).
 * 보기끼리(10)보다 확실히 넓어야 질문과 보기가 붙어 보이지 않아요. 본문 줄 사이(BODY_GAP)에 ASK_EXTRA 를 더해 맞춰요.
 */
export const ASK_GAP = 28;
export const ASK_EXTRA = ASK_GAP - BODY_GAP;
/** 상황 한 줄 글씨 — 상황 퀴즈 문제칸 상황 줄 · 미션 익히기 맨 위가 같아요 (2026-12-09) */
export const SIT_LINE: TextStyle = { fontFamily: Font.body800, fontSize: 17, lineHeight: 17 * 1.5 };
/** 상황 줄 → 아래 문장 · 문장 칸 (상황 퀴즈 문제칸 · 미션 익히기) */
export const SIT_GAP = 10;

export const L = {
  wrong: '#C2416B',
  wrongBg: '#FBE1E8',
  /** 정답 — 앱 전체에서 정답은 늘 노랑 (예전 이름 okGreen 은 테두리 · 번호 바탕 = 잉크) */
  okGreen: '#1E1A2B',
  okBg: '#FFE200',
  noRed: '#D83A56',
  noBg: '#FBD5DC',
  /** 오답 보기 글씨 */
  noInk: '#A3243C',
  speakerBg: '#BFE4EC',
  muted: '#B9B2A3',
  disabledBg: '#EEE8DA',
  disabledInk: '#8C8597',
  dash: '#D9D1BF',
  tabBg: '#EFE9DC',
} as const;

/** 인물 얼굴 (교재 인물 그림) · 이름표 색 — 프로토타입 PPL */
export const PPL: Record<string, { img: number; color: string }> = {
  Lily: { img: require('@/assets/images/lesson/ppl/lily.jpg'), color: '#3B3550' },
  Sonya: { img: require('@/assets/images/lesson/ppl/sonya.jpg'), color: '#C9566E' },
  Logan: { img: require('@/assets/images/lesson/ppl/logan.jpg'), color: '#2F4E8C' },
  Aiden: { img: require('@/assets/images/lesson/ppl/aiden.jpg'), color: '#3F6B3A' },
};
export const pplColor = (n: string) => PPL[n]?.color ?? Colors.ink;

/**
 * 사진이 없는 인물 (일본어 교재 アヤカ · ルナ · ユウスケ · ケン · シュン 등): 동그라미 안에 팔로 — 인물마다 색 · 자세를 달리해요.
 * 그 밖의 이름도 글자 대신 팔로로 (질문 말풍선 팔로와 같은 모양).
 */
const PALLO_CAST: Record<string, { img: number; bg: string }> = {
  アヤカ: { img: require('@/assets/characters/c-upright-yellow.png'), bg: Colors.lavender },
  ルナ: { img: require('@/assets/characters/c-purple-standard-3d.png'), bg: Colors.yellow },
  ユウスケ: { img: require('@/assets/characters/c-upright-purple.png'), bg: Colors.skyMist },
  ケン: { img: require('@/assets/characters/c-tilted-yellow.png'), bg: Colors.skyMist },
  シュン: { img: require('@/assets/characters/c-upright-purple.png'), bg: Colors.lavender },
};
const PALLO_DEFAULT = PALLO_CAST.ルナ;

export function Avatar({ name, size }: { name: string; size: number }) {
  const p = PPL[name];
  if (!p) {
    const c = PALLO_CAST[name] ?? PALLO_DEFAULT;
    return (
      <View style={StyleSheet.flatten([styles.avFallback, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg }])} accessibilityLabel={name}>
        <Image source={c.img} style={{ width: size * 0.84, height: size * 0.62, marginTop: size * 0.06 }} contentFit="contain" accessibilityIgnoresInvertColors />
      </View>
    );
  }
  return <Image source={p.img} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white }} contentFit="cover" contentPosition={{ top: '12%' }} accessibilityIgnoresInvertColors />;
}

type BtnProps = { label: string; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode; accessibilityLabel?: string };

/** 노랑 큰 버튼 (확인 · 다음 · 계속하기) — 모양은 학습 공용 StudyButton */
export function YellowButton({ label, onPress, disabled = false, style, children, accessibilityLabel }: BtnProps) {
  return (
    <StudyButton
      label={label}
      onPress={() => {
        sfx('big');
        haptic('tap');
        onPress();
      }}
      disabled={disabled}
      style={style}
      right={children}
      accessibilityLabel={accessibilityLabel}
    />
  );
}

/** 흰 테두리 버튼 (그만하기 · 한 번 더 · 정답 확인하기 · 넘어가기) */
export function GhostButton({ label, onPress, disabled = false, style, children }: BtnProps) {
  return (
    <StudyButton
      label={label}
      onPress={() => {
        sfx('tap');
        onPress();
      }}
      disabled={disabled}
      bg={Colors.white}
      small
      style={style}
      left={children}
    />
  );
}

/** 학습 화면 본문 여백 (모든 레벨 · 진행기 · 한 장 화면 같아요): 양옆 20 · 위 막대 아래 14 */
export const BODY_PAD = { paddingHorizontal: 20, paddingTop: 14 } as const;

/** 쓰기 칸 (모든 레벨 같은 모양): 흰 바탕 · 얇은 베이지 테두리 · 처음 72 높이에서 글에 맞춰 140 까지 (사용자 결정 2026-12-01) */
export const ANSWER_FIELD = {
  minHeight: 72,
  maxHeight: 140,
  paddingVertical: 12,
  paddingHorizontal: 14,
  borderRadius: 16,
  borderWidth: 1.5,
  borderColor: '#D6CDBA',
  backgroundColor: Colors.white,
  fontFamily: Font.body600,
  fontSize: 15,
  lineHeight: 22.5,
  color: Colors.ink,
  textAlignVertical: 'top',
} as const;

/** 말하기 버튼 (모든 레벨 같은 모양): 보라 '눌러서 말하기' → 듣는 중엔 분홍 '듣는 중' + 소리 막대. combo 는 오른쪽 작은 글씨 */
export function MicButton({ listening, label = '눌러서 말하기', disabled = false, combo, onPress }: { listening: boolean; label?: string; disabled?: boolean; combo?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={listening ? '듣는 중, 누르면 멈춰요' : label}
      accessibilityState={{ disabled }}>
      {({ pressed }) => (
        <View style={StyleSheet.flatten([styles.big, styles.mic, { backgroundColor: disabled ? L.muted : listening ? Colors.rosePink : Colors.purple }, (pressed || listening) && styles.bigDown])}>
          <MicIcon size={22} color={Colors.white} />
          <PText style={styles.bigText} color={Colors.white}>
            {listening ? '듣는 중' : label}
          </PText>
          {listening && <Wave />}
          {combo ? (
            <PText style={styles.micCombo} color={listening ? '#FDE7F0' : '#D9CDF3'}>
              {combo}
            </PText>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

function Wave() {
  return (
    <View style={styles.wave}>
      {[0, 1, 2, 3, 4].map((k) => (
        <WaveBar key={k} delay={k * 120} />
      ))}
    </View>
  );
}

function WaveBar({ delay }: { delay: number }) {
  // 움직임 줄이기면 막대가 가만히 있어요 (프로토타입 .wv i { animation: none })
  const still = useReducedMotion();
  const h = useSharedValue(still ? 12 : 6);
  useEffect(() => {
    if (still) {
      h.set(12);
      return;
    }
    h.set(withDelay(delay, withRepeat(withTiming(20, { duration: 350 }), -1, true)));
    return () => cancelAnimation(h);
  }, [h, delay, still]);
  const s = useAnimatedStyle(() => ({ height: h.get() }));
  return <Animated.View style={[styles.waveBar, s]} />;
}

export type AnswerMode = 'card' | 'voice' | 'write';

/** 답하는 방식 탭 (단어 카드 · 말하기 · 쓰기) — 프로토타입 modeTabs · .ft-tabs */
export function ModeTabs<K extends string>({ tabs, value, onChange, disabled = false }: { tabs: [K, string][]; value: K; onChange: (k: K) => void; disabled?: boolean }) {
  return (
    <View style={StyleSheet.flatten([styles.tabs, disabled && styles.tabsOff])} accessibilityRole="tablist" pointerEvents={disabled ? 'none' : 'auto'}>
      {tabs.map(([k, label]) => {
        const on = k === value;
        const c = on ? Colors.ink : Colors.inkSub;
        return (
          <Pressable
            key={k}
            onPress={() => {
              sfx('tab');
              onChange(k);
            }}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            style={StyleSheet.flatten([styles.tab, on && styles.tabOn])}>
            {k === 'card' ? <CardsIcon size={17} color={c} /> : k === 'write' ? <KeyboardIcon size={17} color={c} /> : <MicIcon size={17} color={c} />}
            <PText style={styles.tabText} color={c}>
              {label}
            </PText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 전구 (힌트 · 예시) — on 이면 노랑, n 이 있으면 단계 숫자 배지 */
/**
 * '대화 마치기' 작은 알약 (사용자 결정 2026-12-03): 높이 36 · 둥글기 18 · 테두리 2 · 흰 바탕 · 2,2 그림자 · 13/800.
 * 상황 맵 AI 대화 · Lv.3·4 AI 대화가 같이 써요. 소리는 부르는 쪽이 정해요.
 */
export function EndTalkPill({ onPress, label = '대화 마치기', style }: { onPress: () => void; label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[endPill.box, style]}>
      <PText style={endPill.text}>{label}</PText>
    </Pressable>
  );
}
const endPill = StyleSheet.create({
  box: { alignSelf: 'flex-start', height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center', boxShadow: '2px 2px 0 #1E1A2B' },
  text: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
});

export function BulbButton({ on, n, onPress, disabled = false, label = '힌트' }: { on: boolean; n?: number; onPress: () => void; disabled?: boolean; label?: string }) {
  return (
    <Pressable
      onPress={() => {
        sfx(on ? 'tap' : 'toggle');
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled }}
      hitSlop={4}>
      {({ pressed }) => (
        <View style={StyleSheet.flatten([styles.bulb, on && styles.bulbOn, disabled && styles.bulbOff, pressed && styles.roundDown])}>
          <BulbIcon size={22} />
          {n ? (
            <View style={styles.bulbBadge}>
              <PText style={styles.bulbBadgeText} color={Colors.white}>
                {n}
              </PText>
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** 동그란 듣기 버튼 (.ls-spk) — 소리 끄기면 부르는 쪽에서 빼요 */
/** 소리 버튼: 모든 레벨 하늘색 하나로 (2026-12-01 — 흰색이 섞여 있던 걸 통일). 크기는 두 가지 — 말풍선 · 카드 줄 안 32 · 질문 머리줄 · 듣기 버튼 40 */
export function SpeakerButton({ onPress, size = 32, tone = 'sky', label = '듣기' }: { onPress: () => void; size?: number; tone?: 'white' | 'sky'; label?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      {({ pressed }) => (
        <View style={StyleSheet.flatten([styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: tone === 'sky' ? L.speakerBg : Colors.white }, pressed && styles.roundDown])}>
          <SpeakerIcon size={Math.round(size * 0.5)} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * 표현 저장 (책갈피). 실서버에서 내 표현함(서버 목록)을 아직 받지 못했으면 저장했는지 모르니 흐리게 · 누를 수 없게 그려요 (state/expressions useExpressionsReady)
 */
export function SaveButton({ saved, onPress, size = 32 }: { saved: boolean; onPress: () => void; size?: number }) {
  const ready = useExpressionsReady();
  const on = ready && saved;
  return (
    <Pressable
      onPress={onPress}
      disabled={!ready}
      accessibilityRole="button"
      accessibilityLabel={!ready ? '내 표현함 불러오는 중' : on ? '표현함에서 빼기' : '표현 저장'}
      accessibilityState={{ selected: on, disabled: !ready, busy: !ready }}
      hitSlop={6}>
      {({ pressed }) => (
        <View style={StyleSheet.flatten([styles.round, { width: size, height: size, borderRadius: size / 2 }, on && styles.saved, pressed && styles.roundDown, !ready && styles.saveWait])}>
          <BookmarkIcon size={Math.round(size * 0.45)} filled={on} />
        </View>
      )}
    </Pressable>
  );
}

/** 말하기가 어려워요 (말하기 문제에서만) — 프로토타입 .ns-row .ns-tg */
export function NoSpeakToggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityLabel="말하기가 어려워요" accessibilityState={{ checked: on }} style={StyleSheet.flatten([styles.ns, on && styles.nsOn])}>
      <MicOffIcon size={16} color={on ? Colors.white : 'rgba(30,26,43,0.62)'} />
      <PText style={styles.nsText} color={on ? Colors.white : 'rgba(30,26,43,0.62)'}>
        말하기가 어려워요
      </PText>
    </Pressable>
  );
}

/** 아래에서 살짝 떠오르며 나타나요 (프로토타입 lsFbIn .34s · 피드백 글씨 · 버튼이 차례로) */
const FB_EASE = Easing.bezier(0.2, 0.8, 0.3, 1);
export function FadeUp({ delay = 0, rotate = 0, style, children }: { delay?: number; /** 기울인 칸이면 각도(deg) — style 의 transform 은 움직임이 덮어써서 여기로 받아요 */ rotate?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const still = useReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.set(withDelay(delay, withTiming(1, { duration: 340, easing: FB_EASE })));
  }, [delay, still, p]);
  const a = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: (1 - p.get()) * 10 }, { rotate: `${rotate}deg` }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** 작은 회색 안내 (위 '대화문 · ① 순서 맞추기') */
export function Kicker({ text }: { text: string }) {
  return (
    <PText style={styles.kicker} color={Colors.inkSub}>
      {text}
    </PText>
  );
}

/** 가운데 회색 한 줄 (.tk-msg) */
export function TaskMsg({ children, color = Colors.inkSub }: { children: ReactNode; color?: string }) {
  return (
    <PText style={styles.msg} color={color}>
      {children}
    </PText>
  );
}

const styles = StyleSheet.create({
  // 말하기 버튼도 다른 큰 버튼(StudyButton)과 같은 높이 54 · 그림자 5 · 눌리면 4 내려가요 (사용자 결정 2026-12-01 버튼 통일 1단계)
  big: {
    height: STUDY_BTN.height,
    borderRadius: STUDY_BTN.radius,
    borderWidth: STUDY_BTN.border,
    borderColor: Colors.ink,
    marginBottom: STUDY_BTN.drop,
    boxShadow: `0px ${STUDY_BTN.drop}px 0px ${Colors.ink}`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  bigDown: { transform: [{ translateY: STUDY_BTN.press }], boxShadow: `0px ${STUDY_BTN.drop - STUDY_BTN.press}px 0px ${Colors.ink}` },
  bigText: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  mic: { gap: 10 },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 22 },
  waveBar: { width: 3, borderRadius: 2, backgroundColor: Colors.white },
  // 아래 여백을 위보다 조금 더: 고른 탭의 아래 선(입체)이 칸 끝에 붙어 잘려 보이지 않게
  tabs: { flexDirection: 'row', gap: 6, padding: 4, paddingBottom: 7, borderRadius: 16, backgroundColor: L.tabBg },
  tabsOff: { opacity: 0.4 },
  tab: { flex: 1, height: 40, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabOn: { backgroundColor: Colors.white, borderBottomWidth: 2, borderColor: '#D8CFBE' },
  tabText: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 18 },
  micCombo: { fontFamily: Font.display, fontSize: 12, lineHeight: 16, marginLeft: 4 },
  bulb: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: Colors.ink, borderBottomWidth: 5, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  // 켜면 눌린 모양 (모든 레벨 노랗게 채운 전구)
  bulbOn: { borderBottomWidth: 2, marginTop: 3 },
  bulbOff: { opacity: 0.55 },
  bulbBadge: { position: 'absolute', top: -9, right: -12, minWidth: 26, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: '#8C8597', alignItems: 'center', justifyContent: 'center' },
  bulbBadgeText: { fontFamily: Font.display, fontSize: 11, lineHeight: 14 },
  round: { borderWidth: 2, borderColor: Colors.ink, borderBottomWidth: 4, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  roundDown: { borderBottomWidth: 2, marginTop: 2 },
  saveWait: { opacity: 0.4 },
  saved: { backgroundColor: Colors.yellow },
  ns: { height: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.42)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  nsOn: { backgroundColor: 'rgba(208,121,142,0.85)' },
  nsText: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  kicker: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  msg: { textAlign: 'center', fontFamily: Font.body800, fontSize: 13, lineHeight: 20 },
  avFallback: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.sky, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
