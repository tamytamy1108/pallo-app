import { useQuery } from '@tanstack/react-query';
import { router, useIsFocused, type Href } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeAreaView } from '@/components/ui/safe-area';

import { apiErrorMessage } from '@/api/errors';
import { bookShelfQuery, situationMapsQuery } from '@/api/queries';
import { lockedChapter } from '@/components/common/trial-guide';
import { getQuizLevel, SceneLang, setQuizLevel, useQuizLevel } from '@/components/scene/scene-store';
import { Pressable } from '@/components/ui/pressable';
import { EmptyIsland } from '@/components/library/empty-island';
import { LibHead, MapTabs, SitChips } from '@/components/library/lib-head';
import { CurrPanel, EmptyBlock, PanelCard, SitPanel, levelProgress } from '@/components/library/lib-panel';
import { LibraryWorld, noteLibTouch, type LibWorld } from '@/components/library/library-world';
import { islandFor, libStore, markMapSeen, myIslandBooks, nextLessonNo, nextSceneNo, pickIsland, recentSitMap, sceneDone, sceneResume, setLib, useProgressVersion } from '@/components/library/library-state';
import { ToTop } from '@/components/library/to-top';
import { RevealAboveTabsContext, revealOffset } from '@/components/library/world/reveal';
import { MAP_PRESETS } from '@/components/library/world/presets';
import type { WorldSC } from '@/components/library/world/scenes';
import { TAB_BAR, tabBarBottom } from '@/components/tab-bar';
import { Raised } from '@/components/ui/raised';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { showToast } from '@/components/ui/toast';
import { Colors, Spacing, TabHeadTop, TabScrollEnd } from '@/constants/theme';
import { JaRubyProvider } from '@/components/ui/ja-ruby';
import { rubyModeOfTier } from '@/data/ja/furigana';
import { LANGS, LANG_INDEX, bookTag, islandBook, isSessionKind, langLaunched, studyIslands, studyLaunched, mapLang, sceneId, sceneOpen, type Book, type SituationMap } from '@/data/library';
import type { QuizLevel } from '@/data/situation';
import { canUse, FREE_CHAPTER, isFreeChapter } from '@/state/access';
import { useMe } from '@/state/me';
import { useLastQuest, useLastStep, useProgressReady, useStudyDays } from '@/state/progress';
import { takeTopPending, useTabScrollMemory } from '@/lib/tab-reselect';
import { usePullRefresh } from '@/components/ui/pull-refresh';

const NO_BOOKS: Book[] = [];
const NO_MAPS: SituationMap[] = [];

/**
 * 라이브러리 탭 (프로토타입 #page-library · renderStudyLib):
 * 제목 + 언어 → [스터디 맵 | 상황 맵] → (상황 맵 칩) → 3D 섬 지도 → 아래 카드(과 · 장면 목록).
 * 책장은 17 `/library/books`, 상황 맵은 16 `/library/maps` 로 받아요 (스플래시 동안 미리 받아 둬요).
 */
export default function LibraryScreen() {
  // 일본어 상황 맵 목록 읽기 단계 (퀘스트 화면에서 고른 초급 · 중급 · 고급)
  const jaTier = useQuizLevel(1);
  const pull = usePullRefresh();
  const st = libStore.useStore();
  const myLang = useMe((m) => m.lang);
  useProgressVersion();
  // 실서버: 서버 학습 진도를 받기 전엔 지도 · 과 목록 대신 불러오는 중 (기기에 남은 옛 진도를 먼저 보여 주지 않아요)
  const progressReady = useProgressReady();
  const lastStep = useLastStep();
  const doneAt = useStudyDays();
  // 라이브러리가 보이는지 — 가려져 있는 동안(퀘스트 · 문제 화면이 위)은 지도를 새로 만들지 않아요 (아래 useHeldWorld)
  const focused = useIsFocused();
  // 마지막으로 연 퀘스트(첫 맵 고르기)는 라이브러리가 보일 때만 따라가요 — 퀘스트를 열자마자 덮인 라이브러리의 첫 맵이 바뀌면
  // 가려진 채 새 지도를 만드느라 퀘스트 화면이 멈춰요 (2026-12-09 리뷰)
  const openedNow = useLastQuest();
  const [opened, setOpened] = useState(openedNow);
  if (focused && opened !== openedNow) setOpened(openedNow);
  const shelfQ = useQuery(bookShelfQuery());
  const mapsQ = useQuery(situationMapsQuery());
  // 비회원은 맵마다 첫 챕터만 (state/access)
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  // 처음 펼치는 맵: 고른 적 없으면 비회원은 상황 맵 · 회원은 스터디 맵 (2026-12-07 사용자)
  const sitMode = st.sitMode ?? !allOpen;
  const scroll = useRef<ScrollViewInstance>(null);
  /** 과 목록 판의 위치 (스크롤 내용 안 y) · '교재 보기'로 내려갈 레벨 */
  const panelY = useRef(0);
  const [jump, setJump] = useState<{ lv: number; at: number } | null>(null);
  // 탭을 다시 누르면 맨 위로 · 다른 탭에 다녀오면 보던 자리 그대로 (lib/tab-reselect)
  const keepY = useTabScrollMemory('library', scroll);
  /** 지금 스크롤 자리 (지도 아래 카드를 탭 바 위로 올릴 때 · onScroll 이 적어요) */
  const scrollY = useRef(0);
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // 지도 아래 카드(퀘스트 초급 · 중급 · 고급 / 교재 보기)가 떠 있는 탭 바에 가리면 그만큼 화면을 올려요 (사용자 요청 2026-12-07)
  //  (함수는 한 번만 만들어요 — 바뀌면 열린 카드가 다시 재고, 화면 크기가 바뀔 때 사용자가 내린 화면을 도로 올려요)
  const barTop = useRef(0);
  useEffect(() => {
    barTop.current = winH - tabBarBottom(insets.bottom) - TAB_BAR.height;
  }, [winH, insets.bottom]);
  const revealAboveTabs = useCallback((bottom: number) => {
    const up = revealOffset(bottom, barTop.current);
    if (up) scroll.current?.scrollTo({ y: scrollY.current + up, animated: true });
  }, []);
  const [showTop, setShowTop] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  // 지도가 화면 위로 다 올라가면 3D 그리기를 멈춰요 (폰 배터리)
  const [worldBottom, setWorldBottom] = useState(Infinity);
  const [worldSeen, setWorldSeen] = useState(true);
  // 처음 열 때는 내가 공부하는 언어
  const inited = useRef(false);
  useEffect(() => {
    if (inited.current) return;
    inited.current = true;
    // 홈 상황 맵 카드 · 퀘스트 화면에서 맵을 골라 두고 왔으면 그 맵 언어 그대로 (일본어 맵을 골랐는데 영어 맵이 떴어요)
    if (st.map) return;
    const want = langLaunched(LANG_INDEX[myLang]) ? LANG_INDEX[myLang] : LANG_INDEX.en;
    if (want !== st.lang) setLib({ lang: want });
  }, [myLang, st.lang, st.map]);

  const allSits = mapsQ.data?.maps ?? NO_MAPS;
  const sits = allSits.filter((m) => mapLang(m) === st.lang);
  const soons = (mapsQ.data?.soon ?? []).filter((m) => mapLang(m) === st.lang);
  const books = studyLaunched(st.lang) ? (shelfQ.data?.[st.lang] ?? NO_BOOKS) : NO_BOOKS;
  // 지금 보는 쪽(스터디 맵 = 책장 · 상황 맵 = 맵 목록)만 기다려요
  const q = sitMode ? mapsQ : shelfQ;
  // NEW 는 가장 오른쪽(가장 늦게 연) 맵에만 — 맵은 연 순서대로 왼쪽 → 오른쪽 (2026-11-29)
  const newest = sits.at(-1)?.id;
  const isNew = (m: SituationMap) => m.id === newest && !!m.isNew && !st.seen[m.id];
  // 고른 맵이 없으면(앱을 다시 켬) 가장 최근에 퀘스트를 한 맵부터 (마이 '이어서 공부하기'가 여는 맵과 같아요)
  const sitStart = recentSitMap(sits, doneAt, opened);
  const sitMap = sitMode ? (sits.find((m) => m.id === st.map) ?? sitStart) : undefined;
  // 상황 맵을 한 번 열면 NEW 가 꺼져요
  useEffect(() => {
    if (sitMap?.isNew) markMapSeen(sitMap.id);
  }, [sitMap]);

  const bi = islandFor(books, st, lastStep);
  const book = books[bi];
  const ja = st.lang === LANG_INDEX.ja;
  const isles = studyIslands(books, ja);

  // 3D 지도에 넘길 섬 · 장면 상태
  // React Compiler 가 알아서 기억해 둬요 (진도가 바뀌면 다시 계산)
  const sitWorld = (m: SituationMap): LibWorld => {
    const nx = nextSceneNo(m);
    // 비회원이 못 여는 장면(둘째부터)은 흐린 섬으로 (state/access)
    const sc: WorldSC = m.scenes.map((s) => [s.title, s.icon, !sceneOpen(s) || (!allOpen && !isFreeChapter(s.no)) ? 'soon' : sceneDone(m, s.no) ? 'done' : s.no === nx ? 'cur' : 'open']);
    return { slot: `sit:${m.id}`, id: MAP_PRESETS[m.preset].build, sc, order: allSits.indexOf(m) };
  };
  const studyWorld = ((): LibWorld | null => {
    if (!books.length) return null;
    // 이름표가 노란 섬 = 내 섬 (영어는 내 레벨 · 내 레벨이 없는 언어는 팔로가 처음 서는 섬 · components/library/library-state)
    const mine = myIslandBooks(books, lastStep);
    // 섬 하나 = 레벨 하나 · 일본어 Lv.0 섬에는 0 · 0.5 두 권, 책장에 아직 없는 레벨(Lv.3 · 4 …)도 커밍순 섬으로 보여요
    const sc: WorldSC = isles.map((isle) => {
      const main = books[islandBook(books, isle, bi) ?? -1];
      // 섬 이름표: 책 이름 (일본어 Lv.0 섬은 'Lv.0/0.5') · 책장에 아직 없는 레벨은 'Lv.3' 처럼
      const title = main ? bookTag(main) : isle.lv;
      if (!main?.study) return [title, '커밍순', 'soon'];
      // 회차로 세는 Lv.3 · 4 는 진도('0/1회')를 안 보여요 — 이름표 · 아래 카드 모두 이름만 (사용자 요청 2026-12-05)
      return [title, isSessionKind(main.study.kind) ? '' : levelProgress(main.study), isle.books.some((i) => mine.includes(i)) ? 'cur' : 'open'];
    });
    sc.sel = Math.max(0, isles.findIndex((isle) => isle.books.includes(bi)));
    // 영어 = 하늘 계단 · 놀이공원 섬, 일본어 = 일본 도시 섬 (오키나와 → 삿포로)
    return { slot: 'study', id: MAP_PRESETS[ja ? 'island-study-ja' : 'island-study'].build, sc, order: -1 };
  })();
  const liveWorld = sitMap ? sitWorld(sitMap) : !sitMode ? studyWorld : null;
  // 장면 연습을 다 끝내고 '다음 장면하러 가볼까요?': 이 상황 맵에서 팔로로가 다음 장면으로 뛰고, 착지하면 그 장면의 문제 화면까지 바로 열려요
  const hop = st.hop && sitMap?.id === st.hop.map ? st.hop : null;
  const [hopHold, setHopHold] = useState(false);
  const onHop = (no: number) => {
    // 점프한 지도는 문제 화면이 위로 덮을 때까지 그대로 (바로 새 진도로 다시 만들면 화면이 멈칫해요)
    setHopHold(true);
    setLib({ hop: null });
    onOpen(no, sitMap ? getQuizLevel(sitMap.lang) : undefined);
  };
  // 라이브러리가 가려져 있는 동안(퀘스트 · 문제 화면이 위) · 점프하는 동안엔 지도를 새 진도로 다시 만들지 않아요.
  // 다시 만드는 동안 JS 가 0.4~1.3초 멈춰서, 퀘스트를 끝내고 돌아오면 지도가 멈췄다가 점프했어요 (버퍼링처럼 · 2026-12-03).
  // 웹은 가려진 화면의 크기가 0 이라 그때 만든 지도는 빈 판으로 남았어요. 돌아와서 보일 때 새 진도로 바꿔요 (focused 는 위에서)
  // 문제 화면이 덮으면(가려짐) 점프 붙잡기는 끝 — 그다음부터는 가려져 있어서 붙잡혀요
  if (!focused && hopHold) setHopHold(false);
  const world = useHeldWorld(liveWorld, !focused || !!hop || hopHold);
  // 점프하러 돌아온 순간 · '맨 위부터' 보여 달라고 하고 온 순간(마이 '이어서 공부하기' · 알림 '나도 이어서 하기' — showTabFromTop):
  // 그리기 전에 맨 위(지도)로 — 아래로 내려 두었으면 아래가 먼저 보였다가 올라갔어요 (2026-12-03). 탭 바의 맨 위로는 그린 뒤에 돌아요.
  // 부탁은 여기서 받아 가요 (남겨 두면 퀘스트에서 돌아올 때마다 또 올라가요)
  useLayoutEffect(() => {
    if (!focused) return;
    const top = takeTopPending('library');
    if (hop || top) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [focused, hop]);
  // 한 번에 갈 수 있는 지도를 미리 만들어 둬요 (바로 바뀌게) — 다음에 누를 것 같은 지도부터:
  // 스터디 맵에서는 상황 맵 탭을 누르면 뜰 맵 → 다른 상황 맵 · 상황 맵에서는 옆 상황 맵 → 스터디 맵 → 나머지
  const tabSit = sits.find((m) => m.id === st.map) ?? sitStart;
  const here = sitMap ? allSits.indexOf(sitMap) : tabSit ? allSits.indexOf(tabSit) : -1;
  const near = sits.map(sitWorld).sort((a, b) => Math.abs(a.order - here) - Math.abs(b.order - here));
  const warm: LibWorld[] = sitMap
    ? [...near.slice(1, 2), ...(studyWorld ? [studyWorld] : []), ...near.slice(2)]
    : near;

  /** 지도 아래 카드: 스터디 섬 '교재 보기' · 상황 장면 하 · 중 · 상 (lv 가 오면 그 난이도로 미션 익히기까지 바로) */
  const onOpen = (no: number, lv?: QuizLevel) => {
    if (sitMap) {
      const s = sitMap.scenes.find((x) => x.no === no);
      if (!s || !sceneOpen(s)) {
        showToast(`${s ? s.title : '이'} 퀘스트는 커밍순이에요`);
        return;
      }
      if (!allOpen && !isFreeChapter(no)) {
        lockedChapter(`퀘스트 ${no}`, sceneDone(sitMap, FREE_CHAPTER));
        return;
      }
      const id = sceneId(sitMap.id, no);
      if (lv == null) {
        router.push(`/scene/${id}` as Href);
        return;
      }
      setQuizLevel(sitMap.lang, lv);
      openQuest(id, lv);
      return;
    }
    // 스터디 맵 '교재 보기': 그 섬을 고르고, 아래 과 목록에서 지금 풀어야 할 과까지 내려가요 (CurrPanel 이 그 줄 자리를 알려 주면 스크롤)
    const isle = isles[no - 1];
    const pick = isle ? islandBook(books, isle, bi) : undefined;
    // 책장에 아직 없는 레벨 섬 (일본어 Lv.3 · 4 …)
    if (pick == null) {
      showToast(`${langLabel} 교재가 나오면 알려 드릴게요`);
      return;
    }
    pickIsland(pick);
    const L = books[pick]?.study;
    if (L) setJump(jumpAt(L.lv));
  };
  /** 과 목록에서 그 줄 자리(목록 판 안 y)를 받으면 그만큼 내려가요 */
  const jumpTo = (y: number) => {
    scroll.current?.scrollTo({ y: Math.max(0, panelY.current + y - JUMP_GAP), animated: true });
    setJump(null);
  };

  // 점프하러 오면 지도가 보이게 맨 위로 · 지도가 끝내 안 그려지면(GL 이 멈춤 등) 기다리지 않고 그 장면을 열어요
  const hopAt = st.hop?.at;
  const hopNow = useRef(st.hop);
  const hopLang = useRef(st.lang);
  useEffect(() => {
    hopNow.current = st.hop;
    hopLang.current = st.lang;
  });
  useEffect(() => {
    if (!hopAt) return;
    scroll.current?.scrollTo({ y: 0, animated: false });
    const t = setTimeout(() => {
      const h = hopNow.current;
      if (h?.at !== hopAt) return;
      setLib({ hop: null });
      openQuest(sceneId(h.map, h.to), getQuizLevel(hopLang.current));
    }, HOP_GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [hopAt]);

  const langLabel = LANGS[st.lang].ko;
  // 맵이 하나도 안 열린 언어는 메뉴에서 못 골라요 (교재 섬도 상황 맵도 없음). 목록을 아직 못 받았으면 막지 않아요
  const hasMap = (i: number) => langLaunched(i) && (!shelfQ.data || !mapsQ.data || !!shelfQ.data[i]?.length || allSits.some((m) => mapLang(m) === i));
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* 만지거나 스크롤하는 동안은 지도 미리 만들기(화면이 잠깐 멈춤)를 미뤄요 */}
      <ScrollView refreshControl={pull.refreshControl} onScrollBeginDrag={pull.onScrollBeginDrag} onScrollEndDrag={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
          pull.onScrollEndDrag();
        }} onMomentumScrollEnd={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)} ref={scroll} contentContainerStyle={styles.body} onTouchStart={noteLibTouch} onScroll={(e) => {
          pull.onScroll(e);
          keepY(e.nativeEvent.contentOffset.y);
          noteLibTouch();
          const y = e.nativeEvent.contentOffset.y;
          scrollY.current = y;
          setShowTop(y > 360);
          setWorldSeen(y < worldBottom);
        }} scrollEventThrottle={64}>
        {/* 언어 메뉴 밖을 누르면 닫혀요 (위 줄만 이 판보다 위에 있어요) */}
        {langOpen && <Pressable style={styles.menuBack} onPress={() => setLangOpen(false)} accessibilityLabel="닫기" />}
        <LibHead open={langOpen} setOpen={setLangOpen} lang={st.lang} onLang={(i) => pickIsland(null, { lang: i })} canPick={hasMap} />
        <MapTabs sitMode={sitMode} sitNew={sits.some(isNew)} onMode={(sit) => setLib({ sitMode: sit })} />
        {sitMode && (sits.length > 0 || soons.length > 0) && (
          <SitChips maps={sits} soons={soons} current={sitMap?.id ?? ''} isNew={isNew} onPick={(id) => setLib({ map: id })} onSoon={() => showToast('다음 상황 맵을 준비하고 있어요')} />
        )}

        {!progressReady ? (
          <PanelCard>
            <LoadingState />
          </PanelCard>
        ) : q.isPending ? (
          // 맵 목록을 아직 못 받았어요 (보통은 스플래시 동안 받아 둬요): 같은 자리 · 같은 크기의 빈 지도 판에 도는 표시 — 지도 사진은 안 써요 (2026-12-08)
          <Raised radius={26}>
            <View style={styles.flat}>
              <LoadingState />
            </View>
          </Raised>
        ) : q.isError ? (
          // 못 받았을 때도 빈 화면 대신 다른 안내처럼 카드 안에
          <PanelCard>
            <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
          </PanelCard>
        ) : world ? (
          <View onLayout={(e) => setWorldBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
            {/* 퀘스트 카드의 난이도 버튼은 이 맵 언어의 난이도 (영어 · 일본어 따로) */}
            <SceneLang.Provider value={sitMap?.lang ?? st.lang}>
              <RevealAboveTabsContext.Provider value={revealAboveTabs}>
                <LibraryWorld world={world} warm={warm} onOpen={onOpen} visible={worldSeen} hop={hop} onHop={onHop} />
              </RevealAboveTabsContext.Provider>
            </SceneLang.Provider>
          </View>
        ) : (
          <Raised radius={26}>
            <View style={styles.flat}>
              <EmptyIsland tag={sitMode ? `${langLabel} 맵 · 커밍순` : `${langLabel} 섬 · 커밍순`} />
            </View>
          </Raised>
        )}

        {!progressReady || q.isPending || q.isError ? null : sitMap ? (
          // 일본어 맵: 퀘스트 이름(道を聞く …)에도 읽기 — 퀘스트 화면 · 단계 화면과 같은 규칙 (점검 2026-12-05)
          sitMap.lang === 1 ? (
            <JaRubyProvider mode={rubyModeOfTier(jaTier)}>
              <SitPanel map={sitMap} />
            </JaRubyProvider>
          ) : (
            <SitPanel map={sitMap} />
          )
        ) : sitMode ? (
          <PanelCard>
            <EmptyBlock title={`${langLabel} 상황 맵 · 커밍순`} sub="열리면 바로 퀘스트를 할 수 있어요." />
          </PanelCard>
        ) : book ? (
          <View onLayout={(e) => (panelY.current = e.nativeEvent.layout.y)}>
            <CurrPanel key={jump && book.study?.lv === jump.lv ? jump.at : 'panel'} book={book} focusNo={jump && book.study?.lv === jump.lv ? (nextLessonNo(book.study) ?? undefined) : undefined} onFocusY={jumpTo} />
          </View>
        ) : (
          <PanelCard>
            <EmptyBlock title={`${langLabel} 교재 · 커밍순`} sub="섬이 열리면 바로 공부할 수 있어요." />
          </PanelCard>
        )}
      </ScrollView>
      <ToTop show={showTop} onPress={() => scroll.current?.scrollTo({ y: 0, animated: true })} />
    </SafeAreaView>
  );
}

/**
 * 퀘스트를 고른 난이도로 열어요.
 * 처음 하는 퀘스트: 퀘스트 화면을 밑에 깔고 미션 익히기를 바로 — 뒤로 가면 퀘스트 화면(5단계)이 나와요.
 * 하던 퀘스트: 퀘스트 화면에서 이어서 할 단계의 시작 창(이어서 / 처음부터)을 바로 띄워요 · 다 끝낸 퀘스트는 퀘스트 화면만
 * '처음 · 하던 · 다 끝낸'은 그 난이도(lv)의 진도로 봐요 (난이도마다 따로)
 */
function openQuest(id: string, lv: QuizLevel) {
  const at = sceneResume(id, lv);
  if (at?.fresh) {
    router.push(`/scene/${id}` as Href);
    router.push({ pathname: '/scene/[id]/[step]', params: { id, step: 'mis' } });
    return;
  }
  router.push({ pathname: '/scene/[id]', params: at ? { id, step: at.step } : { id } });
}

/** hold 인 동안은 앞에 보이던 지도(같은 칸)를 그대로 · 풀리면 지금 지도. 지도 칸(slot)이 바뀌면 hold 여도 바로 바꿔요 */
function useHeldWorld(world: LibWorld | null, hold: boolean): LibWorld | null {
  const sig = world ? `${world.slot}|${world.id}|${JSON.stringify(world.sc)}|${world.sc.sel ?? ''}` : '';
  const [held, setHeld] = useState({ sig, world });
  const sameSlot = held.world?.slot === world?.slot;
  if (held.sig !== sig && (!hold || !sameSlot)) setHeld({ sig, world });
  return hold && sameSlot ? held.world : world;
}

/** '교재 보기'로 내려갈 레벨 · 누른 때 (같은 레벨을 다시 눌러도 다시 내려가게) */
const jumpAt = (lv: number) => ({ lv, at: Date.now() });

/** 다음 장면 점프: 지도가 이만큼 안에 안 그려지면 점프 없이 그 장면을 열어요 */
const HOP_GIVE_UP_MS = 4000;

/** '교재 보기'로 내려갈 때 그 과 줄 위에 남길 틈 */
const JUMP_GAP = 16;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  body: { paddingHorizontal: Spacing.gutter, paddingTop: TabHeadTop, paddingBottom: TabScrollEnd, gap: Spacing.stack },
  menuBack: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 5 },
  flat: { aspectRatio: 340 / 430, borderWidth: 2, borderColor: Colors.ink, borderRadius: 26, overflow: 'hidden', backgroundColor: '#BFE4EC', justifyContent: 'center' },
});
