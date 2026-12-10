import { useLocalSearchParams, type Href } from 'expo-router';
import { router } from '@/lib/router';
import { Stack } from 'expo-router/js-stack';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { SCREEN } from '@/lib/transitions';
import { HubBody, HubTop, SceneListSheet, StepPopup } from '@/components/scene/hub';
import { clearQuizPos, SceneLang, useQuizLevel } from '@/components/scene/scene-store';
import { showToast } from '@/components/ui/toast';
import { useScene } from '@/components/scene/use-scene';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { SCENE_STEPS, sceneIdOf, sceneNoOf, sceneStepKey, type SceneStep, type SceneWithContent, type SituationMap } from '@/data/situation';
import { clearPos, isDone, sceneKey, useSavedPos, useSavedTotal } from '@/state/progress';
import { ChapterGate } from '@/components/common/member-lock';
import { canUse, FREE_CHAPTER, isFreeChapter } from '@/state/access';
import { useMe } from '@/state/me';
import { lockedChapter } from '@/components/common/trial-guide';
import { josa } from '@/lib/josa';
import { useCloseOnBlur } from '@/lib/use-close-on-blur';
import { preloadSceneStep } from '@/components/library/open-step';
import { leaveToLibrary } from '@/components/library/library-state';
import { mapLang } from '@/data/library';
import { JaRubyProvider } from '@/components/ui/ja-ruby';
import { rubyModeOfTier } from '@/data/ja/furigana';

/**
 * 상황 맵 장면 화면 (프로토타입 openStudy → showHub, 상황 맵이면 '장면' 화면).
 * 레벨 고르기 화면은 없어요 — 난이도 하 · 중 · 상은 라이브러리 장면 카드나 이 화면 미션 칸에서 골라요. 단계를 누르면 단계 팝업 → /scene/[id]/[단계].
 * id = '맵 id-장면 번호' (예: travel-1). 맵은 16 `/library/maps`, 장면 콘텐츠는 18 `/lessons/:id` 로 받아요.
 */
/** 일본어 퀘스트 화면: 고른 단계(초급 · 중급 · 고급)대로 읽기를 달아요 */
function HubRuby({ children }: { children: ReactNode }) {
  const lv = useQuizLevel(JA_LANG);
  return <JaRubyProvider mode={rubyModeOfTier(lv)}>{children}</JaRubyProvider>;
}

function SceneScreen() {
  // step: 지도에서 하던 퀘스트를 골랐을 때 바로 띄울 단계 시작 창
  const { id, step } = useLocalSearchParams<{ id: string; step?: string }>();
  const load = useScene(id);
  if (load.state !== 'ready') {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        {load.state === 'loading' ? <LoadingState /> : load.state === 'error' ? <ErrorState message={load.message} onRetry={load.retry} /> : <EmptyState title="커밍순" />}
      </SafeAreaView>
    );
  }
  // 퀘스트 화면의 난이도는 이 맵 언어의 난이도 (영어 · 일본어 따로)
  return (
    <SceneLang.Provider value={load.map.lang}>
      {/* 일본어 퀘스트 화면도 단계 화면처럼 읽기(요미가나 · 로마자)를 달아요 — 미션 목록 · 제목에 읽기가 없었어요 (점검 2026-12-05) */}
      {load.map.lang === JA_LANG ? (
        <HubRuby>
          <SceneHub key={id} sceneId={sceneIdOf(load.map.id, load.scene.no)} map={load.map} scene={load.scene} openStep={step} />
        </HubRuby>
      ) : (
        <SceneHub key={id} sceneId={sceneIdOf(load.map.id, load.scene.no)} map={load.map} scene={load.scene} openStep={step} />
      )}
    </SceneLang.Provider>
  );
}

/** 라이브러리 상황 맵의 이 맵으로 (주소로 바로 들어왔을 때도 · components/library/library-state) */
const leave = (map: SituationMap) => leaveToLibrary({ sitMode: true, map: map.id, lang: mapLang(map) });

function SceneHub({ sceneId, map, scene, openStep: first }: { sceneId: string; map: SituationMap; scene: SceneWithContent; openStep?: string }) {
  const [sheet, setSheet] = useState(false);
  // 비회원은 맵마다 첫 퀘스트만 — 목록에서 고를 때도 라이브러리와 같은 잠김 안내 (state/access)
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  const [pop, setPop] = useState<SceneStep | null>(() => SCENE_STEPS.find((s) => s.id === first) ?? null);
  useCloseOnBlur(() => setPop(null));
  // 멈춘 곳 · 끝냄은 지금 고른 난이도의 것 (난이도마다 따로)
  const lv = useQuizLevel();
  const popPos = useSavedPos(pop ? sceneStepKey(sceneId, pop.id, lv) : '');
  // 멈춘 곳의 전체 문제 수 (상황 퀴즈가 남겨요) — 없으면 막대 없이 '하던 곳이 있어요'
  const popTotal = useSavedTotal(pop ? sceneStepKey(sceneId, pop.id, lv) : '');

  const openStep = (s: SceneStep, mode: 'start' | 'resume' | 'restart') => {
    setPop(null);
    if (mode === 'restart') {
      clearPos(sceneStepKey(sceneId, s.id, lv));
      if (s.id === 'exq') clearQuizPos(sceneId, lv);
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
          leave(map);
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
        lockedOf={(no) => !allOpen && !isFreeChapter(no)}
        onClose={() => setSheet(false)}
        onPick={(x) => {
          if (!x.contentId) {
            showToast(`퀘스트 ${x.no}${josa(String(x.no), '은', '는')} 커밍순이에요`);
            return;
          }
          if (!allOpen && !isFreeChapter(x.no)) {
            setSheet(false);
            lockedChapter(`퀘스트 ${x.no}`, isDone(sceneKey(sceneIdOf(map.id, FREE_CHAPTER))));
            return;
          }
          setSheet(false);
          if (x.no !== scene.no) router.replace(`/scene/${sceneIdOf(map.id, x.no)}` as Href);
        }}
      />
      <StepPopup
        step={pop}
        index={pop ? SCENE_STEPS.indexOf(pop) : 0}
        done={pop ? isDone(sceneStepKey(sceneId, pop.id, lv)) : false}
        pos={popPos}
        total={popTotal ?? 0}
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
  const no = sceneNoOf(id);
  return (
    <ChapterGate free={isFreeChapter(no)} label={`퀘스트 ${no}`}>
      <SceneScreen />
    </ChapterGate>
  );
}

/** 일본어 맵 언어 번호 (data/maps LANGS 순서 · [step].tsx 와 같아요) */
const JA_LANG = 1;
