import { LinearGradient } from 'expo-linear-gradient';
import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useContext, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { Pressable } from '@/components/ui/pressable';
import { DevSkip } from '@/components/dev-skip';
import { Celebrate, type CelebrateResult } from '@/components/lesson/celebrate';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { LessonTop, SoundButton } from '@/components/lesson/lesson-top';
import { CloseIcon } from '@/components/lesson/icons';
import { useBackQuit } from '@/components/lesson/use-back-quit';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { situationMapsQuery } from '@/api/queries';
import { lockedChapter } from '@/components/common/trial-guide';
import { hopToScene, setLib } from '@/components/library/library-state';
import { mapLang, sceneOpen } from '@/data/library';
import { findScene, SCENE_STEPS, sceneIdOf, sceneStepKey, type QuizLevel, type SceneStepId } from '@/data/situation';
import { canUse, isFreeChapter } from '@/state/access';
import { useMe } from '@/state/me';
import { setNoListen, useLearnPrefs } from '@/state/learn-prefs';
import { awardPoints, deviceRewards, rewardMark, sparksSince } from '@/state/ledger';
import { clearPos, DAILY_GOAL, getTodayDone, isDone, markDone, sceneKey } from '@/state/progress';
import { sceneQuestTitle, shareQuest } from '@/state/quest-share';
import { stopSpeaking } from '@/lib/tts';

import { getQuizLevel, SceneLang, useQuizLevel } from './scene-store';


/**
 * 장면 화면으로: 그 장면 화면이 뒤에 쌓여 있으면 거기까지 돌아가고, 없으면(홈 '이어서 하기' · 주소로 바로 · 새로고침) 지금 화면을 장면 화면으로 바꿔요.
 * 전에는 그냥 '뒤로'라서 장면 화면을 거치지 않고 들어오면 그 앞 화면(마이 페이지 등)으로 가 버렸어요.
 */
export const backToHub = (sceneId: string) => router.dismissTo(`/scene/${sceneId}` as Href);

/** 축하 화면을 닫고 퀘스트 화면으로 돌아간 뒤 권유 창을 띄우기까지 (화면 바뀜이 끝나게) */
const UPSELL_AFTER_MS = 350;

/** 장면 연습의 마지막 단계 (5번 AI 미션 대화) — 이 단계를 끝낼 때만 장면이 완료돼요 */
const LAST_STEP = SCENE_STEPS[SCENE_STEPS.length - 1].id;

/** 버튼 규칙: 5번 단계이고 (지금 난이도에서) 앞 네 단계를 다 끝냈으면 '완료하기', 아니면 '다음' */
export const sceneDoneLabel = (sceneId: string, stepId: SceneStepId, lv: QuizLevel) => (stepId === LAST_STEP && SCENE_STEPS.every((s) => s.id === stepId || isDone(sceneStepKey(sceneId, s.id, lv))) ? '완료하기' : '다음');

/** 지금 난이도로 sceneDoneLabel (단계 화면 안 · SceneLang 안에서) */
export function useSceneDoneLabel(sceneId: string, stepId: SceneStepId) {
  return sceneDoneLabel(sceneId, stepId, useQuizLevel());
}

/**
 * 다음 장면 버튼 글자: '기내 주문하러 가볼까요?' · '택시 타기 하러 가볼까요?' (…기 로 끝나면 띄어서) · 장소(…관 · …점)는 '도서관에 가볼까요?'
 */
export const nextSceneLabel = (title: string) => (/[관점]$/.test(title) ? `${title}에 가볼까요?` : /기$/.test(title) ? `${title} 하러 가볼까요?` : `${title}하러 가볼까요?`);

/**
 * 단계 끝내기 (프로토타입 finishStep): 진도 기록 · 처음이면 포인트 · 다섯 단계를 다 끝내면 지도에 도장(sceneKey).
 * 축하 화면에서 '이어서 하기' = 다음 단계, 아니면 장면 화면으로.
 */
export function useStepFinish(sceneId: string, stepId: SceneStepId) {
  // 진도는 난이도마다 따로 (끝낼 때의 난이도 · 퀴즈 결과에서 다른 난이도로 다시 풀면 그 난이도)
  const lang = useContext(SceneLang);
  const tierNow = useQuizLevel();
  const [cel, setCel] = useState<{ result: CelebrateResult; next: SceneStepId | null; nextScene: { map: string; from: number; to: number; title: string } | null; nextMap: { id: string; title: string } | null; lockedNext: { no: number; title: string } | null } | null>(null);
  const maps = useQuery(situationMapsQuery());
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  const found = maps.data ? findScene(maps.data.maps, sceneId) : null;
  /**
   * 이 맵에서 다음에 할 퀘스트 (열린 퀘스트 · 아직 안 끝낸 것 · 비회원은 무료 챕터까지만) — 퀘스트를 끝내면 '다음 퀘스트하러 가볼까요?'.
   * 뒤쪽에서 먼저 찾고, 없으면 앞쪽에 남은 퀘스트
   */
  const nextSceneOf = () => {
    if (!found) return null;
    const can = (s: (typeof found.map.scenes)[number]) => s.no !== found.scene.no && sceneOpen(s) && !isDone(sceneKey(sceneIdOf(found.map.id, s.no))) && (allOpen || isFreeChapter(s.no));
    const nx = found.map.scenes.find((s) => s.no > found.scene.no && can(s)) ?? found.map.scenes.find(can);
    if (!nx) return null;
    return { map: found.map.id, from: found.scene.no, to: nx.no, title: nx.title };
  };
  /** 비회원: 무료 퀘스트를 끝냈고 다음 퀘스트가 회원 전용이면 그 퀘스트 — 누르면 회원 권유 창 (state/lock-hits chapterUpsell) */
  const lockedNextOf = () => {
    if (!found || allOpen) return null;
    const nx = found.map.scenes.find((s) => s.no > found.scene.no && sceneOpen(s) && !isFreeChapter(s.no));
    return nx ? { no: nx.no, title: nx.title } : null;
  };
  /** 이 맵 퀘스트를 다 끝냈으면 같은 언어의 다음 상황 맵 (없으면 null) */
  const nextMapOf = () => {
    if (!found || !maps.data || !allOpen) return null;
    const same = maps.data.maps.filter((m) => mapLang(m) === mapLang(found.map) && m.scenes.some(sceneOpen));
    const at = same.findIndex((m) => m.id === found.map.id);
    const nm = [...same.slice(at + 1), ...same.slice(0, at)].find((m) => m.scenes.some((s) => sceneOpen(s) && !isDone(sceneKey(sceneIdOf(m.id, s.no)))));
    return nm ? { id: nm.id, title: nm.title } : null;
  };
  const finish = (score?: { right: number; total: number }) => {
    stopSpeaking();
    const step = SCENE_STEPS.find((s) => s.id === stepId) ?? SCENE_STEPS[0];
    const lv = getQuizLevel(lang);
    const keyOf = (id: SceneStepId) => sceneStepKey(sceneId, id, lv);
    const key = keyOf(stepId);
    const mark = rewardMark();
    const first = markDone(key);
    clearPos(key);
    // 포인트: 난이도마다 그 단계를 처음 끝낼 때 한 번 (멱등키 'step:키' 에 난이도가 들어 있어요 · 초급은 예전 키라 이미 받은 사람은 또 받지 않아요)
    if (first) awardPoints(`step:${key}`, 'step', step.xp);
    const allDone = SCENE_STEPS.every((s) => isDone(keyOf(s.id)));
    // 장면 완료(지도에 도장 · 종이비행기 · 다음 장면 버튼)는 5번 단계를 끝낼 때만 — 순서를 바꿔 다른 단계가 마지막이어도 5번을 끝내야 완료돼요 (사용자 결정 2026-12-01)
    const questDone = allDone && stepId === LAST_STEP;
    const stamp = questDone ? markDone(sceneKey(sceneId)) : false;
    // 장면을 다 끝낸 순간 팔로워에게 '퀘스트 성공' (state/quest-share)
    if (stamp) shareQuest({ key: sceneKey(sceneId), title: sceneQuestTitle(sceneId), href: `/scene/${sceneId}` });
    // 큰 축하(종이비행기): 지도 도장을 처음 받을 때 · 다른 난이도를 처음 다 끝낼 때도 (그 난이도의 5번을 처음 끝낸 순간)
    const big = stamp || (questDone && first);
    // 다음 단계: 아직 안 한 단계 · 다 했는데 장면이 아직 완료 안 됐으면 5번으로 (5번을 끝내야 완료)
    // 다 끝낸 퀘스트를 다시 하는 중이면 순서상 다음 단계로 (미션 익히기 → 상황 롤플레이 …) — 전에는 다음이 없어서 퀘스트 화면으로 돌아갔어요 (2026-12-03)
    const at = SCENE_STEPS.findIndex((s) => s.id === stepId);
    const nextStep = SCENE_STEPS.find((s) => !isDone(keyOf(s.id))) ?? (isDone(sceneKey(sceneId)) ? SCENE_STEPS[at + 1] : SCENE_STEPS[SCENE_STEPS.length - 1]);
    // 축하음 · 진동은 축하 화면이 내요 (여기서 또 울리면 두 소리가 겹쳐요)
    setCel({
      result: {
        correct: score?.right ?? 0,
        total: score?.total ?? 0, // 점수 없는 단계(따라 말하기)는 정확도 칸 없이
        points: first && deviceRewards() ? step.xp : 0,
        goalDone: Math.min(getTodayDone(), DAILY_GOAL),
        goalTotal: DAILY_GOAL,
        sparks: sparksSince(mark),
        // 다섯 단계를 다 끝낸 순간: '장면 연습 완료!' 노랑 큰 축하 (프로토타입 stageDone · stageName = '장면 연습')
        unitComplete: big,
        tier: big ? 'session' : 'step',
        title: big ? '퀘스트 완료!' : `${step.t} 완료!`,
        // 장면 연습: 단계 완료는 보라 칸 · 다 끝내면 종이비행기 장면
        scene: true,
        // 다시 하는 단계는 포인트가 없어서 버튼에 +P 를 안 붙여요
        nextPoints: deviceRewards() && nextStep && !isDone(keyOf(nextStep.id)) ? nextStep.xp : undefined,
        // 위 진행 줄: 단계마다 '지금 몇 번째 단계' (3/5) · 퀘스트를 다 끝낸 종이비행기 축하 화면엔 진행 줄 없이 (사용자 요청 2026-12-03)
        where: big
          ? undefined
          : {
              groups: [{ label: '진행', cells: SCENE_STEPS.map((s) => (s.id === stepId ? 'now' : isDone(keyOf(s.id)) ? 'done' : 'todo')) }],
              label: `진행 ${SCENE_STEPS.findIndex((s) => s.id === stepId) + 1}/${SCENE_STEPS.length}`,
              note: step.t,
            },
      },
      next: nextStep?.id ?? null,
      // 퀘스트를 다 끝낼 때마다 (다시 끝내도) 다음 퀘스트 · 맵에 남은 퀘스트가 없으면 다음 상황 맵
      nextScene: questDone ? nextSceneOf() : null,
      nextMap: questDone ? nextMapOf() : null,
      lockedNext: questDone ? lockedNextOf() : null,
    });
  };
  // 장면 연습을 다 끝냈고 다음 장면이 있으면: 집 + [다음 장면하러 가볼까요?] → 라이브러리 상황 맵에서 팔로로가 다음 장면으로 뛰고 그 장면이 열려요
  const goNextScene = (n: { map: string; from: number; to: number }) => {
    setCel(null);
    hopToScene(n.map, n.from, n.to);
    router.navigate('/library' as Href);
  };
  // 다음 상황 맵 보러: 라이브러리 상황 맵에서 그 맵을 골라 둬요
  const goNextMap = (id: string) => {
    setCel(null);
    setLib({ sitMode: true, map: id });
    router.navigate('/library' as Href);
  };
  const ns = cel?.nextScene ?? null;
  const lk = !ns ? (cel?.lockedNext ?? null) : null;
  const nm = !ns && !lk ? (cel?.nextMap ?? null) : null;
  // 비회원이 무료 퀘스트를 끝냈어요: 다음 퀘스트 버튼 → 퀘스트 화면으로 돌아가며 회원 권유 창 (라이브러리에서 잠긴 퀘스트를 누를 때와 같아요)
  const goLockedNext = (n: { no: number }) => {
    setCel(null);
    backToHub(sceneId);
    setTimeout(() => lockedChapter(`퀘스트 ${n.no}`, true), UPSELL_AFTER_MS);
  };
  const celebrate = cel ? (
    <Celebrate
      visible
      result={cel.result}
      onHome={() => {
        setCel(null);
        backToHub(sceneId);
      }}
      onNext={cel.next ? () => router.replace({ pathname: '/scene/[id]/[step]', params: { id: sceneId, step: cel.next ?? 'mis' } }) : ns ? () => goNextScene(ns) : lk ? () => goLockedNext(lk) : nm ? () => goNextMap(nm.id) : undefined}
      nextLabel={cel.next ? undefined : ns ? nextSceneLabel(ns.title) : lk ? nextSceneLabel(lk.title) : nm ? `${nm.title} 맵 보러 갈까요?` : undefined}
      homeLabel="퀘스트 화면으로"
    />
  ) : null;
  return { finish, celebrate, finished: cel != null, doneLabel: sceneDoneLabel(sceneId, stepId, tierNow) };
}

/**
 * 단계 화면 틀 (#study 단계 · 위 줄 X / 진행 막대 또는 제목 / 소리).
 * X 는 '정말 그만할까요?' (끝낸 뒤엔 바로 장면 화면으로). onQuit 에서 멈춘 곳을 저장해요.
 */
export function StepShell({
  saves = false,
  sceneId,
  progress,
  title,
  finished,
  onQuit,
  dev,
  children,
}: {
  /** 그만둔 자리를 남기는 단계(상황 퀴즈)만 '여기까지 한 건 저장돼요' — 다른 단계는 다음에 처음부터 (2026-12-03) */
  saves?: boolean;
  sceneId: string;
  /** 진행 막대 (index 0부터) — 없으면 제목 줄 */
  progress?: { index: number; total: number };
  title?: string;
  finished?: boolean;
  onQuit?: () => void;
  /** 개발용 넘기기 (__DEV__ 에서만 그려요 · components/dev-skip) — 레슨과 같은 [다음 ›] [끝 ⏭] */
  dev?: { next?: () => void; finish?: () => void };
  children: ReactNode;
}) {
  const { noListen } = useLearnPrefs();
  const [ask, setAsk] = useState(false);
  // 안드로이드 뒤로 가기도 X 처럼 '정말 그만할까요?' (레슨과 같아요 · 전에는 묻지 않고 나가서 상황 퀴즈 멈춘 곳도 안 남았어요)
  useBackQuit(() => setAsk((a) => !a), !finished);
  const quit = () => {
    stopSpeaking();
    onQuit?.();
    backToHub(sceneId);
  };
  const close = () => {
    if (finished) quit();
    else {
      sfx('tap');
      setAsk(true);
    }
  };
  const toggleSound = () => {
    stopSpeaking();
    setNoListen(!noListen);
  };
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {progress ? (
        <LessonTop index={progress.index} total={progress.total} soundOff={noListen} onToggleSound={toggleSound} onClose={close} />
      ) : (
        <View style={styles.top}>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="그만하고 퀘스트 화면으로" style={styles.iconBtn} hitSlop={6}>
            <CloseIcon />
          </Pressable>
          <PText style={styles.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </PText>
          <SoundButton off={noListen} onPress={toggleSound} />
        </View>
      )}
      <View style={styles.flex}>
        {children}
        {/* 위 막대 아래로 스크롤되는 내용은 크림색으로 스르르 사라져요 — 선에 뚝 잘려 보이지 않게 (아래 반응 띠와 같은 결 · 점검 2026-12-05) */}
        <LinearGradient pointerEvents="none" colors={TOP_FADE} style={styles.topFade} />
      </View>
      {finished ? null : <DevSkip onNext={dev?.next} onFinish={dev?.finish} />}
      {/* 그만할까요?: 스터디 맵 레슨과 같은 아래 카드 (LessonModal) · 바탕을 누르면 계속하기 */}
      <LessonModal
        open={ask}
        img="purple"
        title="정말 그만할까요?"
        desc={saves ? '여기까지 한 건 저장돼요' : '다음에는 처음부터 해요'}
        yes="계속하기"
        no="그만하기"
        onYes={() => setAsk(false)}
        onDim={() => setAsk(false)}
        onNo={() => {
          setAsk(false);
          sfx('quit');
          quit();
        }}
      />
    </SafeAreaView>
  );
}

/** 위 가장자리 흐림: 크림 → 투명 */
const TOP_FADE = [Colors.cream, 'rgba(251,246,234,0)'] as const;

const styles = StyleSheet.create({
  topFade: { position: 'absolute', left: 0, right: 0, top: 0, height: 14 },
  safe: { flex: 1, backgroundColor: Colors.cream },
  flex: { flex: 1 },
  // 제목 줄도 레슨 위 줄(LessonTop)과 같은 높이 · 여백 · X 40 · 소리 버튼
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
});
