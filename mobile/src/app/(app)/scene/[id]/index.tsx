import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { SCREEN } from '@/lib/transitions';
import { HubBody, HubTop, SceneListSheet, StepPopup } from '@/components/scene/hub';
import { clearQuizPos } from '@/components/scene/scene-store';
import { showToast } from '@/components/ui/toast';
import { useScene } from '@/components/scene/use-scene';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { SCENE_STEPS, sceneIdOf, sceneStepKey, type SceneStep, type SceneWithContent, type SituationMap } from '@/data/situation';
import { clearPos, isDone, sceneKey, useSavedPos } from '@/state/progress';
import { ChapterGate } from '@/components/common/member-lock';
import { isFreeChapter } from '@/state/access';
import { useCloseOnBlur } from '@/lib/use-close-on-blur';
import { preloadSceneStep } from '@/components/library/open-step';

/**
 * 상황 맵 장면 화면 (프로토타입 openStudy → showHub, 상황 맵이면 '장면' 화면).
 * 레벨 고르기 화면은 없어요 — 난이도 하 · 중 · 상은 라이브러리 장면 카드나 이 화면 미션 칸에서 골라요. 단계를 누르면 단계 팝업 → /scene/[id]/[단계].
 * id = '맵 id-장면 번호' (예: travel-1). 맵은 16 `/library/maps`, 장면 콘텐츠는 18 `/lessons/:id` 로 받아요.
 */
function SceneScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useScene(id);
  if (load.state !== 'ready') {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        {load.state === 'loading' ? <LoadingState /> : load.state === 'error' ? <ErrorState message={load.message} onRetry={load.retry} /> : <EmptyState title="곧 열려요" />}
      </SafeAreaView>
    );
  }
  return <SceneHub key={id} sceneId={sceneIdOf(load.map.id, load.scene.no)} map={load.map} scene={load.scene} />;
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/library'));

function SceneHub({ sceneId, map, scene }: { sceneId: string; map: SituationMap; scene: SceneWithContent }) {
  const [sheet, setSheet] = useState(false);
  const [pop, setPop] = useState<SceneStep | null>(null);
  useCloseOnBlur(() => setPop(null));
  const popPos = useSavedPos(pop ? sceneStepKey(sceneId, pop.id) : '');

  const openStep = (s: SceneStep, mode: 'start' | 'resume' | 'restart') => {
    setPop(null);
    if (mode === 'restart') {
      clearPos(sceneStepKey(sceneId, s.id));
      if (s.id === 'exq') clearQuizPos(sceneId);
    }
    router.push({ pathname: '/scene/[id]/[step]', params: { id: sceneId, step: s.id } });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <HubTop
        map={map}
        onBack={() => {
          sfx('back');
          leave();
        }}
        onList={() => {
          sfx('tap');
          setSheet(true);
        }}
      />
      <View style={styles.flex}>
        <HubBody
          map={map}
          scene={scene}
          onListen={() => router.push(`/listening?key=${sceneId}` as Href)}
          onStep={(s) => {
            sfx('tap');
            preloadSceneStep();
            setPop(s);
          }}
        />
      </View>
      <SceneListSheet
        open={sheet}
        map={map}
        current={scene.no}
        doneOf={(no) => isDone(sceneKey(sceneIdOf(map.id, no)))}
        onClose={() => setSheet(false)}
        onPick={(x) => {
          if (!x.contentId) {
            showToast(`퀘스트 ${x.no}은 교재 데이터가 들어오면 열려요`);
            return;
          }
          setSheet(false);
          if (x.no !== scene.no) router.replace(`/scene/${sceneIdOf(map.id, x.no)}` as Href);
        }}
      />
      <StepPopup
        step={pop}
        index={pop ? SCENE_STEPS.indexOf(pop) : 0}
        done={pop ? isDone(sceneStepKey(sceneId, pop.id)) : false}
        pos={popPos}
        total={pop?.id === 'exq' ? 15 : 0}
        onClose={() => setPop(null)}
        onGo={(_, mode) => pop && openStep(pop, mode)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  flex: { flex: 1 },
});

/** 비회원은 상황 맵마다 첫 퀘스트만 (components/common/member-lock ChapterGate) */
export default function SceneScreenGate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // 퀘스트(장면) id = '맵 id-번호' (예: travel-2)
  const no = Number(id?.slice(id.lastIndexOf('-') + 1)) || 1;
  return (
    <ChapterGate free={isFreeChapter(no)} label={`퀘스트 ${no}`}>
      <SceneScreen />
    </ChapterGate>
  );
}
