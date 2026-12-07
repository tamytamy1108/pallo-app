import { Image } from 'expo-image';
import { router, useIsFocused, usePathname } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Box, Icon, Lift } from '@/components/account/parts';
import { CHECK_PATH, LineIcon } from '@/components/home/icons';
import { SampleStudyCard } from '@/components/home/session-card';
import { Button } from '@/components/ui/button';
import { TopBar } from '@/components/ui/top-bar';
import { Pressable } from '@/components/ui/pressable';
import { LayerModal } from '@/components/ui/sheet-stack';
import { StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { SparkIcon } from '@/components/my/icons';
import { ATTEND_POINTS } from '@/data/home';
import { PN_TAG_COLOR } from '@/data/account';
import { AV_RARE_C } from '@/data/my';
import { haptic, sfx } from '@/lib/feedback';
import { prefetchImages } from '@/lib/prefetch-images';
import { useFirstGuideDue } from '@/state/first-guide';
import { useMe } from '@/state/me';
import { closeMemberGuide, putOffMemberGuide, setMemberGuideOnScreen, useMemberGuideShowing } from '@/state/member-guide';

/*
 * 멤버 가이드 — 지점 연동이 승인된 뒤 처음 홈에 오면 떠요 (승인 팝업 대신 · 시안 '팔로 멤버 가이드' 페이지).
 * 첫 장: '○○점 회원이 됐어요!' [보러 가기] · [나중에] → 예시 화면 6장 → '준비 끝! 이제 함께해요' [나의 팔로로 꾸미러 가기] · [홈으로].
 * 막 멤버가 된 사람은 팔로우 · 기록이 비어 있어서, 예시 화면은 Tammy 의 가짜 데이터로 그려요 (화면마다 '예시' 표시).
 * 보여 줄 차례인지는 state/member-guide. 다시 보기: 마이 › 설정 › 도움 '멤버 가이드'.
 */

/** 예시 화면의 내 닉네임 (멤버 가이드 안에서만) */
const SAMPLE_NAME = 'Tammy';

/*
 * 예시 화면의 팔로로는 앱에 들어 있는 그림으로 그려요 — 꾸미기 그림(서버 카탈로그)은 아직 못 받았을 수 있어서
 * (막 멤버가 된 사람 · 가짜 서버) 비어 보이지 않게. 사람마다 색이 달라요.
 */
const BODY = {
  Tammy: require('@/assets/characters/av/body-yellow.png'),
  민준: require('@/assets/characters/av/body-purple.png'),
  서현: require('@/assets/characters/av/body-pink.png'),
  하나: require('@/assets/characters/av/body-sky.png'),
} as const;
type Who = keyof typeof BODY;
const ITEM = {
  bunny: require('@/assets/characters/av/h-bunny.png'),
  balloon: require('@/assets/characters/av/d-balloon.png'),
} as const;

/*
 * 예시 화면 팔로로 옷 — 앱에 든 아이템 그림을 몸 그림(520×332) 위 자리에 얹어요.
 * r = [왼쪽, 위, 너비, 높이] (몸 그림 크기에 대한 비율 · scripts/av-art/geo.json 그대로 · 모자는 위로 나가요)
 * 순서대로 그려요: 신발 → 옷 → 얼굴 → 액세서리 → 모자 → 손
 */
type Wear = { src: number; r: readonly [number, number, number, number] };
const W = (src: number, r: readonly [number, number, number, number]): Wear => ({ src, r });
const OUTFIT: Record<Who, readonly Wear[]> = {
  Tammy: [
    W(require('@/assets/characters/av/s-maryjane.png'), [0.1974, 0.7068, 0.5923, 0.2631]),
    W(require('@/assets/characters/av/w-overall.png'), [0.1974, 0.1506, 0.5923, 0.7912]),
    W(ITEM.bunny, [0.3949, -0.4739, 0.3641, 0.5843]),
  ],
  민준: [
    W(require('@/assets/characters/av/s-hightop.png'), [0.1974, 0.6988, 0.5923, 0.2711]),
    W(require('@/assets/characters/av/w-hoodie.png'), [0.0872, 0.0261, 0.791, 0.6867]),
    W(require('@/assets/characters/av/f-glasses.png'), [0.3474, -0.004, 0.4551, 0.4096]),
    W(require('@/assets/characters/av/h-cap.png'), [0.3526, -0.3333, 0.4487, 0.4618]),
  ],
  서현: [
    W(require('@/assets/characters/av/s-stripe.png'), [0.1974, 0.6566, 0.5923, 0.3133]),
    W(require('@/assets/characters/av/w-sweater.png'), [0.0923, 0.0261, 0.7808, 0.6747]),
    W(require('@/assets/characters/av/f-cheek.png'), [0.3821, 0.3614, 0.3936, 0.1145]),
    W(require('@/assets/characters/av/a-scarf.png'), [0.3433, 0.3396, 0.3872, 0.4639]),
    W(require('@/assets/characters/av/h-beret.png'), [0.3859, -0.2329, 0.4282, 0.3835]),
  ],
  하나: [
    W(require('@/assets/characters/av/w-college.png'), [0.0872, 0.0261, 0.791, 0.6928]),
    W(require('@/assets/characters/av/f-freck.png'), [0.4013, 0.3574, 0.3513, 0.0843]),
    W(require('@/assets/characters/av/a-lei.png'), [0.3731, 0.3273, 0.4154, 0.2972]),
    W(require('@/assets/characters/av/h-straw.png'), [0.2718, -0.2129, 0.6103, 0.3896]),
  ],
};
/** 꾸미기 무대에서 손에 드는 하트 풍선 */
const HAND = W(ITEM.balloon, [0.8462, -0.5321, 0.2615, 0.8715]);
/** 꾸미기 무대 배경 (벚꽃) */
const STAGE_BG = require('@/assets/characters/av/bg-cherry.png');
/** 서현 프로필 무대 배경 (카페) */
const CAFE_BG = require('@/assets/characters/av/bg-cafe.png');
/** av/body-*.png 520×332 */
const BODY_RATIO = 332 / 520;

const JUMP = require('@/assets/characters/c-purple-jump-3d.png');
/** 홈 출석 카드의 보라 팔로 (session-card HeroChar 'standard' 와 같은 그림) */
const HOME_POSE = require('@/assets/characters/c-purple-standard-3d.png');

/** tag: 무대 위 기능 이름 · tint: 무대 바탕 (장마다 달라서 넘길 때 바뀐 게 보여요) */
type Slide = { key: string; tag: string; tint: string; title: string; desc: string; Mock: (p: { w: number }) => ReactNode };

const SLIDES: readonly Slide[] = [
  { key: 'attend', tag: '출석체크', tint: '#F6D5DD', title: '스터디 날엔\n앱에서 출석체크', desc: '출석하면 포인트가 쌓여요', Mock: AttendMock },
  { key: 'invite', tag: '같이 갈래요?', tint: Colors.lavender, title: '팔로우한 멤버에게\n같이 가자고 해요', desc: '사전 출석체크하면 바로 보낼 수 있어요', Mock: InviteMock },
  { key: 'race', tag: '포인트 달리기', tint: Colors.skyMist, title: '팔로우한 멤버와\n포인트 달리기', desc: '프로필에서 누가 앞서 있는지 봐요', Mock: RaceMock },
  { key: 'dress', tag: '꾸미기', tint: '#FFF4B8', title: '모은 스파크로\n나의 팔로로 꾸미기', desc: '모자 · 소품 · 배경을 골라 입혀요', Mock: DressMock },
  { key: 'note', tag: "PRO'S NOTE", tint: '#DDF0DF', title: '스터디가 끝나면\n프로가 스터디 노트를 보내요', desc: '오늘 배운 표현을 저장해 두고 복습해요', Mock: NoteMock },
  { key: 'team', tag: '팀 변경', tint: '#FBE4D3', title: '팀을 바꾸고 싶다면\n마이 › 내 스터디에서', desc: '연기 · 팀 · 지점 변경을 신청해요', Mock: TeamMock },
];

/** 홈이 올라오는 움직임이 끝난 뒤 떠요 */
const OPEN_DELAY_MS = 500;
/** 예시 화면 칸 최소 높이 — 장마다 같아서 제목 자리가 흔들리지 않아요 (글이 커지면 늘어나요 · 잘리지 않게) */
const MOCK_H = 300;

/** 탭 묶음(app/(app)/(tabs)/_layout)에 한 번만 있어요 */
export function MemberGuideHost() {
  const showing = useMemberGuideShowing();
  // 처음 사용 가이드가 남아 있으면 그게 끝난 뒤에
  const firstGuide = useFirstGuideDue();
  const front = useIsFocused();
  const onHome = usePathname() === '/home';
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    if (!showing || firstGuide || !front || !onHome || step !== null) return;
    const t = setTimeout(() => setStep(-1), OPEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [showing, firstGuide, front, onHome, step]);

  // 닫히면 단계를 지워요 — 다시 열 때 처음부터
  const [wasShowing, setWasShowing] = useState(showing);
  if (showing !== wasShowing) {
    setWasShowing(showing);
    if (!showing) setStep(null);
  }

  // 위에 레슨 같은 화면이 열리면 내려 두고, 돌아오면 보던 장부터
  const onScreen = showing && step !== null && front;
  useEffect(() => {
    setMemberGuideOnScreen(onScreen);
    return () => setMemberGuideOnScreen(false);
  }, [onScreen]);
  if (!onScreen || step === null) return null;
  return (
    <GuideScreen
      step={step}
      setStep={setStep}
      onLater={putOffMemberGuide}
      onDone={(to) => {
        closeMemberGuide();
        if (to === 'my') router.navigate('/my');
      }}
    />
  );
}

/* ───────── 화면 ───────── */

function GuideScreen({ step, setStep, onLater, onDone }: { step: number; setStep: (n: number) => void; onLater: () => void; onDone: (to: 'my' | 'home') => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const branch = useMe((m) => m.branch);
  const pageW = Math.min(width, 480);
  // 무대(안쪽 여백 14) 안 예시 카드(테두리 2 · 그림자 4)
  const mockW = pageW - 48 - 28 - 4;
  const intro = step < 0;
  const end = step >= SLIDES.length;
  const slide = intro || end ? null : SLIDES[step];
  const enter = still ? undefined : FadeIn.duration(220);
  // 예시 화면 그림은 첫 장이 떠 있는 동안 미리 읽어 둬요 — 넘겼을 때 캐릭터가 늦게 떠서 빈 칸으로 보이지 않게
  useEffect(() => {
    void prefetchImages([HOME_POSE, JUMP, STAGE_BG, ...Object.values(BODY), ...Object.values(OUTFIT).flatMap((o) => o.map((l) => l.src)), HAND.src]);
  }, []);

  return (
    <LayerModal visible animationType="fade" onRequestClose={intro ? onLater : end ? () => onDone('home') : () => setStep(SLIDES.length)} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.page, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={[styles.col, { width: pageW }]}>
          {/* 위: 진행 막대 · 건너뛰기 (첫 장 · 마지막 장에는 없어요) */}
          <View style={styles.top}>
            {slide ? (
              <>
                <View style={styles.bars} accessibilityLabel={`${SLIDES.length}장 중 ${step + 1}장`}>
                  {SLIDES.map((s, i) => (
                    <View key={s.key} style={[styles.bar, i <= step && styles.barOn]} />
                  ))}
                </View>
                <Pressable onPress={() => setStep(SLIDES.length)} sound="back" accessibilityRole="button" accessibilityLabel="건너뛰기" hitSlop={10} style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
                  <PText style={styles.skipT}>건너뛰기</PText>
                </Pressable>
              </>
            ) : null}
          </View>

          <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} bounces={false}>
            {slide ? (
              <Animated.View key={slide.key} entering={enter} style={styles.slide}>
                <View style={[styles.stageBox, { backgroundColor: slide.tint }]}>
                  <View style={styles.stageHead}>
                    <PText style={styles.stageTag}>{slide.tag}</PText>
                    <View style={styles.sample}>
                      <PText style={styles.sampleT}>예시 화면</PText>
                    </View>
                  </View>
                  <View style={styles.mockWrap}>
                    <View pointerEvents="none" style={styles.mockShadow} />
                    <View style={styles.mock} accessibilityLabel="예시 화면" pointerEvents="none">
                      <slide.Mock w={mockW - 36} />
                    </View>
                  </View>
                </View>
                <PText style={styles.title} accessibilityRole="header">
                  {slide.title}
                </PText>
                <PText style={styles.desc}>{slide.desc}</PText>
              </Animated.View>
            ) : (
              <Animated.View key={intro ? 'intro' : 'end'} entering={enter} style={styles.hero}>
                <Celebrate big={intro} />
                <PText style={styles.heroT} accessibilityRole="header">
                  {intro ? `${branch} 회원이\n됐어요!` : '준비 끝!\n이제 함께해요'}
                </PText>
                <PText style={styles.heroD}>{intro ? '지점 연동이 끝났어요\n멤버만 쓸 수 있는 기능을 보여 드릴게요' : '오늘 스터디에서 만나요'}</PText>
              </Animated.View>
            )}
          </ScrollView>

          {/* 아래 버튼 */}
          <View style={styles.foot}>
            {intro ? (
              <>
                <StudyButton label="보러 가기" onPress={() => setStep(0)} />
              </>
            ) : end ? (
              <>
                <StudyButton label="나의 팔로로 꾸미러 가기" onPress={() => onDone('my')} />
                <TextBtn label="홈으로" onPress={() => onDone('home')} />
              </>
            ) : (
              <StudyButton label={step === SLIDES.length - 1 ? '완료' : '다음'} onPress={() => setStep(step + 1)} />
            )}
          </View>
        </View>
      </View>
    </LayerModal>
  );
}

/* ───────── 축하 (첫 장: 빛줄기 · 팔로 통통 · 반짝이 팡 · 효과음 / 마지막 장: 빛줄기만) ───────── */

/** 둥실 높이 (pt) */
const BOB_PT = 12;
const JUMP_W = 168;
const SHADOW_W = 112;
const SHADOW_H = 22;
/** c-purple-jump 480×484 */
const JUMP_H = JUMP_W * (484 / 480);
/*
 * 축하는 앱의 다른 축하(홈 연동 순간 반짝이 · components/home/link-unlock)와 같은 모양으로 맞춰요:
 * 잉크 테두리가 있는 색 조각이 한 번 팡 터지고, 팔로 둘레에 잉크 테두리 별이 반짝반짝. 뒤에는 옅은 노란 동그라미 하나.
 */
const SPARK_COLORS = [Colors.yellow, Colors.rosePink, Colors.sky, Colors.purple, Colors.yellow, Colors.lavender];
/** 반짝이 조각: 각도 · 날아가는 거리 · 크기 · 모양 (매번 같은 모양으로 · 무작위 없이) */
const CONFETTI = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 + (i % 2 ? 0.18 : -0.1);
  const r = 80 + (i % 3) * 26;
  return { dx: Math.cos(a) * r * 1.25, dy: Math.sin(a) * r * 0.85, size: 8 + (i % 3) * 3, round: i % 3 !== 0, color: SPARK_COLORS[i % SPARK_COLORS.length], turn: i % 2 ? 160 : -140 };
});
/** 팔로 둘레 별 (가운데 기준 자리 · 크기 · 늦게 반짝) */
const STARS = [
  { x: -96, y: -84, size: 22, delay: 0 },
  { x: 92, y: -96, size: 16, delay: 400 },
  { x: 104, y: -4, size: 20, delay: 800 },
  { x: -104, y: 2, size: 14, delay: 1200 },
] as const;
const STAR_PATH = 'M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z';

function Celebrate({ big }: { big: boolean }) {
  const still = useReducedMotion();
  const pop = useSharedValue(still ? 1 : 0.6);
  const burst = useSharedValue(still ? 1 : 0);
  // 둥실둥실: 위로 떴다가 내려와요 (그림자는 바닥에 남아 작아졌다 커져요)
  const bob = useSharedValue(0);
  useEffect(() => {
    if (big) {
      sfx('celebrate');
      haptic('success');
    }
    if (still) return;
    pop.set(withSpring(1, { damping: 9, stiffness: 180 }));
    if (big) burst.set(withDelay(120, withTiming(1, { duration: 1300, easing: Easing.out(Easing.cubic) })));
    const float = { duration: 900, easing: Easing.inOut(Easing.sin) };
    bob.set(withDelay(500, withRepeat(withSequence(withTiming(1, float), withTiming(0, float)), -1)));
  }, [big, still, pop, burst, bob]);
  const char = useAnimatedStyle(() => ({ transform: [{ translateY: -BOB_PT * bob.get() }, { scale: pop.get() }] }));
  const shadow = useAnimatedStyle(() => ({ opacity: 1 - 0.45 * bob.get(), transform: [{ scaleX: 1 - 0.3 * bob.get() }] }));
  return (
    <View style={styles.celebrate} pointerEvents="none">
      <View style={styles.halo} />
      {STARS.map((st, i) => (
        <Star key={i} st={st} still={still} />
      ))}
      {big && !still ? CONFETTI.map((p, i) => <Bit key={i} p={p} t={burst} />) : null}
      <View style={styles.jumpBox}>
        {/* 바닥 그림자: 가운데가 진하고 가장자리로 스르르 옅어지는 타원 (캐릭터 그림 속 그림자와 같은 느낌) */}
        <Animated.View style={[styles.jumpShadow, shadow]}>
          <Svg width={SHADOW_W} height={SHADOW_H}>
            <Defs>
              <RadialGradient id="mgShadow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={Colors.ink} stopOpacity={0.26} />
                <Stop offset="0.55" stopColor={Colors.ink} stopOpacity={0.14} />
                <Stop offset="1" stopColor={Colors.ink} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={SHADOW_W / 2} cy={SHADOW_H / 2} rx={SHADOW_W / 2} ry={SHADOW_H / 2} fill="url(#mgShadow)" />
          </Svg>
        </Animated.View>
        {/* 그림 아래쪽 그림자(높이 72% 아래)는 잘라 내고 위 그림자를 따로 그려요 — 몸만 떠야 해서 */}
        <Animated.View style={[styles.jumpClip, char]}>
          <Image cachePolicy="memory-disk" source={JUMP} style={styles.jump} contentFit="contain" accessible={false} />
        </Animated.View>
      </View>
    </View>
  );
}

function Bit({ p, t }: { p: (typeof CONFETTI)[number]; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const v = t.get();
    // 밖으로 팡 → 살짝 떨어지며 사라져요 (link-unlock 반짝이와 같은 움직임)
    return {
      opacity: v < 0.1 ? v * 10 : v < 0.7 ? 1 : (1 - v) / 0.3,
      transform: [{ translateX: p.dx * v }, { translateY: p.dy * v + 26 * v * v }, { scale: 0.3 + 0.7 * v }, { rotate: `${p.turn * v}deg` }],
    };
  });
  return <Animated.View style={[styles.bit, { width: p.size, height: p.size, borderRadius: p.round ? p.size / 2 : 2, backgroundColor: p.color }, style]} />;
}

/** 팔로 둘레 별 — 작아졌다 커지며 반짝반짝 (동작 줄이기면 그대로) */
function Star({ st, still }: { st: (typeof STARS)[number]; still: boolean }) {
  const tw = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    const t = { duration: 700, easing: Easing.inOut(Easing.sin) };
    tw.set(withDelay(st.delay, withRepeat(withSequence(withTiming(0.55, t), withTiming(1, t)), -1)));
  }, [still, st.delay, tw]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: tw.get() }] }));
  return (
    <Animated.View style={[styles.star, { width: st.size, height: st.size, marginLeft: st.x - st.size / 2, marginTop: st.y - st.size / 2 }, style]}>
      <Svg width={st.size} height={st.size} viewBox="0 0 24 24">
        <Path d={STAR_PATH} fill={Colors.yellow} stroke={Colors.ink} strokeWidth={1.8} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

function TextBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} sound="back" accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [styles.textBtn, pressed && styles.pressed]}>
      <PText style={styles.textBtnT}>{label}</PText>
    </Pressable>
  );
}

/* ───────── 예시 화면 (가짜 데이터 · 누를 수 없어요) ───────── */

function Label({ children }: { children: string }) {
  return <PText style={styles.mLabel}>{children}</PText>;
}

/**
 * 1 · 홈 출석 카드 — 실제 홈 카드(components/home/session-card SampleStudyCard)를 그대로 그려서 칸 폭에 맞게 줄여요 + 출석 알림.
 * 홈 카드는 화면 폭(양옆 16)으로 그려지는 크기라, 그 폭으로 그린 뒤 비율대로 작게 보여요.
 */
function AttendMock({ w }: { w: number }) {
  const { width } = useWindowDimensions();
  const realW = Math.min(width, 480) - 32;
  const k = w / realW;
  const [h, setH] = useState(0);
  return (
    <View style={styles.mFill}>
      <Label>홈 · 오늘 스터디</Label>
      <View style={{ width: w, height: h ? h * k : 220 }}>
        <View style={{ width: realW, transform: [{ scale: k }], transformOrigin: 'left top' }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
          <SampleStudyCard name="영어 월수 8시" left="02:07" date="12.08" />
        </View>
      </View>
      {/* 출석하면 뜨는 '출석 완료!' 의 보상 줄 (components/home/attend-sheet DoneView 와 같은 모양) */}
      <View style={styles.doneBox}>
        <PText style={styles.doneTitle}>출석 완료!</PText>
        <View style={styles.reward}>
          <PText style={styles.rewardText}>
            출석 포인트 <PText style={styles.rewardNum}>{`+${ATTEND_POINTS}P`}</PText>
          </PText>
          <View style={styles.rewardLine} />
          <PText style={styles.rewardText}>
            이번 주 <PText style={styles.rewardNum}>1</PText>번째 출석
          </PText>
        </View>
      </View>
    </View>
  );
}

/**
 * 실제 화면 크기(화면 폭 − 32)로 그린 뒤 칸 폭에 맞게 줄여 보여 줘요 — 예시가 실제 화면과 같은 비율 · 같은 글자로 보이게.
 */
function Scaled({ w, full = false, maxH, children }: { w: number; full?: boolean; maxH?: number; children: ReactNode }) {
  const { width } = useWindowDimensions();
  // full: 화면 끝까지 차는 시트(아래에서 올라오는 창) · 아니면 양옆 16 여백 안 카드
  const realW = Math.min(width, 480) - (full ? 0 : 32);
  const k = w / realW;
  const [h, setH] = useState(0);
  // maxH 보다 길면 아래쪽을 보여 줘요 (화면을 조금 내려 본 것처럼 — 위가 잘려요)
  const shown = h ? (maxH ? Math.min(h * k, maxH) : h * k) : 220;
  const skip = h && maxH && h * k > maxH ? h * k - maxH : 0;
  return (
    <View style={{ width: w, height: shown, overflow: 'hidden' }}>
      <View style={{ width: realW, transform: [{ translateY: -skip }, { scale: k }], transformOrigin: 'left top' }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </View>
  );
}

/** 고르기 네모 (invite-sheet Check 와 같아요: 잉크 테두리 · 고르면 노랑 + 체크) */
function Check({ on }: { on: boolean }) {
  return <View style={[styles.box, on && styles.boxOn]}>{on ? <LineIcon d={CHECK_PATH} size={14} width={3.2} /> : null}</View>;
}

/** 2 · '함께 가자고 할까요?' 시트 — 사전 출석하면 뜨는 실제 시트(components/home/invite-sheet)와 같은 모양 */
function InviteMock({ w }: { w: number }) {
  const rows: { name: Who; on: boolean }[] = [
    { name: '민준', on: true },
    { name: '서현', on: true },
    { name: '하나', on: false },
  ];
  return (
    <View style={styles.mFill}>
      <Label>사전 출석체크 뒤</Label>
      <Scaled w={w} full>
        <View style={styles.isheet}>
          <View style={styles.igrab} />
          <View style={styles.ibody}>
            <PText variant="title">함께 가자고 할까요?</PText>
            <PText style={styles.isub} color={Colors.inkSub}>
              영어 월수 8시 세션에 간다고 팔로우한 멤버에게 알려요.
            </PText>
            <View style={styles.icard}>
              <View style={styles.iall}>
                <Check on={false} />
                <PText style={styles.iallT}>모두 선택</PText>
                <PText style={styles.icount} color={Colors.inkSub}>
                  2/3
                </PText>
              </View>
              {rows.map((r) => (
                <View key={r.name} style={styles.irow}>
                  <Face who={r.name} size={38} />
                  <View style={styles.flex}>
                    <PText style={styles.iname}>{r.name}</PText>
                    <PText style={styles.ibranch} color={Colors.inkSub}>
                      강남점
                    </PText>
                  </View>
                  <Check on={r.on} />
                </View>
              ))}
            </View>
          </View>
          <View style={styles.ifoot}>
            <View style={styles.flex}>
              <Button label="다음에" variant="secondary" wide onPress={() => undefined} />
            </View>
            <View style={styles.flex}>
              <Button label="2명에게 보내기" wide onPress={() => undefined} />
            </View>
          </View>
        </View>
      </Scaled>
    </View>
  );
}

/** 3 · 팔로우한 멤버 프로필의 누적 포인트 달리기 (profile-sheet Race 그대로) */
function RaceMock({ w }: { w: number }) {
  const { width } = useWindowDimensions();
  const pageW = Math.min(width, 480);
  // 프로필 화면 몫 (profile-sheet W = 화면 폭 − 36)
  const W = pageW - 36;
  const theirs = 2440;
  const mine = 2970;
  return (
    <View style={styles.mFill}>
      {/* 실제 프로필 화면(components/my/profile-sheet) 그대로 — 조금 내려 본 모습: 무대 아래쪽 · 이름 · 숫자 · [팔로잉] · 누적 포인트 달리기 */}
      <Scaled w={w} full maxH={MOCK_H + 40}>
        <View style={styles.pg}>
          <TopBar title="프로필" />
          <View style={styles.pfBody}>
            <Stage who="서현" bg={CAFE_BG} width={W} />
            <View style={styles.pfId}>
              <PText style={styles.pfName}>서현</PText>
              <PText style={styles.pfS}>영어 · 강남점 · 2025년 가입</PText>
            </View>
            <View style={styles.pfCnt}>
              {[
                ['24', '팔로잉'],
                ['31', '팔로워'],
                ['2', '참여 중'],
              ].map(([n, k]) => (
                <View key={k} style={styles.pfCntC}>
                  <PText style={styles.pfCntN}>{n}</PText>
                  <PText style={styles.pfCntS}>{k}</PText>
                </View>
              ))}
            </View>
            <Lift radius={25} dx={3} dy={3}>
              <View style={styles.pfBtn}>
                <LineIcon d={CHECK_PATH} size={16} width={3} color={Colors.purple} />
                <PText style={styles.pfBtnT}>팔로잉</PText>
              </View>
            </Lift>
            <View style={styles.pfH2}>
              <PText style={styles.pfH2T}>누적 포인트 달리기</PText>
              <PText style={styles.pfH2B}>{`${mine - theirs}P 차이`}</PText>
            </View>
            <SampleRace theirs={theirs} mine={mine} width={W} />
            <PText style={styles.pfTip}>{`내가 ${mine - theirs}P 앞서 있어요 · 오늘도 이어 가요`}</PText>
          </View>
        </View>
      </Scaled>
    </View>
  );
}

/** 무대 — 실제 무대(components/character/avatar AvatarStage)와 같은 비율 · 자리: 300×220 · 둥글기 20 · 캐릭터 폭 64% · 왼쪽 18% · 발이 높이 90% */
function Stage({ who, bg, width, hand = false, children }: { who: Who; bg: number; width: number; hand?: boolean; children?: ReactNode }) {
  const iw = width - 4;
  const ih = width * (220 / 300) - 4;
  const cw = iw * 0.64;
  return (
    <View style={[styles.stageReal, { width, height: width * (220 / 300) }]}>
      <Image cachePolicy="memory-disk" source={bg} style={{ position: 'absolute', left: 0, top: 0, width: iw, height: ih }} contentFit="fill" accessible={false} />
      <Dressed who={who} width={cw} flag={hand} style={{ position: 'absolute', left: iw * 0.18, top: ih * 0.9 - cw * BODY_RATIO }} />
      {children}
    </View>
  );
}

/** 4 · 꾸미기 무대 + 아이템 값 */
function DressMock({ w }: { w: number }) {
  const items = [
    ['토끼 머리띠', 300, '레어', ITEM.bunny],
    ['하트 풍선', 180, '일반', ITEM.balloon],
  ] as const;
  return (
    <View style={styles.mFill}>
      <View style={styles.dressHead}>
        <Label>마이 › 꾸미기</Label>
        {/* 꾸미기 화면 위 줄 오른쪽 스파크 칸과 같은 모양 */}
        <View style={styles.sparkRow}>
          <SparkIcon />
          <PText style={styles.sparkT}>1,240 스파크</PText>
        </View>
      </View>
      <View style={[styles.stage, { height: Math.min(w * 0.54, 150) }]}>
        <Image cachePolicy="memory-disk" source={STAGE_BG} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <Dressed who="Tammy" width={w * 0.44} flag style={styles.stageBody} />
        <View style={styles.stageName}>
          <PText style={styles.stageNameT}>{SAMPLE_NAME}</PText>
        </View>
      </View>
      <View style={styles.shop}>
        {items.map(([name, price, rare, art], i) => (
          <View key={name} style={[styles.item, i === 0 && styles.itemOn]}>
            <Image cachePolicy="memory-disk" source={art} style={styles.itemArt} contentFit="contain" accessible={false} />
            <PText style={styles.itemN} numberOfLines={1}>
              {name}
            </PText>
            {/* 꾸미기 타일과 같이: 등급 · 값 (등급 색) */}
            <PText style={[styles.itemP, { color: AV_RARE_C[rare] }]} numberOfLines={1}>{`${rare} · ${price} 스파크`}</PText>
          </View>
        ))}
      </View>
    </View>
  );
}

/** 5 · 받은 PRO'S NOTE 한 장 — 실제 노트 화면(app/(app)/me/notes/[id])을 그대로: 제목 줄 · 날짜 · 항목 카드 · 아래 줄 [고마워요] [감사 인사 보내기] · 내용은 앱 예시 노트(data/account) */
function NoteMock({ w }: { w: number }) {
  const items = [
    { tag: '표현' as const, title: "I'm running late", body: '약속에 늦을 것 같을 때 미리 알리는 말이에요. 이미 늦었으면 I\'m late.', ex: ["Sorry, I'm running late. I'll be there in 10 minutes."], saved: true },
  ];
  return (
    <View style={styles.mFill}>
      <Scaled w={w} full>
        <View style={styles.pg}>
          <TopBar title="12/9(화) PRO'S NOTE" />
          <View style={styles.nBody}>
            <View style={styles.dh}>
              <PText style={styles.dhB}>12월 9일 화요일</PText>
              <PText style={styles.dhS}>강남점 · Jay 프로 · 정리 4개</PText>
            </View>
            {items.map((it, i) => (
              <Box key={it.title} style={styles.nit}>
                <View style={styles.nno}>
                  <PText style={styles.nnoT}>{i + 1}</PText>
                </View>
                <View style={styles.nitB}>
                  <PText style={[styles.nTag, { color: PN_TAG_COLOR[it.tag] }]}>{it.tag}</PText>
                  <PText style={styles.nTitle}>{it.title}</PText>
                  <PText style={styles.nP}>{it.body}</PText>
                  <View style={styles.nul}>
                    {it.ex.map((e) => (
                      <PText key={e} style={styles.nli}>
                        {e}
                      </PText>
                    ))}
                  </View>
                </View>
                <View style={[styles.nmk, it.saved && styles.nmkOn]}>
                  <Icon name="save" size={18} color={it.saved ? Colors.white : Colors.inkSub} />
                </View>
              </Box>
            ))}
          </View>
          {/* 아래 고정 줄 (account/parts Bar 와 같은 모양) */}
          <View style={styles.nbar}>
            <View style={styles.ntyWrap}>
              <Lift radius={30}>
                <View style={styles.nty}>
                  <Icon name="heart" size={18} color={Colors.ink} fill="none" />
                  <PText style={styles.ntyT}>고마워요</PText>
                </View>
              </Lift>
            </View>
            <View style={styles.flex}>
              <Button label="감사 인사 보내기" wide onPress={() => undefined} />
            </View>
          </View>
        </View>
      </Scaled>
    </View>
  );
}

/** 6 · 마이 › 내 스터디 카드의 [연기 · 팀 · 지점 변경] */
function TeamMock() {
  return (
    <View style={styles.mFill}>
      <Label>마이 › 내 스터디</Label>
      <View style={styles.study}>
        <View style={styles.studyTop}>
          <View style={styles.studyProf}>
            {/* 내 스터디 카드처럼 동그란 얼굴 (components/account/my-study-card Profile · MemberFace) */}
            <Face who="Tammy" size={72} />
            <PText style={styles.mName}>{SAMPLE_NAME}</PText>
          </View>
          <View style={styles.flex}>
            <PText style={styles.plan}>PREMIUM</PText>
            <Kv k="연기 · 변경" v="3회" />
            <Kv k="팀" v="1팀 · 주 2회" />
          </View>
        </View>
        {/* 팀 시간표 — 내 스터디 카드(components/account/my-study-card Timeline)와 같은 줄: 언어 점 · 시각 · 요일 · 팀 · 지점 */}
        <View style={styles.tl}>
          <View style={styles.tlRow}>
            <View style={styles.tlDot} />
            <View style={styles.tlTm}>
              <PText style={styles.tlTime}>8:00</PText>
              <PText style={styles.tlSub}>월 · 수 저녁</PText>
            </View>
            <View style={styles.flex}>
              <PText style={styles.tlTeam}>영어 월수 8시</PText>
              <PText style={styles.tlSub}>강남점</PText>
            </View>
          </View>
        </View>
        <View style={styles.changeRing}>
          <View style={styles.change}>
            <PText style={styles.changeT}>연기 · 팀 · 지점 변경</PText>
          </View>
        </View>
      </View>
    </View>
  );
}

/** 동그란 얼굴 — 몸 그림을 크게 넣어 눈 쪽만 보여요 (얼굴 동그라미는 잘라 보이는 게 맞아요) */
function Face({ who, size }: { who: Who; size: number }) {
  // 실제 프사(components/character/avatar DrawnFace)와 같은 자리: 크림 바탕 · 캐릭터 폭 1.16배 · 왼쪽 −8% · 아래로 22%
  const inner = size - 4;
  return (
    <View style={[styles.face, { width: size, height: size, borderRadius: size / 2 }]}>
      <Dressed who={who} width={inner * 1.16} style={{ position: 'absolute', left: -inner * 0.08, top: inner * 0.22 }} />
    </View>
  );
}

/**
 * 옷 입은 팔로로 — 상자 크기는 몸 그림(너비 × 비율)이고, 모자 · 깃발은 상자 위 · 옆으로 나가요 (자리를 둘 때 HAT_RISE 만큼 위를 비워요).
 */
function Dressed({ who, width, flag = false, style }: { who: Who; width: number; flag?: boolean; style?: object }) {
  const h = width * BODY_RATIO;
  const layers = flag ? [...OUTFIT[who], HAND] : OUTFIT[who];
  return (
    <View style={[{ width, height: h }, style]} pointerEvents="none">
      <Image cachePolicy="memory-disk" source={BODY[who]} style={{ position: 'absolute', left: 0, top: 0, width, height: h }} contentFit="contain" accessible={false} />
      {layers.map((l, i) => (
        <Image
          key={i}
          source={l.src}
          style={{ position: 'absolute', left: l.r[0] * width, top: l.r[1] * h, width: l.r[2] * width, height: l.r[3] * h }}
          contentFit="fill"
          accessible={false}
        />
      ))}
    </View>
  );
}

/**
 * 누적 포인트 달리기 예시 — 마이 프로필 시트(components/my/profile-sheet Race)와 같은 트랙 · 같은 자리 계산.
 * 달리는 팔로로만 앱에 들어 있는 그림으로 (Race 는 서버 꾸미기 그림을 써요).
 */
function SampleRace({ theirs, mine, width }: { theirs: number; mine: number; width: number }) {
  const mx = Math.max(theirs, mine, 1) * 1.15;
  const rr = (v: number) => Math.max(0, Math.min(1, v / mx));
  const inner = width - 4;
  const at = (r: number) => 32 + (inner - 32 - 24 - 64) * r;
  const lane = (who: Who, v: number, top: number, label: string) => {
    const r = rr(v);
    return (
      <>
        <Dressed who={who} width={64} style={[styles.runner, { left: at(r), top: top + 6 }]} />
        <View style={[styles.rTag, { top: top + 12 }, r > 0.55 ? { right: inner - at(r) + 4 } : { left: at(r) + 68 }]}>
          <PText style={styles.rTagT}>{label}</PText>
        </View>
      </>
    );
  };
  return (
    <View style={[styles.race, { width }]}>
      <View style={styles.lane} />
      <PText style={[styles.laneNo, { top: 32 }]}>1</PText>
      <PText style={[styles.laneNo, { top: 112 }]}>2</PText>
      <View style={styles.start} />
      <View style={styles.fin}>
        <Svg width={18} height={158}>
          {Array.from({ length: 27 * 3 }, (_, i) => {
            const row = Math.floor(i / 3);
            const col = i % 3;
            return (row + col) % 2 ? null : <Rect key={i} x={col * 6} y={row * 6} width={6} height={6} fill={Colors.ink} />;
          })}
        </Svg>
      </View>
      {lane('서현', theirs, 24, `서현 ${theirs}P`)}
      {lane(SAMPLE_NAME, mine, 104, `나 ${mine}P`)}
    </View>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kv}>
      <PText style={styles.kvK}>{k}</PText>
      <PText style={styles.kvV}>{v}</PText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { transform: [{ scale: 0.96 }] },
  page: { flex: 1, alignItems: 'center', backgroundColor: Colors.cream },
  col: { flex: 1, paddingHorizontal: 24 },

  top: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 14 },
  bars: { flex: 1, flexDirection: 'row', gap: 5 },
  bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: Colors.line },
  barOn: { backgroundColor: Colors.purple },
  skip: { paddingVertical: 6, paddingHorizontal: 2 },
  skipT: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20, color: Colors.inkSub },

  body: { flexGrow: 1, paddingTop: 20, paddingBottom: 12 },
  slide: { gap: 0 },
  stageBox: { borderRadius: 28, padding: 14, paddingTop: 12 },
  stageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, paddingHorizontal: 2 },
  stageTag: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20, color: Colors.ink },
  celebrate: { width: 300, height: 210, alignItems: 'center', justifyContent: 'center' },
  // 팔로 뒤 옅은 노란 동그라미 (빛 대신)
  halo: { position: 'absolute', width: 196, height: 196, borderRadius: 98, backgroundColor: '#FFF4B8', marginTop: -24 },
  star: { position: 'absolute', left: '50%', top: '50%' },
  bit: { position: 'absolute', borderWidth: 1.5, borderColor: Colors.ink },
  mockWrap: { marginRight: 4, marginBottom: 4 },
  mockShadow: { position: 'absolute', left: 4, top: 4, right: -4, bottom: -4, borderRadius: 24, backgroundColor: Colors.ink },
  mock: { minHeight: MOCK_H, padding: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 24, backgroundColor: Colors.white, overflow: 'hidden' },
  sample: { height: 24, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  sampleT: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.ink },
  title: { marginTop: 28, fontFamily: Font.body900, fontSize: 24, lineHeight: 33, letterSpacing: -0.4, color: Colors.ink },
  desc: { marginTop: 10, fontFamily: Font.body700, fontSize: 15, lineHeight: 22, color: Colors.inkSub },

  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 0, paddingBottom: 24 },
  // c-purple-jump 480×484
  jump: { width: JUMP_W, height: JUMP_H },
  jumpBox: { width: JUMP_W, height: JUMP_H },
  jumpClip: { height: JUMP_H * 0.72, overflow: 'hidden' },
  // 발 끝(그림 높이 69%) 바로 아래 · 몸통 가운데(그림 너비 52%)에 맞춰요
  jumpShadow: { position: 'absolute', left: JUMP_W * 0.5 - SHADOW_W / 2, top: JUMP_H * 0.72, width: SHADOW_W, height: SHADOW_H },
  heroT: { marginTop: 16, fontFamily: Font.body900, fontSize: 28, lineHeight: 38, letterSpacing: -0.5, color: Colors.ink, textAlign: 'center' },
  heroD: { marginTop: 12, fontFamily: Font.body700, fontSize: 15, lineHeight: 22, color: Colors.inkSub, textAlign: 'center' },

  foot: { paddingTop: 12, gap: 4 },
  textBtn: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20 },
  textBtnT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21, color: Colors.inkSub },

  // 예시 화면 공통
  mFill: { flexGrow: 1, gap: 10 },
  mLabel: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16, color: Colors.inkSub },
  mName: { fontFamily: Font.body900, fontSize: 14, lineHeight: 19, color: Colors.ink },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: Colors.yellow },


  // 2 같이 갈래요

  // 3 달리기
  race: { height: 162, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: '#D9614C', overflow: 'hidden' },
  lane: { position: 'absolute', left: 0, right: 0, top: 79, height: 2, backgroundColor: 'rgba(255,255,255,0.85)' },
  laneNo: { position: 'absolute', left: 9, fontFamily: Font.display, fontSize: 13, lineHeight: 17, color: Colors.white },
  start: { position: 'absolute', left: 28, top: 0, bottom: 0, width: 3, backgroundColor: Colors.white },
  fin: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 20, borderLeftWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, overflow: 'hidden' },
  runner: { position: 'absolute' },
  rTag: { position: 'absolute', backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink, borderRadius: 9, paddingVertical: 2, paddingHorizontal: 7 },
  rTagT: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 15, color: Colors.ink },

  // 4 꾸미기
  stage: { borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  stageBody: { marginBottom: 12, marginRight: 14 },
  itemArt: { width: 40, height: 30, marginBottom: 2 },
  face: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.cream, overflow: 'hidden' },
  dressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sparkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sparkT: { fontFamily: Font.display, fontSize: 12, lineHeight: 16, color: Colors.ink },
  doneBox: { alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 16, borderWidth: 2, borderColor: Colors.line, backgroundColor: Colors.cream },
  doneTitle: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, color: Colors.ink },
  reward: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rewardText: { paddingHorizontal: 10, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.ink },
  rewardNum: { fontFamily: Font.display, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  rewardLine: { width: 2, alignSelf: 'stretch', backgroundColor: Colors.line },
  stageName: { position: 'absolute', top: 8, left: 8, height: 22, paddingHorizontal: 8, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  stageNameT: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 14, color: Colors.ink },
  shop: { flexDirection: 'row', gap: 6 },
  item: { flex: 1, minWidth: 0, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 14, borderWidth: 2, borderColor: Colors.line, backgroundColor: Colors.white, alignItems: 'center', gap: 2 },
  itemOn: { borderWidth: 2.5, borderColor: Colors.purple, backgroundColor: Colors.lavender },
  itemN: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.ink },
  itemP: { fontFamily: Font.body800, fontSize: 10.5, lineHeight: 14, color: Colors.inkSub },

  // 5 노트

  // 2 같이 갈래요 시트 (invite-sheet 와 같은 값)
  isheet: { backgroundColor: Colors.cream, borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  igrab: { alignSelf: 'center', marginTop: 12, width: 44, height: 5, borderRadius: 3, backgroundColor: '#CFC6B4' },
  ibody: { gap: 14, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14 },
  isub: { marginTop: -4, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20 },
  icard: { borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, paddingHorizontal: 12 },
  iall: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderBottomWidth: 1.5, borderColor: Colors.line },
  iallT: { flex: 1, fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  icount: { fontFamily: Font.display, fontSize: 11, lineHeight: 14 },
  irow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingVertical: 8 },
  iname: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  ibranch: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  ifoot: { flexDirection: 'row', gap: 10, paddingTop: 12, paddingBottom: 14, paddingHorizontal: 18, borderTopWidth: 1.5, borderColor: Colors.line },

  // 3 프로필 (profile-sheet 와 같은 값)
  pg: { backgroundColor: Colors.cream, borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  pfBody: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18, gap: 10 },
  stageReal: { position: 'relative', overflow: 'hidden', borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.cream },
  pfId: { gap: 8, marginTop: 6, marginBottom: 8 },
  pfName: { fontFamily: Font.display, fontSize: 22, lineHeight: 26, color: Colors.ink },
  pfS: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  pfCnt: { flexDirection: 'row', paddingVertical: 6 },
  pfCntC: { flex: 1, alignItems: 'center' },
  pfCntN: { fontFamily: Font.display, fontSize: 19, lineHeight: 23, color: Colors.ink },
  pfCntS: { marginTop: 3, fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  pfBtn: { height: 50, borderRadius: 25, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pfBtnT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.purple },
  pfH2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  pfH2T: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19, color: Colors.inkSub },
  pfH2B: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.ink },
  pfTip: { marginTop: -4, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },

  // 5 노트 (notes/[id] 와 같은 값)
  nBody: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16, gap: 12 },
  dh: { gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
  dhB: { fontFamily: Font.display, fontSize: 22, lineHeight: 28, color: Colors.ink },
  dhS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  nit: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, paddingLeft: 14, paddingRight: 12 },
  nno: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  nnoT: { fontFamily: Font.display, fontSize: 13, lineHeight: 16, color: Colors.white },
  nitB: { flex: 1, minWidth: 0, gap: 3 },
  nTag: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  nTitle: { fontFamily: Font.body900, fontSize: 16, lineHeight: 21.6, color: Colors.ink },
  nP: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 21, color: Colors.ink },
  nul: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 12, gap: 4, borderRadius: 12, backgroundColor: Colors.cream },
  nli: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19.6, color: Colors.ink },
  nmk: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  nmkOn: { backgroundColor: Colors.purple, borderColor: Colors.purple },
  nbar: { flexDirection: 'row', gap: 10, paddingTop: 12, paddingBottom: 18, paddingHorizontal: 16, backgroundColor: Colors.cream, borderTopWidth: 2, borderColor: Colors.ink },
  ntyWrap: { width: 136 },
  nty: { height: 60, borderRadius: 30, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ntyT: { fontFamily: Font.body900, fontSize: 17, lineHeight: 22, color: Colors.ink },

  // 6 팀 변경
  study: { flexGrow: 1, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, gap: 10 },
  studyTop: { flexDirection: 'row', gap: 14 },
  studyProf: { width: 84, alignItems: 'center', gap: 4 },
  plan: { fontFamily: Font.body900, fontSize: 17, lineHeight: 24, color: Colors.ink, marginBottom: 4 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderTopWidth: 1.5, borderColor: Colors.line },
  kvK: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  kvV: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.ink },
  tl: { paddingTop: 4, paddingLeft: 22, borderTopWidth: 1.5, borderColor: Colors.line },
  tlRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  tlDot: { position: 'absolute', left: -22, top: '50%', marginTop: -7, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.langEn },
  tlTm: { width: 62, gap: 2 },
  tlTime: { fontFamily: Font.display, fontSize: 14, lineHeight: 16, color: Colors.ink },
  tlSub: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  tlTeam: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, color: Colors.ink },
  changeRing: { marginTop: 2, padding: 3, borderRadius: 27, borderWidth: 2.5, borderColor: Colors.yellow },
  change: { height: 42, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  changeT: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20, color: Colors.ink },
});
