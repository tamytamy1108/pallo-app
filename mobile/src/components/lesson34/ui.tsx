import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { offerChallenge } from '@/lib/chal-offer';
import { Pressable } from '@/components/ui/pressable';
import { BookmarkIcon, CardsIcon, MicIcon, SpeakerIcon } from '@/components/lesson/icons';
import { Appear } from '@/components/ui/appear';
import { StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { useStill } from '@/lib/motion';
import { speak, stopSpeaking } from '@/lib/tts';
import { useIsSaved, toggleExpression } from '@/state/expressions';

import type { SlotKey } from './text';
import type { Ask, Head } from './types';

/*
 * Lv.3 · 4 레슨 공용 조각 — 프로토타입 #lesson 의 .tk-* · .ls-* 모양 (마지막에 덮어쓴 CSS 값 기준).
 */
export const SUB = Colors.inkSub;
export const PINK_INK = '#C2416B';
export const LINE = '#D9D1BF';

export const IMG = {
  yellow: require('@/assets/characters/c-upright-yellow.png'),
  tilted: require('@/assets/characters/c-tilted-yellow.png'),
  purple: require('@/assets/characters/c-upright-purple.png'),
  purple3d: require('@/assets/characters/c-purple-standard-3d.png'),
} as const;
/** 교재 인물 그림 (프로토타입 PPL · assets/ppl) — 이름표 색 */
const PPL: Record<string, [number, string]> = {
  Logan: [require('@/assets/images/lesson34/logan.jpg'), '#2F4E8C'],
  Aiden: [require('@/assets/images/lesson34/aiden.jpg'), '#3F6B3A'],
};

/** 영어 읽어 주기 (소리 끄기면 안 읽어요) */
export function sayEn(text: string, soundOff: boolean, rate = 0.92, onDone?: () => void) {
  if (soundOff || !text) {
    stopSpeaking();
    onDone?.();
    return;
  }
  // 다 읽었거나 저절로 끊겨도 onDone (그래야 '말 시작까지' 시계가 멈춰 있지 않아요). 우리가 멈추거나 다른 소리가 끼어들면 안 불러요
  speak(text, { rate, onEnd: (why) => why !== 'cancelled' && why !== 'replaced' && onDone?.() });
}

/** 듣기 단추 .ls-spk (32 · 흰 바탕 · 아래 그림자) — 소리 끄기면 숨겨요 */
export function Spk({ text, soundOff, label = '듣기', rate = 0.92 }: { text: string; soundOff: boolean; label?: string; rate?: number }) {
  if (soundOff) return null;
  return (
    <Pressable onPress={() => sayEn(text, false, rate)} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [s.round, pressed && s.roundOn]}>
      <SpeakerIcon size={15} />
    </Pressable>
  );
}

/** 표현함 저장 단추 (고친 문장 그대로 카드로) */
export function MarkBtn({ en, ko, source }: { en: string; ko: string; source: string }) {
  const on = useIsSaved(en);
  return (
    <Pressable
      onPress={() => {
        const now = toggleExpression({ en, ko, source });
        sfx(now ? 'save' : 'tap');
        if (now) offerChallenge(en);
        haptic('select');
      }}
      accessibilityRole="button"
      accessibilityLabel="표현함에 저장"
      accessibilityState={{ selected: on }}
      hitSlop={6}
      style={({ pressed }) => [s.round, on && s.roundYellow, pressed && s.roundOn]}>
      <BookmarkIcon size={15} filled={on} />
    </Pressable>
  );
}

/** 위 작은 회색 안내 (#lsKick) */
export const Kicker = ({ text }: { text: string }) => (
  <PText style={s.kick} color={SUB} numberOfLines={1}>
    {text}
  </PText>
);

/** 문제 머리 .tk-head: 작은 회색 · 큰 디스플레이 글꼴 · 뜻 · 아래 점선 */
export function TkHead({ head }: { head: Head }) {
  return (
    <View style={s.head}>
      {head.k ? (
        <PText style={s.headK} color={SUB}>
          {head.k}
        </PText>
      ) : null}
      {head.p ? <PText style={s.headP}>{head.p}</PText> : null}
      {head.m ? (
        <PText style={s.headM} color={SUB}>
          {head.m}
        </PText>
      ) : null}
    </View>
  );
}

/** 캐릭터 · 인물이 묻는 말풍선 .ls-ask */
export function AskBubble({ ask, soundOff }: { ask: Ask; soundOff: boolean }) {
  return (
    <View style={s.ask}>
      {ask.who && PPL[ask.who] ? (
        <View style={s.pav}>
          <Image source={PPL[ask.who][0]} style={s.pavImg} contentFit="cover" contentPosition={{ top: '12%' }} />
          <PText style={s.pavT} color={PPL[ask.who][1]}>
            {ask.who}
          </PText>
        </View>
      ) : ask.who ? (
        <View style={StyleSheet.flatten([s.av, { backgroundColor: ask.c ?? Colors.sky }])}>
          <PText style={s.avT} color={Colors.white}>
            {ask.who[0]}
          </PText>
        </View>
      ) : (
        <Image source={IMG.purple3d} style={s.askChar} contentFit="contain" />
      )}
      <View style={s.bubWrap}>
        <View style={s.bub}>
          <PText style={s.bubEn}>{ask.en}</PText>
          {ask.ko ? (
            <PText style={s.bubKo} color={SUB}>
              {ask.ko}
            </PText>
          ) : null}
          <View style={s.bubSpk}>
            <Spk text={ask.en} soundOff={soundOff} />
          </View>
        </View>
        {/* 꼬리: 흰 삼각형이 말풍선 테두리를 덮고, 두 선 끝이 테두리 한가운데에서 만나 하나로 이어져요
            · 선 두께 · 둥근 끝이 잘리지 않게 사방 2pt 여유를 둔 viewBox (-2 -2) */}
        <Svg pointerEvents="none" width={20} height={28} viewBox="-2 -2 20 28" style={s.tail}>
          <Path d="M15 -1 L2 12 L15 25 Z" fill={Colors.white} />
          <Path d="M12 0.5 L1.8 12 L12 23.5" fill="none" stroke={Colors.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="butt" />
        </Svg>
      </View>
    </View>
  );
}

/** 카드 머리 .tk-cardh (왼쪽 회색 이름 · 오른쪽 도구) */
export const CardHead = ({ label, children }: { label: string; children?: ReactNode }) => (
  <View style={s.cardh}>
    <PText style={s.cardhT} color={SUB}>
      {label}
    </PText>
    <View style={s.tools}>{children}</View>
  </View>
);

/** 가운데 회색 안내 .tk-msg (굵은 분홍 부분은 **로 감싸요) */
export function Msg({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  if (!text) return null;
  return (
    <View style={style}>
      <PText style={s.msg} color={SUB}>
        <Rich text={text} boldColor={PINK_INK} />
      </PText>
    </View>
  );
}
/** 말하기 순서 칸 이름 · 영어 실마리 (답 → 이유 → 예시 → 사회적 관점) */
const GUIDE: Record<SlotKey, [string, string]> = {
  choice: ['답', 'I think'],
  reason: ['이유', 'because'],
  example: ['예시', 'e.g.'],
  society: ['사회적 관점', 'people'],
};
/**
 * 말하기 순서 안내 카드: 위 칸에 ① 답 › ② 이유 › ③ 예시 › ④ 사회적 관점 (같은 폭),
 * 아래 띠에 꼭 지킬 조건 (2문장 이상 말해야 넘어가요 · 시간 제한 없이). 긴 회색 한 줄 대신 보여요.
 */
export function SplitGuide({ keys, notes }: { keys: SlotKey[]; notes: string[] }) {
  return (
    <View style={s.guide} accessibilityLabel={`${keys.map((k) => GUIDE[k][0]).join(', ')} 순서로 말해요${notes.length ? ` · ${notes.join(' · ')}` : ''}`}>
      <View style={s.guideRow}>
        {keys.map((k, i) => (
          <View key={k} style={s.guideItem}>
            {i > 0 ? (
              <View style={s.guideArrow}>
                <Svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="m9 6 6 6-6 6" />
                </Svg>
              </View>
            ) : null}
            <View style={s.guideNo}>
              <PText style={s.guideNoT}>{i + 1}</PText>
            </View>
            <PText style={s.guideT} numberOfLines={1}>
              {GUIDE[k][0]}
            </PText>
            <PText style={s.guideEn} color={SUB} numberOfLines={1}>
              {GUIDE[k][1]}
            </PText>
          </View>
        ))}
      </View>
      {notes.length ? (
        <View style={s.guideFoot}>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={Colors.purple} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M20 6 9 17l-5-5" />
          </Svg>
          <PText style={s.guideFootT} color={Colors.purple}>
            {notes.join(' · ')}
          </PText>
        </View>
      ) : null}
    </View>
  );
}
/** '**굵게**' 조각을 나눠 그려요 */
export function Rich({ text, boldColor }: { text: string; boldColor?: string }) {
  return (
    <>
      {text.split(/\*\*/).map((part, i) =>
        i % 2 ? (
          <PText key={i} style={s.bold} color={boldColor ?? Colors.ink}>
            {part}
          </PText>
        ) : (
          part
        ),
      )}
    </>
  );
}

const STAR_PATH = 'M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8z';
/** 별이 하나씩 떨어지는 간격 (ms) */
const STAR_GAP = 260;
const STAR_FIRST = 220;

/**
 * 별 3개 .tk-stars — 빈 별이 먼저 깔리고, 받은 별이 하나씩 '콩' 떨어져요:
 * 크게 튀었다 제자리 (살짝 돌면서) · 반짝이 6개가 퍼져요 · 별마다 틱 소리 + 가벼운 진동. 움직임 줄이기면 바로 채워진 채로.
 */
export const Stars = ({ n }: { n: number }) => (
  <View style={s.stars} accessibilityLabel={`별 ${n}개`}>
    {[0, 1, 2].map((i) => (
      <StarPop key={i} on={i < n} delay={STAR_FIRST + i * STAR_GAP} />
    ))}
  </View>
);

function StarPop({ on, delay }: { on: boolean; delay: number }) {
  const still = useStill();
  const pop = useSharedValue(still ? 1 : 0);
  const burst = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    if (!on) {
      pop.set(withDelay(delay, withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) })));
      return;
    }
    pop.set(withDelay(delay, withSpring(1, { stiffness: 900, mass: 4, damping: 48 })));
    burst.set(withDelay(delay + 60, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })));
    const t = setTimeout(() => {
      sfx('tick-hi');
      haptic('tap');
    }, delay + 40);
    return () => clearTimeout(t);
  }, [on, delay, still, pop, burst]);

  const star = useAnimatedStyle(() => {
    const p = pop.get();
    return on
      ? { opacity: Math.min(1, p * 2), transform: [{ scale: p }, { rotate: `${(1 - p) * -40}deg` }] }
      : { opacity: p, transform: [{ scale: 0.85 + p * 0.15 }] };
  });
  return (
    <View style={s.starBox}>
      {on && !still ? [0, 1, 2, 3, 4, 5].map((k) => <Sparkle key={k} k={k} burst={burst} />) : null}
      {/* 받은 별 뒤에 깔리는 빈 별 자리 (떨어지기 전에도 자리가 보여요) */}
      {on ? (
        <View style={s.starUnder}>
          <Svg width={32} height={32} viewBox="0 0 24 24">
            <Path d={STAR_PATH} fill="#E3DCCB" stroke={Colors.ink} strokeWidth={1.4} strokeLinejoin="round" />
          </Svg>
        </View>
      ) : null}
      <Animated.View style={star}>
        <Svg width={32} height={32} viewBox="0 0 24 24">
          <Path d={STAR_PATH} fill={on ? Colors.yellow : '#E3DCCB'} stroke={Colors.ink} strokeWidth={1.4} strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** 별 둘레로 퍼지는 반짝이 하나 (6개가 60° 간격) */
function Sparkle({ k, burst }: { k: number; burst: SharedValue<number> }) {
  const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
  const st = useAnimatedStyle(() => {
    const b = burst.get();
    const r = 10 + b * 16;
    return { opacity: b > 0 && b < 1 ? 1 - b : 0, transform: [{ translateX: Math.cos(a) * r }, { translateY: Math.sin(a) * r }, { scale: 1 - b * 0.5 }] };
  });
  return <Animated.View pointerEvents="none" style={[s.spark, { backgroundColor: k % 2 ? Colors.yellow : Colors.rosePink }, st]} />;
}

/** 키워드 줄 .st-chk (쓴 말은 노란 밑줄) */
export function ChkRow({ label, items, center }: { label?: string; items: { t: string; on?: boolean }[]; center?: boolean }) {
  return (
    <View style={StyleSheet.flatten([s.chk, center && s.center])}>
      {label ? (
        <PText style={s.chkT} color={SUB}>
          {label}
        </PText>
      ) : null}
      {items.map((x) => (
        <PText key={x.t} style={StyleSheet.flatten([s.chkT, x.on && s.chkOn])} color={x.on ? Colors.ink : '#9A93A6'}>
          {x.on ? `✓ ${x.t}` : x.t}
        </PText>
      ))}
    </View>
  );
}

/** 배경 글 .st-bg (왼쪽 회색 선) */
export const BgText = ({ text }: { text: string }) => (
  <PText style={s.bg} color={SUB}>
    {text}
  </PText>
);

/** 비교 칸 .st-cmp — before(점선) · after(노랑) */
export const CmpBox = ({ label, text, after }: { label: string; text: string; after?: boolean }) => (
  <View style={StyleSheet.flatten([s.cmp, after ? s.cmpAfter : s.cmpBefore])}>
    <PText style={s.cmpK} color={after ? Colors.ink : SUB}>
      {label}
    </PText>
    <PText style={s.cmpT} color={after ? Colors.ink : SUB}>
      {text}
    </PText>
  </View>
);

/** 체크 목록 카드 .st-used */
export function UsedList({ items, title }: { items: { l: string; on: boolean; sub?: ReactNode }[]; title?: string }) {
  return (
    <View style={s.used}>
      {title ? (
        <PText style={s.kick2} color={SUB}>
          {title}
        </PText>
      ) : null}
      {items.map((c, i) => (
        <View key={i} style={s.usedRow}>
          <View style={StyleSheet.flatten([s.usedI, c.on ? s.usedIOn : s.usedIOff])}>{c.on ? <Check size={12} /> : null}</View>
          <View style={s.flex}>
            <PText style={s.usedT} color={c.on ? Colors.ink : '#8C8597'}>
              {c.l}
            </PText>
            {c.sub}
          </View>
        </View>
      ))}
    </View>
  );
}

export const Check = ({ size = 14, color = Colors.ink }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const XMark = ({ size = 14, color = Colors.ink }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round">
    <Path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

/** '말하기가 어려워요' 줄 .ns-row .ns-tg (켜면 분홍) */
export function NoSpeakToggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="말하기가 어려워요" style={StyleSheet.flatten([s.ns, on && s.nsOn])}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={on ? Colors.white : 'rgba(30,26,43,0.62)'} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-5 2.2M5 11a7 7 0 0 0 11.5 5.4M12 18v3M19 11a7 7 0 0 1-.4 2.3M3 3l18 18" />
      </Svg>
      <PText style={s.nsT} color={on ? Colors.white : 'rgba(30,26,43,0.62)'}>
        말하기가 어려워요
      </PText>
    </Pressable>
  );
}

/** 답하는 방식 탭 .mode-tabs (말하기 · 쓰기) */
export function ModeTabs<K extends string>({ list, cur, onPick }: { list: [K, string][]; cur: K; onPick: (k: K) => void }) {
  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {list.map(([k, l]) => {
        const on = k === cur;
        return (
          <Pressable key={k} onPress={() => onPick(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={StyleSheet.flatten([s.tab, on && s.tabOn])}>
            {k === 'voice' ? <MicIcon size={16} color={on ? Colors.ink : SUB} /> : k === 'card' ? <CardsIcon size={16} color={on ? Colors.ink : SUB} /> : <KbdIcon color={on ? Colors.ink : SUB} />}
            <PText style={s.tabT} color={on ? Colors.ink : SUB}>
              {l}
            </PText>
          </Pressable>
        );
      })}
    </View>
  );
}
const KbdIcon = ({ color }: { color: string }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8" />
  </Svg>
);

/** 넓은 말하기 키 .key.mk (보라 · 듣는 중이면 분홍 + 물결) */
export function MicKey({ label, live, on, combo, onPress }: { label: string; live: string; on: boolean; combo?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={on ? live : label} accessibilityState={{ selected: on }}>
      {({ pressed }) => (
        <View style={StyleSheet.flatten([s.mk, on && s.mkOn, pressed && s.mkPressed])}>
          <MicIcon size={22} color={Colors.white} />
          <PText style={s.mkT} color={Colors.white}>
            {on ? live : label}
          </PText>
          {on ? <Wave /> : null}
          {combo ? (
            <PText style={s.mkCombo} color={on ? '#FDE7F0' : '#D9CDF3'}>
              {combo}
            </PText>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}
const Wave = () => (
  <View style={s.wave}>
    {[6, 12, 18, 10, 20, 14, 8, 16, 11].map((h, i) => (
      <View key={i} style={{ width: 3, height: h, borderRadius: 2, backgroundColor: Colors.white }} />
    ))}
  </View>
);

/** 아래 띠의 결과 줄: 팔로(맞으면 노랑 · 아니면 보라) + 한 줄 (프로토타입 endFB) */
export function EndNote({ good, children }: { good: boolean; children: ReactNode }) {
  return (
    <View style={s.end} accessibilityLiveRegion="polite">
      <Appear kind="reactHop">
        <Image source={good ? IMG.yellow : IMG.purple} style={s.endImg} contentFit="contain" />
      </Appear>
      <View style={s.flex}>{children}</View>
    </View>
  );
}
/**
 * 결과 줄 글씨: 큰 제목 + 작은 한 줄 (상황 장면 정답 띠와 같은 크기).
 * title 이 없으면 rest 의 첫 '!' 또는 ' · ' 앞을 제목으로 써요.
 */
export function EndMsg({ title, rest, good = false }: { title?: string; rest: string; good?: boolean }) {
  const [head, sub] = title ? [title, rest.replace(/^ · /, '')] : splitHead(rest);
  return (
    <View>
      <PText style={s.endTitle} color={good ? Colors.purple : PINK_INK}>
        {head}
      </PText>
      {sub ? (
        <PText style={s.endSub} color={SUB}>
          {sub}
        </PText>
      ) : null}
    </View>
  );
}
function splitHead(text: string): [string, string] {
  const m = text.match(/^(.+?[!?.])\s+(.+)$/) ?? text.match(/^(.+?)\s·\s(.+)$/);
  return m ? [m[1], m[2].replace(/^· /, '')] : [text, ''];
}

/** 아래 줄 단추: 테두리만(다시 하기 · 넘어가기) + 노랑 넓은 단추 */
export function FootRow({ children }: { children: ReactNode }) {
  return <View style={s.row}>{children}</View>;
}
export function SkipBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return <StudyButton label={label} onPress={onPress} bg={Colors.white} small />;
}

/** 노랑 넓은 단추 — 모양은 학습 공용 StudyButton */
export function GoBtn({ label, onPress, disabled, color = Colors.yellow, compact }: { label: string; onPress: () => void; disabled?: boolean; color?: string; compact?: boolean }) {
  return <StudyButton label={label} onPress={onPress} disabled={disabled} bg={color} compact={compact} style={s.flex} />;
}

export const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { justifyContent: 'center' },
  bold: { fontFamily: Font.body900 },
  round: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', boxShadow: `0px 3px 0px ${Colors.ink}` },
  roundOn: { transform: [{ translateY: 2 }], boxShadow: `0px 1px 0px ${Colors.ink}` },
  roundYellow: { backgroundColor: Colors.yellow },
  kick: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, paddingHorizontal: 20, marginTop: 20 },
  head: { paddingBottom: 14, borderBottomWidth: 2, borderStyle: 'dashed', borderColor: LINE },
  headK: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  headP: { fontFamily: Font.display, fontSize: 23, lineHeight: 29.9, letterSpacing: -0.5, marginTop: 6 },
  headM: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 20, marginTop: 3 },
  ask: { flexDirection: 'row', alignItems: 'flex-end', gap: 20, marginTop: 6 },
  askChar: { width: 93, height: 63 },
  av: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  avT: { fontFamily: Font.body900, fontSize: 16, lineHeight: 20 },
  pav: { alignItems: 'center', gap: 2 },
  pavImg: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  pavT: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16 },
  bubWrap: { flex: 1, minWidth: 0, marginBottom: 28 },
  bub: { paddingVertical: 12, paddingLeft: 14, paddingRight: 52, borderWidth: 2, borderColor: Colors.ink, borderRadius: 20, backgroundColor: Colors.white, boxShadow: `3px 3px 0px ${Colors.ink}` },
  tail: { position: 'absolute', zIndex: 2, left: -13, bottom: 12, overflow: 'visible' },
  bubEn: { fontFamily: Font.body900, fontSize: 17, lineHeight: 23.8, letterSpacing: -0.2 },
  bubKo: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.1, marginTop: 6 },
  bubSpk: { position: 'absolute', top: 10, right: 10 },
  cardh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 32 },
  cardhT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  tools: { flexDirection: 'row', gap: 6 },
  msg: { fontFamily: Font.body800, fontSize: 13, lineHeight: 20.15, textAlign: 'center' },
  guide: { alignSelf: 'stretch', maxWidth: 440, width: '100%', marginHorizontal: 'auto', borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, boxShadow: `3px 3px 0px ${Colors.ink}`, overflow: 'hidden' },
  guideRow: { flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 4 },
  guideItem: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  guideArrow: { position: 'absolute', left: -5, top: 6 },
  guideNo: { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.yellow, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  guideNoT: { fontFamily: Font.display, fontSize: 10, lineHeight: 13 },
  guideT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 16, letterSpacing: -0.3 },
  guideEn: { fontFamily: Font.body700, fontSize: 10.5, lineHeight: 14 },
  guideFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 10, borderTopWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.lavender },
  guideFootT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  starBox: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  starUnder: { position: 'absolute', opacity: 0.55 },
  spark: { position: 'absolute', width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: Colors.ink },
  chk: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6 },
  chkT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  chkOn: { backgroundColor: 'transparent', textDecorationLine: 'underline', textDecorationColor: Colors.yellow },
  bg: { fontFamily: Font.body600, fontSize: 13, lineHeight: 20.8, paddingLeft: 10, borderLeftWidth: 3, borderColor: Colors.line },
  cmp: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  cmpBefore: { borderWidth: 2, borderStyle: 'dashed', borderColor: '#B9B2A3' },
  cmpAfter: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, boxShadow: `3px 3px 0px ${Colors.ink}` },
  cmpK: { fontFamily: Font.display, fontSize: 10, lineHeight: 14, letterSpacing: 0.3, marginBottom: 3 },
  cmpT: { fontFamily: Font.body700, fontSize: 14.5, lineHeight: 22.5 },
  used: { padding: 14, paddingHorizontal: 16, gap: 8, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `4px 4px 0px ${Colors.ink}` },
  kick2: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  usedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  usedI: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  usedIOn: { borderColor: Colors.ink, backgroundColor: Colors.yellow },
  usedIOff: { borderColor: '#B9B2A3' },
  usedT: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  ns: { height: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.42)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 8 },
  nsOn: { backgroundColor: 'rgba(208,121,142,0.85)' },
  nsT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  tabs: { flexDirection: 'row', gap: 6, padding: 4, borderRadius: 16, backgroundColor: '#EFE9DC', marginBottom: 10 },
  tab: { flex: 1, height: 38, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  tabOn: { backgroundColor: Colors.white, boxShadow: '0px 2px 0px #D8CFBE' },
  tabT: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 18 },
  mk: { height: 48, borderRadius: 24, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.purple, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16, boxShadow: `0px 4px 0px ${Colors.ink}`, marginBottom: 6 },
  mkOn: { backgroundColor: Colors.rosePink },
  mkPressed: { transform: [{ translateY: 3 }], boxShadow: `0px 1px 0px ${Colors.ink}` },
  mkT: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 22 },
  mkCombo: { fontFamily: Font.display, fontSize: 12, lineHeight: 16, marginLeft: 'auto' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  // 독해 질문 정답 띠(lesson/feedback-band)와 같은 크기로 — 띠가 두꺼워 보이지 않게
  end: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 4, marginBottom: 12 },
  endImg: { width: 88, height: 70, marginBottom: -2 },
  endTitle: { fontFamily: Font.display, fontSize: 22, lineHeight: 26.4, letterSpacing: -0.4 },
  endSub: { marginTop: 2, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75 },
  row: { flexDirection: 'row', gap: 10 },
});
