import { Image } from 'expo-image';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { IND_EASE, preloadLibraryNow, TAB_BAR, TAB_COUNT, TAB_IND_MS, tabBarBottom } from '@/components/tab-bar';
import { Pressable } from '@/components/ui/pressable';
import { LayerModal } from '@/components/ui/sheet-stack';
import { StudyButton } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

import { isTabPath } from './tab-paths';

/*
 * 처음 사용 가이드 (시안 A · '팔로 첫 사용 가이드' 페이지).
 * 가입을 막 끝내고 홈에 처음 들어오면 한 번 떠요: 화면을 어둡게 덮고 아래 탭 5개를 하나씩 밝혀 팔로가 한 줄씩 알려 줘요.
 * 다 보면(또는 건너뛰기) '이제 시작해 볼까요?' 카드 → [시작하기] 로 닫혀요.
 * 띄울 차례인지는 서버 /me 의 tutorials.firstGuide — 띄우고 닫는 건 TutorialHost(./tutorial-host). 다시 보기: 마이 › 설정 › 도움 '앱 사용 가이드'.
 * 단계마다 그 탭으로 실제로 옮겨 가서, 어두운 막 뒤로 설명하는 화면이 보여요. 마지막 카드에서 홈으로 돌아와요.
 */

const STEPS = [
  { title: '홈', desc: '출석체크와 오늘 스터디를 한번에', href: '/home' },
  { title: '라이브러리', desc: '교재와 상황 맵으로 연습해요', href: '/library' },
  { title: '라운지', desc: '멤버들과 글을 나누고 모임을 만들어요', href: '/lounge' },
  { title: '이벤트', desc: '지점 이벤트를 보고 신청해요', href: '/event' },
  { title: '마이', desc: '배지를 보고 나의 팔로로를 꾸며요', href: '/my' },
] as const satisfies readonly { title: string; desc: string; href: Href }[];

/** 홈이 올라오는 움직임이 끝난 뒤 떠요. 연동 · 공지 · 배지 팝업은 가이드가 끝날 때까지 기다려요 (./state useTutorialShowing) */
const OPEN_DELAY_MS = 600;
/** 밝힌 칸이 옆 탭으로 옮겨 가는 시간 */
/** 밝힌 칸을 탭 칸보다 이만큼 넓게 */
const HOLE_PAD = 3;

const PALLO = require('@/assets/characters/c-upright-yellow.png');
const PALLO_JUMP = require('@/assets/characters/c-purple-jump-3d.png');

/** 띄울 차례일 때만 TutorialHost(./tutorial-host)가 그려요. onClose: [시작하기] 로 끝냈어요 */
export function FirstGuide({ onClose }: { onClose: () => void }) {
  // 탭 화면이 맨 앞일 때만 — 알림 · 링크로 레슨 같은 화면이 위에 열리면 가이드를 내려 두고, 돌아오면 보던 단계부터
  const pathname = usePathname();
  const front = isTabPath(pathname);
  const onHome = pathname === '/home';
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    if (!front || !onHome || step !== null) return;
    const t = setTimeout(() => {
      // 라이브러리 3D 지도는 만드는 데 시간이 걸려서, 홈 단계를 보는 동안 미리 만들어 둬요
      preloadLibraryNow();
      setStep(0);
    }, OPEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [front, onHome, step]);

  // 단계마다 그 탭을 뒤에 띄워요 · 마지막 카드는 홈 위에서
  useEffect(() => {
    if (step === null || !front) return;
    router.navigate(STEPS[step]?.href ?? '/home');
  }, [step, front]);

  // 닫히면 TutorialHost 가 이 컴포넌트를 내려서 단계도 함께 지워져요 — 설정에서 다시 볼 때 처음부터
  if (step === null || !front) return null;
  const tour = step < STEPS.length;
  const finish = () => setStep(STEPS.length);
  // 창 하나에 내용만 바꿔요 — 창을 닫고 바로 새로 열면 아이폰에서 새 창이 안 뜰 수 있어요
  return (
    <GuideModal onClose={tour ? finish : onClose}>
      {tour ? (
        <TourLayer
          step={step}
          onNext={() => {
            // 누른 그 순간 탭도 넘겨요 (다음 그리기를 기다리지 않게) — 마지막 카드는 홈 위에서
            router.navigate(STEPS[step + 1]?.href ?? '/home');
            setStep(step + 1);
          }}
          onSkip={finish}
        />
      ) : (
        <StartCard onStart={onClose} onAgain={() => setStep(0)} />
      )}
    </GuideModal>
  );
}

function GuideModal({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const still = useReducedMotion();
  const fade = useSharedValue(0);
  useEffect(() => {
    fade.set(withTiming(1, { duration: still ? 0 : 200 }));
  }, [fade, still]);
  const shown = useAnimatedStyle(() => ({ opacity: fade.get() }));
  return (
    <LayerModal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, shown]} accessibilityViewIsModal>
        {children}
      </Animated.View>
    </LayerModal>
  );
}

/* ───────── 탭 하나씩 밝히기 ───────── */

const AnimatedPath = Animated.createAnimatedComponent(Path);

function TourLayer({ step, onNext, onSkip }: { step: number; onNext: () => void; onSkip: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();

  // 탭 칸 자리 — components/tab-bar 의 떠 있는 탭 바와 같은 계산
  const slotW = (W - TAB_BAR.side * 2 - TAB_BAR.pad * 2) / TAB_COUNT;
  const barTop = H - tabBarBottom(insets.bottom) - TAB_BAR.height;
  const holeY = barTop + TAB_BAR.pad - HOLE_PAD;
  const holeH = TAB_BAR.height - TAB_BAR.pad * 2 + HOLE_PAD * 2;
  const holeW = slotW + HOLE_PAD * 2;
  const r = holeH / 2;
  const xOf = (i: number) => TAB_BAR.side + TAB_BAR.pad + i * slotW - HOLE_PAD;

  const x = useSharedValue(xOf(step));
  useEffect(() => {
    const to = TAB_BAR.side + TAB_BAR.pad + step * slotW - HOLE_PAD;
    // 탭 바의 탭 표시와 같은 시간 · 곡선 — 누르면 고리와 탭 표시가 함께 출발해 함께 도착해요 (2026-12-09 사용자: 다음과 실제 넘어가는 속도가 달라요)
    x.set(still ? to : withTiming(to, { duration: TAB_IND_MS, easing: IND_EASE }));
  }, [step, slotW, still, x]);

  // 화면 전체를 덮고 밝힌 칸만 둥글게 뚫어요 (evenodd)
  const dimProps = useAnimatedProps(() => {
    const L = x.get();
    const R = L + holeW;
    const T = holeY;
    const B = holeY + holeH;
    return {
      d:
        `M0 0H${W}V${H}H0Z ` +
        `M${L + r} ${T}H${R - r}A${r} ${r} 0 0 1 ${R - r} ${B}H${L + r}A${r} ${r} 0 0 1 ${L + r} ${T}Z`,
    };
  });
  const ring = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <>
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <AnimatedPath animatedProps={dimProps} fill={DIM} fillRule="evenodd" />
      </Svg>
      <Animated.View pointerEvents="none" style={[styles.ring, { top: holeY, width: holeW, height: holeH, borderRadius: r }, ring]} />

      <View style={[styles.bubbleWrap, { bottom: H - barTop + 16 }]}>
        <View pointerEvents="none" style={styles.bubbleShadow} />
        <View style={styles.bubble} accessibilityLiveRegion="polite">
          <Image source={PALLO} style={styles.pallo} contentFit="contain" accessible={false} />
          <View style={styles.bubbleText}>
            <PText style={styles.title}>{s.title}</PText>
            <PText style={styles.desc} numberOfLines={2}>
              {s.desc}
            </PText>
            <View style={styles.foot}>
              <View style={styles.dots} accessibilityLabel={`${STEPS.length}단계 중 ${step + 1}단계`}>
                {STEPS.map((d, i) => (
                  <View key={d.title} style={[styles.dot, i === step && styles.dotOn]} />
                ))}
              </View>
              <View style={styles.actions}>
                {last ? null : (
                  <Pressable onPress={onSkip} sound="back" accessibilityRole="button" accessibilityLabel="건너뛰기" hitSlop={8} style={({ pressed }) => [styles.skip, pressed && styles.nextPressed]}>
                    <PText style={styles.skipText}>건너뛰기</PText>
                  </Pressable>
                )}
                <Pressable onPress={onNext} sound={last ? 'big' : 'tap'} accessibilityRole="button" accessibilityLabel={last ? '완료' : '다음'}>
                  {({ pressed }) => (
                    <View style={[styles.next, pressed && styles.nextPressed]}>
                      <PText style={styles.nextText}>{last ? '완료' : '다음'}</PText>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </View>
    </>
  );
}

/* ───────── 마지막: 이제 시작해 볼까요? ───────── */

function StartCard({ onStart, onAgain }: { onStart: () => void; onAgain: () => void }) {
  return (
    <View style={styles.center}>
      <View style={styles.cardWrap}>
        <View pointerEvents="none" style={styles.cardShadow} />
        <View style={styles.card} accessibilityRole="alert" accessibilityViewIsModal accessibilityLabel="이제 시작해 볼까요?">
          <Image source={PALLO_JUMP} style={styles.jump} contentFit="contain" accessible={false} />
          <PText style={styles.cardTitle}>이제 시작해 볼까요?</PText>
          <PText style={styles.cardDesc}>가이드는 설정에서 다시 볼 수 있어요</PText>
          <StudyButton label="시작하기" onPress={onStart} style={styles.full} />
          <Pressable onPress={onAgain} sound="back" accessibilityRole="button" accessibilityLabel="다시 보기" hitSlop={6} style={({ pressed }) => [styles.again, pressed && styles.nextPressed]}>
            <PText style={styles.againText}>다시 보기</PText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const DIM = 'rgba(30,26,43,0.62)';

const styles = StyleSheet.create({
  ring: { position: 'absolute', left: 0, borderWidth: 2.5, borderColor: Colors.yellow },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  skip: { paddingHorizontal: 8, paddingVertical: 8 },
  skipText: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20, color: Colors.inkSub },

  bubbleWrap: { position: 'absolute', left: 16, right: 16 },
  bubbleShadow: { position: 'absolute', left: 4, right: -4, top: 4, bottom: -4, borderRadius: 22, backgroundColor: Colors.ink },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingLeft: 12, paddingRight: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white },
  // c-upright-yellow 480×306 — 카드 테두리 안쪽에 쏙 (선에 닿지 않게)
  pallo: { width: 72, height: 72 * (306 / 480) },
  bubbleText: { flex: 1, gap: 2 },
  title: { fontFamily: Font.body900, fontSize: 18, lineHeight: 25, color: Colors.ink },
  // 설명은 늘 두 줄 자리 — 탭마다 한 줄 · 두 줄로 카드 높이가 달라지지 않게 (2026-12-08 사용자: 탭별 크기 통일)
  desc: { minHeight: 40, fontFamily: Font.body700, fontSize: 14, lineHeight: 20, color: Colors.inkSub },
  foot: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.line },
  dotOn: { width: 16, backgroundColor: Colors.purple },
  next: { height: 38, minWidth: 72, paddingHorizontal: 16, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  nextPressed: { transform: [{ scale: 0.96 }] },
  nextText: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20, color: Colors.ink },

  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, backgroundColor: DIM },
  cardWrap: { marginBottom: 6 },
  cardShadow: { position: 'absolute', left: 0, right: 0, top: 6, bottom: -6, borderRadius: 26, backgroundColor: Colors.ink },
  card: { alignItems: 'center', gap: 6, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 26, backgroundColor: Colors.cream },
  // c-purple-jump 480×484 — 카드 안쪽에 (선에 닿지 않게)
  jump: { width: 112, height: 112 * (484 / 480) },
  cardTitle: { marginTop: 4, fontFamily: Font.body900, fontSize: 22, lineHeight: 30, color: Colors.ink, textAlign: 'center' },
  cardDesc: { marginBottom: 12, fontFamily: Font.body700, fontSize: 14, lineHeight: 20, color: Colors.inkSub, textAlign: 'center' },
  full: { alignSelf: 'stretch' },
  again: { marginTop: 4, paddingVertical: 10, paddingHorizontal: 16 },
  againText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21, color: Colors.inkSub },
});
