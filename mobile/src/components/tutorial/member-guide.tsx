import { Image } from 'expo-image';
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { LayerModal } from '@/components/ui/sheet-stack';
import { StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { prefetchImages } from '@/lib/prefetch-images';
import { useLinkEvents } from '@/state/link-events';
import { useMe } from '@/state/me';

import type { SampleKey } from './member-guide-mocks';
import { isTabPath } from './tab-paths';

/*
 * 멤버 가이드 — 지점 회원이 되면(연동 승인) 다음에 홈에 올 때 떠요 (승인 팝업 대신 · 시안 '팔로 멤버 가이드' 페이지).
 * 첫 장: '○○점 회원이 됐어요!' [보러 가기] → 예시 화면 6장 → '준비 끝! 이제 함께해요' [나의 팔로로 꾸미러 가기] · [홈으로].
 * 막 멤버가 된 사람은 팔로우 · 기록이 비어 있어서, 예시 화면은 Tammy 의 샘플 데이터로 찍어 둔 캡처 그림이에요 (화면마다 '예시' 표시).
 * 그 자리에서 그리면 기기에 따라 빈 칸으로 남아서 그림으로 바꿨어요 — 원본 · 다시 찍기는 ./member-guide-mocks.
 * 띄울 차례인지는 서버 /me 의 tutorials.memberGuide — 띄우고 닫는 건 TutorialHost(./tutorial-host). 다시 보기: 마이 › 설정 › 도움 '멤버 가이드'.
 */

const JUMP = require('@/assets/characters/c-purple-jump-3d.png');

/** tag: 무대 위 기능 이름 · tint: 무대 바탕 (장마다 달라서 넘길 때 바뀐 게 보여요) · shot: 예시 화면 캡처 (./member-guide-mocks 에서 4배로 찍은 무손실 webp) */
type Slide = { key: SampleKey; tag: string; tint: string; title: string; desc: string; shot: number };

const SLIDES: readonly Slide[] = [
  { key: 'attend', tag: '출석체크', tint: '#F6D5DD', title: '스터디 날엔\n앱에서 출석체크', desc: '출석하면 포인트가 쌓여요', shot: require('@/assets/tutorial/member-guide/attend.webp') },
  { key: 'invite', tag: '같이 갈래요?', tint: Colors.lavender, title: '팔로우한 멤버에게\n같이 가자고 해요', desc: '사전 출석체크하면 바로 보낼 수 있어요', shot: require('@/assets/tutorial/member-guide/invite.webp') },
  { key: 'race', tag: '포인트 달리기', tint: Colors.skyMist, title: '팔로우한 멤버와\n포인트 달리기', desc: '프로필에서 누가 앞서 있는지 봐요', shot: require('@/assets/tutorial/member-guide/race.webp') },
  { key: 'dress', tag: '꾸미기', tint: '#FFF4B8', title: '모은 스파크로\n나의 팔로로 꾸미기', desc: '모자 · 소품 · 배경을 골라 입혀요', shot: require('@/assets/tutorial/member-guide/dress.webp') },
  { key: 'note', tag: "PRO'S NOTE", tint: '#DDF0DF', title: '스터디가 끝나면\n프로가 스터디 노트를 보내요', desc: '오늘 배운 표현을 저장해 두고 복습해요', shot: require('@/assets/tutorial/member-guide/note.webp') },
  { key: 'team', tag: '팀 변경', tint: '#FBE4D3', title: '팀을 바꾸고 싶다면\n마이 › 내 스터디에서', desc: '연기 · 팀 · 지점 변경을 신청해요', shot: require('@/assets/tutorial/member-guide/team.webp') },
];

/** 홈이 올라오는 움직임이 끝난 뒤 떠요 */
const OPEN_DELAY_MS = 500;
/** 예시 화면 칸 높이 — 장마다 똑같아서 아래 제목 · 설명 자리가 같아요. 캡처는 이 안에 비율대로 맞춰 넣어요 */
const MOCK_H = 336;

/**
 * 띄울 차례일 때만 TutorialHost(./tutorial-host)가 그려요 — 닫히면 내려서 단계도 함께 지워져요(다시 열면 처음부터).
 * onDone: 끝까지 봤거나 건너뛰었어요 (to: 다음에 갈 탭) · onLater: 첫 장에서 뒤로 키 (이번 실행에서만 내려 둬요)
 */
export function MemberGuide({ onDone, onLater }: { onDone: (to: 'my' | 'home') => void; onLater: () => void }) {
  // 탭 화면이 맨 앞일 때만 — 위에 레슨 같은 화면이 열리면 내려 두고, 돌아오면 보던 장부터
  const pathname = usePathname();
  const front = isTabPath(pathname);
  const onHome = pathname === '/home';
  // 앱을 켜 둔 채 승인되면 홈 카드가 풀리는 순간(components/home/link-unlock)이 끝난 뒤에
  const moment = useLinkEvents((s) => s.homeMoment);
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    if (!front || !onHome || moment || step !== null) return;
    const t = setTimeout(() => setStep(-1), OPEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [front, onHome, moment, step]);

  if (!front || step === null) return null;
  return <GuideScreen step={step} setStep={setStep} onLater={onLater} onDone={onDone} />;
}

/* ───────── 화면 ───────── */

function GuideScreen({ step, setStep, onLater, onDone }: { step: number; setStep: (n: number) => void; onLater: () => void; onDone: (to: 'my' | 'home') => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const branch = useMe((m) => m.branch);
  const pageW = Math.min(width, 480);
  const intro = step < 0;
  const end = step >= SLIDES.length;
  const slide = intro || end ? null : SLIDES[step];
  const enter = still ? undefined : FadeIn.duration(220);
  // 예시 화면 캡처는 첫 장이 떠 있는 동안 미리 읽어 둬요 — 넘겼을 때 그림이 늦게 떠서 빈 칸으로 보이지 않게
  useEffect(() => {
    void prefetchImages([JUMP, ...SLIDES.map((sl) => sl.shot)]);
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
                    <View style={styles.mock} accessibilityLabel={`예시 화면: ${slide.tag}`} pointerEvents="none">
                      <Image source={slide.shot} style={styles.shot} contentFit="contain" contentPosition="top" cachePolicy="memory-disk" accessible={false} />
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
                <PText style={styles.heroD}>{intro ? '지점 연동이 끝났어요\n멤버만 쓸 수 있는 기능을 보여 드릴게요' : '스터디에서 만나요!'}</PText>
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
  // 예시 화면 바탕 = 앱 화면 바탕(크림)
  mock: { height: MOCK_H, padding: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 24, backgroundColor: Colors.cream, overflow: 'hidden' },
  // 캡처(274×300)를 칸 안쪽에 비율 그대로 — 좁은 폰은 폭에, 넓은 폰은 높이에 맞춰요
  shot: { flex: 1 },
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
});
