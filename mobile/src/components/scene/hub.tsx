import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/ui/back-button';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { sfx } from '@/lib/feedback';
import { SCENE_STEPS, SCENE_TIERS, sceneIdOf, sceneListenItems, sceneStepKey, sceneTierSteps, stepTitle, type QuizLevel, type Scene, type SceneStep, type SceneWithContent, type SceneStepId, type SituationMap } from '@/data/situation';
import { isDone, useDoneCount, useIsDone, useSavedPos } from '@/state/progress';
import { useLearnPrefs } from '@/state/learn-prefs';
import { LayerModal } from '@/components/ui/sheet-stack';
import { NoJaRuby } from '@/components/ui/ja-ruby';
import { StartShine, useStartBurst } from '@/components/ui/start-burst';

import { ChevDown, XMark } from './icons';
import { WideButton } from '@/components/home/parts';
import { ListenCard, StepCard } from '@/components/library/unit-parts';
import { Raised } from '@/components/ui/raised';

import { Drop, SUB, useSay } from './parts';
import { stopIfSaying } from '@/lib/tts';
import { useQuizLevel, useSetQuizLevel } from './scene-store';
import { TierPick } from './tier-pick';
import { autoRuby, kanaRuby, noRuby } from '@/data/ja/furigana';
import { isJaText } from '@/lib/study-lang';
import { Logo } from '@/components/logo';

/** 미션 미리보기: 일본어 초급은 단계 화면처럼 한자 없이 히라가나로 (로마자는 빼고 한 줄로) */
const previewOf = (s: string, lv: number) => (lv <= 1 && isJaText(s) ? noRuby(kanaRuby(autoRuby(s))) : s);

/* 장면 화면 (프로토타입 #study showHub · 상황 맵이면 '장면' 화면) */

const STAGE_PINK = Colors.rosePink; // 본학습 색 (STAGE_COL.main)

/** 위 줄: ‹ (라이브러리로) · 가운데 '여행 맵 ▾' (누르면 장면 목록) */
/** 상황 맵 표지 언어 알약 (그 언어로) */
const LANG_TAG = ['ENGLISH', '日本語', '中文', 'ESPAÑOL'];

/**
 * 상황 맵 교재 표지 아래 색 조합 (사용자 요청 2026-12-04: 아래 흰색 대신 두 색 조합).
 * 위 띠는 맵 색(map.c) 그대로, 아래 바탕 · 시리즈 글자 · 언어 알약만 시리즈별로 정해요.
 * 시리즈 이름으로 찾아서 같은 맵의 일본어 교재도 같은 조합이에요 (언어는 알약 글자로만 달라요).
 * 시리즈 글자 대비는 모두 4.5:1 이상 — 밝은 바탕엔 잉크 글자 · 어두운 바탕엔 크림 글자.
 */
type CoverTone = { body: string; ink: string; pill: string; pillInk: string };
const COVER_TONES: Record<string, CoverTone> = {
  TRAVEL: { body: Colors.sky, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white }, // 로즈 핑크 + 하늘 (노을 바다) · 7.0:1
  BUSINESS: { body: Colors.pastelPink, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white }, // 보라 + 핑크 · 8.1:1
  CAFÉ: { body: Colors.cocoa, ink: Colors.cream, pill: Colors.cream, pillInk: Colors.ink }, // 청록 + 커피 갈색 · 7.8:1
  CAMPUS: { body: Colors.pastelGold, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white }, // 초록 + 금빛 노랑 · 9.1:1
};
/** 표에 없는 새 시리즈는 예전처럼 흰 바탕 */
const COVER_TONE_DEFAULT: CoverTone = { body: Colors.white, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white };
export const coverToneOf = (series: string) => COVER_TONES[series] ?? COVER_TONE_DEFAULT;

/** 작은 상황 맵 표지 (홈 '다음 맵' 표지판 · 위 표지와 같은 두 색 · 글자 없이 위 띠 + 알약 자리만) */
export function MapCoverMini({ map, width = 30 }: { map: Pick<SituationMap, 'c' | 'series'>; width?: number }) {
  const tone = coverToneOf(map.series);
  const h = Math.round(width * (102 / 76));
  return (
    <View style={[styles.mini, { width, height: h, backgroundColor: tone.body }]}>
      <View style={[styles.miniBand, { height: Math.round(h * (36 / 102)), backgroundColor: map.c }]} />
      <View style={styles.miniMid}>
        <View style={[styles.miniLine, { backgroundColor: tone.ink, width: width * 0.5 }]} />
        <View style={[styles.miniPill, { backgroundColor: tone.pill, width: width * 0.36 }]} />
      </View>
    </View>
  );
}

export function HubTop({ map, onBack, onList }: { map: SituationMap; onBack: () => void; onList: () => void }) {
  return (
    <View style={styles.top}>
      {/* 다른 화면과 같은 뒤로 단추 · 같은 자리 (과 화면 unit/[id] 와 같은 위 줄) */}
      <BackButton onPress={onBack} label="라이브러리로" />
      <Pressable onPress={onList} accessibilityRole="button" accessibilityLabel="퀘스트 목록 열기" style={styles.mid} hitSlop={6}>
        <PText style={styles.midText} numberOfLines={1}>
          {map.title} 맵
        </PText>
        <View style={styles.dn}>
          <ChevDown />
        </View>
      </Pressable>
      <View style={styles.iconBtn} />
    </View>
  );
}

/** 장면 화면 본문 */
export function HubBody({ map, scene, onListen, onStep }: { map: SituationMap; scene: SceneWithContent; onListen: () => void; onStep: (s: SceneStep) => void }) {
  const endPad = useScrollEndPad();
  const lv = useQuizLevel();
  const setLv = useSetQuizLevel();
  const say = useSay();
  // 펼친 미션 줄 (긴 문장은 평소 한 줄 … · 누르면 전체 문장 + 읽어 줘요 · 다 읽으면 저절로 접혀요 2026-12-03)
  const [openMis, setOpenMis] = useState<number | null>(null);
  const { noListen } = useLearnPrefs();
  const foldTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (foldTimer.current) clearTimeout(foldTimer.current);
  }, []);
  /** i 번째 줄이 아직 펼쳐져 있으면 잠깐 뒤 접어요 (소리를 끈 사람은 읽을 시간을 더 줘요) */
  const foldLater = (i: number) => {
    if (foldTimer.current) clearTimeout(foldTimer.current);
    foldTimer.current = setTimeout(() => setOpenMis((cur) => (cur === i ? null : cur)), noListen ? FOLD_QUIET_MS : FOLD_AFTER_MS);
  };
  const c = scene.content;
  const id = sceneIdOf(map.id, scene.no);
  // 단계 체크 · 다음 · 이어서는 지금 고른 난이도의 진도 (난이도마다 따로 · 2026-12-04)
  const doneFlags = [useIsDone(sceneStepKey(id, 'mis', lv)), useIsDone(sceneStepKey(id, 'flow', lv)), useIsDone(sceneStepKey(id, 'bank', lv)), useIsDone(sceneStepKey(id, 'exq', lv)), useIsDone(sceneStepKey(id, 'talk', lv))];
  // 난이도 탭 아래 점 5개 (그 난이도에서 끝낸 단계) — 이 퀘스트 진도가 바뀌면 다시 그려요
  useDoneCount(`${map.id}:${scene.no}:`);
  const tierSteps = Object.fromEntries(SCENE_TIERS.map((t) => [t.lv, sceneTierSteps(id, t.lv, isDone)])) as Partial<Record<QuizLevel, boolean[]>>;
  const nextId = SCENE_STEPS.find((_, i) => !doneFlags[i])?.id;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const showNext = useShowNextStep(scrollRef, SCENE_STEPS.findIndex((s) => s.id === nextId));
  if (!c) return null;
  const items = sceneListenItems(scene, c, lv).length;
  const tone = coverToneOf(map.series);
  return (
    <ScrollView ref={scrollRef} onLayout={showNext.onViewLayout} onScroll={showNext.onScroll} scrollEventThrottle={16} style={styles.flex} contentContainerStyle={[styles.body, { paddingBottom: endPad }]} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        {/* 표지에는 읽기(요미가나 · 로마자)를 달지 않아요 — 로고 같은 표지 글자 (사용자 요청 2026-12-05) */}
        <NoJaRuby>
        <Drop dx={3} dy={3} radius={8}>
          {/* 상황 맵 표지 (사용자 결정 2026-12-03): 위 색 띠에 실제 로고 글자 PALLO · 아래 시리즈 이름 + 언어 알약. 아래 색은 COVER_TONES (2026-12-04) */}
          <View style={[styles.cover, { backgroundColor: tone.body }]}>
            <View style={[styles.coverBand, { backgroundColor: map.c }]}>
              <Logo width={46} color={Colors.white} bang={false} />
            </View>
            <View style={styles.coverMid}>
              <PText style={styles.coverS} color={tone.ink} numberOfLines={1}>
                {map.series}
              </PText>
              <View style={[styles.coverLang, { backgroundColor: tone.pill }]}>
                <PText style={styles.coverLangText} color={tone.pillInk} numberOfLines={1}>
                  {LANG_TAG[map.lang] ?? 'ENGLISH'}
                </PText>
              </View>
            </View>
          </View>
        </Drop>
        </NoJaRuby>
        <View style={styles.flex}>
          <PText style={styles.heroKick} color={SUB}>
            {map.series} MAP · QUEST {String(scene.no).padStart(2, '0')}
          </PText>
          <PText style={styles.h1} accessibilityRole="header">
            {scene.title}
          </PText>
          <PText style={styles.heroSub} color={SUB}>
            {scene.sub}
          </PText>
        </View>
      </View>

      {/* 오늘의 미션 · 고른 난이도(하 · 중 · 상)의 문장 — 여기서 바로 바꿔요 */}
      {/* 과 화면(unit/[id])의 카드들과 같은 그림자 · 폭 (Raised) */}
      <Raised radius={22} style={styles.tight}>
        <View style={styles.sum}>
          <View style={styles.mish}>
            <PText style={styles.h3} color={SUB}>
              이 퀘스트 미션
            </PText>
            <TierPick value={lv} onPick={(t) => setLv(t.lv)} steps={tierSteps} />
          </View>
          {c.flow.mis.map((m, i) => {
            const open = openMis === i;
            return (
              <Pressable
                key={m.t}
                onPress={() => {
                  if (open) {
                    setOpenMis(null);
                    // 읽는 중에 접으면 읽기도 멈춰요 (듣기 = 재생 · 멈춤)
                    stopIfSaying(m.lv[lv]);
                    return;
                  }
                  setOpenMis(i);
                  if (foldTimer.current) clearTimeout(foldTimer.current);
                  say(m.lv[lv], undefined, undefined, () => foldLater(i));
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`${m.t}, ${m.lv[lv]}`}
                accessibilityHint="누르면 전체 문장을 읽어 줘요"
                style={({ pressed }) => [styles.pl, pressed && styles.plDown]}>
                <View style={styles.plNo}>
                  <PText style={styles.plNoText}>{i + 1}</PText>
                </View>
                <View style={styles.flex}>
                  <PText style={styles.plB}>{m.t}</PText>
                  {/* 긴 문장(고급)은 평소 한 줄 … — 단계 목록이 화면 아래로 밀리지 않게. 누르면 그 줄만 펼쳐져요 */}
                  {/* 일본어는 읽기(요미가나 · 로마자)가 붙으면 줄 수 제한이 안 먹어서, 접혀 있을 땐 읽기 + 한 줄 높이만 보여요 (점검 2026-12-05) */}
                  <View style={!open && isJaText(m.lv[lv]) ? styles.plOne : undefined}>
                    <PText style={styles.plS} color={SUB} numberOfLines={open ? undefined : 1}>
                      {previewOf(m.lv[lv], lv)}
                    </PText>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Raised>

      {/* 리스닝 룸 (보라 카드) — 과 화면과 같은 공용 카드 */}
      <ListenCard onPress={onListen} accessibilityLabel={`리스닝 룸 · 이 퀘스트 문장 ${items}개`} />

      <View style={styles.steps} onLayout={showNext.onStepsLayout}>
        {SCENE_STEPS.map((s, i) => (
          <View key={s.id} onLayout={(e) => showNext.onCardLayout(i, e)}>
            <SceneStepCard sceneId={id} lv={lv} step={s} index={i} done={doneFlags[i]} next={s.id === nextId} onPress={() => onStep(s)} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/**
 * '다음' 단계 카드가 보이게 부드럽게 내려요 (사용자 요청 2026-12-03).
 * 단계를 끝내고 퀘스트 화면으로 돌아오면 늘 · 처음 열 때는 그 카드가 화면 밖에 있을 때만.
 */
function useShowNextStep(scrollRef: RefObject<ScrollViewInstance | null>, nextAt: number) {
  const box = useRef({ y: 0, h: 0, stepsY: -1 });
  const cards = useRef<{ y: number; h: number }[]>([]);
  const nextRef = useRef(nextAt);
  const opened = useRef(false);
  const focused = useRef(false);
  useEffect(() => {
    nextRef.current = nextAt;
  }, [nextAt]);

  /** 카드가 화면 안에 다 보이게 (이미 보이면 그대로) · 잴 것이 아직 없으면 false */
  const bring = useCallback(() => {
    const card = cards.current[nextRef.current];
    const { y, h, stepsY } = box.current;
    if (!card || !h || stepsY < 0) return false;
    const top = stepsY + card.y;
    const bottom = top + card.h;
    if (top < y + NEXT_GAP) scrollRef.current?.scrollTo({ y: Math.max(0, top - NEXT_GAP), animated: true });
    else if (bottom > y + h - NEXT_GAP) scrollRef.current?.scrollTo({ y: bottom + NEXT_GAP - h, animated: true });
    return true;
  }, [scrollRef]);
  // 처음 열 때: 다 잰 뒤 한 번
  const tryOpen = useCallback(() => {
    if (!opened.current && bring()) opened.current = true;
  }, [bring]);

  // 돌아올 때: 화면이 다 바뀐 뒤에 (처음 포커스는 위 tryOpen 이 맡아요)
  useFocusEffect(
    useCallback(() => {
      if (!focused.current) {
        focused.current = true;
        return;
      }
      const t = setTimeout(bring, BACK_SCROLL_MS);
      return () => clearTimeout(t);
    }, [bring]),
  );

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    box.current.y = e.nativeEvent.contentOffset.y;
  }, []);
  const onViewLayout = useCallback(
    (e: LayoutChangeEvent) => {
      box.current.h = e.nativeEvent.layout.height;
      tryOpen();
    },
    [tryOpen],
  );
  const onStepsLayout = useCallback(
    (e: LayoutChangeEvent) => {
      box.current.stepsY = e.nativeEvent.layout.y;
      tryOpen();
    },
    [tryOpen],
  );
  const onCardLayout = useCallback(
    (i: number, e: LayoutChangeEvent) => {
      cards.current[i] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height };
      tryOpen();
    },
    [tryOpen],
  );
  return { onScroll, onViewLayout, onStepsLayout, onCardLayout };
}

/** 단계 카드 — 모양은 과 화면과 같은 공용 StepCard (설명 한 줄 · 누르면 내려앉아요) */
function SceneStepCard({ sceneId, lv, step, index, done, next, onPress }: { sceneId: string; lv: QuizLevel; step: SceneStep; index: number; done: boolean; next: boolean; onPress: () => void }) {
  const resume = useSavedPos(sceneStepKey(sceneId, step.id, lv)) != null;
  const tag = resume ? '이어서' : next ? '다음' : done ? '다시 하기' : '';
  return (
    <StepCard
      no={index + 1}
      title={stepTitle(step)}
      desc={step.d}
      tag={tag}
      xp={step.xp}
      done={done}
      next={next}
      color={STAGE_PINK}
      accessibilityLabel={`${index + 1}. ${stepTitle(step)} · ${step.d}${tag ? ` · ${tag}` : ''} · +${step.xp}P`}
      onPress={onPress}
    />
  );
}

/** 장면 목록 시트 (프로토타입 stLessonSheet · .stc-sh) */
export function SceneListSheet({ open, map, current, doneOf, lockedOf, onPick, onClose }: { open: boolean; map: SituationMap; current: number; doneOf: (no: number) => boolean; lockedOf?: (no: number) => boolean; onPick: (s: Scene) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // 단계 진도가 바뀌면 다시 그려요 (줄마다 단계 점 · 지금 고른 난이도의 진도)
  useDoneCount(`${map.id}:`);
  const lv = useQuizLevel();
  const doneN = map.scenes.filter((x) => x.contentId && doneOf(x.no)).length;
  // 다음에 할 퀘스트 (라이브러리 목록의 '다음'과 같아요): 열린 퀘스트 중 아직 안 끝낸 첫 퀘스트
  const nextNo = map.scenes.find((x) => x.contentId && !doneOf(x.no) && !lockedOf?.(x.no))?.no;
  return (
    <LayerModal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.shRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
        <View style={styles.pn} accessibilityRole="none" accessibilityLabel="퀘스트 고르기">
          <View style={styles.grab} />
          <View style={styles.hd}>
            <PText style={styles.hdB}>{map.title} 맵</PText>
            <PText style={styles.hdS} color={SUB}>
              퀘스트 {doneN}/{map.scenes.length} 완료
            </PText>
          </View>
          <ScrollView contentContainerStyle={[styles.ls, { paddingBottom: 24 + insets.bottom }]}>
            {map.scenes.map((x) => {
              const cur = x.no === current;
              const off = !x.contentId;
              const dn = !off && doneOf(x.no);
              const member = !off && !!lockedOf?.(x.no);
              // 단계 진도 (라이브러리 퀘스트 줄과 같은 점 5개)
              const steps = sceneTierSteps(sceneIdOf(map.id, x.no), lv, isDone);
              const stepN = steps.filter(Boolean).length;
              const row = (
                <View style={[styles.r, cur && styles.rCur, off && styles.rOff]}>
                  <View style={[styles.no, off && styles.dim]}>
                    <PText style={styles.noText}>{x.no}</PText>
                  </View>
                  <View style={[styles.flex, off && styles.dim]}>
                    <PText style={styles.txB} numberOfLines={1}>
                      {x.title}
                    </PText>
                    <PText style={styles.txS} color={SUB} numberOfLines={1}>
                      {x.sub}
                    </PText>
                    {off ? null : (
                      <View style={styles.prog}>
                        <PText style={styles.progText}>진행</PText>
                        {steps.map((on, k) => (
                          <View key={k} style={[styles.dot, on && styles.dotOn]} />
                        ))}
                      </View>
                    )}
                  </View>
                  <PText style={styles.st} color={cur ? Colors.ink : SUB}>
                    {cur ? '지금' : dn ? '완료' : off ? '커밍순' : member ? '회원 전용' : x.no === nextNo ? '다음' : ''}
                  </PText>
                </View>
              );
              return (
                <Pressable key={x.no} onPress={() => onPick(x)} accessibilityRole="button" accessibilityLabel={`${x.no}. ${x.title}${off ? ' 커밍순' : member ? ', 지점 회원 전용' : `, 진행 ${stepN}/${SCENE_STEPS.length}`}`}>
                  {cur ? <Drop dy={3} radius={16}>{row}</Drop> : row}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </LayerModal>
  );
}

/** 단계 팝업 (프로토타입 stepPopup · .np-m): 처음 = 시작하기! · 멈춘 곳 있으면 이어서 / 처음부터 · 끝냈으면 다시 하기 */
export function StepPopup({
  step,
  index,
  done,
  pos,
  total,
  onClose,
  onGo,
}: {
  step: SceneStep | null;
  index: number;
  done: boolean;
  pos: number | undefined;
  total: number;
  onClose: () => void;
  onGo: (id: SceneStepId, mode: 'start' | 'resume' | 'restart') => void;
}) {
  const still = useReducedMotion();
  const bob = useSharedValue(0);
  useEffect(() => {
    // npPt: 포인트가 위아래로 살짝 (1.8초)
    if (still || !step) return;
    bob.set(withRepeat(withSequence(withTiming(-2, { duration: 900, easing: Easing.inOut(Easing.ease) }), withTiming(0, { duration: 900, easing: Easing.inOut(Easing.ease) })), -1));
  }, [still, step, bob]);
  const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.get() }] }));
  const burst = useStartBurst();
  const goRef = useRef<ViewInstance>(null);
  const restartRef = useRef<ViewInstance>(null);
  const charRef = useRef<ViewInstance>(null);
  if (!step) return null;
  const resume = pos != null;
  return (
    <LayerModal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.npDim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
        <Animated.View style={[styles.npWrap, burst.cardStyle]}>
        <Drop dy={6} radius={28} style={styles.npWrap}>
          <View style={styles.np} accessibilityLabel={stepTitle(step)}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기" style={styles.npX} hitSlop={6}>
              <XMark size={18} w={2.8} />
            </Pressable>
            <Animated.View ref={charRef} style={[styles.npImgWrap, burst.charStyle]}>
              <Image source={done && !resume ? require('@/assets/characters/c-tilted-yellow.png') : require('@/assets/characters/c-upright-yellow.png')} style={styles.npImg} contentFit="contain" />
            </Animated.View>
            <PText style={styles.npK} color={SUB}>
              {`STEP ${index + 1}`}
            </PText>
            <PText style={styles.npT}>{stepTitle(step)}</PText>
            {resume ? (
              <>
                <PText style={styles.npS} color={SUB}>
                  {total ? `${pos}/${total}까지 했어요` : '하던 곳이 있어요'}
                </PText>
                {total ? (
                  <View style={styles.npBar}>
                    <View style={[styles.npFill, { width: `${Math.round((pos / total) * 100)}%` }]} />
                  </View>
                ) : null}
              </>
            ) : done ? (
              <PText style={styles.npS} color={SUB}>
                완료했어요
              </PText>
            ) : (
              <Animated.View style={[styles.npPt, bobStyle]} accessibilityLabel={`포인트 ${step.xp}점`}>
                <PText style={styles.npPtText}>+{step.xp}P</PText>
              </Animated.View>
            )}
            {/* 시작 버튼 · 처음부터 하기: 스터디 맵 단계 창(home/stop-popup)과 같은 WideButton · 테두리 알약 */}
            <View ref={goRef} collapsable={false}>
              <WideButton
                label={resume ? '이어서 하기' : done ? '다시 하기' : '시작하기!'}
                onPress={() => {
                  sfx('tap');
                  burst.start(goRef, () => onGo(step.id, resume ? 'resume' : 'start'), charRef);
                }}
                style={styles.npBtn}
              />
              <StartShine />
            </View>
            {resume ? (
              <View ref={restartRef} collapsable={false} style={styles.npSkipWrap}>
                <Pressable onPress={() => burst.start(restartRef, () => onGo(step.id, 'restart'), charRef)} accessibilityRole="button" accessibilityLabel="처음부터 하기" style={({ pressed }) => StyleSheet.flatten([styles.npSkip, pressed && styles.npSkipDown])}>
                  <PText style={styles.npSkipText}>처음부터 하기</PText>
                </Pressable>
              </View>
            ) : null}
          </View>
        </Drop>
        </Animated.View>
        {burst.layer}
      </View>
    </LayerModal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.45 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mid: { flex: 1, height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  midText: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  dn: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 6, gap: 10 },
  hero: { flexDirection: 'row', gap: 14, alignItems: 'flex-end' },
  cover: { width: 76, height: 102, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, overflow: 'hidden' },
  coverBand: { height: 36, borderBottomWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  coverMid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 4 },
  coverS: { fontFamily: Font.display, fontSize: 9.4, lineHeight: 12, letterSpacing: 0.3 },
  coverLang: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  coverLangText: { fontFamily: Font.display, fontSize: 6.3, lineHeight: 9 },
  mini: { borderRadius: 5, borderWidth: 2, borderColor: Colors.ink, overflow: 'hidden' },
  miniBand: { borderBottomWidth: 2, borderColor: Colors.ink },
  miniMid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  miniLine: { height: 3, borderRadius: 2 },
  miniPill: { height: 4, borderRadius: 2 },
  heroKick: { fontFamily: Font.display, fontSize: 11, lineHeight: 15, letterSpacing: 0.3 },
  h1: { marginTop: 4, fontFamily: Font.display, fontSize: 24, lineHeight: 24 * 1.15, letterSpacing: -0.8 },
  heroSub: { marginTop: 5, fontFamily: Font.body600, fontSize: 13, lineHeight: 13 * 1.4 },
  sum: { paddingVertical: 14, paddingHorizontal: 16, gap: 10, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white },
  // 오늘의 미션 머리줄 · 아래 점선 (난이도 글자 탭과 미션 줄을 나눠요)
  mish: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingBottom: 8, marginBottom: 2, borderBottomWidth: 2, borderStyle: 'dashed', borderColor: '#E3DCCB' },
  h3: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  pl: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  plDown: { opacity: 0.6 },
  plNo: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  plNoText: { fontFamily: Font.body900, fontSize: 11, lineHeight: 14 },
  plB: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 14.5 * 1.35 },
  plOne: { maxHeight: 12.5 * 1.45 + 10, overflow: 'hidden' },
  plS: { marginTop: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 12.5 * 1.45 },
  steps: { gap: 10 },
  // 그림자는 간격 안으로 (과 화면 카드와 같아요)
  tight: { marginBottom: 0 },
  shRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(30,26,43,0.45)' },
  pn: { maxHeight: '72%', borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: Colors.cream },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(30,26,43,0.2)', alignSelf: 'center', marginTop: 10, marginBottom: 4 },
  hd: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: 6, paddingHorizontal: 20, paddingBottom: 10 },
  hdB: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  hdS: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  ls: { paddingHorizontal: 16, gap: 8 },
  r: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white },
  rCur: { backgroundColor: Colors.yellow },
  rOff: { borderColor: 'rgba(30,26,43,0.14)', backgroundColor: 'transparent' },
  no: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: Font.body900, fontSize: 14, lineHeight: 18 },
  txB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  prog: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 3 },
  progText: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16, marginRight: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.white },
  dotOn: { backgroundColor: STAGE_PINK },
  txS: { marginTop: 2, fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  st: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  npDim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(30,26,43,0.5)' },
  npWrap: { width: '100%', maxWidth: 320 },
  // 안쪽 여백: 양옆 20 · 버튼 몸통 → 카드 끝 20 (노랑 버튼 그림자 4는 이 안에 그려져 그림자 → 끝 16) · 위는 팔로 발끝 아래 16 — 위아래 · 좌우가 같은 결로 (사용자 요청 2026-12-05)
  np: { alignItems: 'stretch', gap: 6, paddingHorizontal: 20, paddingBottom: 20, borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 28, backgroundColor: Colors.white },
  npX: { position: 'absolute', top: 12, right: 12, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  // 팔로는 카드 위 선 위에 서요 (발끝이 선에 닿기만 · 선을 넘거나 선에 잘리지 않게 — 캐릭터는 테두리 안/밖 한쪽에만 · 점검 2026-12-05)
  npImgWrap: { alignSelf: 'center', marginTop: -92, marginBottom: 2 },
  npImg: { width: 112, height: 100 },
  npK: { textAlign: 'center', fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  npT: { textAlign: 'center', fontFamily: Font.body900, fontSize: 21, lineHeight: 29 },
  // 글 → 버튼 16 (포인트 줄 · 확인 창과 같게 · 전엔 18)
  npS: { textAlign: 'center', marginBottom: 10, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19 },
  npBar: { height: 10, marginBottom: 10, borderWidth: 2, borderColor: Colors.ink, borderRadius: 6, backgroundColor: Colors.cream, overflow: 'hidden' },
  npFill: { height: '100%', backgroundColor: Colors.yellow, borderRightWidth: 2, borderColor: Colors.ink },
  npPt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 2, marginBottom: 10 },
  npPtText: { fontFamily: Font.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  // 버튼 모양은 스터디 맵 단계 창(home/stop-popup .btn · .again)과 같아요 — 아래 여백만 다름 (여기 20 · 스터디 맵 16, 스터디 맵은 나중에 맞춰요)
  npBtn: { marginRight: 4 },
  // 노랑 버튼 그림자(4) 아래로 처음부터 하기를 띄워요 → 보이는 사이 6 (전엔 그림자에 붙어 2 — 간격 점검 2026-12-07)
  npSkipWrap: { marginTop: 4 },
  npSkip: { height: 60, borderRadius: 30, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  npSkipDown: { backgroundColor: 'rgba(30,26,43,0.06)' },
  npSkipText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 20 },
});

/** '다음' 단계 카드 위아래 여백 · 돌아온 뒤 내리기까지 (화면 바뀜이 끝나게 · ms) */
const NEXT_GAP = 16;
const BACK_SCROLL_MS = 350;

/** 미션 문장을 다 읽고 접히기까지 (ms) · 소리를 끈 사람은 읽을 시간 */
const FOLD_AFTER_MS = 600;
const FOLD_QUIET_MS = 3000;
