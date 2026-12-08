import { Image } from 'expo-image';
import { baseVoice, castOf } from '@/components/lesson/voice';
import { BandFade } from '@/components/lesson/band-fade';
import { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useShake } from '../lesson/shake';

import { offerChallenge } from '@/lib/chal-offer';
import { useFootPadStyle } from '@/components/ui/foot';
import { Pressable } from '@/components/ui/pressable';
import { Appear } from '@/components/ui/appear';
import { MemberAvatar } from '@/components/character/member-avatar';
import { staffLookOf } from '@/data/staff-looks';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { GhostButton, L, SaveButton, SpeakerButton, YellowButton } from '@/components/lesson/lesson-ui';
import { StudyButton } from '@/components/ui/study-button';
import { PText, stripRuby } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { useLearnPrefs } from '@/state/learn-prefs';
import { toggleExpression, useIsSaved } from '@/state/expressions';
import { isJaText } from '@/lib/study-lang';
import { afterVoices, speak, stopIfSaying } from '@/lib/tts';
import type { GlossChunk, GlossScript } from '@/data/scenes/ja-gloss';

import { GlossLine } from './gloss-line';
import { Check, XMark } from './icons';

/* 상황 장면 화면들이 같이 쓰는 작은 부품 (프로토타입 #study 의 .st-* · .ls-fb 모양) */

export const PINK_INK = '#C2416B'; // 오답 글자 (프로토타입 #C2416B)
export const SUB = Colors.inkSub;
/** 틀린 보기 글자 (스터디 맵 고르기와 같은 색) */
const WRONG_OPT_INK = '#A3243C';

/* ---------- 듣기: 인물 목소리는 레슨과 같은 기기 목소리 (castOf) · 빠르기만 사람마다 · 높낮이는 소리가 깨져서 안 바꿔요 ---------- */
const RATE: Record<string, number> = { Sonya: 0.95, Logan: 0.93 };

/** 영어로 읽어 주기. 소리 끄기면 읽지 않아요 (onEnd 는 불러요) */
/** 상황 맵 읽는 빠르기 전체를 조금 빠르게 — 느리면 답답해요 (사용자 요청 2026-12-03 · × 1.12) */
const SAY_SPEED = 1.12;

export function useSay() {
  const { noListen } = useLearnPrefs();
  return (text: string, rate = 0.95, who?: string, onEnd?: () => void) => {
    // 같은 글을 읽는 중에 다시 누르면 멈춰요 (듣기 단추 = 재생 · 멈춤 · 레슨 say 와 같아요)
    if (stopIfSaying(text)) return;
    if (noListen) {
      if (onEnd) setTimeout(onEnd, 300);
      return;
    }
    // 기기 음성 목록을 받은 뒤에 목소리를 골라요 (앱을 막 열면 목록이 없어서 Logan 도 기본 여자 목소리였어요)
    afterVoices(() => {
      const cast = who ? castOf(who, text) : { voice: baseVoice(text) };
      // 다 읽었거나 저절로 끊기거나 오류면 onEnd (우리가 멈추거나 다른 소리가 끼어들면 안 불러요)
      speak(text, { rate: Math.min(1.25, rate * (who ? (RATE[who] ?? 1) : 1) * SAY_SPEED), ...cast, onEnd: (why) => why !== 'cancelled' && why !== 'replaced' && onEnd?.() });
    });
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
    <SpeakerButton onPress={() => say(text, rate, who)} size={size} tone={bg === Colors.white ? 'white' : 'sky'} />
  );
}

/** 내 표현함 저장 (toggleExpression) — 동그라미(.ls-mk) · 네모(.st-ib) */
export function SaveBtn({ en, ko, source }: { en: string; ko: string; source: string }) {
  const on = useIsSaved(en);
  const toggle = () => {
    const saved = toggleExpression({ en, ko, source });
    sfx(saved ? 'save' : 'tap');
    if (saved) offerChallenge(en);
    haptic('select');
  };
  // 모든 레벨 같은 저장 단추 (lesson-ui SaveButton · 스토리북 Lesson/LessonUi) — 예전 네모(.st-ib)도 동그라미로 맞췄어요
  return <SaveButton saved={on} onPress={toggle} />;
}

/** 네모 듣기 버튼 (.st-ib 36px · 결과 목록) */
export function SpeakSquare({ text }: { text: string }) {
  const { noListen } = useLearnPrefs();
  const say = useSay();
  if (noListen) return null;
  return (
    <SpeakerButton onPress={() => say(text, 0.92)} tone="sky" />
  );
}

/* ---------- 보기 — 스터디 맵 고르기(lesson/pick-task)와 같은 모양 ---------- */
export type OptState = 'idle' | 'right' | 'wrong' | 'done';

/**
 * 보기 하나: 아래 테두리가 두꺼운 눌리는 칸. 누르면 내려앉고, 정답은 노랑 · 틀린 보기는 빨강 점선 (+ 좌우로 흔들림).
 * 색 · 크기는 스터디 맵 고르기(lesson/pick-task .opt)와 같아요 — 두 곳을 같이 바꿔요.
 */
/**
 * gloss: 일본어 낱말별 뜻 (B-2 · 모든 난이도) — 있으면 문장 대신 조각으로 그리고, 아래 한국어 문장 줄은 안 보여요 (낱말 뜻이 이미 말해 줘요).
 * script: 초급 kana (히라가나 + 로마자) · 중급 · 고급 kanji (한자 + 요미가나)
 */
export function Opt({ label, sub, gloss, script, state, onPress }: { label: string; sub?: string; gloss?: GlossChunk[]; script?: GlossScript; state: OptState; onPress: () => void }) {
  // 틀리면 모든 코너와 같은 좌우 흔들림
  const moved = useShake(state === 'wrong');
  const wrong = state === 'wrong';
  const right = state === 'right';
  const locked = state !== 'idle';
  return (
    <Animated.View style={moved}>
      <Pressable onPress={onPress} disabled={locked} accessibilityRole="button" accessibilityLabel={stripRuby(sub ? `${label} ${sub}` : label)} accessibilityState={{ disabled: locked, selected: right }}>
        {({ pressed }) => (
          <View style={StyleSheet.flatten([styles.opt, pressed && !locked && styles.optDown, right && styles.optRight, wrong && styles.optWrong])}>
            {gloss ? (
              <GlossLine sentence={label} chunks={gloss} script={script} color={wrong ? WRONG_OPT_INK : Colors.ink} />
            ) : (
              <PText style={styles.optText} color={wrong ? WRONG_OPT_INK : Colors.ink}>
                {label}
              </PText>
            )}
            {sub && !gloss ? (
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
/** 틀렸을 때 띠: 다른 보기를 다시 골라도 되고, [정답 보기]로 답을 보고 넘어가도 돼요 — 다시 하기는 늘 선택 (사용자 규칙 · 점검 2026-12-05) */
export const RetryFoot = ({ onReveal }: { onReveal?: () => void }) => (
  <FeedbackBand kind="retry" en="Not quite!" ko={BAND_KO.retry}>
    {onReveal ? <GhostButton label="정답 보기" onPress={onReveal} /> : null}
  </FeedbackBand>
);

/** 아래 고정 큰 버튼 (#stBody .st-foot .btn — 높이 54 · 둥글기 27 · 테두리 2.5 · 그림자 0 5) */
export function BigBtn({ label, onPress, color = Colors.yellow, disabled, icon, textColor = Colors.ink }: { label: string; onPress: () => void; color?: string; disabled?: boolean; icon?: ReactNode; textColor?: string }) {
  // Lv.0~2 YellowButton 과 같은 소리 · 진동 (모든 레벨 같은 버튼 소리)
  return (
    <StudyButton
      label={label}
      onPress={() => {
        sfx('big');
        haptic('tap');
        onPress();
      }}
      disabled={disabled}
      bg={color}
      textColor={textColor}
      left={icon}
    />
  );
}

/** 화면 아래 고정 칸 (.st-foot): 위로 크림색이 번지며 본문을 덮어요 (모든 문제 같은 BandFade) */
export function Foot({ children }: { children: ReactNode }) {
  // 자리: 앱 전체 아래 버튼 줄 규칙 (ui/foot) — 안전 영역 위 18 · 키보드만큼 올라간 칸 안이면 같은 프레임에 접혀 키보드 위 10
  const pad = useFootPadStyle();
  return (
    <Animated.View style={[styles.foot, pad]}>
      <BandFade />
      {children}
    </Animated.View>
  );
}

/* ---------- 결과 줄 (.st-res) — 머리는 lesson/celebrate ScoreHead ---------- */
/** gloss: 일본어 낱말별 뜻 (B-2) — 있으면 문장 + 회색 뜻 줄 대신 조각으로 (보기와 같은 모양 · 우리 통일 2026-12-04) */
export function ResultRow({ ok, en, ko, head, source, gloss, script }: { ok: boolean; en: string; ko: string; head?: string; source: string; gloss?: GlossChunk[]; script?: GlossScript }) {
  // 위 한 줄: 맞음/틀림 · 제목 · 듣기 · 저장 → 아래: 문장이 칸 폭 전체를 써요 (사용자 결정 2026-12-04 · 양옆 단추 때문에 문장이 좁아져 줄이 많았어요)
  return (
    <View style={[styles.res, !ok && styles.resNo]}>
      <View style={styles.resTop}>
        <View style={[styles.resOk, !ok && { backgroundColor: '#F6D3DC' }]}>{ok ? <Check size={15} /> : <XMark size={13} />}</View>
        <PText style={[styles.resHead, styles.flex]} color={SUB} numberOfLines={1}>
          {head ?? ''}
        </PText>
        <SpeakSquare text={en} />
        <SaveBtn en={en} ko={ko} source={source} />
      </View>
      {gloss ? (
        // 낱말 뜻(B-2) 줄은 위에 읽기(요미가나 · 로마자)가 붙어서 윗줄과 붙어 보여요 → 한 칸 더 띄워요 (2026-12-04)
        <View style={styles.resGloss}>
          <GlossLine sentence={en} chunks={gloss} script={script} size={14} />
        </View>
      ) : (
        <View>
          <PText style={styles.resEn}>{en}</PText>
          <PText style={styles.resKo} color={SUB}>
            {ko}
          </PText>
        </View>
      )}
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
  ['Nailed it!', '정답이에요'],
  ['Spot on!', '정답이에요'],
  ['You got it!', '정답이에요'],
  ['Way to go!', '정답이에요'],
  ["That's exactly right!", '정답이에요'],
];
/** 일본어 상황 맵 칭찬 */
export const REACT_GOOD_JA: [string, string][] = [
  ['完璧！', '정답이에요'],
  ['その通り！', '정답이에요'],
  ['正解です！', '정답이에요'],
  ['よくできました！', '정답이에요'],
  ['すごい！', '정답이에요'],
];
/** 문장(sample)이 일본어면 일본어 칭찬 */
export const reactGoodFor = (sample: string) => (isJaText(sample) ? REACT_GOOD_JA : REACT_GOOD);

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  kick: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  opt: { minHeight: 54, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2.5, borderColor: Colors.ink, borderBottomWidth: 6, backgroundColor: Colors.white, justifyContent: 'center' },
  optDown: { borderBottomWidth: 2.5, marginTop: 3.5 },
  // 정답: 레슨 고르기와 같은 노란 칸
  optRight: { backgroundColor: Colors.yellow, borderBottomWidth: 2.5, marginTop: 3.5 },
  optWrong: { backgroundColor: L.noBg, borderColor: L.noRed, borderStyle: 'dashed', borderBottomWidth: 2.5, marginTop: 3.5 },
  optText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  optKo: { marginTop: 3, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 12.5 * 1.4 },
  foot: { paddingTop: 10, paddingHorizontal: 20, gap: 10, backgroundColor: Colors.cream },
  qko: { fontFamily: Font.body700, fontSize: 13, lineHeight: 13 * 1.5, textAlign: 'center' },
  res: { gap: 10, paddingTop: 10, paddingBottom: 14, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  resTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resNo: { borderStyle: 'dashed' },
  resOk: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  resHead: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  resGloss: { marginTop: 4 },
  resEn: { fontFamily: Font.body800, fontSize: 14, lineHeight: 14 * 1.4 },
  resKo: { marginTop: 1, fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  av: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
});
