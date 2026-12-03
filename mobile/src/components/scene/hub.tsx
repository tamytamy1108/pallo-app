import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/ui/back-button';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { sfx } from '@/lib/feedback';
import { SCENE_STEPS, sceneIdOf, sceneListenItems, sceneStepKey, stepTitle, type Scene, type SceneStep, type SceneWithContent, type SceneStepId, type SituationMap } from '@/data/situation';
import { isDone, useDoneCount, useIsDone, useSavedPos } from '@/state/progress';
import { useLearnPrefs } from '@/state/learn-prefs';
import { LayerModal } from '@/components/ui/sheet-stack';
import { StartShine, useStartBurst } from '@/components/ui/start-burst';

import { Check, Chev, ChevDown, Headphones, XMark } from './icons';
import { Drop, PressDrop, SUB, useSay } from './parts';
import { useQuizLevel, useSetQuizLevel } from './scene-store';
import { TierPick } from './tier-pick';
import { autoRuby, kanaRuby, noRuby } from '@/data/ja/furigana';
import { isJaText } from '@/lib/study-lang';

/** 미션 미리보기: 일본어 초급은 단계 화면처럼 한자 없이 히라가나로 (로마자는 빼고 한 줄로) */
const previewOf = (s: string, lv: number) => (lv <= 1 && isJaText(s) ? noRuby(kanaRuby(autoRuby(s))) : s);

/* 장면 화면 (프로토타입 #study showHub · 상황 맵이면 '장면' 화면) */

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: "'DM Serif Display', Georgia, serif" });
const STAGE_PINK = Colors.rosePink; // 본학습 색 (STAGE_COL.main)

/** 위 줄: ‹ (라이브러리로) · 가운데 '여행 맵 ▾' (누르면 장면 목록) */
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
  const doneFlags = [useIsDone(sceneStepKey(id, 'mis')), useIsDone(sceneStepKey(id, 'flow')), useIsDone(sceneStepKey(id, 'bank')), useIsDone(sceneStepKey(id, 'exq')), useIsDone(sceneStepKey(id, 'talk'))];
  const nextId = SCENE_STEPS.find((_, i) => !doneFlags[i])?.id;
  if (!c) return null;
  const items = sceneListenItems(scene, c, lv).length;
  return (
    <ScrollView style={styles.flex} contentContainerStyle={[styles.body, { paddingBottom: endPad }]} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Drop dx={3} dy={3} radius={8}>
          <View style={[styles.cover, { backgroundColor: map.c }]}>
            <PText style={styles.coverN} color={Colors.white}>
              PALLO
            </PText>
            <View style={styles.coverL}>
              <PText style={styles.coverLText} color={Colors.white}>
                {map.title}
              </PText>
            </View>
            <PText style={styles.coverS} color={Colors.white}>
              {map.series}
            </PText>
          </View>
        </Drop>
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
      <Drop dx={4} dy={4} radius={22}>
        <View style={styles.sum}>
          <View style={styles.mish}>
            <PText style={styles.h3} color={SUB}>
              이 퀘스트 미션
            </PText>
            <TierPick value={lv} onPick={(t) => setLv(t.lv)} />
          </View>
          {c.flow.mis.map((m, i) => {
            const open = openMis === i;
            return (
              <Pressable
                key={m.t}
                onPress={() => {
                  if (open) {
                    setOpenMis(null);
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
                  <PText style={styles.plS} color={SUB} numberOfLines={open ? undefined : 1}>
                    {previewOf(m.lv[lv], lv)}
                  </PText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Drop>

      {/* 리스닝 룸 (보라 카드) */}
      <PressDrop onPress={onListen} dx={4} dy={4} radius={22} inner={styles.lr} accessibilityLabel={`리스닝 룸 · 이 퀘스트 문장 ${items}개`}>
        <View style={styles.lrIc}>
          <Headphones />
        </View>
        <View style={styles.flex}>
          <PText style={styles.rtB} color={Colors.white}>
            리스닝 룸
          </PText>
        </View>
        <Chev color={Colors.white} />
      </PressDrop>

      <View style={styles.steps}>
        {SCENE_STEPS.map((s, i) => (
          <StepCard key={s.id} sceneId={id} step={s} index={i} done={doneFlags[i]} next={s.id === nextId} onPress={() => onStep(s)} />
        ))}
      </View>
    </ScrollView>
  );
}

function StepCard({ sceneId, step, index, done, next, onPress }: { sceneId: string; step: SceneStep; index: number; done: boolean; next: boolean; onPress: () => void }) {
  const resume = useSavedPos(sceneStepKey(sceneId, step.id)) != null;
  const tag = resume ? '이어서' : next ? '다음' : done ? '다시 하기' : '';
  return (
    <PressDrop
      onPress={onPress}
      dx={4}
      dy={4}
      radius={22}
      inner={[styles.step, next && styles.stepNext]}
      accessibilityLabel={`${index + 1}. ${stepTitle(step)} · ${step.d}${tag ? ` · ${tag}` : ''} · +${step.xp}P`}>
      <View style={[styles.sn, (next || done) && { backgroundColor: STAGE_PINK }]}>{done ? <Check size={16} /> : <PText style={styles.snText}>{index + 1}</PText>}</View>
      <View style={styles.flex}>
        <PText style={styles.rtB}>{stepTitle(step)}</PText>
        <PText style={styles.rtS} color={SUB} numberOfLines={1}>
          {step.d}
        </PText>
      </View>
      <View style={styles.min}>
        {tag ? <PText style={styles.minB}>{tag}</PText> : null}
        <PText style={styles.minP} color={SUB}>
          +{step.xp}P
        </PText>
      </View>
    </PressDrop>
  );
}

/** 장면 목록 시트 (프로토타입 stLessonSheet · .stc-sh) */
export function SceneListSheet({ open, map, current, doneOf, lockedOf, onPick, onClose }: { open: boolean; map: SituationMap; current: number; doneOf: (no: number) => boolean; lockedOf?: (no: number) => boolean; onPick: (s: Scene) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // 단계 진도가 바뀌면 다시 그려요 (줄마다 단계 점)
  useDoneCount(`${map.id}:`);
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
              const steps = SCENE_STEPS.map((st) => isDone(sceneStepKey(sceneIdOf(map.id, x.no), st.id)));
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
                        <PText style={styles.progText}>단계</PText>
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
                <Pressable key={x.no} onPress={() => onPick(x)} accessibilityRole="button" accessibilityLabel={`${x.no}. ${x.title}${off ? ' 커밍순' : member ? ', 지점 회원 전용' : `, 단계 ${stepN}/${SCENE_STEPS.length}`}`}>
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
              {index + 1}단계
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
            <View ref={goRef} collapsable={false}>
            <PressDrop
              onPress={() => {
                sfx('tap');
                burst.start(goRef, () => onGo(step.id, resume ? 'resume' : 'start'), charRef);
              }}
              dx={4}
              dy={4}
              radius={30}
              inner={styles.npBtn}
              accessibilityLabel={resume ? '이어서 하기' : done ? '다시 하기' : '시작하기!'}>
              <PText style={styles.npBtnText}>{resume ? '이어서 하기' : done ? '다시 하기' : '시작하기!'}</PText>
            </PressDrop>
            <StartShine right={0} />
            </View>
            {resume ? (
              <View ref={restartRef} collapsable={false}>
                <Pressable onPress={() => burst.start(restartRef, () => onGo(step.id, 'restart'), charRef)} accessibilityRole="button" accessibilityLabel="처음부터 하기" style={styles.npSkip}>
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
  cover: { width: 76, height: 102, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', paddingTop: 10 },
  coverN: { fontFamily: SERIF, fontSize: 18, lineHeight: 18 },
  coverL: { marginTop: 7, borderWidth: 1, borderColor: Colors.white, borderRadius: 999, paddingHorizontal: 8 },
  coverLText: { fontFamily: SERIF, fontSize: 10, lineHeight: 14 },
  coverS: { marginTop: 6, fontFamily: SERIF, fontSize: 6.5, lineHeight: 9, letterSpacing: 0.5, textAlign: 'center', paddingHorizontal: 4 },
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
  plS: { marginTop: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 12.5 * 1.45 },
  lr: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.purple },
  lrIc: { width: 40, height: 40, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  rtB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 15 * 1.3, letterSpacing: -0.2 },
  rtS: { marginTop: 2, fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  steps: { gap: 10 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white },
  stepNext: { backgroundColor: Colors.nextSoft },
  sn: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  snText: { fontFamily: Font.display, fontSize: 13, lineHeight: 17 },
  min: { alignItems: 'flex-end' },
  minB: { fontFamily: Font.body900, fontSize: 12, lineHeight: 18 },
  minP: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16.5 },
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
  np: { alignItems: 'stretch', gap: 6, paddingHorizontal: 20, paddingBottom: 16, borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 28, backgroundColor: Colors.white },
  npX: { position: 'absolute', top: 12, right: 12, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  npImgWrap: { alignSelf: 'center', marginTop: -54, marginBottom: 2 },
  npImg: { width: 112, height: 100 },
  npK: { textAlign: 'center', fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  npT: { textAlign: 'center', fontFamily: Font.body900, fontSize: 21, lineHeight: 29 },
  npS: { textAlign: 'center', marginBottom: 8, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19 },
  npBar: { height: 10, marginTop: -2, marginBottom: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 6, backgroundColor: Colors.cream, overflow: 'hidden' },
  npFill: { height: '100%', backgroundColor: Colors.yellow, borderRightWidth: 2, borderColor: Colors.ink },
  npPt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 2, marginBottom: 10 },
  npPtText: { fontFamily: Font.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  npBtn: { height: 60, borderRadius: 30, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  npBtnText: { fontFamily: Font.body900, fontSize: 17, lineHeight: 24 },
  npSkip: { height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  npSkipText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 20 },
});

/** 미션 문장을 다 읽고 접히기까지 (ms) · 소리를 끈 사람은 읽을 시간 */
const FOLD_AFTER_MS = 600;
const FOLD_QUIET_MS = 3000;
