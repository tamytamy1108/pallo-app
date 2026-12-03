import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';
import Svg, { Path } from 'react-native-svg';

import { apiErrorMessage } from '@/api/errors';
import { bookShelfQuery } from '@/api/queries';
import { BackButton } from '@/components/ui/back-button';
import { Pressable } from '@/components/ui/pressable';
import { SCREEN } from '@/lib/transitions';
import { LessonSheet } from '@/components/library/lesson-sheet';
import { openStep, preloadLesson } from '@/components/library/open-step';
import { HeadphoneIcon, ListenCard, UnitHero, UnitSummary } from '@/components/library/unit-parts';
import { LockRow } from '@/components/library/lib-panel';
import { StopPopup } from '@/components/home/stop-popup';
import { Raised } from '@/components/ui/raised';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { STAGES, STAGE_COLOR, STAGE_KO, findLevel, nowStepIndex, stepKick, levelLabel, stepsOf, stepsSoon, parseUnitId, stepTitle, unitChipAt, unitId, type StageKey, type Step, type StudyLevel, type Lesson } from '@/data/library';
import { sfx } from '@/lib/feedback';
import { leaveToLibrary } from '@/components/library/library-state';
import { isDone, stepKey, useDoneCount, useIsDone, useLastStep, useSavedPos } from '@/state/progress';
import { ChapterGate } from '@/components/common/member-lock';
import { isFreeLesson } from '@/state/access';
import { usePullRefresh } from '@/components/ui/pull-refresh';
import { useCloseOnBlur } from '@/lib/use-close-on-blur';

/** 커밍순 줄의 흐린 글자색 (components/library/lib-panel LockRow 와 같아요) */
const SOON_INK = '#8C8597';

/** 라이브러리 스터디 맵으로 (주소로 바로 들어왔을 때도 · components/library/library-state) */
const back = () => leaveToLibrary({ sitMode: false });

/**
 * 과 화면 (프로토타입 #study · showHub): 표지 · 제목 → 오늘의 패턴(이번 회차) → 리스닝 룸 → 예습 · 본학습 · 복습 탭 → 단계 카드.
 * 단계 카드: 다음 할 단계 = 연노랑 + '다음', 하다 만 단계 = '이어서', 끝낸 단계 = 체크. 누르면 시작 창 → 레슨.
 */
function UnitScreen() {
  // '/unit/1-1' (레벨-과) · 홈 스터디 맵의 '/unit/1?lv=1' 둘 다 받아요
  const { id, lv: lvParam } = useLocalSearchParams<{ id: string; lv?: string }>();
  const { lv, no } = id?.includes('-') ? parseUnitId(id) : { lv: Number(lvParam ?? 1), no: Number(id) };
  // 과 목록은 17 /library/books 책장에서 (라이브러리 탭에서 받아 둔 값)
  const shelf = useQuery(bookShelfQuery());
  if (shelf.isPending || shelf.isError)
    return (
      <SafeAreaView style={styles.safe}>
        <TopBar title="" onList={() => {}} />
        {shelf.isPending ? <LoadingState /> : <ErrorState message={apiErrorMessage(shelf.error)} onRetry={() => shelf.refetch()} />}
      </SafeAreaView>
    );
  const L = findLevel(shelf.data, lv);
  const ls = L?.lessons.find((x) => x.no === no);
  if (!L || !ls || !ls.data)
    return (
      <SafeAreaView style={styles.safe}>
        <TopBar title="" onList={() => {}} />
        <EmptyState title="교재 데이터가 들어오면 열려요" />
      </SafeAreaView>
    );
  return <UnitBody key={`${lv}-${no}`} L={L} ls={ls} />;
}

function UnitBody({ L, ls }: { L: StudyLevel; ls: Lesson }) {
  const endPad = useScrollEndPad();
  const pull = usePullRefresh();
  useDoneCount(`${L.lv}:${ls.no}:`);
  const steps = stepsOf(L, ls);
  const doneIn = (k: StageKey) => steps[k].filter((s) => isDone(stepKey(L.lv, ls.no, s.id))).length;
  // 과 전체 단계 (번호 = 홈 맵 정류장 번호) · 지금 할 단계 (data/library nowStepIndex — 홈 맵 캐릭터와 같은 기준)
  const all = STAGES.flatMap((k) => steps[k].map((s) => ({ s, stage: k })));
  const last = useLastStep();
  const nowAt = nowStepIndex(all.map((x) => x.s.id), (id) => isDone(stepKey(L.lv, ls.no, id)), last?.lv === L.lv && last.unit === ls.no ? last.step : undefined);
  const nextId = nowAt >= 0 ? all[nowAt].s.id : undefined;
  const numOf = (id: string) => all.findIndex((x) => x.s.id === id) + 1;
  // 처음 열면 지금 할 단계가 있는 구역부터 (다 끝냈으면 복습)
  const [stage, setStage] = useState<StageKey>(() => (nowAt >= 0 ? all[nowAt].stage : 'post'));
  const [sheet, setSheet] = useState(false);
  const [pop, setPop] = useState<{ s: Step } | null>(null);
  useCloseOnBlur(() => setPop(null));
  const list = steps[stage];
  const popKey = pop ? stepKey(L.lv, ls.no, pop.s.id) : '';
  const soon = stepsSoon(L);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <TopBar title={`${levelLabel(L)} ${L.series}`} onList={() => setSheet(true)} />
      <ScrollView {...pull.scrollProps} contentContainerStyle={[styles.body, { paddingBottom: endPad }]}>
        <UnitHero L={L} ls={ls} />
        <UnitSummary L={L} ls={ls} />
        {soon ? (
          // 1차 출시: 리스닝 룸 · 예습 · 본학습 · 복습은 커밍순 — 위 자료 PDF 는 내려받을 수 있어요 (constants/launch)
          <View style={styles.soonList}>
            <LockRow no="" lead={<HeadphoneIcon size={20} color={SOON_INK} />} title="리스닝 룸" sub="문장 이어 듣기" />
            {STAGES.map((k, i) => (
              <LockRow key={k} no={String(i + 1).padStart(2, '0')} title={STAGE_KO[k]} sub={steps[k].map((s) => stepTitle(s, ls.data)).join(' · ')} />
            ))}
          </View>
        ) : (
          <>
        <ListenCard onPress={() => router.push(`/listening?unit=${unitId(L.lv, ls.no)}` as Href)} />
        <StageTabs stage={stage} counts={STAGES.map((k) => `${doneIn(k)}/${steps[k].length}`)} onStage={setStage} />
        <View style={styles.steps}>
          {list.map((s) => (
            <StepCard
              key={s.id}
              L={L}
              ls={ls}
              s={s}
              n={numOf(s.id)}
              stage={stage}
              next={s.id === nextId}
              onPress={() => {
                preloadLesson(L.lv);
                setPop({ s });
              }}
            />
          ))}
        </View>
          </>
        )}
      </ScrollView>
      <LessonSheet open={sheet} onClose={() => setSheet(false)} L={L} current={ls.no} />
      <StopPopup
        step={pop ? { title: stepTitle(pop.s, ls.data), xp: pop.s.xp } : null}
        kicker={pop ? stepKick(stage, numOf(pop.s.id)) : ''}
        stepKeyText={popKey}
        onClose={() => setPop(null)}
        onGo={(mode) => {
          const s = pop?.s;
          setPop(null);
          if (s) openStep(L.lv, ls.no, s.id, mode);
        }}
      />
    </SafeAreaView>
  );
}

/** 위 줄: ‹ 뒤로 · 가운데 'LV.1 EVERYDAY ENGLISH ▾' (누르면 과 목록) */
function TopBar({ title, onList }: { title: string; onList: () => void }) {
  return (
    <View style={styles.top}>
      <BackButton onPress={back} label="라이브러리로" />
      {title ? (
        <Pressable
          onPress={() => {
            sfx('tap');
            onList();
          }}
          accessibilityRole="button"
          accessibilityLabel="과 목록 열기"
          style={styles.mid}>
          <PText style={styles.midText} numberOfLines={1}>
            {title}
          </PText>
          <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M6 9l6 6 6-6" />
          </Svg>
        </Pressable>
      ) : null}
      <View style={styles.backBtn} />
    </View>
  );
}

/** 예습 · 본학습 · 복습 (프로토타입 .segtabs.st-stagetabs) — 바꿔도 스크롤 위치 그대로 */
function StageTabs({ stage, counts, onStage }: { stage: StageKey; counts: string[]; onStage: (k: StageKey) => void }) {
  return (
    <View style={styles.seg} accessibilityRole="tablist">
      {STAGES.map((k, i) => {
        const on = k === stage;
        return (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              sfx('tap');
              onStage(k);
            }}
            style={[styles.segBtn, on && styles.segOn]}>
            <PText style={styles.segText} color={on ? Colors.white : Colors.ink}>
              {STAGE_KO[k]}
              <PText style={styles.segEm} color={on ? Colors.white : Colors.ink}>
                {'  '}
                {counts[i]}
              </PText>
            </PText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 단계 카드 (프로토타입 .st-step): 번호(끝내면 체크) · 이름 · 설명 · 다음/이어서/다시 하기 · +P */
/** 단계 카드 하나 — n = 과 전체에서 몇 번째 단계 (홈 맵 정류장 번호와 같아요) */
function StepCard({ L, ls, s, n, stage, next, onPress }: { L: StudyLevel; ls: Lesson; s: Step; n: number; stage: StageKey; next: boolean; onPress: () => void }) {
  const key = stepKey(L.lv, ls.no, s.id);
  const done = useIsDone(key);
  const resume = useSavedPos(key) !== undefined;
  const tag = resume ? '이어서' : next ? '다음' : done ? '다시 하기' : '';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${stepTitle(s, ls.data)} ${tag}`}>
      {({ pressed }) => (
        <Raised radius={22} pressed={pressed} style={styles.tight}>
          <View style={[styles.step, next && styles.stepNext]}>
            <View style={[styles.sn, (next || done) && { backgroundColor: STAGE_COLOR[stage] }]}>
              {done ? (
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="m5 12 5 5 9-10" />
                </Svg>
              ) : (
                <PText style={styles.snText}>{n}</PText>
              )}
            </View>
            <View style={styles.stepT}>
              <PText style={styles.stepB}>{stepTitle(s, ls.data)}</PText>
              <PText style={styles.stepS}>{s.d}</PText>
            </View>
            <View style={styles.min}>
              {tag ? <PText style={styles.minB}>{tag}</PText> : null}
              <PText style={styles.minText}>+{s.xp}P</PText>
            </View>
          </View>
        </Raised>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mid: { flex: 1, height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 },
  midText: { flexShrink: 1, fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  body: { paddingTop: 6, paddingHorizontal: 16, gap: 10 },
  seg: { flexDirection: 'row', gap: 6, padding: 5, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  segBtn: { flex: 1, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: Colors.ink },
  segText: { fontFamily: Font.body800, fontSize: 14, lineHeight: 19 },
  segEm: { fontFamily: Font.display, fontSize: 11, lineHeight: 19, opacity: 0.75 },
  steps: { gap: 10 },
  soonList: { gap: 8 },
  tight: { marginBottom: 0 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  stepNext: { backgroundColor: '#FFFBE0' },
  sn: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  snText: { fontFamily: Font.display, fontSize: 13, lineHeight: 16 },
  stepT: { flex: 1, minWidth: 0, gap: 2 },
  stepB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 19.5, letterSpacing: -0.2 },
  stepS: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  min: { alignItems: 'flex-end' },
  minB: { fontFamily: Font.body900, fontSize: 12, lineHeight: 18 },
  minText: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16.5, color: Colors.inkSub },
});

/** 비회원은 교재마다 첫 과(회)만 (components/common/member-lock ChapterGate · state/access isFreeLesson) */
export default function UnitScreenGate() {
  const { id, lv: lvParam } = useLocalSearchParams<{ id: string; lv?: string }>();
  const { lv, no } = id?.includes('-') ? parseUnitId(id) : { lv: Number(lvParam ?? 1), no: Number(id ?? 1) };
  return (
    <ChapterGate free={isFreeLesson(lv, no)} label={unitChipAt(lv, no)}>
      <UnitScreen />
    </ChapterGate>
  );
}
