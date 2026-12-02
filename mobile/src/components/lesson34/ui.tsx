import { FeedbackChip } from '@/components/lesson/fix-text';
import { Image } from 'expo-image';
import { CHAT_FACE, PalloFace } from '@/components/lesson/chat-face';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { offerChallenge } from '@/lib/chal-offer';
import { BubbleSpeaker } from '@/components/lesson/chat';
import { Avatar, MicButton, ModeTabs as LessonModeTabs, SaveButton, SpeakerButton, NoSpeakToggle as LessonNoSpeakToggle } from '@/components/lesson/lesson-ui';
import { Appear } from '@/components/ui/appear';
import { Pressable } from '@/components/ui/pressable';
import { StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { useStill } from '@/lib/motion';
import { afterVoices, speak, stopSpeaking } from '@/lib/tts';
import { baseVoice, castOf } from '@/components/lesson/voice';
import { useIsSaved, toggleExpression } from '@/state/expressions';
import { WordHead } from '@/components/lesson/word-head';

import { KoReveal } from './ko-reveal';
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

/** 영어 읽어 주기 (소리 끄기면 안 읽어요) */
export function sayEn(text: string, soundOff: boolean, rate = 0.92, onDone?: () => void, who?: string) {
  if (soundOff || !text) {
    stopSpeaking();
    onDone?.();
    return;
  }
  // 다 읽었거나 저절로 끊겨도 onDone (그래야 '말 시작까지' 시계가 멈춰 있지 않아요). 우리가 멈추거나 다른 소리가 끼어들면 안 불러요
  // who: 말하는 인물 (Logan · Aiden 은 남자 목소리 …) — 없으면 기본 목소리
  afterVoices(() => {
    const cast = who ? castOf(who, text) : { voice: baseVoice(text) };
    speak(text, { rate, ...(cast ?? {}), onEnd: (why) => why !== 'cancelled' && why !== 'replaced' && onDone?.() });
  });
}

/** 듣기 단추 .ls-spk (32 · 흰 바탕 · 아래 그림자) — 소리 끄기면 숨겨요 */
export function Spk({ text, soundOff, label = '듣기', rate = 0.92, who }: { text: string; soundOff: boolean; label?: string; rate?: number; who?: string }) {
  if (soundOff) return null;
  return (
    <SpeakerButton onPress={() => sayEn(text, false, rate, undefined, who)} label={label} />
  );
}

/** 표현함 저장 단추 (고친 문장 그대로 카드로) */
export function MarkBtn({ en, ko, source }: { en: string; ko: string; source: string }) {
  const on = useIsSaved(en);
  return (
    <SaveButton
      saved={on}
      onPress={() => {
        const now = toggleExpression({ en, ko, source });
        sfx(now ? 'save' : 'tap');
        if (now) offerChallenge(en);
        haptic('select');
      }}
    />
  );
}

/** 위 작은 회색 안내 (#lsKick) */
export const Kicker = ({ text }: { text: string }) => (
  <PText style={s.kick} color={SUB} numberOfLines={1}>
    {text}
  </PText>
);

/** 문제 머리 .tk-head: 큰 디스플레이 글꼴 · 뜻 · 아래 점선 (위 작은 회색 안내 줄 head.k 는 보여 주지 않아요) */
export function TkHead({ head }: { head: Head }) {
  // 모든 레벨 같은 머리 (WordHead): 단어 · 표현(hl)이면 형광펜, 긴 질문 · 주장은 형광펜 없이
  if (head.p && head.mHide)
    return (
      <View style={s.headHide}>
        <WordHead title={head.p} hl={head.hl ? 'all' : 0} />
        <KoReveal text={head.m} />
      </View>
    );
  if (head.p) return <WordHead title={head.p} meaning={head.m || undefined} hl={head.hl ? 'all' : 0} />;
  return (
    <View style={s.head}>
      {head.m ? (
        <PText style={s.headM} color={SUB}>
          {head.m}
        </PText>
      ) : null}
    </View>
  );
}

/** 캐릭터 · 인물이 묻는 말풍선 .ls-ask */
export function AskBubble({ ask, soundOff, kws }: { ask: Ask; soundOff: boolean; /** 말풍선 안 키워드 알약 (팔로로 대화와 같은 모양) */ kws?: ReactNode }) {
  // AI 대화와 같은 모양: 동그란 프사(40) + 위에 이름 + 말풍선 (사용자 결정 2026-11-29 · 모든 레벨 같아요)
  return (
    <View style={s.ask}>
      {/* 인물 사진 · 사진 없는 인물은 팔로로 (Lv.1·2 GuestMsg 와 같은 Avatar) */}
      {ask.who ? <Avatar name={ask.who} size={CHAT_FACE} /> : <PalloFace />}
      <View style={s.askCol}>
        <PText style={s.askWho} color={SUB}>
          {ask.who ?? '팔로로'}
        </PText>
        <View style={StyleSheet.flatten([s.bub, !soundOff && s.bubSpk, ask.hl && s.bubHl])}>
          <PText style={ask.hl ? s.bubEnHl : s.bubEn}>{ask.en}</PText>
          {/* 한국어 뜻은 눌러야 보여요 (Lv.3 · 4 모든 화면 같은 규칙 · 2026-12-02) */}
          {ask.ko ? <KoReveal text={ask.ko} style={s.bubKo} color={SUB} /> : null}
          {kws}
          {!soundOff ? <BubbleSpeaker onPress={() => sayEn(ask.en, false, 0.92, undefined, ask.who)} /> : null}
        </View>
      </View>
    </View>
  );
}

/** 카드 머리 .tk-cardh (왼쪽 회색 이름 · 오른쪽 도구). 이름이 없으면 도구만 오른쪽에 */
export const CardHead = ({ label, mine, children }: { label?: string; /** 내 답변 알약 (글은 덧붙이는 말 · 예: '12초') */ mine?: string | true; children?: ReactNode }) => (
  <View style={[s.cardh, !label && !mine && s.cardhEnd]}>
    {mine ? (
      <FeedbackChip kind="mine" label={mine === true ? undefined : `내 답변 · ${mine}`} />
    ) : label ? (
      <PText style={s.cardhT} color={SUB}>
        {label}
      </PText>
    ) : null}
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
 * 말하기 순서 안내 (시안 A · 스텝 선): 테두리 없이 번호 동그라미 4개를 잉크 선 하나로 잇고, 아래에 칸 이름 · 영어 실마리.
 * 꼭 지킬 조건(2문장 이상 말해야 넘어가요)은 그 아래 보라 점 한 줄. 질문 · 타이머가 주인공이라 가볍게 보여요.
 */
export function SplitGuide({ keys, notes }: { keys: SlotKey[]; notes: string[] }) {
  const half = 50 / keys.length;
  return (
    <View style={s.guide} accessibilityLabel={`${keys.map((k) => GUIDE[k][0]).join(', ')} 순서로 말해요${notes.length ? ` · ${notes.join(' · ')}` : ''}`}>
      <View style={s.guideRow}>
        {/* 첫 동그라미 가운데에서 마지막 동그라미 가운데까지 잇는 선 */}
        <View pointerEvents="none" style={[s.guideLine, { left: `${half}%`, right: `${half}%` }]} />
        {keys.map((k, i) => (
          <View key={k} style={s.guideItem}>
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
          <View style={s.guideDot} />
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

/**
 * 대화 미션 카드: 머리(미션 이름 + n/필요 수) · 아래로 표현 한 줄씩 (동그라미 체크).
 * 쓴 표현은 노랑 체크 + 진한 글씨 · 다 채우면 n/n 도 노랑, 아직이면 빈 동그라미 + 옅은 글씨 (사용자 요청 2026-12-01 · 가독성)
 */
/** 미션 칸: sub = 제목 아래 안내 한 줄 · onPick 을 주면 줄을 눌러 그 표현을 입력칸에 넣어요 (SAY IT BETTER · 2026-12-02) */
export function MissionCard({ title, sub, done, need, items, onPick }: { title: string; sub?: string; done: number; need: number; items: { t: string; on?: boolean }[]; onPick?: (t: string) => void }) {
  const full = done >= need;
  return (
    <View style={s.mis}>
      <View style={s.misHead}>
        <PText style={s.misT}>{title}</PText>
        <View style={StyleSheet.flatten([s.misN, full && s.misNOn])}>
          <PText style={s.misNT} color={Colors.ink}>
            {Math.min(done, need)}/{need}
          </PText>
        </View>
      </View>
      {sub ? (
        <PText style={s.misSub} color={SUB}>
          {sub}
        </PText>
      ) : null}
      {items.map((x) => (
        <Pressable
          key={x.t}
          disabled={!onPick}
          onPress={() => onPick?.(x.t)}
          accessibilityRole={onPick ? 'button' : undefined}
          accessibilityLabel={onPick ? `${x.t} · 입력칸에 넣기` : undefined}
          style={({ pressed }) => StyleSheet.flatten([s.misRow, pressed && s.misRowDown])}>
          <View style={StyleSheet.flatten([s.misDot, x.on && s.misDotOn])}>
            {x.on ? (
              <Svg width={8} height={8} viewBox="0 0 24 24">
                <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={Colors.ink} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            ) : null}
          </View>
          <PText style={s.misI} color={x.on ? Colors.ink : SUB}>
            {x.t}
          </PText>
        </Pressable>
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
/** '말하기가 어려워요' 토글 — 모든 레벨 같은 것 (Lv.0~2 lesson-ui 그대로) */
export const NoSpeakToggle = LessonNoSpeakToggle;

/** 답하는 방식 탭 (말하기 · 쓰기) — 모든 레벨 같은 탭 (Lv.0~2 ModeTabs 그대로) */
export function ModeTabs<K extends string>({ list, cur, onPick }: { list: [K, string][]; cur: K; onPick: (k: K) => void }) {
  return (
    <View style={s.tabsWrap}>
      <LessonModeTabs tabs={list} value={cur} onChange={onPick} />
    </View>
  );
}

/** 넓은 말하기 키 .key.mk (보라 · 듣는 중이면 분홍 + 물결) */
export function MicKey({ on, combo, onPress }: { label?: string; live?: string; on: boolean; combo?: string; onPress: () => void }) {
  // 모든 레벨 같은 말하기 버튼 (Lv.0~2 MicButton) · 글자는 '눌러서 말하기' / '듣는 중'
  return <MicButton listening={on} combo={combo} onPress={onPress} />;
}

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
      <Appear kind="reactWord" delay={100} style={s.endWord}>
        <PText style={s.endTitle} color={good ? Colors.purple : PINK_INK}>
          {head}
        </PText>
      </Appear>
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
  // Lv.0~2 GhostButton 과 같은 소리 (모든 레벨 같은 버튼 소리)
  return (
    <StudyButton
      label={label}
      onPress={() => {
        sfx('tap');
        onPress();
      }}
      bg={Colors.white}
      small
    />
  );
}

/** 노랑 넓은 단추 — 모양은 학습 공용 StudyButton */
export function GoBtn({ label, onPress, disabled, color = Colors.yellow, compact }: { label: string; onPress: () => void; disabled?: boolean; color?: string; compact?: boolean }) {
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
      compact={compact}
      style={s.flex}
    />
  );
}

/** 라운드 길 (DEBATE): 주장 → 반박 1 · 2 · 3 → 정리. 지난 칸은 검정 ✓ · 지금 칸은 노랑 · 남은 칸은 흰 바탕 */
export const ROAD = ['주장', '반박 1', '반박 2', '반박 3', '정리'];
/** names: 칸 이름 (없으면 DEBATE 길) — Lv.3 TOPIC 이야기하기는 '꼬리 질문 · 독해 1 · 독해 2 · 예문' */
export function RoadBar({ cur, names = ROAD }: { cur: number; names?: string[] }) {
  return (
    <View style={s.road} accessibilityLabel={`${names[cur] ?? ''} · ${cur + 1}/${names.length}`}>
      {names.map((n, i) => {
        const done = i < cur;
        const now = i === cur;
        return (
          <View key={n} style={[s.roadCell, { backgroundColor: done ? Colors.ink : now ? Colors.yellow : Colors.white, borderColor: done || now ? Colors.ink : '#E3DCCB' }]}>
            <PText style={s.roadT} color={done ? Colors.white : now ? Colors.ink : '#A39C8E'}>
              {done ? `✓ ${n}` : n}
            </PText>
          </View>
        );
      })}
    </View>
  );
}

export const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { justifyContent: 'center' },
  bold: { fontFamily: Font.body900 },
  kick: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, paddingHorizontal: 20, marginTop: 20 },
  head: { paddingBottom: 14, borderBottomWidth: 2, borderStyle: 'dashed', borderColor: LINE },
  headM: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 20, marginTop: 3 },
  ask: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 6 },
  askCol: { flex: 1, minWidth: 0 },
  askWho: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15, marginBottom: 2 },
  // 말풍선 · 글자는 Lv.1·2 AI 대화 GuestMsg 와 같아요 (사용자 결정 2026-12-01 · 모든 레벨 Lv.1·2 모양)
  bub: { alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 13, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, borderRadius: 18, borderBottomLeftRadius: 6 },
  bubSpk: { paddingRight: 48 },
  bubEn: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22 },
  headHide: { gap: 6 },
  bubKo: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17, marginTop: 3 },
  // 고른 말 (DEBATE 받아치기): 노란 말풍선 · 굵고 크게
  bubHl: { backgroundColor: '#FFF3B0', borderWidth: 2.5 },
  bubEnHl: { fontFamily: Font.body900, fontSize: 17, lineHeight: 24 },
  road: { flexDirection: 'row', gap: 4, paddingHorizontal: 20, paddingTop: 8 },
  roadCell: { flex: 1, alignItems: 'center', paddingVertical: 4, borderWidth: 2, borderRadius: 999 },
  roadT: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 15 },
  cardh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 32 },
  cardhEnd: { justifyContent: 'flex-end' },
  cardhT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  tools: { flexDirection: 'row', gap: 6 },
  msg: { fontFamily: Font.body800, fontSize: 13, lineHeight: 20.15, textAlign: 'center' },
  guide: { alignSelf: 'stretch', maxWidth: 440, width: '100%', marginHorizontal: 'auto', gap: 10, paddingTop: 2 },
  guideRow: { flexDirection: 'row' },
  guideLine: { position: 'absolute', top: 11, height: 3, borderRadius: 2, backgroundColor: Colors.ink },
  guideItem: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  guideNo: { width: 25, height: 25, borderRadius: 13, backgroundColor: Colors.yellow, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  guideNoT: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 14 },
  guideT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 16, letterSpacing: -0.3 },
  guideEn: { fontFamily: Font.body700, fontSize: 10.5, lineHeight: 14 },
  guideFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  guideDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.purple },
  guideFootT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  starBox: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  starUnder: { position: 'absolute', opacity: 0.55 },
  spark: { position: 'absolute', width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: Colors.ink },
  chk: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6 },
  mis: { gap: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1.5, borderColor: '#E4DCCB', backgroundColor: Colors.white },
  misHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 1 },
  misT: { flexShrink: 1, fontFamily: Font.body900, fontSize: 12, lineHeight: 16, color: Colors.purple },
  misN: { minWidth: 30, height: 20, paddingHorizontal: 7, borderRadius: 10, borderWidth: 1.5, borderColor: '#C9C1D6', backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  misNOn: { backgroundColor: Colors.yellow, borderColor: Colors.ink },
  misNT: { fontFamily: Font.body900, fontSize: 11, lineHeight: 14 },
  misRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  misRowDown: { opacity: 0.6 },
  misSub: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, marginTop: -2 },
  misDot: { width: 14, height: 14, marginTop: 2, borderRadius: 7, borderWidth: 1.5, borderColor: '#C9C1D6', alignItems: 'center', justifyContent: 'center' },
  misDotOn: { borderColor: Colors.ink, backgroundColor: Colors.yellow },
  misI: { flex: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  chkT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  chkOn: { backgroundColor: 'transparent', textDecorationLine: 'underline', textDecorationColor: Colors.yellow },
  // 예문 상자: Lv.3 고르기 예문과 같은 회색 둥근 상자
  bg: { fontFamily: Font.body600, fontSize: 13, lineHeight: 20.8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#F6F1E4', overflow: 'hidden' },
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
  tabsWrap: {},
  // 독해 질문 정답 띠(lesson/feedback-band)와 같은 크기로 — 띠가 두꺼워 보이지 않게
  // 리액션 띠: Lv.0~2 FeedbackBand 와 같은 크기 · 간격 (제목 25 · 버튼까지 18)
  end: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 8, marginBottom: 8 },
  endImg: { width: 88, height: 70, marginBottom: -2 },
  endTitle: { fontFamily: Font.display, fontSize: 25, lineHeight: 30, letterSpacing: -0.4 },
  endWord: { transformOrigin: 'left bottom', alignSelf: 'flex-start' },
  endSub: { marginTop: 2, fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', gap: 10 },
});
