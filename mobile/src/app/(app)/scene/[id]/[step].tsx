import { useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { useEffect, type ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { SCREEN } from '@/lib/transitions';
import { holdStudyLang } from '@/lib/study-lang';
import { BankStep } from '@/components/scene/bank';
import { FlowStep } from '@/components/scene/flow';
import { MissionStep } from '@/components/scene/mission';
import { QuizStep } from '@/components/scene/quiz';
import { TalkStep } from '@/components/scene/talk';
import { SceneLang, useQuizLevel } from '@/components/scene/scene-store';
import { useScene } from '@/components/scene/use-scene';
import { JaRubyProvider } from '@/components/ui/ja-ruby';
import { rubyModeOfTier } from '@/data/ja/furigana';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { Colors } from '@/constants/theme';
import { isSceneStep, sceneIdOf, sceneNoOf, type SceneStepId, type SceneWithContent } from '@/data/situation';
import { ChapterGate } from '@/components/common/member-lock';
import { isFreeChapter } from '@/state/access';
import { setLastQuest } from '@/state/progress';

const STEP_VIEW: Record<SceneStepId, (p: { sceneId: string; scene: SceneWithContent }) => ReactElement> = { mis: MissionStep, flow: FlowStep, bank: BankStep, exq: QuizStep, talk: TalkStep };

/**
 * 상황 장면 단계 화면 (프로토타입 #study openStep): 미션 익히기 · 장면 롤플레이 · Word Bank · 상황 퀴즈 · AI 미션 대화.
 * /scene/travel-1/exq 처럼 열어요. 끝내면 축하 → 다음 단계 또는 장면 화면.
 */
/** 일본어 장면 단계 동안 공부 언어 = 일본어 (일본어 레슨 화면과 같아요) — 듣기 버튼 · '일본어로 …' 안내 글이 '영어'로 나오던 걸 막아요 (점검 2026-12-05) */
function HoldJa() {
  useEffect(() => holdStudyLang('ja'), []);
  return null;
}

function SceneStepScreen() {
  const { id, step } = useLocalSearchParams<{ id: string; step: string }>();
  // 장면 화면에서 이미 받은 맵 · 콘텐츠면 기다리지 않아요
  const load = useScene(id);
  // 일본어 장면: 초급 요미가나 모두 · 중급 처음 나온 한자만 · 고급 없음 (빠진 읽기는 힌트에서)
  const lv = useQuizLevel(JA_LANG);
  // 퀘스트 단계를 열면 남겨요 → 마이 '이어서 공부하기' · 알림 '나도 이어서 하기'가 이 상황 맵으로 (state/progress lastStudyPlace)
  const openMap = load.state === 'ready' && isSceneStep(step) ? load.map.id : null;
  useEffect(() => {
    if (openMap) setLastQuest(openMap);
  }, [openMap]);
  if (load.state !== 'ready' || !isSceneStep(step)) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        {load.state === 'loading' ? <LoadingState /> : load.state === 'error' ? <ErrorState message={load.message} onRetry={load.retry} /> : <EmptyState title="커밍순" />}
      </SafeAreaView>
    );
  }
  const sceneId = sceneIdOf(load.map.id, load.scene.no);
  const Step = STEP_VIEW[step];
  return (
    <>
      {/* 단계는 장면 화면 위로 쌓여요 (뒤로 가기 = 장면 화면). 스와이프로 닫으면 멈춘 곳을 못 남겨서 막아요 */}
      <Stack.Screen options={{ ...SCREEN.push, gestureEnabled: false }} />
      {/* 단계 안의 난이도는 이 맵 언어의 난이도 (영어 · 일본어 따로 기억해요) */}
      <SceneLang.Provider value={load.map.lang}>
        {load.map.lang === JA_LANG ? (
          <JaRubyProvider mode={rubyModeOfTier(lv)}>
            <HoldJa />
            <Step key={`${sceneId}-${step}`} sceneId={sceneId} scene={load.scene} />
          </JaRubyProvider>
        ) : (
          <Step key={`${sceneId}-${step}`} sceneId={sceneId} scene={load.scene} />
        )}
      </SceneLang.Provider>
    </>
  );
}

/** 맵 lang 번호: 일본어 (data/maps LANGS 순서 — 0 영어 · 1 일본어) */
const JA_LANG = 1;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
});

/** 비회원은 상황 맵마다 첫 퀘스트만 (components/common/member-lock ChapterGate) */
export default function SceneStepScreenGate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const no = sceneNoOf(id);
  return (
    <ChapterGate free={isFreeChapter(no)} label={`퀘스트 ${no}`}>
      <SceneStepScreen />
    </ChapterGate>
  );
}
