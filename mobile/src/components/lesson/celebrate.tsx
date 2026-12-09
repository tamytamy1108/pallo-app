import { Image } from 'expo-image';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FOOT } from '@/components/ui/foot';
import Svg, { Defs, Ellipse, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { HomeIcon } from '@/components/lesson/icons';
import { STUDY_BTN } from '@/components/ui/study-button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { pickOne, STAGE_KO, type Stage } from '@/data/lessons';
import { isJaLevel } from '@/data/ja/levels';
import { useMe } from '@/state/me';
import { haptic, sfx, type Sfx } from '@/lib/feedback';
import { kfc } from '@/lib/motion';
import { LayerModal } from '@/components/ui/sheet-stack';

import { FULL_SHOW, HERO, progressOf, useSceneSound, type HeroKey, type SceneProgress } from './celebrate/kit';
import { SessionScene, sessionKindOf, sessionLookOf, type SessionKind } from './celebrate/session-scene';
import { StepHero, type StepMove } from './celebrate/step-hero';
import { cheerOf, StepStage } from './celebrate/step-stage';

/**
 * 완료 등급 (docs 완료 화면 통일안). 위로 갈수록 화려해요.
 * step 단계 완료(크림 화면 안 무대 칸 · 칸 색 · 팔로로 · 움직임이 레벨마다 달라요) · zone 구역 완료(예습 · 본학습 · 복습 · 화면 전체)
 * session 회차 완료(레벨마다 다른 움직이는 장면 · 하늘 비행 · 열기구 · 관람차 · 롤러코스터 · 우주 · 장면 연습은 종이비행기) · level 레벨 완료(교재 레벨만 · 발판 점프)
 */
export type CelebrateTier = 'step' | 'zone' | 'session' | 'level';
/** 지금 어디 바 한 칸: 끝냄 · 지금(방금 끝낸 단계) · 안 함 · 건너뜀(테스트 통과) */
export type WhereCell = 'done' | 'now' | 'todo' | 'skip';
/** 지금 어디 바: 구역 묶음(예습 · 본학습 · 복습)마다 단계 칸, 아래 한 줄('예습 3/4' · 'USEFUL EXPRESSIONS') */
export type CelebrateWhere = { groups: { label: string; cells: WhereCell[] }[]; label: string; note?: string };

export type CelebrateResult = {
  /** 최종 점수: 맞힌 수 / 전체 (전체 0 이면 점수 줄 없이) */
  correct: number;
  total: number;
  /** 이번에 받은 포인트 (단계를 처음 끝낼 때만) — 0 이면 포인트 칸 없이 */
  points: number;
  /** 오늘 목표 (학습 n개 중 몇 개) */
  goalDone: number;
  goalTotal: number;
  /** 이번 단계로 받은 스파크 (오늘 목표 달성 · 7일 연속 학습 — 하루 한 번씩) — 없으면 스파크 칸 없이 */
  sparks?: number;
  /** 회차(과)를 다 끝냈어요 → tier 를 안 주면 session */
  unitComplete?: boolean;
  /** 제한 시간이 있던 문제 수 · 그중 시간 안에 맞힌 수 → 점수 줄에 '빠른 답' */
  timed?: number;
  fast?: number;
  /** 제목을 정해 주면 그대로 (예: '예습 완료!'). 없으면 점수로 정해요 (무작위 없이) */
  title?: string;
  /** 구역을 다 끝냈어요 → tier 를 안 주면 zone */
  big?: boolean;
  /** [이어서 하기] 옆 다음 단계 포인트 */
  nextPoints?: number;
  /** 제목 아래 한 줄 (예: 'STAGE 3까지 건너뛰었어요'). 없으면 점수('6/9') */
  sub?: string;
  /** 완료 등급 — 없으면 unitComplete · big 으로 정해요 */
  tier?: CelebrateTier;
  /** 무대 색을 고르는 구역 (zone 등급: 예습 노랑 · 본학습 분홍 · 복습 하늘) */
  zone?: Stage;
  /** 지금 어디 바 */
  where?: CelebrateWhere;
  /** 단계 완료 칸 색 — 그 레벨 교재 색 (lv 를 모를 때만 써요 · 없으면 보라) */
  color?: string;
  /** 교재 레벨 (0~4) — 단계 완료 칸(색 · 팔로로 · 움직임)과 회차 완료 장면을 골라요 */
  lv?: number;
  /** 장면 연습(지도)에서 끝냈어요 — 단계 완료는 보라 칸 · 회차 완료는 종이비행기 장면 */
  scene?: boolean;
  /** 단계 완료 칸 바닥 (없으면 STEP_SHADOW): true = 분홍 무대 없이 칸 바닥에 팔로로 그림자만 · false = 분홍 무대만 (그림자 없이) */
  stepShadow?: boolean;
  /** 보상 줄에 붙는 배지 이름 (레벨 완료: 'Lv.2 배지' → 'Lv.2' · 이름 '배지') */
  badge?: string;
  /** 회차 완료: 이 과가 그 레벨에서 몇 번째 과인지 (1부터) · 그 레벨 과 수 — 장면이 과마다 자라고, 5의 배수 · 마지막 과만 큰 장면 */
  courseNo?: number;
  courseTotal?: number;
};

/** 단계 완료 칸의 발밑 그림자 기본값 (결과마다 stepShadow 로 끌 수 있어요 · 비교 영상용) */
export const STEP_SHADOW = false; // 사용자 결정 (2026-11-29): 단계 완료는 핑크 무대 버전
/** 개발 미리보기에서만: 웹 localStorage 'pallo-dev-course' = '3/20' 이면 회차 완료 장면을 그 과로 (스크린샷용) */
const devCourse = (): { i: number; n: number } | undefined => {
  if (!__DEV__) return undefined;
  try {
    const m = /^(\d+)\/(\d+)$/.exec(globalThis.localStorage?.getItem('pallo-dev-course') ?? '');
    return m ? { i: Number(m[1]), n: Number(m[2]) } : undefined;
  } catch {
    return undefined;
  }
};

/** 회차 완료 장면의 진도 (개발용 덮어쓰기 → 결과의 과 번호 → 모르면 큰 장면) */
const courseOf = (r: CelebrateResult): { prog: SceneProgress; known: boolean } => {
  const c = devCourse() ?? (r.courseNo && r.courseTotal ? { i: r.courseNo, n: r.courseTotal } : undefined);
  // 과를 다 끝낸 화면은 하루의 끝 — 해 질 녘 · 밤 하늘 (구역 완료 아침 · 한낮 · 노을 다음)
  const tod = 0.9;
  return c ? { prog: { ...progressOf(c.i, c.n), tod }, known: true } : { prog: { ...FULL_SHOW, tod }, known: false };
};

/** 구역 완료 장면의 진도: 그 과 장면을 짧게, 구역만큼(예습 1/3 · 본학습 2/3) 한 칸 더 간 자리에서 */
const ZONE_STEP: Record<Stage, number> = { pre: 1 / 3, main: 2 / 3, post: 1 };
/**
 * 구역마다 하루 시간대 (사용자 결정 2026-12-01 · 구역끼리 한눈에 달라 보이게) — 완료 화면은 3번: 예습 아침 · 본학습 한낮 · 복습(= 과 완료) 밤.
 * 복습을 끝내면 보통 과 완료 화면이 대신 떠요. 앞 단계를 건너뛰어 과가 안 끝났을 때만 복습 완료가 따로 뜨는데, 그때도 과 완료와 같은 밤 하늘이에요.
 */
const ZONE_TOD: Record<Stage, number> = { pre: 0.04, main: 0.35, post: 0.9 };
const zoneProgOf = (r: CelebrateResult, base: SceneProgress): SceneProgress => {
  const { i, n } = base;
  const p = n > 1 ? Math.min(1, (i - 1 + ZONE_STEP[r.zone ?? 'pre']) / (n - 1)) : 0;
  return { i, n, p, short: true, tod: ZONE_TOD[r.zone ?? 'pre'] };
};

export const tierOf = (r: CelebrateResult): CelebrateTier => r.tier ?? (r.unitComplete ? 'session' : r.big ? 'zone' : 'step');

/** 단계 목록 → 지금 어디 바 (curId = 방금 끝낸 단계). note 는 바 아래 한 줄 뒤쪽 */
export function buildWhere(steps: readonly { id: string; stage: Stage }[], done: (id: string) => boolean, curId: string, note?: string, skipped?: (id: string) => boolean): CelebrateWhere {
  const order: Stage[] = ['pre', 'main', 'post'];
  const groups = order
    .map((stage) => {
      const list = steps.filter((s) => s.stage === stage);
      const cells = list.map((s): WhereCell => (s.id === curId ? 'now' : skipped?.(s.id) ? 'skip' : done(s.id) ? 'done' : 'todo'));
      return { stage, label: STAGE_KO[stage], cells, n: list.findIndex((s) => s.id === curId) + 1, len: list.length };
    })
    .filter((g) => g.len > 0);
  const cur = groups.find((g) => g.n > 0);
  return { groups: groups.map((g) => ({ label: g.label, cells: g.cells })), label: cur ? `${cur.label} ${cur.n}/${cur.len}` : '', note };
}

const YELLOW_POSES = [
  require('@/assets/characters/c-upright-yellow.png'),
  require('@/assets/characters/c-upright-yellow-flip.png'),
  require('@/assets/characters/c-tilted-yellow.png'),
  require('@/assets/characters/c-tilted-yellow-flip.png'),
];
const PURPLE_POSES = [require('@/assets/characters/c-upright-purple.png'), require('@/assets/characters/c-tilted-purple-flip.png')];
const MOVES = ['hop', 'twirl', 'boing', 'wiggle', 'flip', 'lean'] as const;
type Move = (typeof MOVES)[number];
const RISE = Easing.bezier(0.2, 0.9, 0.3, 1.3);
const CONFETTI = ['#FFE200', '#F28CB1', '#7FA7E8', '#5CBF8A', '#493087', '#FF7A59'];

/**
 * 무대 모양 (등급 · 구역마다). sub: 제목 아래 한 줄 색 (없으면 text) · label: 보상 이름 색 (없으면 dark 에 따라)
 * hero · move: 단계 완료 칸의 팔로로와 움직임 · scene: 회차 완료 장면
 */
type Look = { bg: string; text: string; light: string; purple: boolean; dark: boolean; sub?: string; label?: string; hero?: HeroKey; move?: StepMove; shadow?: boolean; scene?: SessionKind };
const ZONE_BG: Record<Stage, string> = { pre: Colors.yellow, main: '#F28CB1', post: '#9DC3EE' };
function lookOf(tier: CelebrateTier, r: CelebrateResult, prog: SceneProgress): Look {
  // 단계 완료: 크림 화면 안 무대 칸 — 칸은 그 레벨 교재 색, 팔로로 · 움직임도 레벨마다
  // 단계 완료: 크림 화면 위 가입 무대 카드 (StepStage) — 글자는 카드 아래 잉크색
  if (tier === 'step') return { bg: Colors.cream, text: Colors.ink, light: '#FFFFFF', purple: false, dark: false, label: '#3A3450' };
  if (tier === 'level') return { bg: '#2A1D52', text: Colors.yellow, light: Colors.yellow, purple: false, dark: true };
  // 회차 완료: 화면 전체가 레벨마다 다른 움직이는 장면 (글자 색은 장면 밝기에 맞춰요)
  if (tier === 'session') {
    const kind = sessionKindOf(r.lv, r.scene);
    const s = sessionLookOf(kind, prog.tod ?? prog.p);
    return { bg: s.bg, text: s.text, sub: s.sub, light: '#FFFFFF', purple: false, dark: s.dark, scene: kind };
  }
  // 구역 완료: 회차 장면을 짧게 — 그 레벨 탈것이 한 칸 나아가요 (조명 무대 대신 · 사용자 결정 2026-11-30)
  if (tier === 'zone' && !r.scene) {
    const kind = sessionKindOf(r.lv, false);
    const s = sessionLookOf(kind, prog.tod ?? prog.p);
    return { bg: s.bg, text: s.text, sub: s.sub, light: '#FFFFFF', purple: false, dark: s.dark, scene: kind };
  }
  const bg = ZONE_BG[r.zone ?? 'pre'];
  return { bg, text: Colors.ink, light: '#FFFFFF', purple: bg === Colors.yellow, dark: false };
}

/**
 * 완료(축하) 화면 — 무대 위 팔로 (docs 완료 화면 통일안 · 시안 3).
 * step: 크림 화면 안에 레벨 색 무대 칸 · zone / level: 화면 전체가 무대 · session: 화면 전체가 움직이는 장면. 글자(제목 · 한 줄 · 보상)는 무대 안 왼쪽 위 · 아래.
 * 맨 위 '지금 어디 바', 아래 집 아이콘 + [이어서 하기]. 팡파르. props 는 바꾸지 않아요(늘리기만).
 */
type CelebrateProps = {
  visible: boolean;
  result: CelebrateResult;
  onHome: () => void;
  onNext?: () => void;
  /** 다음 단계가 없을 때(과 · 회차 끝) [다음 과 보기] — 집 버튼과 함께 나와요 */
  onNextUnit?: () => void;
  /** 제목 아래 한 줄 (예: '다음은 본학습 · 지난주 단어') */
  sub?: string;
  /** [이어서 하기] 대신 쓸 글자 (장면 연습 완료: '기내 주문하러 가볼까요?') */
  nextLabel?: string;
  /** 집 버튼 읽어 주는 말 (상황 퀘스트는 '퀘스트 화면으로') */
  homeLabel?: string;
};

export function Celebrate({ visible, result, onHome, onNext, onNextUnit, sub: subProp, nextLabel: nextLabelProp, homeLabel = '홈으로' }: CelebrateProps) {
  const insets = useSafeAreaInsets();
  const tier = tierOf(result);
  const course = useMemo(() => {
    const c = courseOf(result);
    return tier === 'zone' ? { prog: zoneProgOf(result, c.prog), known: false } : c;
  }, [result, tier]);
  const look = lookOf(tier, result, course.prog);
  // 줌인은 '복습을 끝내서 회차(과)가 완료'됐을 때만 (사용자 결정 2026-12-01).
  // 복습만 끝나고 다른 구역이 남은 구역 완료 · 예습이나 본학습을 마지막으로 끝낸 회차 완료에는 줌인 없이.
  const zoomIn = tier === 'session' && result.zone === 'post';
  // 회차 완료 진도 '14/20회': 보상 줄의 포인트 옆에 (Lv.3 · 4 는 회)
  const unitWord = result.lv === 3 || result.lv === 4 ? '회' : '과';
  const courseLine = look.scene && look.scene !== 'plane' && course.known ? `${course.prog.i}/${course.prog.n}${unitWord}` : '';
  // 큰 축하: 5과마다 · 마지막 과 (진도를 모르는 회차 완료도 큰 축하). 나머지 회차 완료는 짧게 (약 1.5초 안에 다 자리 잡아요)
  const session = tier === 'session';
  const bigShow = session && !course.prog.short;
  // 구역 완료 장면도 짧게
  const quick = (session && course.prog.short) || (tier === 'zone' && !!look.scene);
  // 짧은 회차 완료는 글자 · 보상 · 버튼이 빨리 (0.12 · 0.26 · 0.38초)
  const D = quick ? { words: 120, rewards: 260, acts: 380 } : { words: 380, rewards: 650, acts: tier === 'step' ? scoreTimeline(result).end : 850 };
  // 단계 완료만 크림 화면 안 무대 칸 (지금 어디 바 없이) · 나머지는 화면 전체 + 지금 어디 바
  const full = tier !== 'step';
  const where = full ? result.where : undefined;
  const title = useMemo(() => {
    if (result.title) return result.title;
    const { correct, total } = result;
    if (!total) return '다 했어요!';
    return correct === total ? '완벽해요!' : correct >= Math.ceil(total / 2) ? '좋아요!' : '괜찮아요!';
    // 화면이 뜰 때 한 번만 정해요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // 구역 · 과 · 레벨 완료 제목: '예습 완료!' · '2과 완료!' 대신 매번 다른 응원 (사용자 결정 2026-12-01) — 화면이 뜰 때 한 번 골라요
  // 큰 제목 높이 (장면 위 여백 · 두 줄이면 더 내려요)
  const [titleH, setTitleH] = useState(0);
  const stageTitle = useMemo(() => {
    const lang: TitleLang = isJaLevel(result.lv ?? 0) ? 'ja' : 'en';
    const stage: TitleStage = tier === 'level' ? 'level' : tier === 'session' ? 'done' : result.zone === 'main' ? 'mid' : result.zone === 'post' ? 'done' : 'start';
    return pickOne(STAGE_TITLES[lang][stage]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // 단계 완료 무대의 분홍 한마디 ('HELLO,' 자리)
  // 맞힌 비율 구간마다 다른 말 중 하나 · 화면이 뜰 때 한 번만 골라요
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cheer = useMemo(() => cheerOf(result.correct, result.total), [visible]);
  // 제목 아래 설명 줄은 없어요 (사용자 결정 2026-12-01)

  useEffect(() => {
    if (!visible) return;
    // 단계 완료는 짧은 종소리, 구역 · 회차 · 레벨 완료(장면)는 조금 긴 종소리 — 요란하지 않게 (사용자 요청 2026-12-01 · scripts/sfx/soft-celebrate-sfx.py)
    // 장면 효과음(로켓 불 · 버너 …)은 장면이 따로 울려요 — 그대로 둬요
    sfx(tier === 'step' ? 'fanfare' : 'celebrate');
    haptic(quick ? 'select' : 'success');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, quick]);

  // 버튼 규칙: 다음 단계가 있으면 집 + [이어서 하기], 과 · 회차를 다 끝냈으면 집 + [다음 과 보기]
  // 회차 완료는 늘 집 + [다음 과 보기] (다음 과로 가는 길을 안 줬으면 집으로)
  const unitEnd = session && !result.scene;
  const nextLabel = onNext ? (nextLabelProp ?? '이어서 하기') : onNextUnit || unitEnd ? (unitWord === '회' ? '다음 회차 보기' : '다음 과 보기') : '계속하기';
  const go = onNext ?? onNextUnit ?? (unitEnd ? onHome : undefined);
  const nextBg = full && look.bg === Colors.yellow ? Colors.white : Colors.yellow;
  const [nextW, setNextW] = useState(0);
  const [ptsW, setPtsW] = useState(0);

  return (
    <LayerModal visible={visible} animationType="fade" onRequestClose={onHome} statusBarTranslucent>
      {/* testID: 화면 검사(scripts/qa play-lessons)가 축하 화면을 알아봐요 — 아래 문제 화면(진도 · 개발용 버튼)은 그대로 깔려 있어서 */}
      <View testID="celebrate" style={StyleSheet.flatten([styles.root, { backgroundColor: full ? look.bg : Colors.cream, paddingTop: 16 + insets.top, paddingBottom: FOOT.bottom + insets.bottom }])}>
        {/* 회차 완료 장면: 화면 전체 뒤에. 위(바 · 제목 · 한 줄)와 아래(보상 · 버튼)는 비워 두고 그 사이에 주인공을 놓아요 */}
        {look.scene ? <SessionScene kind={look.scene} prog={course.prog} zoom={zoomIn} top={insets.top + (where ? 60 : 16) + (titleH ? 18 + titleH + 16 : 92)} bottom={insets.bottom + FOOT.bottom + 59 + 12 + 72} /> : null}
        {/* 장면 아래쪽에 옅은 안개: 보상 숫자 · 버튼 뒤의 마을 · 구름이 흐려져 글자가 또렷해요 (판 대신 · 사용자 요청 2026-12-01) */}
        {look.scene ? <BottomVeil dark={look.dark} height={insets.bottom + FOOT.bottom + 59 + 12 + 72 + 70} /> : null}
        {/* 회차 완료 위 진도 바는 반투명 (장면이 주인공이에요) */}
        {where ? (
          <View style={look.scene ? styles.whereFaint : undefined}>
            <WhereBar where={where} dark={look.dark} nowColor={look.bg === Colors.yellow ? Colors.white : Colors.yellow} />
          </View>
        ) : null}
        {tier === 'step' ? (
          <View style={styles.stepCol}>
            <StepStage greet={cheer} />
            <StepScore result={result} title={title} note={subProp ?? result.sub} />
          </View>
        ) : (
          <StageView tier={tier} look={look} full={full} topInset={16 + insets.top}>
            {/* 제목: 가입 무대 'HELLO, 서현!' 처럼 분홍 포스터 한마디 + 큰 굵은 제목 (사용자 결정 2026-12-01 · 아래 설명 줄 없이) */}
            <Rise delay={D.words} style={styles.words}>
              {/* 제목 높이를 재서 장면 위 여백으로 (두 줄 제목이 깃발 줄 · 장면에 가리던 문제 · 2026-12-02) */}
              <View onLayout={(e) => setTitleH(Math.round(e.nativeEvent.layout.height))}>
                <StageTitle kicker={kickerOf(tier, result.zone)} title={stageTitle} color={look.text} outline={!!look.scene && !look.dark} />
              </View>
            </Rise>
            <Rise delay={D.rewards} style={styles.rewards}>
              <Rewards result={result} look={look} quick={quick} course={courseLine} />
            </Rise>
          </StageView>
        )}
        {/* 큰 축하(5과마다 · 마지막 과)만 화면 가득 색종이 */}
        {bigShow ? <Confetti big /> : null}
        <Rise delay={D.acts} style={styles.acts}>
          {go ? (
            <Pressable
              onPress={() => {
                sfx('back');
                onHome();
              }}
              accessibilityRole="button"
              accessibilityLabel={homeLabel}>
              {({ pressed }) => (
                <View style={StyleSheet.flatten([styles.home, pressed && styles.down])}>
                  <HomeIcon />
                </View>
              )}
            </Pressable>
          ) : null}
          <Nudge style={styles.flex}>
            <Pressable
              onPress={() => {
                sfx('big');
                (go ?? onHome)();
              }}
              accessibilityRole="button"
              accessibilityLabel={nextLabel}>
              {({ pressed }) => (
                <View style={StyleSheet.flatten([styles.next, { backgroundColor: nextBg }, pressed && styles.down])} onLayout={(e) => setNextW(e.nativeEvent.layout.width)}>
                  {/* 긴 퀘스트 이름도 '…' 없이 한 줄에: 버튼 안 남은 너비에 맞춰 글자를 줄여요 (웹은 adjustsFontSizeToFit 이 안 돼서 재서 맞춰요) */}
                  <NextText label={nextLabel} room={nextW - NEXT_PAD - (ptsW ? ptsW + NEXT_GAP : 0)} />
                  {onNext && result.nextPoints ? (
                    <View style={styles.nextPts} onLayout={(e) => setPtsW(e.nativeEvent.layout.width)}>
                      <PText style={styles.nextPtsText} color={Colors.yellow}>
                        +{result.nextPoints}P
                      </PText>
                    </View>
                  ) : null}
                </View>
              )}
            </Pressable>
          </Nudge>
        </Rise>
      </View>
    </LayerModal>
  );
}

/**
 * 단계 안 결과 화면의 무대 칸 (축하 ① 단계 완료와 같은 모양 · 배경은 민트).
 * 조명 · 분홍 바닥 · 팔로 통통 + 왼쪽 위 제목(점수) · 한 줄. 숫자 칸(MarkStats)은 칸 아래에 따로 둬요.
 */
export function StageCard({ title, sub, height = 300, bg = '#CDEBD0' }: { title: string; sub?: string; height?: number; bg?: string }) {
  const look: Look = { bg, text: Colors.ink, light: '#FFFFFF', purple: false, dark: false };
  return (
    <View style={{ height, alignSelf: 'stretch' }}>
      <StageView tier="step" look={look} full={false} topInset={0}>
        <Rise delay={200} style={styles.words}>
          <HlTitle style={styles.title} color={look.text} delay={350}>
            {title}
          </HlTitle>
          {sub ? (
            <PText style={styles.sub} color={look.text}>
              {sub}
            </PText>
          ) : null}
        </Rise>
      </StageView>
    </View>
  );
}

/**
 * 지금 어디 바: 구역마다 이름 + 단계 칸 (끝냄 · 지금 · 안 함 · 건너뜀).
 * 장면 위에서 튀지 않게 반투명으로 — 칸은 옅은 흰색 / 잉크로 채우고 테두리도 얇고 옅게, 이름은 조금 흐리게. 지금 칸만 또렷하게(노랑 · 노랑 무대에선 흰색).
 */
function WhereBar({ where, dark, nowColor }: { where: CelebrateWhere; dark: boolean; nowColor: string }) {
  const line = dark ? 'rgba(255,255,255,0.9)' : 'rgba(30,26,43,0.85)';
  const subC = dark ? 'rgba(255,255,255,0.62)' : 'rgba(30,26,43,0.55)';
  const border = dark ? 'rgba(255,255,255,0.4)' : 'rgba(30,26,43,0.28)';
  const fill: Record<WhereCell, string> = {
    done: dark ? 'rgba(255,255,255,0.55)' : 'rgba(30,26,43,0.38)',
    now: nowColor,
    skip: dark ? 'rgba(255,255,255,0.28)' : 'rgba(30,26,43,0.18)',
    todo: dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.3)',
  };
  return (
    <View style={styles.where} accessibilityLabel={`지금 위치 ${where.label}${where.note ? ` · ${where.note}` : ''}`}>
      <View style={styles.whereRow}>
        {where.groups.map((g) => (
          <View key={g.label} style={[styles.whereGroup, { flex: g.cells.length }]}>
            <PText style={styles.whereName} color={subC} numberOfLines={1}>
              {g.label}
            </PText>
            <View style={styles.whereCells}>
              {g.cells.map((c, i) => (
                <View
                  key={i}
                  style={[
                    styles.whereCell,
                    { borderColor: c === 'now' ? line : border, backgroundColor: fill[c] },
                  ]}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
      {where.label ? (
        <PText style={styles.whereLabel} color={line} numberOfLines={1}>
          {where.label}
          {where.note ? <PText style={styles.whereNote} color={subC}>{` · ${where.note}`}</PText> : null}
        </PText>
      ) : null}
    </View>
  );
}

type ScoreRowKey = 'fast' | 'pt' | 'goal' | 'sp';
/** 단계 완료 점수 줄 목록 (빠른 답 · 포인트 · 오늘 목표 · 스파크 — 있는 것만. 스파크는 오늘 목표 · 7일 연속을 채운 단계에서만) */
const scoreRowsOf = (r: CelebrateResult) =>
  [r.timed ? 'fast' : '', r.points ? 'pt' : '', r.goalTotal ? 'goal' : '', r.sparks ? 'sp' : ''].filter((k): k is ScoreRowKey => k !== '');

/**
 * 단계 완료 점수가 한 줄씩 써지는 시간표 (ms · 화면이 뜬 때부터). 무대 팔로로가 통 뛴 뒤에 시작해요.
 * 제목 → 큰 점수가 0부터 차오름 → '맞혔어요' → 굵은 선이 쓱 → 줄마다 하나씩 (값이 차오르며 틱) → 버튼.
 */
function scoreTimeline(r: CelebrateResult) {
  const title = 450;
  const count = title + 150;
  // 맞힌 수를 1부터 하나씩 (한 칸 70ms · 많아도 0.7초 안에)
  const countStep = r.correct > 0 ? Math.min(70, 700 / r.correct) : 0;
  const countDur = r.total ? Math.round(countStep * Math.max(0, r.correct - 1)) : 0;
  const scored = count + countDur;
  const rule = scored + 80;
  const rowAt = (i: number) => rule + 180 + i * 280;
  const n = scoreRowsOf(r).length;
  return { title, count, countStep, countDur, scored, rule, rowAt, end: n ? rowAt(n - 1) + 380 : rule + 200 };
}

/** 다음 버튼 안쪽 여백(22 × 2) + 테두리(2.5 × 2) · 글자와 +P 사이 (styles.next) */
const NEXT_PAD = 22 * 2 + STUDY_BTN.border * 2;
const NEXT_GAP = 8;
/** 다음 버튼 글자를 이보다 작게는 줄이지 않아요 */
const NEXT_MIN = 0.7;

/** 다음 버튼 글자: 한 줄 · 남은 너비(room)보다 길면 글자를 줄여요 (본래 너비는 안 보이는 글자로 재요) */
function NextText({ label, room }: { label: string; room: number }) {
  const [natural, setNatural] = useState(0);
  // 글꼴을 비율대로 줄여도 너비가 딱 비례하지 않아서 4% 여유 (ui/fit-text 와 같아요)
  const scale = room > 0 && natural > room ? Math.max(NEXT_MIN, (room / natural) * 0.96) : 1;
  return (
    <View style={styles.nextTextBox}>
      <PText style={StyleSheet.flatten([styles.nextText, scale < 1 && { fontSize: styles.nextText.fontSize * scale }])} numberOfLines={1}>
        {label}
      </PText>
      <View style={styles.nextMeasure} pointerEvents="none" aria-hidden>
        <PText style={styles.nextText} numberOfLines={1} onLayout={(e) => setNatural(e.nativeEvent.layout.width)}>
          {label}
        </PText>
      </View>
    </View>
  );
}

/**
 * 결과 화면 머리 (상황 맵 롤플레이 · 퀴즈 결과): 단계 완료 점수(StepScore)와 같은 모양 —
 * 형광펜 작은 제목 → '3/5 맞혔어요' 크게 → 굵은 선. 줄 목록은 부르는 쪽이 선 아래에 이어 붙여요.
 */
export function ScoreHead({ title, right, total, note, style }: { title: string; right: number; total: number; note?: string; style?: StyleProp<ViewStyle> }) {
  const title0 = 150;
  const count = title0 + 150;
  const step = right > 0 ? Math.min(70, 700 / right) : 0;
  const scored = count + Math.round(step * Math.max(0, right - 1));
  const n = useStepCount(right, count, step);
  useSceneSound(total ? [['count-end', scored] as const] : []);
  return (
    <View style={style}>
      <Rise delay={title0}>
        <HlTitle style={styles.scoreEye} color="#6B6478" delay={title0 + 150} thin>
          {title}
        </HlTitle>
      </Rise>
      <View style={styles.scoreBig} accessible accessibilityLabel={`${total}개 중 ${right}개 맞혔어요`}>
        <Rise delay={count - 100}>
          <PText style={styles.scoreNum} color={Colors.ink}>
            {n}/{total}
          </PText>
        </Rise>
        <Rise delay={scored} style={styles.scoreSayBox}>
          <PText style={styles.scoreSay} color="#3A3450">
            맞혔어요
          </PText>
        </Rise>
      </View>
      {note ? (
        <Rise delay={scored}>
          <PText style={[styles.sub, styles.headNote]} color={Colors.ink}>
            {note}
          </PText>
        </Rise>
      ) : null}
      <Draw delay={scored + 80} style={[styles.scoreRule, styles.headRule]} />
    </View>
  );
}

/**
 * 단계 완료 점수 (시안 B · 사용자 결정 2026-11-30): 작은 제목 → 맞힌 수 크게 '6/9 맞혔어요' → 굵은 선 아래 줄 목록(빠른 답 · 포인트 · 오늘 목표).
 * 한꺼번에 보이지 않고 애니메이션처럼 차례로 써져요 (scoreTimeline). 점수가 없는 단계는 제목을 크게. 포인트만 노란 형광펜.
 */
function StepScore({ result, title, note }: { result: CelebrateResult; title: string; note?: string }) {
  const T = scoreTimeline(result);
  const keys = scoreRowsOf(result);
  const gd = Math.min(result.goalDone, result.goalTotal);
  const right = useStepCount(result.correct, T.count, T.countStep);
  const at = (k: ScoreRowKey) => T.rowAt(keys.indexOf(k));
  const fast = useCount(result.fast ?? 0, at('fast') + 80, 280);
  const pts = useCount(result.points, at('pt') + 80, 320);
  const goal = useCount(gd, at('goal') + 80, 280);
  const sp = useCount(result.sparks ?? 0, at('sp') + 150, 450);
  // 틱 소리: 점수가 다 차면 높게 한 번, 줄마다 한 번씩
  useSceneSound([...(result.total ? [['count-end', T.scored] as const] : []), ...keys.map((_, i) => [countNote(i), T.rowAt(i) + 120] as const)]);
  const rows = keys.map((k, i) => {
    const delay = T.rowAt(i);
    if (k === 'fast') return { k, delay, label: '빠른 답', value: `${fast}/${result.timed}`, full: `${result.fast ?? 0}/${result.timed}` };
    if (k === 'pt') return { k, delay, label: '포인트', value: `+${pts}P`, full: `+${result.points}P`, mark: true };
    if (k === 'sp') return { k, delay, label: '스파크', value: `+${sp}`, full: `+${result.sparks}` };
    const done = gd >= result.goalTotal;
        // 몇 개 중 몇 개인지 늘 보여요 — 다 채우면 '2/2 달성!' (사용자 결정 2026-12-03)
    return { k, delay, label: '오늘 목표', value: done && goal >= gd ? `${gd}/${result.goalTotal} 달성!` : `${goal}/${result.goalTotal}`, full: done ? `${gd}/${result.goalTotal} 달성` : `${gd}/${result.goalTotal}` };
  });
  return (
    <View>
      {result.total ? (
        <>
          <Rise delay={T.title}>
            <HlTitle style={styles.scoreEye} color="#6B6478" delay={T.title + 150} thin>
              {title}
            </HlTitle>
          </Rise>
          <View style={styles.scoreBig} accessible accessibilityLabel={`${result.total}문제 중 ${result.correct}개 맞혔어요`}>
            <Rise delay={T.count - 100}>
              <PText style={styles.scoreNum} color={Colors.ink}>
                {right}/{result.total}
              </PText>
            </Rise>
            <Rise delay={T.scored} style={styles.scoreSayBox}>
              <PText style={styles.scoreSay} color="#3A3450">
                맞혔어요
              </PText>
            </Rise>
          </View>
        </>
      ) : (
        <Rise delay={T.title}>
          <HlTitle style={styles.stepTitle} color={Colors.ink} delay={T.title + 150}>
            {title}
          </HlTitle>
        </Rise>
      )}
      {note ? (
        <Rise delay={T.scored}>
          <PText style={styles.sub} color={Colors.ink}>
            {note}
          </PText>
        </Rise>
      ) : null}
      {rows.length ? (
        <View style={styles.scoreList}>
          <Draw delay={T.rule} style={styles.scoreRule} />
          {rows.map((r) => (
            <Rise key={r.k} delay={r.delay}>
              <View style={styles.scoreRow} accessible accessibilityLabel={`${r.label} ${r.full}`}>
                <PText style={styles.scoreLabel} color={Colors.ink}>
                  {r.label}
                </PText>
                <View>
                  {r.mark ? <Sweep delay={r.delay + 260} color={Colors.yellow} /> : null}
                  <PText style={styles.scoreVal} color={Colors.ink}>
                    {r.value}
                  </PText>
                </View>
              </View>
            </Rise>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** 선이 왼쪽에서 오른쪽으로 쓱 그어져요 */
function Draw({ delay, style }: { delay: number; style: object | object[] }) {
  const still = useReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.set(withDelay(delay, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })));
  }, [still, delay, p]);
  const a = useAnimatedStyle(() => ({ transform: [{ scaleX: p.get() }] }));
  return <Animated.View style={[style, a]} />;
}

/** 보상 줄 (형광펜 밑줄): 숫자 아래 굵은 색 밑줄 + 작은 이름. 포인트만 노랑 밑줄로 강조 */
function Rewards({ result, look, quick = false, course }: { result: CelebrateResult; look: Look; quick?: boolean; course?: string }) {
  const gd = Math.min(result.goalDone, result.goalTotal);
  const full = result.goalTotal > 0 && gd >= result.goalTotal;
  const numC = look.dark ? Colors.white : Colors.ink;
  const subC = look.label ?? (look.dark ? '#C9BDF0' : '#3A3450');
  const hi = look.dark ? 'rgba(255,226,0,0.5)' : look.bg === Colors.yellow ? Colors.white : Colors.yellow;
  const soft = look.dark ? 'rgba(255,255,255,0.22)' : 'rgba(30,26,43,0.14)';
  // 어두운 장면: 아래쪽이 밝은 구름 · 빛일 때도 흰 글자가 읽히게 옅은 그림자
  const shade = look.dark ? styles.markShade : undefined;
  // 숫자는 0부터 차오르고, 오늘 목표는 다 차면 '2/2 달성!'으로 바뀌어요
  // 짧은 회차 완료는 숫자도 빨리 (1.1초 안에 끝나요)
  const pts = useCount(result.points, quick ? 320 : 900, quick ? 450 : 800);
  const goal = useCount(gd, quick ? 420 : 1150, quick ? 350 : 600);
  const items: { k: string; num: string; label: string; mark: string; a11y: string }[] = [];
  if (result.points) items.push({ k: 'pt', num: `+${pts}P`, label: '포인트', mark: hi, a11y: `포인트 ${result.points}` });
  // 회차 완료: 포인트 옆에 이 레벨 진도 ('14/20회')
  if (course) items.push({ k: 'cs', num: course, label: '진도', mark: soft, a11y: `이 레벨 진도 ${course}` });
  if (result.goalTotal) items.push({ k: 'gl', num: full && goal >= gd ? `${gd}/${result.goalTotal} 달성!` : `${goal}/${result.goalTotal}`, label: '오늘 목표', mark: soft, a11y: `오늘 목표 ${gd}/${result.goalTotal}` });
  if (result.sparks) items.push({ k: 'sp', num: `+${result.sparks}`, label: '스파크', mark: soft, a11y: `받은 스파크 ${result.sparks}` });
  if (result.badge) items.push({ k: 'bd', num: result.badge.replace(/\s*배지$/, ''), label: '배지', mark: soft, a11y: result.badge });
  return (
    <View style={styles.marks}>
      {items.map((it, i) => (
        <View key={it.k} style={styles.markItem} accessibilityLabel={it.a11y}>
          <View>
            <Sweep delay={(quick ? 300 : 850) + i * (quick ? 90 : 180)} color={it.mark} />
            <PText style={StyleSheet.flatten([styles.markNum, shade])} color={numC}>
              {it.num}
            </PText>
          </View>
          <PText style={StyleSheet.flatten([styles.markLabel, shade])} color={subC}>
            {it.label}
          </PText>
        </View>
      ))}
    </View>
  );
}

/** 장면 아래쪽 안개 (위는 투명 → 보상 줄 높이부터 진하게) — 밝은 장면은 크림빛, 어두운 장면은 밤하늘빛 */
function BottomVeil({ dark, height }: { dark: boolean; height: number }) {
  const c = dark ? '#1E1A2B' : '#FBF7EE';
  return (
    <View style={[styles.veil, { height }]} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="celVeil" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c} stopOpacity={0} />
            <Stop offset="0.38" stopColor={c} stopOpacity={dark ? 0.55 : 0.62} />
            <Stop offset="0.7" stopColor={c} stopOpacity={dark ? 0.78 : 0.86} />
            <Stop offset="1" stopColor={c} stopOpacity={dark ? 0.86 : 0.94} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#celVeil)" />
      </Svg>
    </View>
  );
}

/** 형광펜 밑줄이 왼쪽에서 오른쪽으로 쓱 그어져요 */
function Sweep({ delay, color }: { delay: number; color: string }) {
  const still = useReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.set(withDelay(delay, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })));
  }, [still, delay, p]);
  const a = useAnimatedStyle(() => ({ transform: [{ scaleX: p.get() }] }));
  return <Animated.View style={[styles.markLine, { backgroundColor: color }, a]} />;
}

/** 점수 · 보상 줄 소리: 한 음씩 올라가요 (도 · 미 · 솔 · 라 · 높은 도에서 멈춰요) */
const countNote = (i: number): Sfx => `count-${Math.min(4, Math.max(0, i))}` as Sfx;

/** 1부터 한 칸씩 같은 빠르기로 세어 올려요 (step ms 마다 1 · 칸마다 틱) — 숫자 하나하나가 보여요 */
function useStepCount(to: number, delay: number, step: number) {
  const still = useReducedMotion();
  const [n, setN] = useState(Math.min(1, to));
  useEffect(() => {
    if (still || to <= 1) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let k = 2; k <= to; k++) {
      timers.push(
        setTimeout(() => {
          setN(k);
          // 마지막 칸은 높은 틱(점수 다 참)이 따로 울려요
          if (k < to) sfx(countNote(k - 2));
        }, delay + step * (k - 1)),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [to, delay, step, still]);
  return still ? to : n;
}

/** 0부터 숫자를 세어 올려요 (delay 뒤 dur 동안 · 끝으로 갈수록 천천히) */
function useCount(to: number, delay: number, dur: number) {
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still || !to) return;
    let raf = 0;
    const t0 = Date.now() + delay;
    const step = () => {
      const k = Math.min(1, Math.max(0, (Date.now() - t0) / dur));
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, dur, still]);
  return still || !to ? to : n;
}

/**
 * 무대: 조명(위에서 바닥까지 · 아래로 옅어짐) + 바닥(칸 안은 분홍 타원 · 화면 전체는 빛 웅덩이 · 레벨은 흰 발판 3개) + 팔로.
 * step 은 테두리 있는 칸, 그 밖은 화면 전체(조명은 화면 맨 위부터).
 */
function StageView({ tier, look, full, topInset, children }: { tier: CelebrateTier; look: Look; full: boolean; topInset: number; children: ReactNode }) {
  // 회차 완료는 장면(SessionScene)이 화면 전체에 그려져 있어요 — 여기선 글자만
  if (look.scene) return <View style={styles.stage}>{children}</View>;
  return <StageBox tier={tier} look={look} full={full} topInset={topInset}>{children}</StageBox>;
}

function StageBox({ tier, look, full, topInset, children }: { tier: CelebrateTier; look: Look; full: boolean; topInset: number; children: ReactNode }) {
  const [box, setBox] = useState<{ w: number; h: number; y: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height, y } = e.nativeEvent.layout;
    setBox({ w: width, h: height, y });
  };
  const floorY = box ? box.h * (full ? 0.74 : 0.8) : 0;
  // 화면 전체 무대는 조명을 화면 맨 위(바 위)부터 그려요
  const lightTop = full && box ? -(box.y + topInset) : 0;
  const lw = box ? box.w * 0.84 : 0;
  // 조명은 무대 아래까지 내려와 점점 사라져요 (바닥에서 뚝 끊기지 않게 · 사용자 결정 2026-11-30)
  const lh = floorY - lightTop + (box ? box.h * 0.09 : 0);
  const fadeAt = box ? (floorY - lightTop) / lh : 1;
  const charW = box ? Math.min(box.w * (tier === 'level' ? 0.3 : 0.46), 190) : 0;
  return (
    <View style={[styles.stage, !full && [styles.stageCard, { backgroundColor: look.bg }]]} onLayout={onLayout}>
      {box ? (
        <>
          <SpotLight sway={!full} style={{ position: 'absolute', left: (box.w - lw) / 2, top: lightTop, width: lw, height: lh }}>
          <Svg pointerEvents="none" width={lw} height={lh} viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="stageLight" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={look.light} stopOpacity={0.6} />
                <Stop offset={fadeAt * 0.8} stopColor={look.light} stopOpacity={0.16} />
                <Stop offset={fadeAt} stopColor={look.light} stopOpacity={0.08} />
                <Stop offset="1" stopColor={look.light} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Polygon points="38,0 62,0 100,100 0,100" fill="url(#stageLight)" />
          </Svg>
          </SpotLight>
          {tier === 'level' ? (
            <Pills box={box} floorY={floorY} />
          ) : (
            // 그림자 버전 단계 완료 칸은 분홍 무대 없이 (팔로로 그림자가 바닥이 돼요)
            look.shadow && !full ? null : <Floor look={look} box={box} floorY={floorY} card={!full} />
          )}
          {tier === 'level' ? <Confetti big /> : tier === 'zone' ? <Confetti big={false} /> : null}
          <Performer tier={tier} look={look} box={box} floorY={floorY} charW={charW} />
        </>
      ) : null}
      {children}
    </View>
  );
}

/** 무대 바닥: 칸 안 무대(단계 완료)는 분홍 타원 · 화면 전체 무대는 빛 웅덩이(조명이 바닥에 닿은 둥근 빛 + 발밑 그림자) */
function Floor({ look, box, floorY, card }: { look: Look; box: { w: number; h: number }; floorY: number; card: boolean }) {
  const W = box.w;
  const eh = box.h * 0.055;
  if (card)
    return (
      <Svg pointerEvents="none" style={{ position: 'absolute', left: W * 0.09, top: floorY - eh }} width={W * 0.82} height={eh * 2}>
        <Ellipse cx={W * 0.41} cy={eh} rx={W * 0.41 - 1.5} ry={eh - 1.5} fill="#D0798E" stroke={Colors.ink} strokeWidth={2.5} />
      </Svg>
    );
  return (
    <Svg pointerEvents="none" style={{ position: 'absolute', left: 0, top: floorY - eh * 1.6 }} width={W} height={eh * 3.2}>
      <Ellipse cx={W / 2} cy={eh * 1.6} rx={W * 0.42} ry={eh * 1.4} fill={look.light} fillOpacity={0.28} />
      <Ellipse cx={W / 2} cy={eh * 1.6} rx={W * 0.2} ry={eh * 0.55} fill={Colors.ink} fillOpacity={0.22} />
    </Svg>
  );
}

/** 조명: 탁 켜진 뒤(0.5초) 숨 쉬듯 살짝 밝아졌다 어두워져요. sway 면 닉네임 무대 조명처럼 위를 축으로 천천히 좌우로 (2.8초) */
function SpotLight({ style, sway = false, children }: { style: ViewStyle; sway?: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const on = useSharedValue(still ? 1 : 0);
  const pulse = useSharedValue(0);
  const swing = useSharedValue(0.5);
  useEffect(() => {
    if (still) return;
    on.set(withDelay(120, withSequence(withTiming(0.55, { duration: 90 }), withTiming(0.25, { duration: 90 }), withTiming(1, { duration: 320 }))));
    pulse.set(withDelay(900, withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true)));
    if (sway) swing.set(withRepeat(withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.ease) }), -1, true));
    return () => {
      cancelAnimation(on);
      cancelAnimation(pulse);
      cancelAnimation(swing);
    };
  }, [still, sway, on, pulse, swing]);
  const a = useAnimatedStyle(() => ({ opacity: on.get() * (1 - 0.18 * pulse.get()), transform: [{ rotate: `${-3 + 6 * swing.get()}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[style, styles.topOrigin, a]}>
      {children}
    </Animated.View>
  );
}

/** 레벨 완료의 흰 발판 3개 (지금 타임어택 결과의 발판) */
function Pills({ box, floorY }: { box: { w: number; h: number }; floorY: number }) {
  const pw = box.w * 0.24;
  return (
    <>
      {[0.06, 0.38, 0.7].map((x) => (
        <View key={x} pointerEvents="none" style={[styles.pill, { left: box.w * x, top: floorY - 9, width: pw }]} />
      ))}
    </>
  );
}

/** 팔로: step 은 레벨마다 다른 팔로로 · 움직임(StepHero) · zone 은 춤 · level 은 발판 사이를 뛰어다녀요 */
function Performer({ tier, look, box, floorY, charW }: { tier: CelebrateTier; look: Look; box: { w: number; h: number }; floorY: number; charW: number }) {
  const still = useReducedMotion();
  const poses = look.purple ? PURPLE_POSES : YELLOW_POSES;
  const left = (box.w - charW) / 2;
  if (tier === 'step') {
    const hero = look.hero ?? 'upright';
    return <StepHero hero={hero} move={look.move ?? 'drop'} burst={!!look.move} shadow={!!look.shadow} floorY={floorY} left={left} top={floorY - charW * HERO[hero].ratio + 4} w={charW} />;
  }
  const charH = charW * 0.72;
  const top = floorY - charH + (tier === 'level' ? -4 : 4);
  if (tier === 'level') return <Hopper src={poses[0]} left={left} top={top} w={charW} h={charH} span={box.w * 0.32} still={still} />;
  return <DanceFloor poses={poses} left={left} top={top} w={charW} h={charH} still={still} />;
}

const BOB_EASE = Easing.bezierFn(0.42, 0, 0.58, 1);

/** 발판 세 개 사이를 왼쪽 → 가운데 → 오른쪽 → 돌아서 다시 (3.2초) */
function Hopper({ src, left, top, w, h, span, still }: { src: number; left: number; top: number; w: number; h: number; span: number; still: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    p.set(withRepeat(withTiming(1, { duration: 3200, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(p);
  }, [still, p]);
  const a = useAnimatedStyle(() => {
    const t = p.get();
    const S = [0, 6, 14, 22, 28, 36, 44, 50, 58, 66, 72, 80, 88, 100];
    const x = kfc(t, S, [-1, -1, -0.5, 0, 0, 0.5, 1, 1, 0.5, 0, 0, -0.5, -1, -1].map((v) => v * span), BOB_EASE);
    const y = kfc(t, S, [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0].map((v) => v * h * 0.5), BOB_EASE);
    const face = t < 0.47 ? 1 : -1;
    return { transform: [{ translateX: x }, { translateY: y }, { scaleX: face }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.performer, { left, top, width: w, height: h }, still ? null : a]}>
      <Image source={src} style={styles.fill} contentFit="contain" />
    </Animated.View>
  );
}

/** 통통 뛰며 0.95초마다 춤 동작 (구역 · 회차 완료) */
function DanceFloor({ poses, left, top, w, h, still }: { poses: number[]; left: number; top: number; w: number; h: number; still: boolean }) {
  const [pose, setPose] = useState(0);
  const [move, setMove] = useState<{ m: Move | 'in'; n: number }>({ m: 'in', n: 0 });
  const bounce = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    bounce.set(withDelay(800, withRepeat(withTiming(1, { duration: 500, easing: Easing.bezier(0.3, 0, 0.6, 1) }), -1, true)));
    let k = 0;
    let last: Move | '' = '';
    let iv: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      iv = setInterval(() => {
        let mv: Move = MOVES[k % MOVES.length];
        if (k >= MOVES.length) {
          do mv = pickOne([...MOVES]);
          while (mv === last);
        }
        last = mv;
        k += 1;
        if (k % 2 === 0) setPose(Math.floor(Math.random() * poses.length));
        setMove({ m: mv, n: k });
        if (mv === 'flip' || mv === 'twirl') sfx('hop');
      }, 950);
    }, 750);
    return () => {
      clearTimeout(start);
      clearInterval(iv);
      cancelAnimation(bounce);
    };
  }, [still, bounce, poses.length]);
  const hopStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -h * 0.18 * bounce.get() }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.performer, { left, top, width: w, height: h }, hopStyle]}>
      <Dancer move={move} src={poses[pose] ?? poses[0]} still={still} />
    </Animated.View>
  );
}

/** 춤 동작 하나 (프로토타입 celIn · dance · mvTwirl · mvFlip · mvWiggle · mvBoing · mvLean 키프레임) */
function Dancer({ move, src, still }: { move: { m: Move | 'in'; n: number }; src: number; still: boolean }) {
  const p = useSharedValue(still ? 1 : 0);
  const kind = useSharedValue<number>(0);
  useEffect(() => {
    if (still) return;
    const DUR: Record<Move | 'in', number> = { in: 800, hop: 600, twirl: 800, flip: 850, wiggle: 700, boing: 750, lean: 800 };
    kind.set(['in', ...MOVES].indexOf(move.m));
    p.set(0);
    // 시계는 선형으로 돌리고, 곡선은 danceStyle 에서 키프레임 구간마다 걸어요 (CSS 와 같게)
    p.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: DUR[move.m], easing: Easing.linear })));
  }, [move, still, p, kind]);
  const s = useAnimatedStyle(() => danceStyle(kind.get(), p.get()));
  return (
    <Animated.View style={[styles.charBox, s]}>
      <Image source={src} style={styles.fill} contentFit="contain" />
    </Animated.View>
  );
}

/** 동작마다 구간 곡선 (순서: in, ...MOVES — hop · twirl · flip · wiggle · boing · lean) */
const DANCE_EASE = [
  Easing.bezierFn(0.3, 1.5, 0.5, 1),
  Easing.bezierFn(0.3, 1.4, 0.5, 1),
  Easing.bezierFn(0.3, 1.2, 0.5, 1),
  Easing.bezierFn(0.3, 1.1, 0.5, 1),
  Easing.bezierFn(0.42, 0, 0.58, 1),
  Easing.bezierFn(0.3, 1.6, 0.5, 1),
  Easing.bezierFn(0.3, 1.4, 0.5, 1),
];

function danceStyle(kind: number, t: number) {
  'worklet';
  const pct = t;
  const e = DANCE_EASE[kind] ?? DANCE_EASE[0];
  const kf = (x: number, stops: number[], values: number[]) => kfc(x, stops, values, e);
  if (kind === 0) {
    // celIn: 아래에서 작게 튀어나와 위로 → 착지
    return {
      opacity: kf(pct, [0, 55, 100], [0, 1, 1]),
      transform: [{ translateY: kf(pct, [0, 55, 78, 100], [80, -34, 0, 0]) }, { scaleX: kf(pct, [0, 55, 78, 100], [0.3, 0.92, 1.12, 1]) }, { scaleY: kf(pct, [0, 55, 78, 100], [0.3, 1.12, 0.9, 1]) }],
    };
  }
  if (kind === 1) return { transform: [{ translateY: kf(pct, [0, 40, 100], [0, -20, 0]) }, { scaleX: kf(pct, [0, 40, 100], [1.1, 0.94, 1]) }, { scaleY: kf(pct, [0, 40, 100], [0.9, 1.08, 1]) }] };
  if (kind === 2)
    return {
      transform: [{ translateY: kf(pct, [0, 20, 60, 100], [0, 0, -46, 0]) }, { rotateY: `${kf(pct, [0, 20, 60, 100], [0, 0, 360, 360])}deg` }, { scaleX: kf(pct, [0, 20, 60], [1, 1.1, 1]) }, { scaleY: kf(pct, [0, 20, 60], [1, 0.88, 1]) }],
    };
  if (kind === 3)
    return {
      transform: [{ translateY: kf(pct, [0, 25, 55, 80, 100], [0, 0, -30, 0, 0]) }, { scaleX: kf(pct, [0, 25, 55, 80, 100], [1, 1.28, 0.82, 1.08, 1]) }, { scaleY: kf(pct, [0, 25, 55, 80, 100], [1, 0.7, 1.25, 0.92, 1]) }],
    };
  if (kind === 4) return { transform: [{ rotate: `${kf(pct, [0, 20, 40, 60, 80, 100], [0, -12, 11, -8, 5, 0])}deg` }] };
  if (kind === 5)
    return {
      transform: [
        { translateY: kf(pct, [0, 18, 60, 85, 100], [0, 6, -70, 0, 0]) },
        { rotate: `${kf(pct, [0, 18, 60, 85, 100], [0, 0, -300, -360, -360])}deg` },
        { scaleX: kf(pct, [0, 18, 60, 85, 100], [1, 1.12, 1, 1.08, 1]) },
        { scaleY: kf(pct, [0, 18, 60, 85, 100], [1, 0.86, 1, 0.9, 1]) },
      ],
    };
  return { transform: [{ translateX: kf(pct, [0, 35, 70, 100], [0, -26, 22, 0]) }, { rotate: `${kf(pct, [0, 35, 70, 100], [0, -14, 12, 0])}deg` }] };
}

type PieceDef = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string; dot: boolean };
const makePieces = (n: number, width: number, height: number): PieceDef[] =>
  Array.from({ length: n }, () => ({
    x: width / 2 + (Math.random() - 0.5) * 40,
    y: height * 0.42,
    vx: (Math.random() - 0.5) * 13,
    vy: -Math.random() * 15 - 6,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    w: 5 + Math.random() * 7,
    h: 3 + Math.random() * 4,
    c: CONFETTI[Math.floor(Math.random() * CONFETTI.length)],
    dot: Math.random() < 0.3,
  }));

/** 컨페티 (브랜드 6색 · 가운데에서 위로 터져 떨어져요 · 약 1.8초) */
function Confetti({ big }: { big: boolean }) {
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const t = useSharedValue(0);
  const [ps] = useState(() => makePieces(big ? 90 : 56, width, height));
  useEffect(() => {
    if (still) return;
    t.set(withTiming(110, { duration: 1830, easing: Easing.linear }));
  }, [still, t]);
  if (still) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {ps.map((p, i) => (
        <Piece key={i} p={p} t={t} />
      ))}
    </View>
  );
}

function Piece({ p, t }: { p: PieceDef; t: SharedValue<number> }) {
  const s = useAnimatedStyle(() => {
    const n = t.get();
    // 프로토타입: 매 프레임 vy += .9 (화면 2배) · vx *= .985
    const x = p.x + (p.vx * (1 - Math.pow(0.985, n))) / 0.015;
    const y = p.y + p.vy * n + 0.225 * n * n;
    return { opacity: n >= 110 ? 0 : 1, transform: [{ translateX: x - p.w / 2 }, { translateY: y - p.h / 2 }, { rotate: `${p.r + p.vr * n}rad` }] };
  });
  return <Animated.View style={[styles.piece, { width: p.dot ? p.h * 2 : p.w, height: p.dot ? p.h * 2 : p.h, borderRadius: p.dot ? p.h : 0, backgroundColor: p.c }, s]} />;
}

/** 아래에서 살짝 올라오며 나타나요 (.rise · 스프링) */
/**
 * 완료 제목 · 형광펜 쓱 (사용자 결정 2026-12-01 · 모든 완료 화면): 글자가 뜬 뒤 형광펜 띠가 글자 아래쪽에 왼쪽 → 오른쪽으로 그어져요.
 * 띠는 글자 뒤(아래 40%)에만 · thin 이면 얇게(작은 제목). 움직임 줄이기면 처음부터 그어진 채로.
 */
function HlTitle({ style, color, delay, thin = false, children }: { style: object; color: string; delay: number; thin?: boolean; children: string }) {
  const still = useReducedMotion();
  const [w, setW] = useState(0);
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still || !w) return;
    p.set(withDelay(delay, withTiming(1, { duration: 450, easing: Easing.bezier(0.3, 0, 0.2, 1) })));
  }, [still, w, delay, p]);
  const band = useAnimatedStyle(() => ({ width: (w + 10) * p.get() }));
  // 두 줄로 넘어가면 띠가 아랫줄 폭 전체에 깔려 어색해요 → 그때는 마지막 낱말에만 형광펜 (2026-12-02)
  const [multi, setMulti] = useState(false);
  const lh = (StyleSheet.flatten(style) as { lineHeight?: number }).lineHeight ?? 36;
  const bg = color === Colors.yellow ? '#F28CB1' : Colors.yellow;
  const cut = children.lastIndexOf(' ');
  return (
    <View
      style={hlStyles.wrap}
      onLayout={(e) => {
        setW(e.nativeEvent.layout.width);
        setMulti(e.nativeEvent.layout.height > lh * 1.5);
      }}>
      {/* 띠 색: 어두운 무대(노란 제목)엔 분홍 · 밝은 하늘(잉크 제목)엔 노랑 — 분홍 노을 하늘에서도 띠가 묻히지 않게 */}
      {multi ? null : <Animated.View style={[hlStyles.band, { backgroundColor: bg }, thin && hlStyles.bandThin, band]} />}
      <PText style={style} color={color} accessibilityRole="header">
        {multi && cut > 0 ? (
          <>
            {children.slice(0, cut + 1)}
            <PText style={[style, { backgroundColor: bg }]} color={color}>
              {children.slice(cut + 1)}
            </PText>
          </>
        ) : (
          children
        )}
      </PText>
    </View>
  );
}
const hlStyles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start' },
  band: { position: 'absolute', left: -5, bottom: '12%', height: '38%', borderRadius: 4 },
  bandThin: { height: '30%', bottom: '8%', opacity: 0.8 },
});

/**
 * 완료 제목 (구역 · 과 · 레벨 이름 없이 · 사용자 결정 2026-12-01): 공부하는 언어로 — 영어 교재는 영어만, 일본어는 일본어, 중국어는 중국어.
 * 위 분홍 한마디(NICE, · GREAT, · AMAZING,)는 늘 영어예요. {n} 자리에 멤버 닉네임이 들어가요 (없으면 그 부분 없이).
 * 처음 → 중간 → 다 끝냄으로 갈수록 더 큰 응원.
 */
type TitleLang = 'en' | 'ja' | 'zh';
type TitleStage = 'start' | 'mid' | 'done' | 'level';
const STAGE_TITLES: Record<TitleLang, Record<TitleStage, string[]>> = {
  en: {
    start: ['{n}, great start!', 'Off to a flying start, {n}!', 'Warm-up done, {n}!', 'Nice first step, {n}!', 'Ready to roll, {n}!', '{n}, you’re on fire!'],
    mid: ['Keep it up, {n}!', 'Halfway there, {n}!', '{n}, you’re getting better!', 'Look at you go, {n}!', 'Almost there, {n}!', 'Unstoppable, {n}!'],
    done: ['{n}, you did it!', 'What a finish, {n}!', 'Mission complete, {n}!', '{n}, you’re a star!', 'Take a bow, {n}!', 'You crushed it, {n}!'],
    level: ['Level up, {n}!', '{n}, you reached the top!', 'New level unlocked, {n}!'],
  },
  ja: {
    start: ['{n}さん、いいスタート！', 'じゅんびOK、{n}さん！', '{n}さん、ナイスな一歩！'],
    mid: ['{n}さん、その調子！', 'もう半分！{n}さん！', '{n}さん、どんどん上手に！'],
    done: ['{n}さん、やったね！', '{n}さん、おつかれさま！', 'かんぺき！{n}さん！'],
    level: ['{n}さん、レベルアップ！', '{n}さん、新しいレベルへ！'],
  },
  zh: {
    start: ['{n}，开局不错！', '{n}，准备好了！', '{n}，好的开始！'],
    mid: ['{n}，继续加油！', '{n}，已经一半了！', '{n}，越来越棒！'],
    done: ['{n}，你做到了！', '{n}，太棒了！', '{n}，完美收官！'],
    level: ['{n}，升级啦！', '{n}，新等级解锁！'],
  },
};
/** 닉네임 끼우기 — 이름이 없으면 '{n}, ' 같은 자리를 지워요 */
const fillName = (t: string, name: string) => (name ? t.replace('{n}', name) : t.replace(/\{n\}(さん)?[,，、]?\s*/, '').replace(/[,，、]\s*\{n\}(さん)?/, '').replace(/^\s*/, ''));

/** 제목 위 분홍 한마디 (가입 무대의 'HELLO,' 자리): 구역마다 점점 커지는 칭찬 */
const kickerOf = (tier: CelebrateTier, zone?: Stage) => (tier === 'level' ? 'BRAVO,' : tier === 'session' ? 'AMAZING,' : zone === 'main' ? 'GREAT,' : zone === 'post' ? 'AMAZING,' : 'NICE,');

/** 'HELLO, 서현!' 모양 제목: 분홍 Anton 한마디가 네온처럼 깜빡이며 켜지고, 아래 큰 굵은 제목 */
function StageTitle({ kicker, title, color, outline = false }: { kicker: string; title: string; color: string; /** 밝은 하늘 장면 위: 분홍 글자에 잉크 그림자 (파란 하늘에서 안 보여서 · 2026-12-02) */ outline?: boolean }) {
  const still = useReducedMotion();
  // 멤버 닉네임을 넣어요 ('Tammy, you did it!') — 닉네임이 없으면 응원만
  const name = useMe((m) => m.name).trim();
  const line = fillName(title, name);
  // 분홍 한마디만 소리로 ('GREAT,' → 'Great!' · 닉네임 들어간 제목은 안 읽어요 · 축하 종소리 뒤에 · 사용자 요청 2026-12-04)
  const neon = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) neon.set(withDelay(250, withTiming(1, { duration: 900, easing: Easing.linear })));
  }, [still, neon]);
  const a = useAnimatedStyle(() => {
    const t = neon.get();
    // 켜졌다 꺼졌다 몇 번 하다 켜져요 (가입 무대 HELLO 와 같은 깜빡임)
    const k = [0.08, 1, 0.2, 0.9, 0.3, 1, 0.55, 1, 1];
    const at = [0, 0.08, 0.14, 0.26, 0.32, 0.44, 0.5, 0.7, 1];
    let o = 1;
    for (let i = 1; i < at.length; i++) if (t <= at[i]) { o = k[i - 1] + ((k[i] - k[i - 1]) * (t - at[i - 1])) / (at[i] - at[i - 1]); break; }
    return { opacity: o };
  });
  return (
    <View accessibilityRole="header" accessibilityLabel={`${kicker} ${line}`}>
      <Animated.View style={a}>
        <PText style={StyleSheet.flatten([styles.kicker, outline && styles.kickerOn])} color={outline ? '#FF8FB4' : '#DE7593'}>
          {kicker}
        </PText>
      </Animated.View>
      {/* 제목은 단어마다 차례로 톡톡 튀어 올라와요 (사용자 요청 2026-12-01) */}
      <View style={styles.titleRow}>
        {line.split(/\s+/).filter(Boolean).map((w, i) => (
          <PopWord key={`${i}-${w}`} delay={420 + i * 95} still={still}>
            <PText style={styles.title} color={color}>
              {w}
            </PText>
          </PopWord>
        ))}
      </View>
    </View>
  );
}

const POP_EASE = Easing.out(Easing.back(2.2));
function PopWord({ delay, still, children }: { delay: number; still: boolean; children: React.ReactNode }) {
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.set(withDelay(delay, withTiming(1, { duration: 460, easing: POP_EASE })));
  }, [delay, still, p]);
  const a = useAnimatedStyle(() => {
    const t = p.get();
    return { opacity: Math.min(1, t * 2), transform: [{ translateY: (1 - t) * 22 }, { scale: 0.55 + 0.45 * t }] };
  });
  return <Animated.View style={[styles.word, a]}>{children}</Animated.View>;
}

function Rise({ delay, style, children }: { delay: number; style?: object; children: React.ReactNode }) {
  const still = useReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  // 보이기 전엔 누를 수 없어요 — 단계 끝 버튼을 두 번 누르면 아직 안 보이는 [이어서 하기]가 눌려 축하 없이 다음 단계로 넘어갔어요 (2026-12-03)
  const [live, setLive] = useState(still);
  useEffect(() => {
    if (still) return;
    p.set(withDelay(delay, withTiming(1, { duration: 500, easing: RISE })));
    const t = setTimeout(() => setLive(true), delay);
    return () => clearTimeout(t);
  }, [delay, still, p]);
  const a = useAnimatedStyle(() => ({ opacity: Math.min(1, p.get()), transform: [{ translateY: (1 - p.get()) * 14 }, { scale: 0.97 + 0.03 * p.get() }] }));
  return (
    <Animated.View pointerEvents={live || still ? 'auto' : 'none'} style={[style, a]}>
      {children}
    </Animated.View>
  );
}

const NUDGE_EASE = Easing.bezierFn(0.42, 0, 0.58, 1);

/** [이어서 하기]가 2.2초 뒤부터 2.4초마다 살짝 들썩 (nextNudge) */
function Nudge({ style, children }: { style?: object; children: React.ReactNode }) {
  const still = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    p.set(withDelay(2200, withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1, false)));
    return () => cancelAnimation(p);
  }, [still, p]);
  const a = useAnimatedStyle(() => {
    const v = p.get();
    return { transform: [{ translateY: kfc(v, [0, 70, 80, 90, 100], [0, 0, -4, 0, 0], NUDGE_EASE) }, { scale: kfc(v, [0, 70, 80, 90, 100], [1, 1, 1.02, 1, 1], NUDGE_EASE) }] };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  fill: { width: '100%', height: '100%' },
  stage: { flex: 1, minHeight: 0 },
  stageCard: { borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 24, overflow: 'hidden' },
  words: { position: 'absolute', left: 20, right: 20, top: 18, gap: 4, zIndex: 3, userSelect: 'none' },
  title: { fontFamily: Font.body900, fontSize: 32, lineHeight: 40, letterSpacing: -1.2 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap' },
  // 띄어쓰기 없는 일본어 제목('Tammyさん、やったね！')은 통째로 한 낱말이라, 줄보다 길면 화면 밖으로 나갔어요 — 줄 폭까지만 넓어지고 안에서 줄을 바꿔요 (점검 2026-12-09)
  word: { marginRight: 8, maxWidth: '100%', flexShrink: 1 },
  // Anton 은 원래 줄 높이가 글자의 1.5배라 34 로 줄이면 아이폰에서 윗부분이 잘렸어요 → 45 로 그리고 늘어난 만큼 위아래를 당겨 자리는 그대로 (2026-12-03)
  kicker: { fontFamily: Font.poster, fontSize: 30, lineHeight: 45, marginTop: -6, marginBottom: -5, letterSpacing: 0.2 },
  // 스티커처럼 잉크 그림자 — 하늘색이 바뀌어도 읽혀요
  kickerOn: { textShadowColor: Colors.ink, textShadowOffset: { width: 2, height: 2 }, textShadowRadius: 0 },
  sub: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20, opacity: 0.85 },
  whereFaint: { opacity: 0.45 },
  rewards: { position: 'absolute', left: 20, right: 16, bottom: 18, zIndex: 3 },
  stepCol: { flex: 1, minHeight: 0, paddingTop: 6, gap: 30 },
  scoreEye: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  scoreBig: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 2 },
  scoreNum: { fontFamily: Font.display, fontSize: 64, lineHeight: 76, letterSpacing: -1 },
  scoreSay: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  scoreList: { marginTop: 24 },
  scoreRule: { height: 2.5, backgroundColor: Colors.ink, transformOrigin: 'left' },
  scoreSayBox: { paddingBottom: 12 },
  headNote: { marginBottom: 4 },
  headRule: { marginTop: 10 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 21, paddingHorizontal: 2, borderBottomWidth: 1.5, borderBottomColor: '#E2DCCD' },
  scoreLabel: { fontFamily: Font.body800, fontSize: 16, lineHeight: 22 },
  scoreVal: { fontFamily: Font.display, fontSize: 20, lineHeight: 26 },
  stepTitle: { fontFamily: Font.body900, fontSize: 28, lineHeight: 36, letterSpacing: -1 },
  marks: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', gap: 20 },
  markItem: { gap: 2 },
  veil: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  markLine: { position: 'absolute', left: -3, right: -3, bottom: 3, height: 12, borderRadius: 3, transformOrigin: 'left' },
  markNum: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  markShade: { textShadowColor: 'rgba(20,16,48,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
  markLabel: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  where: { gap: 4 },
  whereRow: { flexDirection: 'row', gap: 6 },
  whereGroup: { minWidth: 0, gap: 3 },
  whereName: { fontFamily: Font.body800, fontSize: 10, lineHeight: 13, textAlign: 'center' },
  whereCells: { flexDirection: 'row', gap: 2 },
  whereCell: { flex: 1, height: 8, borderRadius: 4, borderWidth: 1 },
  whereLabel: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16 },
  whereNote: { fontFamily: Font.body700, fontSize: 12, lineHeight: 16 },
  pill: { position: 'absolute', height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.white },
  performer: { position: 'absolute', zIndex: 2, transformOrigin: '50% 100%' },
  topOrigin: { transformOrigin: '50% 0%' },
  charBox: { width: '100%', height: '100%', transformOrigin: '50% 100%' },
  acts: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  // 집 · 다음 버튼: 학습 공용 StudyButton 과 같은 모양 (높이 54 · 테두리 2.5 · 아래 그림자 5 · 누르면 4 내려앉음) — 글자가 길면 줄어들어야 해서 모양 값만 같이 써요
  home: { width: STUDY_BTN.height, height: STUDY_BTN.height, borderRadius: STUDY_BTN.radius, borderWidth: STUDY_BTN.border, borderColor: Colors.ink, marginBottom: STUDY_BTN.drop, boxShadow: `0px ${STUDY_BTN.drop}px 0px ${Colors.ink}`, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  next: { height: STUDY_BTN.height, borderRadius: STUDY_BTN.radius, borderWidth: STUDY_BTN.border, borderColor: Colors.ink, marginBottom: STUDY_BTN.drop, boxShadow: `0px ${STUDY_BTN.drop}px 0px ${Colors.ink}`, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 22 },
  down: { transform: [{ translateY: STUDY_BTN.press }], boxShadow: `0px ${STUDY_BTN.drop - STUDY_BTN.press}px 0px ${Colors.ink}` },
  nextText: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  nextTextBox: { flexShrink: 1, minWidth: 0 },
  nextMeasure: { position: 'absolute', left: 0, top: 0, width: 4000, flexDirection: 'row', alignItems: 'flex-start', opacity: 0 },
  nextPts: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: Colors.ink },
  nextPtsText: { fontFamily: Font.display, fontSize: 13, lineHeight: 17 },
  piece: { position: 'absolute', left: 0, top: 0, borderWidth: 1, borderColor: Colors.ink },
});
