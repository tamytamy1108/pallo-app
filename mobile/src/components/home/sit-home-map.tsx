import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { situationMapsQuery } from '@/api/queries';
import { lockedChapter } from '@/components/common/trial-guide';
import { XmasBackLayer, XmasGarland } from '@/components/home/christmas';
import { NewYearBackLayer, NewYearBanner } from '@/components/home/new-year';
import { CurrentFx, NodeHop, Rider } from '@/components/home/map-current';
import { nextSceneNo, recentSitMap, sceneDone, setLib, useProgressVersion } from '@/components/library/library-state';
import { openScene } from '@/components/library/open-step';
import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { DARK_THEME, isSpecialSeason } from '@/constants/season';
import { LANGS, mapLang, sceneId, sceneOpen, type SituationMap } from '@/data/library';
import { sfx } from '@/lib/feedback';
import { canUse, FREE_CHAPTER, isFreeChapter } from '@/state/access';
import { useMe } from '@/state/me';
import { useStudyDays } from '@/state/progress';

import { ARROW_PATH, CHECK_PATH, LineIcon } from './icons';
import { SeasonLayer } from './season-deco';
import { ChestNode, DotPattern, MapPath, mapStyles as styles } from './study-map';
import { useSeason } from './use-season';

const NODE = 64;
const NODE_CUR = 78;
const LABEL_MAX = 180;
const LABEL_EDGE = 8;
const LOCK_PATH = 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3';
const ZIG = [-1, 0, 1, 0];
const LANG_INDEX = { en: 0, ja: 1 } as const;

type Point = { x: number; y: number };

/** 퀘스트 정류장 · 보상 상자 자리 (스터디 맵 길과 같은 꼬불꼬불 · 구역 알약은 없어요) */
function layout(width: number, count: number) {
  const amp = width / 2 - 52;
  // 첫 정류장 위 팔로로가 진도 막대에 닿지 않게 (캐릭터는 카드 선 안쪽에)
  let y = 104;
  const nodes: (Point & { i: number })[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: Math.round(width / 2 + ZIG[i % 4] * amp), y, i });
    y += 96;
  }
  const chest = { x: Math.round(width / 2 + ZIG[count % 4] * amp), y: y - 6 };
  return { nodes, chest, height: y + 70 };
}

/**
 * 시안 (2026-12-03): 1차 출시 동안 홈 스터디 맵 자리에 상황 맵.
 * 스터디 맵과 같은 카드 · 칩 줄 · 진도 막대 · 꼬불꼬불 길 · 팔로로 — 칩 = 상황 맵, 정류장 = 퀘스트. 누르면 그 퀘스트 화면.
 */
export function SitHomeMap({ onTop }: { onTop?: () => void }) {
  useProgressVersion();
  const myLang = useMe((m) => m.lang);
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  const doneAt = useStudyDays();
  const mapsQ = useQuery(situationMapsQuery());
  const lang = LANG_INDEX[myLang as keyof typeof LANG_INDEX] ?? 0;
  const maps = (mapsQ.data?.maps ?? []).filter((m) => mapLang(m) === lang);
  const [pickId, setPickId] = useState<string | null>(null);
  const cur = maps.find((m) => m.id === pickId) ?? recentSitMap(maps, doneAt);
  const [width, setWidth] = useState(0);
  const chipRow = useRef<ScrollViewInstance>(null);

  const season = useSeason();
  const theme = DARK_THEME[season] ?? null;
  const newYear = season === 'newyear';
  const onDark = theme ? theme.cream : Colors.ink;
  const labelDark = theme ? StyleSheet.flatten([styles.labelDark, { color: theme.cream, textShadowColor: theme.top }]) : null;

  const openLibrary = () => {
    sfx('tap');
    setLib({ sitMode: true, lang, ...(cur ? { map: cur.id } : null) });
    router.navigate('/library' as Href);
  };

  const scenes = cur?.scenes ?? [];
  const done = scenes.map((s) => !!cur && sceneOpen(s) && sceneDone(cur, s.no));
  const doneCount = done.filter(Boolean).length;
  const all = scenes.length > 0 && done.every(Boolean);
  const nx = cur ? nextSceneNo(cur) : undefined;
  const current = scenes.findIndex((s) => s.no === nx);
  const next = cur ? maps[maps.indexOf(cur) + 1] : undefined;
  const map = width && scenes.length ? layout(width, scenes.length) : null;

  const tapQuest = (m: SituationMap, no: number) => {
    const s = m.scenes.find((x) => x.no === no);
    if (!s || !sceneOpen(s)) {
      showToast(`${s ? s.title : '이'} 퀘스트는 곧 열려요`);
      return;
    }
    if (!allOpen && !isFreeChapter(no)) {
      lockedChapter(`퀘스트 ${no}`, sceneDone(m, FREE_CHAPTER));
      return;
    }
    openScene(sceneId(m.id, no));
  };

  return (
    <Raised radius={26}>
      <View style={StyleSheet.flatten([styles.card, theme && { backgroundColor: theme.bg }, newYear && styles.cardNewYear])}>
        {season === 'xmas' ? <XmasBackLayer /> : season === 'newyear' ? <NewYearBackLayer /> : <DotPattern />}
        {!isSpecialSeason(season) && <SeasonLayer season={season} />}
        {season === 'xmas' && <XmasGarland />}
        {newYear && <NewYearBanner />}

        <View style={styles.content}>
          <View style={styles.head}>
            <View style={styles.headLeft}>
              <View style={styles.pillDark}>
                <PText style={styles.pillDarkText} color={Colors.white}>
                  상황 맵 · {LANGS[lang].ko}
                </PText>
              </View>
            </View>
            <Pressable onPress={openLibrary} accessibilityRole="button" accessibilityLabel="라이브러리 상황 맵에서 전체 보기">
              {({ pressed }) => (
                <Raised radius={16} pressed={pressed}>
                  <View style={styles.allBtn}>
                    <PText style={styles.allText}>전체 보기</PText>
                  </View>
                </Raised>
              )}
            </Pressable>
          </View>

          {cur ? (
            <>
              <PText variant="title" numberOfLines={2} style={styles.title} color={onDark}>
                {cur.title} 맵
              </PText>

              {/* 칩 = 상황 맵 (스터디 맵의 과 칩 자리) */}
              <ScrollView ref={chipRow} horizontal showsHorizontalScrollIndicator={false} style={styles.chapScroll} contentContainerStyle={styles.chapRow}>
                {maps.map((m) => {
                  const on = m.id === cur.id;
                  const full = m.scenes.every((s) => !sceneOpen(s) || sceneDone(m, s.no));
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        sfx('tap');
                        setPickId(m.id);
                      }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${m.title} 맵`}
                      style={({ pressed }) => StyleSheet.flatten([styles.chap, full && styles.chapDone, on && styles.chapOn, pressed && styles.chapPressed])}>
                      <PText style={styles.chapTextKo} color={on ? Colors.white : Colors.ink}>
                        {m.title}
                      </PText>
                      {full && <LineIcon d={CHECK_PATH} size={12} width={3.6} color={on ? Colors.yellow : Colors.ink} />}
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.prog}>
                <View style={styles.track}>
                  <View style={StyleSheet.flatten([styles.fill, { width: `${(doneCount / Math.max(1, scenes.length)) * 100}%` }])} />
                </View>
                <PText style={styles.progText} color={onDark}>
                  {doneCount}/{scenes.length}
                </PText>
              </View>

              <View style={StyleSheet.flatten([styles.map, { height: map?.height ?? 900 }])} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
                {map && (
                  <>
                    <MapPath map={map} done={done} all={all} width={width} />
                    {map.nodes.map((n) => {
                      const s = scenes[n.i];
                      const isCur = n.i === current;
                      const isDoneQ = done[n.i];
                      const locked = !sceneOpen(s) || (!allOpen && !isFreeChapter(s.no));
                      const size = isCur ? NODE_CUR : NODE;
                      return (
                        <View key={s.no} style={StyleSheet.flatten([styles.nodeWrap, { left: n.x - size / 2, top: n.y - size / 2, width: size }])}>
                          {isCur && (
                            <View style={{ position: 'absolute', left: size / 2, top: size / 2 }}>
                              <CurrentFx />
                            </View>
                          )}
                          <Pressable onPress={() => tapQuest(cur, s.no)} accessibilityRole="button" accessibilityLabel={`퀘스트 ${s.no} ${s.title}${isDoneQ ? ', 완료' : locked ? ', 잠김' : ''}`}>
                            {({ pressed }) => (
                              <NodeHop on={isCur && !pressed} style={{ width: size, height: size + 5 }}>
                                <View
                                  style={StyleSheet.flatten([
                                    styles.node,
                                    { width: size, height: size, borderRadius: size / 2, backgroundColor: isCur || isDoneQ ? Colors.rosePink : Colors.white },
                                    pressed && styles.nodePressed,
                                  ])}>
                                  {isDoneQ ? (
                                    <LineIcon d={CHECK_PATH} size={28} width={3.2} />
                                  ) : locked ? (
                                    <LineIcon d={LOCK_PATH} size={24} width={2.4} color="#A39C8E" />
                                  ) : (
                                    <PText style={isCur ? styles.nodeNumCur : styles.nodeNum} color={isCur ? Colors.ink : '#A39C8E'}>
                                      {s.no}
                                    </PText>
                                  )}
                                </View>
                              </NodeHop>
                            )}
                          </Pressable>
                          <View style={{ width: Math.min(LABEL_MAX, 2 * (Math.min(n.x, width - n.x) - LABEL_EDGE)) }}>
                            <PText numberOfLines={2} style={StyleSheet.flatten([styles.nodeLabel, labelDark])}>
                              {s.title}
                            </PText>
                          </View>
                          {isCur && (
                            <View style={{ position: 'absolute', left: size / 2, top: size / 2, zIndex: 4 }}>
                              <Rider />
                            </View>
                          )}
                        </View>
                      );
                    })}
                    <ChestNode
                      label={`${cur.title} 맵`}
                      x={map.chest.x}
                      y={map.chest.y}
                      ready={all}
                      opened={false}
                      labelDark={labelDark}
                      shake={0}
                      rider={current < 0 ? (map.chest.x > width / 2 ? -1 : 1) : 0}
                      onPress={() => showToast(all ? '보상은 곧 열려요' : `퀘스트 ${scenes.length}개를 모두 끝내면 열려요`)}
                    />
                  </>
                )}
              </View>
            </>
          ) : mapsQ.isPending ? (
            <LoadingState />
          ) : mapsQ.isError ? (
            <ErrorState message="상황 맵을 불러오지 못했어요" onRetry={() => void mapsQ.refetch()} />
          ) : (
            <EmptyState title="열린 상황 맵이 없어요" />
          )}

          {next ? (
            <Pressable
              onPress={() => {
                sfx('tap');
                setPickId(next.id);
                onTop?.();
              }}
              accessibilityRole="button"
              accessibilityLabel={`다음 맵 ${next.title}`}
              style={styles.nextWrap}>
              {({ pressed }) => (
                <Raised radius={20} pressed={pressed}>
                  <View style={styles.nextBtn}>
                    <PText style={styles.nextText} numberOfLines={1}>
                      다음 맵 · {next.title}
                    </PText>
                    <LineIcon d={ARROW_PATH} size={22} width={2.4} />
                  </View>
                </Raised>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>
    </Raised>
  );
}
