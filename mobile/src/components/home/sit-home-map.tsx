import { useQuery } from '@tanstack/react-query';
import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect, useRef, useState } from 'react';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, ScrollView, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { situationMapsQuery } from '@/api/queries';
import { lockedChapter } from '@/components/common/trial-guide';
import type { DecoBox } from '@/components/home/christmas';
import { CurrentFx, hopPath, LandBounce, NodeHop, Rider, useRiderHop } from '@/components/home/map-current';
import { libStore, markMapSeen, nextSceneNo, recentSitMap, sceneDone, setLib, useProgressVersion } from '@/components/library/library-state';
import { openScene } from '@/components/library/open-step';
import { MapCoverMini } from '@/components/scene/map-cover-mini';
import { useCenterChip } from '@/lib/center-chip';
import { showTabFromTop } from '@/lib/tab-reselect';
import { Pressable } from '@/components/ui/pressable';
import { diveInto } from '@/components/ui/start-burst';
import { Raised } from '@/components/ui/raised';
import { Sheet } from '@/components/ui/sheet';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { LAUNCH } from '@/constants/launch';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { DARK_THEME, isSpecialSeason } from '@/constants/season';
import { LANGS, mapLang, sceneId, sceneOpen, type SituationMap } from '@/data/library';
import { haptic, sfx } from '@/lib/feedback';
import { canUse, FREE_CHAPTER, isFreeChapter } from '@/state/access';
import { useMe } from '@/state/me';
import { useLastQuest, useStudyDays } from '@/state/progress';

import { ARROW_PATH, CHECK_PATH, LineIcon } from './icons';
import { SeasonLayer } from './season-deco';
import { DotPattern, MapPath, mapStyles as styles } from './study-map';
import { useSeason } from './use-season';

/*
 * 크리스마스 · 새해 장식은 그 계절에만 불러요 — 평소엔 홈을 열 때 장식 그림 · 움직임 코드를 읽을 필요가 없어요. 보이는 모습은 같아요.
 */
const christmas = () => require('@/components/home/christmas') as typeof import('@/components/home/christmas');
const newYearDeco = () => require('@/components/home/new-year') as typeof import('@/components/home/new-year');

const NODE = 64;
const NODE_CUR = 78;
const LABEL_MAX = 180;
const LABEL_EDGE = 8;
/** 퀘스트 이름 한 줄 높이 (nodeLabel lineHeight) · 글자 하나 폭 어림 (12pt 굵은 한글) */
const LABEL_LINE = 16;
const LABEL_CHAR = 12.5;
/** 장식이 퀘스트 동그라미 · 이름에서 떨어지는 여유 */
const DECO_PAD = 6;
/** 지금 퀘스트 동그라미 위로 팔로로가 올라온 높이 */
const RIDER_UP = 44;
const LOCK_PATH = 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3';
const ZIG = [-1, 0, 1, 0];
const LANG_INDEX = { en: 0, ja: 1 } as const;

type Point = { x: number; y: number };

/** 홈 상황 맵에서 고를 수 있는 언어: 영어 · 일본어 (일본어는 LAUNCH.japaneseSituation) */
/** 상황 맵 칩 바탕 (베이지 · 2026-12-03 사용자) */
const CHIP_BEIGE = '#F1EBDC';
/** NEW 글자 색 (라이브러리 상황 맵 칩과 같아요) */
const NEW_PINK = '#E0486E';
/** 어두운 계절 카드(크리스마스)의 '새 맵 · 커밍순' 칩: 회색은 초록 위에서 안 보여서 카드 크림(theme.cream)을 흐리게 — 글자 0.8 · 점선 0.6 (2026-12-09 사용자) */
const SOON_TEXT_ALPHA = 'CC';
const SOON_BORDER_ALPHA = '99';
const SIT_LANGS: number[] = [LANG_INDEX.en, ...(LAUNCH.japaneseSituation ? [LANG_INDEX.ja] : [])];

// 첫 정류장 위 팔로로가 진도 막대에 닿지 않게 (캐릭터는 카드 선 안쪽에)
const FIRST_Y = 104;
const STEP_Y = 96;
const END_PAD = 70;
/** 지도 높이는 정류장 개수로만 정해져요 — 카드 폭을 재기 전에도 이 높이로 두면 카드 크기가 한 번에 정해져요 (장식 층을 다시 그리지 않게) */
const mapHeight = (count: number) => FIRST_Y + (count - 1) * STEP_Y + END_PAD;

/** 퀘스트 정류장 자리 (스터디 맵 길과 같은 꼬불꼬불 · 구역 알약 · 보상 상자는 없어요) */
function layout(width: number, count: number) {
  const amp = width / 2 - 52;
  let y = FIRST_Y;
  const nodes: (Point & { i: number })[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: Math.round(width / 2 + ZIG[i % 4] * amp), y, i });
    y += STEP_Y;
  }
  // 보상 상자는 숨겨 둬요 (2026-12-03 사용자: 보상이 정해지면) — 길은 마지막 퀘스트에서 끝나요
  const last = nodes[nodes.length - 1] ?? { x: width / 2, y: 0 };
  return { nodes, chest: { x: last.x, y: last.y }, height: mapHeight(count) };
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
  const lastQuest = useLastQuest();
  const mapsQ = useQuery(situationMapsQuery());
  const myIdx: number = LANG_INDEX[myLang as keyof typeof LANG_INDEX] ?? LANG_INDEX.en;
  /** 고른 언어 (없으면 내 수강 언어 · 못 여는 언어면 영어) */
  const [pickLang, setPickLang] = useState<number | null>(null);
  const lang = pickLang ?? (SIT_LANGS.includes(myIdx) ? myIdx : LANG_INDEX.en);
  const [langOpen, setLangOpen] = useState(false);
  const maps = (mapsQ.data?.maps ?? []).filter((m) => mapLang(m) === lang);
  const soons = (mapsQ.data?.soon ?? []).filter((m) => mapLang(m) === lang);
  // NEW 는 라이브러리 상황 맵 칩과 같아요: 가장 늦게 연(오른쪽 끝) 맵에만 · 라이브러리에서 그 맵을 열거나 홈에서 그 칩을 누르면 꺼져요
  const seen = libStore.useStore().seen;
  const newest = maps.at(-1)?.id;
  const isNew = (m: SituationMap) => m.id === newest && !!m.isNew && !seen[m.id];
  const [pickId, setPickId] = useState<string | null>(null);
  const cur = maps.find((m) => m.id === pickId) ?? recentSitMap(maps, doneAt, lastQuest);
  // 고른 칩이 칩 줄 가운데로 따라와요 (끝에 반쯤 잘린 비즈니스 칩을 눌러도 다 보이게 · 사용자 요청 2026-12-04)
  // 처음 보일 때는 움직임 없이 바로 · 그다음(칩을 누르거나 언어를 바꿔 고른 맵이 바뀔 때)은 스르르
  const [chipRowRef, onChipRow, onChip, centerChip] = useCenterChip();
  const chipShown = useRef(false);
  const curId = cur?.id;
  useEffect(() => {
    if (!curId) return;
    centerChip(curId, chipShown.current);
    chipShown.current = true;
  }, [curId, centerChip]);
  const [width, setWidth] = useState(0);
  /** 카드 안 내용 자리 · 그 안 지도 자리 (크리스마스 장식이 퀘스트를 피하게) */
  const [contentAt, setContentAt] = useState({ x: 0, y: 0 });
  const [mapTop, setMapTop] = useState(0);

  const season = useSeason();
  const theme = DARK_THEME[season] ?? null;
  const newYear = season === 'newyear';
  const xmas = season === 'xmas' ? christmas() : null;
  const ny = newYear ? newYearDeco() : null;
  const onDark = theme ? theme.cream : Colors.ink;
  const labelDark = theme ? StyleSheet.flatten([styles.labelDark, { color: theme.cream, textShadowColor: theme.top }]) : null;

  // 전체 보기: 화면이 크림색으로 스르르 덮였다가 라이브러리가 스르르 (탭이 뚝 바뀌지 않게 · 2026-12-03)
  const openLibrary = () => {
    sfx('tap');
    setLib({ sitMode: true, lang, ...(cur ? { map: cur.id } : null) });
    // 고른 맵의 지도(맨 위)부터 — 라이브러리를 아래로 내려 두었으면 다른 맵 목록 중간이 먼저 보였어요
    showTabFromTop('library');
    diveInto(() => router.navigate('/library' as Href));
  };

  const scenes = cur?.scenes ?? [];
  const done = scenes.map((s) => !!cur && sceneOpen(s) && sceneDone(cur, s.no));
  const doneCount = done.filter(Boolean).length;
  const all = scenes.length > 0 && done.every(Boolean);
  const nx = cur ? nextSceneNo(cur) : undefined;
  // 지금 할 퀘스트 = 팔로로 자리 · 다 끝냈으면 마지막 퀘스트 위에
  const current = scenes.findIndex((s) => s.no === nx);
  const riderAt = current >= 0 ? current : scenes.length - 1;
  const next = cur ? maps[maps.indexOf(cur) + 1] : undefined;
  const map = width && scenes.length ? layout(width, scenes.length) : null;
  // 크리스마스 장식(반짝이 · 떨어지는 장식)이 피할 자리: 퀘스트 동그라미 + 아래 이름 (카드 안 좌표 · React Compiler 가 기억해 둬요)
  const ox = contentAt.x;
  const oy = contentAt.y + mapTop;
  const decoAvoid: DecoBox[] = !map
    ? []
    : map.nodes.flatMap((n) => {
        const size = n.i === current ? NODE_CUR : NODE;
        const labelMax = Math.min(LABEL_MAX, 2 * (Math.min(n.x, width - n.x) - LABEL_EDGE));
        // 이름 글자 폭만큼만 (넘치면 두 줄)
        const textW = scenes[n.i].title.length * LABEL_CHAR;
        const labelW = Math.min(labelMax, textW);
        const labelH = textW > labelMax ? LABEL_LINE * 2 : LABEL_LINE;
        // 지금 퀘스트 위에는 팔로로가 서 있어요
        const riderUp = n.i === riderAt ? RIDER_UP : 0;
        return [
          { x: ox + n.x - size / 2 - DECO_PAD, y: oy + n.y - size / 2 - DECO_PAD - riderUp, w: size + DECO_PAD * 2, h: size + 5 + DECO_PAD * 2 + riderUp },
          { x: ox + n.x - labelW / 2 - DECO_PAD, y: oy + n.y + size / 2 + 10 - DECO_PAD, w: labelW + DECO_PAD * 2, h: labelH + DECO_PAD * 2 },
        ];
      });

  // 퀘스트를 누르면 팔로로가 그 퀘스트로 깡충깡충 뛰어간 뒤에 열려요 (사용자 요청 2026-12-04)
  const hop = useRiderHop();
  const tapQuest = (m: SituationMap, no: number) => {
    // 뛰는 중엔 다른 퀘스트를 눌러도 무시
    if (hop.flying) return;
    const s = m.scenes.find((x) => x.no === no);
    if (!s || !sceneOpen(s)) {
      showToast(`${s ? s.title : '이'} 퀘스트는 커밍순이에요`);
      return;
    }
    if (!allOpen && !isFreeChapter(no)) {
      lockedChapter(`퀘스트 ${no}`, sceneDone(m, FREE_CHAPTER));
      return;
    }
    const open = () => openScene(sceneId(m.id, no));
    const to = m.scenes.indexOf(s);
    if (!map || riderAt < 0 || to < 0) return open();
    // 착지 → 정류장도 같이 통통 (LandBounce) → 반동이 끝나면 크림으로 스르르 덮이며 퀘스트로 (diveInto · 사용자 요청 2026-12-04 —
    // 정류장에서 동그라미가 펼쳐지는 건 별로라 뺐어요)
    // 가는 정류장: 발이 닿으면 납작 → 캐릭터가 반동으로 튀어 오를 때 같이 커져요 (사용자 요청 2026-12-04)
    const at = ++hopCount.current;
    setTarget({ no, at, touched: false });
    hop.go(hopPath(map.nodes, riderAt, to), () => diveInto(open), { onTouch: () => setTarget({ no, at, touched: true }) });
  };
  /** 뛸 때마다 하나씩 (같은 정류장을 다시 눌러도 반동을 새로 틀게) */
  const hopCount = useRef(0);
  /** 캐릭터가 뛰어가는 정류장 (touched = 발이 닿음 → 납작) */
  const [target, setTarget] = useState<{ no: number; at: number; touched: boolean } | null>(null);

  // 맵 목록을 처음 받는 동안 — 홈 진도를 기다릴 때와 같은 회색 카드 (빙글빙글 둘이 이어지다 큰 카드가 쑥 나오지 않게)
  if (mapsQ.isPending) return <SitHomeMapSkeleton />;

  return (
    <Raised radius={26}>
      <View style={StyleSheet.flatten([styles.card, theme && { backgroundColor: theme.bg }, newYear && styles.cardNewYear])}>
        {xmas ? <xmas.XmasBackLayer avoid={decoAvoid} /> : ny ? <ny.NewYearBackLayer /> : <DotPattern />}
        {!isSpecialSeason(season) && <SeasonLayer season={season} />}
        {xmas && <xmas.XmasGarland />}
        {ny && <ny.NewYearBanner />}

        <View
          style={styles.content}
          onLayout={(e) => {
            // 자리가 그대로면 그대로 둬요 (새 값이면 카드 전체를 한 번 더 그려요)
            const { x, y } = e.nativeEvent.layout;
            setContentAt((p) => (p.x === x && p.y === y ? p : { x, y }));
          }}>
          <View style={styles.head}>
            <View style={styles.headLeft}>
              <Pressable
                onPress={() => {
                  sfx('tap');
                  setLangOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`상황 맵 ${LANGS[lang].ko} · 언어 바꾸기`}
                hitSlop={6}>
                {({ pressed }) => (
                  <View style={StyleSheet.flatten([styles.pillDark, pressed && styles.pillPressed])}>
                    <PText style={styles.pillDarkText} color={Colors.white}>
                      상황 맵 · {LANGS[lang].ko} ▾
                    </PText>
                  </View>
                )}
              </Pressable>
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
                {mapName(cur)}
              </PText>

              {/* 칩 = 상황 맵 (스터디 맵의 과 칩 자리) · 홈 모양(베이지 · 고르면 떠오름) 그대로, 라이브러리처럼 NEW · 커밍순 칩만 더해요 (사용자 결정 2026-12-03) */}
              <ScrollView ref={chipRowRef} onLayout={onChipRow} horizontal showsHorizontalScrollIndicator={false} style={styles.chapScroll} contentContainerStyle={styles.chapRow}>
                {maps.map((m) => (
                  <MapChip
                    key={m.id}
                    title={m.title}
                    on={m.id === cur.id}
                    isNew={isNew(m)}
                    onLayout={(e) => onChip(m.id, e)}
                    onPress={() => {
                      sfx('tap');
                      haptic('select');
                      // 이미 고른 칩을 눌러도 가운데로
                      centerChip(m.id);
                      setPickId(m.id);
                      // NEW 칩은 홈에서 눌러도 꺼져요 — 라이브러리에서 그 맵을 연 것과 같아요 (기기에 남아 다시 안 떠요 · 2026-12-09 사용자)
                      if (m.isNew) markMapSeen(m.id);
                    }}
                  />
                ))}
                {soons.map((x) => (
                  <Pressable
                    key={x.id}
                    onPress={() => showToast('다음 상황 맵을 준비하고 있어요')}
                    accessibilityRole="button"
                    accessibilityLabel={`${x.title} · ${x.when}`}
                    style={({ pressed }) => StyleSheet.flatten([styles.chap, local.chipSoon, theme && { borderColor: theme.cream + SOON_BORDER_ALPHA }, pressed && local.chipDown])}>
                    <PText style={styles.chapTextKo} color={theme ? theme.cream + SOON_TEXT_ALPHA : '#8C8597'}>
                      {x.title} · {x.when}
                    </PText>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={styles.prog}>
                <View style={styles.track}>
                  <View style={StyleSheet.flatten([styles.fill, { width: `${(doneCount / Math.max(1, scenes.length)) * 100}%` }])} />
                </View>
                <PText style={styles.progText} color={onDark}>
                  {doneCount}/{scenes.length}
                </PText>
              </View>

              <View
                style={StyleSheet.flatten([styles.map, { height: scenes.length ? mapHeight(scenes.length) : 900 }])}
                onLayout={(e) => {
                  setWidth(e.nativeEvent.layout.width);
                  setMapTop(e.nativeEvent.layout.y);
                }}>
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
                                <LandBounce key={target?.no === s.no ? target.at : 'still'} on={target?.no === s.no} touched={target?.no === s.no && target.touched} lift={hop.lift}>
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
                                </LandBounce>
                              </NodeHop>
                            )}
                          </Pressable>
                          <View style={{ width: Math.min(LABEL_MAX, 2 * (Math.min(n.x, width - n.x) - LABEL_EDGE)) }}>
                            <PText numberOfLines={2} style={StyleSheet.flatten([styles.nodeLabel, labelDark])}>
                              {s.title}
                            </PText>
                          </View>
                          {n.i === riderAt && !hop.flying && (
                            <View style={{ position: 'absolute', left: size / 2, top: size / 2, zIndex: 4 }}>
                              <Rider />
                            </View>
                          )}
                        </View>
                      );
                    })}
                    {hop.layer}
                  </>
                )}
              </View>
            </>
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
              {/* 다음 맵 표지판 (2026-12-04 '더 예쁘게'): 작은 표지 · NEXT MAP + 맵 이름 · 노란 동그라미 화살표 (라운지 머리 버튼과 같은 모양) */}
              {/* 반투명 유리 (2026-12-08 사용자 요청): 탭 바처럼 아이폰(iOS 26~)은 시스템 유리, 아니면 비치는 흰색 + (웹) 뒤 흐리기 · 뒤가 비쳐서 진한 바닥 그림자 대신 옅은 그림자 */}
              {({ pressed }) => (
                <View style={StyleSheet.flatten([styles.nextBtn, local.nextBtn, local.glassBtn, LIQUID ? local.glassLiquid : [local.glassFrost, webBlur], pressed && local.glassDown])}>
                  {LIQUID ? <GlassView pointerEvents="none" glassEffectStyle="regular" style={local.glassFill} /> : null}
                  <MapCoverMini map={next} width={30} />
                  <View style={local.nextTx}>
                    {/* NEXT MAP 도 맵 이름과 같은 검정 (반투명 유리라 회색은 크리스마스 초록 카드에서 안 보였어요 · 2026-12-09 사용자 '다 검정') */}
                    <PText style={local.nextKick} color={Colors.ink} numberOfLines={1}>
                      NEXT MAP
                    </PText>
                    <PText style={local.nextName} numberOfLines={1}>
                      {next.title}
                    </PText>
                  </View>
                  <View style={local.goRing}>
                    <View style={local.go}>
                      <LineIcon d={ARROW_PATH} size={18} width={2.8} />
                    </View>
                  </View>
                </View>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* 상황 맵 · 언어 ▾: 영어 · 일본어 */}
      <Sheet open={langOpen} onClose={() => setLangOpen(false)} title="상황 맵 언어" label="상황 맵 언어 바꾸기">
        <View style={styles.lvList}>
          {SIT_LANGS.map((i) => {
            const l = LANGS[i];
            const on = i === lang;
            const count = (mapsQ.data?.maps ?? []).filter((m) => mapLang(m) === i).length;
            return (
              <Pressable
                key={l.ko}
                onPress={() => {
                  sfx('tap');
                  setLangOpen(false);
                  if (on) return;
                  setPickLang(i);
                  setPickId(null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${l.ko} 상황 맵`}>
                {({ pressed }) => (
                  <View style={StyleSheet.flatten([styles.lvRow, on && styles.lvRowOn, pressed && styles.pillPressed])}>
                    <View style={StyleSheet.flatten([styles.lvDot, { backgroundColor: l.color }])}>
                      <PText style={styles.lvDotT} color={l.ink}>
                        {l.g}
                      </PText>
                    </View>
                    <View style={styles.lvTx}>
                      <PText style={styles.lvName}>{l.ko}</PText>
                      <PText style={styles.lvAbout}>상황 맵 {count}개</PText>
                    </View>
                    {on && <PText style={styles.lvCheck}>✓</PText>}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </Raised>
  );
}

/** 맵 제목은 그 맵 언어로 (칩은 한국어 그대로 · 사용자 요청 2026-12-03): 영어 맵 'Travel Map' · 일본어 맵 '旅行マップ' */
const JA_MAP: Record<string, string> = { TRAVEL: '旅行', BUSINESS: 'ビジネス', 'CAFÉ': 'カフェ', CAMPUS: 'キャンパス', AIRPORT: '空港' };
const mapName = (m: SituationMap) => {
  const key = m.series.toUpperCase();
  if (m.lang === 1) return JA_MAP[key] ? `${JA_MAP[key]}マップ` : `${m.title} 맵`;
  if (m.lang === 0) return `${key.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())} Map`;
  return `${m.title} 맵`;
};

/** 맵 칩: 누르면 아래로 쑥 눌렸다가, 고른 칩은 톡 튀어 올라 떠 있어요 (그림자 위로 · 사용자 요청 2026-12-03) · 다 끝낸 맵도 노랑 · 체크 없이 · 새 맵은 NEW */
function MapChip({ title, on, isNew, onPress, onLayout }: { title: string; on: boolean; isNew: boolean; onPress: () => void; onLayout: (e: LayoutChangeEvent) => void }) {
  const reduce = useReducedMotion();
  const lift = useSharedValue(on ? LIFT : 0);
  useEffect(() => {
    lift.value = reduce ? (on ? LIFT : 0) : withSpring(on ? LIFT : 0, { damping: 9, stiffness: 320, mass: 0.6 });
  }, [on, reduce, lift]);
  const up = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.value }] }));
  return (
    <Animated.View style={up} onLayout={onLayout}>
      <Pressable
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${title} 맵${isNew ? ' · NEW' : ''}`}
        style={({ pressed }) => StyleSheet.flatten([styles.chap, { backgroundColor: CHIP_BEIGE }, on && styles.chapOn, on && local.chipLifted, pressed && local.chipDown])}>
        <View style={local.chipRow}>
          <PText style={styles.chapTextKo} color={on ? Colors.white : Colors.ink}>
            {title}
          </PText>
          {isNew ? (
            <PText style={local.chipNew} color={on ? Colors.yellow : NEW_PINK}>
              NEW
            </PText>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}
/** 고른 칩이 떠오르는 높이 (pt) */
const LIFT = 4;

/** 다음 맵 표지판 유리: 탭 바(tab-bar)와 같은 판단 — 시스템 유리를 쓸 수 있으면 쓰고, 아니면 반투명 + (웹) 뒤 흐리기 */
const LIQUID = isLiquidGlassAvailable();
const webBlur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } as ViewStyle) : null;

/** 회색 칸에 그릴 지도 길이 — 퀘스트 수를 모를 때의 어림 (보통 맵 하나 8개 안팎) */
const SKELETON_SCENES = 8;

/**
 * 홈 상황 맵 회색 카드 — 진도 · 맵 목록을 받는 동안 (홈 · 이 카드가 같이 써요). 같은 카드 테두리 · 머리 줄 · 칩 줄 · 진도 · 지도 자리라
 * 받은 뒤에도 카드 크기가 거의 그대로예요.
 */
export function SitHomeMapSkeleton() {
  return (
    <Raised radius={26}>
      <View style={styles.card}>
        <SkeletonGroup testID="skeleton-home-map">
          <View style={styles.head}>
            <Bone style={local.skelPill} />
            <Bone style={local.skelAll} />
          </View>
          <Bone style={local.skelTitle} />
          <View style={local.skelChips}>
            {[0, 1, 2].map((i) => (
              <Bone key={i} style={local.skelChip} />
            ))}
          </View>
          <Bone style={local.skelProg} />
          <View style={[styles.map, { height: mapHeight(SKELETON_SCENES) }]} />
        </SkeletonGroup>
      </View>
    </Raised>
  );
}

const local = StyleSheet.create({
  // 회색 칸 — 실제 머리 줄 알약(26) · 전체 보기(32) · 제목(25) · 칩(44 · 위 6+14 아래 6) · 진도 막대(14) 자리
  skelPill: { width: 110, height: 26, borderRadius: 13 },
  skelAll: { width: 76, height: 32, borderRadius: 16 },
  skelTitle: { marginTop: 8, width: '55%', height: 25 },
  skelChips: { flexDirection: 'row', gap: 8, marginTop: 20, marginBottom: 6 },
  skelChip: { width: 96, height: 44, borderRadius: 14 },
  skelProg: { marginTop: 12, height: 14, borderRadius: 7 },
  chipDown: { transform: [{ translateY: 2 }, { scale: 0.93 }], opacity: 0.92 },
  chipLifted: { boxShadow: `0 ${LIFT}px 0 rgba(0,0,0,0.35)` },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipNew: { fontFamily: Font.display, fontSize: 9, lineHeight: 11, letterSpacing: 0.2 },
  // 커밍순 칩: 라이브러리와 같은 점선 · 비침 바탕 (홈 칩 크기 그대로)
  chipSoon: { borderStyle: 'dashed', borderColor: '#9A93A6', backgroundColor: 'rgba(241,235,220,0.18)' },
  // 다음 맵 표지판: 크기 · 자리는 그대로 (높이 56) · 왼쪽 표지 · 오른쪽 동그라미 쪽은 여백을 좁혀요
  nextBtn: { paddingLeft: 12, paddingRight: 8, gap: 12 },
  // 반투명 유리 표지판 — 탭 바 유리와 같은 방식 (테두리는 흰 빛 한 줄 · 옅은 그림자)
  glassBtn: {
    marginRight: 4,
    marginBottom: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    // 비치는 바탕이라 shadow* · elevation 대신 boxShadow (iOS 는 바탕이 투명하면 글자마다 그림자가 따로 생겨요)
    boxShadow: '0 6px 14px rgba(30,26,43,0.12)',
  },
  // 유리(흐림 없는 안드로이드) 흰 바탕은 앱 전체 40% 이상 (2026-12-09 사용자 · 탭 바와 같게)
  glassFrost: { backgroundColor: 'rgba(255,255,255,0.40)' },
  glassLiquid: { backgroundColor: 'transparent' },
  glassFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 18.5 },
  glassDown: { transform: [{ scale: 0.96 }] },
  nextTx: { flex: 1, minWidth: 0 },
  nextKick: { fontFamily: Font.display, fontSize: 10, lineHeight: 13, letterSpacing: 0.8 },
  nextName: { fontFamily: Font.body900, fontSize: 17, lineHeight: 22, color: Colors.ink },
  // 라운지 머리의 노란 버튼(흰 테) — 흰 바탕에서도 보이게 바깥에 잉크 테를 한 겹 더
  goRing: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.ink, padding: 2 },
  go: { flex: 1, borderRadius: 18, backgroundColor: Colors.yellow, borderWidth: 2, borderColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
});
