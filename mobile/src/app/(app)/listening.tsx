import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from '@/components/ui/safe-area';
import Svg, { Path, Rect } from 'react-native-svg';

import { bookShelfQuery, situationMapsQuery } from '@/api/queries';
import { Pressable } from '@/components/ui/pressable';
import { SCREEN } from '@/lib/transitions';
import { LR_ORD, LR_SPD, NEXT, listenPrefs, setListenPrefs } from '@/components/library/listen-prefs';
import { useListenPlayer } from '@/components/library/listen-player';
import { CheckIcon, CloseIcon } from '@/components/lesson/icons';
import { SaveButton } from '@/components/lesson/lesson-ui';
import { ProgressBar, SoundButton } from '@/components/lesson/lesson-top';
import { Raised } from '@/components/ui/raised';
import { LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { findLevel, lessonName, levelLabel, listenItemsOf, listenItemsOfLevel, listenItemsOfMap, parseUnitId, type ListenItem } from '@/data/library';
import { findScene, localSceneListenItems } from '@/data/situation';
import { sfx } from '@/lib/feedback';
import { toggleExpression, useExpressionsReady, useSavedExpressions } from '@/state/expressions';
import { setNoListen, useLearnPrefs } from '@/state/learn-prefs';
import { ChipScroll } from '@/components/ui/chip-scroll';
import { langNameOf } from '@/lib/study-lang';
import { stopSpeaking } from '@/lib/tts';
import { useQuizLevel } from '@/components/scene/scene-store';
import { JaRubyProvider } from '@/components/ui/ja-ruby';
import { rubyModeOfTier } from '@/data/ja/furigana';
import { seeAt, SEE } from '@/lib/see';

/**
 * 리스닝 룸 (프로토타입 openListen · lrRender): 붙어 있는 보라 재생 카드 · 설정 칩 · 재생 목록 칩 · 문장 줄.
 * 주소: ?unit=1-1 (그 과) · ?level=1 (그 레벨 전체) · ?map=travel (상황 맵 전체) · ?key=travel-1 (그 장면 · 상황 장면 화면에서)
 * 제목은 받아 둔 책장(17) · 맵(16)에서, 문장은 아직 앱에 든 값 (24 `/lessons/:id/listen-items` 를 옮기기 전)
 */
function useSource() {
  const p = useLocalSearchParams<{ unit?: string; level?: string; map?: string; key?: string }>();
  const shelfQ = useQuery(bookShelfQuery());
  const mapsQ = useQuery(situationMapsQuery());
  const shelf = shelfQ.data;
  const maps = mapsQ.data?.maps;
  // 문장을 받아 오는 쪽이 실패했는지 (맵 · 장면 = 맵 목록, 레벨 = 책장 · 과 문장은 앱에 들어 있어요) — 실패를 '문장이 없어요'로 보이지 않게
  const srcQ = p.map || p.key ? mapsQ : p.level ? shelfQ : null;
  // 상황 맵 문장이면 그 맵 언어에서 고른 난이도의 미션 문장도 같이 (퀘스트 화면 '이 퀘스트 미션'과 같은 문장)
  const sitLang = (p.map ? maps?.find((x) => x.id === p.map)?.lang : p.key && maps ? findScene(maps, p.key)?.map.lang : undefined) ?? 0;
  const tierLv = useQuizLevel(sitLang);
  const src = useMemo(() => {
    if (p.unit) {
      const { lv, no } = parseUnitId(p.unit);
      const L = shelf && findLevel(shelf, lv);
      const ls = L?.lessons.find((x) => x.no === no);
      return { title: L && ls ? lessonName(L, ls) : '', items: listenItemsOf(p.unit) };
    }
    if (p.level) {
      const L = shelf && findLevel(shelf, Number(p.level));
      return { title: L ? `${levelLabel(L)} ${L.series}` : '', items: L ? listenItemsOfLevel(L) : [] };
    }
    if (p.map) {
      const m = maps?.find((x) => x.id === p.map);
      return { title: m ? `${m.title} 맵` : '', items: m ? listenItemsOfMap(m, tierLv) : [] };
    }
    if (p.key) {
      const f = maps ? findScene(maps, p.key) : null;
      return { title: f ? `${f.map.title} · ${f.scene.title}` : '', items: f ? localSceneListenItems(f.scene, tierLv) : [] };
    }
    return { title: '', items: [] as ListenItem[] };
  }, [p.unit, p.level, p.map, p.key, shelf, maps, tierLv]);
  // 주소로 바로 들어와(알림 · 링크) 맵 · 책장을 아직 못 받았으면 받는 중 — '문장이 없어요'로 보이지 않게
  return { ...src, loading: !!srcQ?.isPending, failed: !!srcQ?.isError, retry: () => srcQ?.refetch() };
}

/** 맵 lang 번호: 일본어 (data/library LANGS 순서) */
const JA_MAP_LANG = 1;

/** 일본어 상황 맵 문장이면 장면 화면과 같은 난이도별 요미가나 (교재 문장은 data 에서 이미 레벨대로 달려 와요) */
function useSceneRuby() {
  const p = useLocalSearchParams<{ map?: string; key?: string }>();
  // 요미가나는 일본어 맵의 난이도로
  const lv = useQuizLevel(JA_MAP_LANG);
  return (p.map ?? p.key ?? '').startsWith('ja-') ? rubyModeOfTier(lv) : null;
}

/** 섞기: 같은 seed 면 늘 같은 순서 (그리는 중에도 · 재생 중에도 같은 목록이 되게) */
const shuffle = (n: number, seed: number) => {
  let x = seed || 1;
  const rnd = () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export default function ListeningScreen() {
  const ruby = useSceneRuby();
  return ruby ? (
    <JaRubyProvider mode={ruby}>
      <ListeningRoom />
    </JaRubyProvider>
  ) : (
    <ListeningRoom />
  );
}

function ListeningRoom() {
  const endPad = useScrollEndPad();
  const { title, items: all, loading, failed, retry } = useSource();
  // 일본어 상황 맵 문장이면 '일본어 가리기' 처럼 말 이름을 바꿔요
  const langName = langNameOf(all[0]?.en);
  const P = listenPrefs.useStore();
  const { noListen } = useLearnPrefs();
  const saved = useSavedExpressions();
  // 실서버: 내 표현함(서버 목록)을 받기 전엔 '저장한 문장' 이 비어 보이지 않게 불러오는 중으로
  const savedReady = useExpressionsReady();
  const [filter, setFilter] = useState('all');
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 1e9));
  // 다시 섞기: 지금 seed 로 다음 seed 를 만들어요 (그리는 중에 무작위 함수를 부르지 않게)
  const reshuffle = () => setSeed((x) => (x * 48271) % 2147483647 || 1);
  // 듣기가 어려우면(소리 끄기) 영어를 늘 보여 줘요
  useEffect(() => {
    if (noListen && listenPrefs.get().blind) setListenPrefs({ blind: false });
  }, [noListen]);

  const listOf = (): ListenItem[] => {
    let l: ListenItem[] = filter === 'mark' ? listenPrefsSaved(saved) : all.filter((x) => filter === 'all' || x.tag === filter);
    if (listenPrefs.get().shuf) {
      const o = shuffle(l.length, seed);
      l = o.map((i) => l[i]);
    }
    return l;
  };
  const list = listOf();
  const n = list.length;
  const player = useListenPlayer(listOf);
  const { state } = player;
  // 목록이 줄어 지금 번호가 넘치면 처음 문장을 보여 줘요 (재생기 값은 그대로 두고)
  const at = state.i >= n ? 0 : state.i;
  const cur = list[at];
  const tags = [...new Set(all.map((x) => x.tag))];
  const mins = Math.max(1, Math.round((n * (P.rep * 2.4 + P.gap * P.rep + (P.order === 'en' ? 0 : 2))) / 60));

  // 지금 문장 줄이 보이게 (프로토타입 lrScroll)
  const scroll = useRef<ScrollViewInstance>(null);
  const rowY = useRef<number[]>([]);
  const scrollY = useRef(0);
  const viewH = useRef(0);
  useEffect(() => {
    if (!state.playing) return;
    const y = rowY.current[state.i];
    if (y === undefined) return;
    if (y < scrollY.current + 260 || y + 60 > scrollY.current + viewH.current) scroll.current?.scrollTo({ y: Math.max(0, y - 300), animated: true });
  }, [state.i, state.playing]);

  const toggle = () => {
    if (state.playing) {
      player.stop();
      player.set({ phase: '' });
    } else if (n) player.play(state.i);
  };
  const go = (d: 1 | -1) => {
    if (!n) return;
    const i = (state.i + d + n) % n;
    if (state.playing) player.play(i);
    else player.set({ i, reveal: false });
  };
  const pickFilter = (k: string) => {
    const was = state.playing;
    player.stop();
    setFilter(k);
    reshuffle();
    player.set({ i: 0, phase: '' });
    if (was) setTimeout(() => player.play(0), 0);
  };
  const chip = (k: keyof typeof P, label: string, val: string, on: boolean) => (
    <Pressable
      key={k}
      accessibilityRole="button"
      onPress={() => {
        if (k === 'auto') {
          setListenPrefs({ auto: !P.auto });
          showToast(!P.auto ? '다음 문장으로 이어서 재생해요' : '한 문장 듣고 멈춰요');
        }
        if (k === 'order') setListenPrefs({ order: NEXT.order(P.order) });
        if (k === 'gap') setListenPrefs({ gap: NEXT.gap(P.gap) });
        if (k === 'rep') setListenPrefs({ rep: NEXT.rep(P.rep) });
        if (k === 'rate') setListenPrefs({ rate: NEXT.rate(P.rate) });
        if (k === 'blind') setListenPrefs({ blind: !P.blind });
        if (k === 'shuf') {
          setListenPrefs({ shuf: !P.shuf });
          reshuffle();
          player.set({ i: 0 });
          if (state.playing) setTimeout(() => player.play(0), 0);
        }
        sfx('tap');
      }}
      style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}>
      <PText style={[styles.chipText, on && { color: Colors.ink }]}>
        {label}
        {val ? <PText style={styles.chipB}> {val}</PText> : null}
      </PText>
    </Pressable>
  );
  const blur = P.blind && !state.reveal;
  const phase = state.phase || (state.playing ? '재생 중' : P.auto ? '재생을 누르면 차례로 들려줘요' : '한 문장씩 듣고 멈춰요');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.rise} />
      <View style={styles.top}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/library'))} accessibilityRole="button" accessibilityLabel="그만하기" style={styles.close} hitSlop={6}>
          <CloseIcon />
        </Pressable>
        <ProgressBar value={n ? Math.min(1, state.heard.size / n) : 0} />
        <PText style={styles.count}>{n ? `${state.i + 1}/${n}` : '0/0'}</PText>
        <SoundButton
          off={noListen}
          onPress={() => {
            stopSpeaking();
            sfx('toggle');
            setNoListen(!noListen);
            showToast(noListen ? '소리를 다시 켰어요' : '15분 동안 소리를 꺼요');
          }}
        />
      </View>
      {/* 이름을 아직 못 받았으면 '리스닝 룸 ·' 처럼 점만 남지 않게 */}
      <PText style={styles.kick}>{title ? `리스닝 룸 · ${title}` : '리스닝 룸'}</PText>
      <ScrollView
        ref={scroll}
        style={styles.bodyBox}
        contentContainerStyle={[styles.body, { paddingBottom: endPad }]}
        stickyHeaderIndices={[0]}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        onLayout={(e) => {
          viewH.current = e.nativeEvent.layout.height;
        }}
        scrollEventThrottle={64}>
        {/* 붙어 있는 재생 카드 (.lr-np) */}
        <View style={styles.stick}>
          <Raised radius={24} style={styles.tight}>
            <View style={styles.np}>
              <View style={styles.npH}>
                <PText style={styles.npHText}>{cur ? cur.tag : ''}</PText>
                {/* 들을 문장이 없으면 '약 1분'도 없어요 */}
                {n ? (
                  <PText style={styles.npHText}>
                    약 {mins}분 · 들은 문장 {state.heard.size}
                  </PText>
                ) : null}
              </View>
              {/* 문장 · 뜻 · 안내가 고르게 붙어 있게 빈자리를 남기지 않아요 (두 줄 문장이면 카드가 한 줄만큼 커져요) */}
              <View style={styles.npText}>
                {!cur && loading ? (
                  // 문장을 받는 동안: 문장 줄 자리에 흰 도는 표시 (보라 카드라 기본 보라 표시는 안 보여요) · 아래 줄 높이는 그대로
                  <View style={styles.npLoading} accessibilityLabel="불러오는 중" accessibilityRole="progressbar">
                    <ActivityIndicator color={Colors.white} />
                  </View>
                ) : (
                  <Pressable onPress={() => blur && player.set({ reveal: true })} disabled={!blur} accessibilityLabel={blur ? `${langName} 보기` : undefined}>
                    <BlindText hidden={blur} style={styles.npE} webBlur={styles.npEBlur} cover={styles.npECover}>
                      {cur ? cur.en : failed ? '불러오지 못했어요' : filter === 'mark' ? '아직 저장한 문장이 없어요' : '문장이 없어요'}
                    </BlindText>
                  </Pressable>
                )}
                {!cur && loading ? (
                  <PText style={styles.npK}>{' '}</PText>
                ) : !cur && failed ? (
                  <Pressable onPress={retry} accessibilityRole="button" hitSlop={8} style={styles.retry}>
                    <PText style={styles.retryText}>다시 시도</PText>
                  </Pressable>
                ) : (
                  <PText style={styles.npK}>{cur ? cur.ko : '문장 옆 책갈피를 누르면 나만의 재생 목록이 생겨요'}</PText>
                )}
              </View>
              {/* 문장이 없으면 재생 안내 · 버튼을 감춰요 (눌러도 아무것도 안 나와요) */}
              {n ? (
                <View style={styles.phase}>
                  <Eq on={state.playing} color={Colors.yellow} />
                  <PText style={styles.phaseText}>{phase}</PText>
                </View>
              ) : null}
              {n ? (
                <View style={styles.ctl}>
                  <Pressable onPress={() => go(-1)} accessibilityRole="button" accessibilityLabel="이전 문장" style={styles.ctlBtn}>
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill={Colors.white}>
                      <Path d="M6 5h2v14H6zM20 5.5v13a1 1 0 0 1-1.5.86l-10-6.5a1 1 0 0 1 0-1.72l10-6.5A1 1 0 0 1 20 5.5z" />
                    </Svg>
                  </Pressable>
                  <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={state.playing ? '멈춤' : '재생'} style={({ pressed }) => [styles.play, pressed && styles.playPressed]}>
                    {state.playing ? (
                      <Svg width={24} height={24} viewBox="0 0 24 24" fill={Colors.ink}>
                        <Rect x={6} y={4} width={4} height={16} rx={1.5} />
                        <Rect x={14} y={4} width={4} height={16} rx={1.5} />
                      </Svg>
                    ) : (
                      <Svg width={26} height={26} viewBox="0 0 24 24" fill={Colors.ink}>
                        <Path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
                      </Svg>
                    )}
                  </Pressable>
                  <Pressable onPress={() => go(1)} accessibilityRole="button" accessibilityLabel="다음 문장" style={styles.ctlBtn}>
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill={Colors.white}>
                      <Path d="M16 5h2v14h-2zM4 5.5v13a1 1 0 0 0 1.5.86l10-6.5a1 1 0 0 0 0-1.72l-10-6.5A1 1 0 0 0 4 5.5z" />
                    </Svg>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </Raised>
        </View>

        {/* 설정 칩 (기기에 남음) */}
        <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chips} accessibilityLabel="듣기 설정">
          {chip('auto', '자동 재생', P.auto ? '켬' : '끔', !P.auto)}
          {chip('order', '순서', LR_ORD[P.order].replace('영어', langName), P.order !== 'en-ko')}
          {chip('gap', '따라 말하기', P.gap ? `${P.gap}초` : '끔', !!P.gap)}
          {chip('rep', '반복', `${P.rep}번`, P.rep > 1)}
          {chip('rate', '속도', LR_SPD[String(P.rate)], P.rate !== 0.92)}
          {chip('blind', `${langName} 가리기`, '', P.blind)}
          {chip('shuf', '섞기', '', P.shuf)}
        </ChipScroll>
        {/* 재생 목록 칩 */}
        <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chips} accessibilityLabel="재생 목록">
          {['all', ...tags].map((k) => (
            <Pressable key={k} onPress={() => pickFilter(k)} accessibilityRole="button" accessibilityState={{ selected: filter === k }} style={({ pressed }) => [styles.chip, filter === k && styles.chipSel, pressed && styles.pressed]}>
              <PText style={[styles.chipText, filter === k && { color: Colors.white }]}>{k === 'all' ? `전체 ${all.length}` : k}</PText>
            </Pressable>
          ))}
          <Pressable onPress={() => pickFilter('mark')} accessibilityRole="button" accessibilityState={{ selected: filter === 'mark' }} style={({ pressed }) => [styles.chip, filter === 'mark' && styles.chipSel, pressed && styles.pressed]}>
            <PText style={[styles.chipText, filter === 'mark' && { color: Colors.white }]}>{savedReady ? `저장한 문장 ${saved.length}` : '저장한 문장'}</PText>
          </Pressable>
        </ChipScroll>

        {/* 문장 줄 */}
        {filter === 'mark' && !savedReady ? <LoadingState /> : null}
        <View style={styles.list}>
          {list.map((x, i) => {
            const now = i === state.i;
            const done = state.heard.has(x.en) && !now;
            return (
              <View
                key={`${x.en}-${i}`}
                onLayout={(e) => {
                  rowY.current[i] = e.nativeEvent.layout.y;
                }}
                style={[styles.row, now && styles.rowNow]}>
                {/* 누르면 거기서부터 재생 (책갈피는 따로 눌러요) */}
                <Pressable onPress={() => player.play(i)} accessibilityRole="button" accessibilityLabel={`${i + 1}번 문장 재생`} style={styles.rowMain}>
                  <View style={[styles.rn, now && styles.rnNow, done && styles.rnDone]}>
                    {now && state.playing ? <Eq on color={Colors.white} small /> : done ? <CheckIcon size={16} w={3.4} /> : <PText style={[styles.rnText, now && { color: Colors.white }]}>{i + 1}</PText>}
                  </View>
                  <View style={styles.rt}>
                    <BlindText hidden={P.blind && !now} style={styles.rtB} webBlur={styles.rtBlur} cover={styles.rtCover}>
                      {x.en}
                    </BlindText>
                    <PText style={styles.rtS}>{x.ko}</PText>
                  </View>
                </Pressable>
                <MarkButton en={x.en} ko={x.ko} source={title ? `리스닝 룸 · ${title}` : '리스닝 룸'} />
              </View>
            );
          })}
        </View>
      </ScrollView>
      {/* 아래로 흐려지며 끝나요 */}
      <LinearGradient pointerEvents="none" colors={['rgba(251,246,234,0)', Colors.cream]} style={styles.fade} />
    </SafeAreaView>
  );
}

/**
 * 가리기: 문장 자리는 그대로 두고 글자를 안 보이게 해요.
 * 웹만 '투명 글자 + 흐린 그림자'로 흐리게 보여요. 폰은 그 방식이 안 돼요 — 안드로이드는 그림자를 글자 모양 그대로 그려서 다 읽혔고
 * (테스트 앱 2026-12-10 '영어 가리기 눌렀을 때 영어 안 가려짐'), 일본어 요미가나 줄은 따로 그려져서 그대로 보였어요.
 * 그래서 폰은 글자를 아예 안 그리고(opacity 0 — 요미가나 포함) 그 자리에 반투명 막대를 덮어요.
 */
function BlindText({ hidden, style, webBlur, cover, children }: { hidden: boolean; style: TextStyle; webBlur: TextStyle; cover: ViewStyle; children: string }) {
  if (!hidden) return <PText style={style}>{children}</PText>;
  if (Platform.OS === 'web') return <PText style={[style, webBlur]}>{children}</PText>;
  return (
    <View testID="listen-blind">
      <View style={{ opacity: 0 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <PText style={style}>{children}</PText>
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, cover]} />
    </View>
  );
}

/** 저장한 문장 재생 목록 (내 표현함) */
function listenPrefsSaved(saved: ReturnType<typeof useSavedExpressions>): ListenItem[] {
  return saved.map((m) => ({ en: m.en, ko: m.ko, tag: '저장한 문장' }));
}

/** 책갈피: 내 표현함에 저장 ↔ 빼기 — 모든 학습 화면 같은 동그란 저장 버튼 (lesson-ui SaveButton 32) */
function MarkButton({ en, ko, source }: { en: string; ko: string; source: string }) {
  const ready = useExpressionsReady();
  const saved = useSavedExpressions().some((x) => x.en === en) && ready;
  return (
    <SaveButton
      saved={saved}
      onPress={() => {
        const on = toggleExpression({ en, ko, source });
        sfx(on ? 'save' : 'tap');
        if (on) showToast('내 표현함에 저장했어요', seeAt(SEE.expressions));
        else showToast('표현함에서 뺐어요');
      }}
    />
  );
}

/** 재생 중 막대 4개 (프로토타입 .lr-eq · lrEq .9s) */
function Eq({ on, color, small = false }: { on: boolean; color: string; small?: boolean }) {
  return (
    <View style={[styles.eq, small && { height: 12 }]}>
      {[0, 200, 400, 100].map((d, i) => (
        <EqBar key={i} delay={d} on={on} color={color} max={small ? 12 : 14} />
      ))}
    </View>
  );
}
function EqBar({ delay, on, color, max }: { delay: number; on: boolean; color: string; max: number }) {
  const still = useReducedMotion();
  const h = useSharedValue(3);
  useEffect(() => {
    if (!on || still) {
      h.set(still && on ? 8 : 3);
      return;
    }
    h.set(withDelay(delay, withRepeat(withSequence(withTiming(max, { duration: 450, easing: Easing.inOut(Easing.ease) }), withTiming(3, { duration: 450, easing: Easing.inOut(Easing.ease) })), -1)));
  }, [on, still, delay, max, h]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[styles.eqBar, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  // 위 줄: 레슨 위 줄(lesson-top LessonTop)과 같은 높이 · 여백 · X 40
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  count: { fontFamily: Font.display, fontSize: 13, lineHeight: 16 },
  kick: { marginTop: 20, paddingHorizontal: 20, fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  bodyBox: { marginTop: 14 },
  body: { paddingHorizontal: 20, gap: 14 },
  stick: { backgroundColor: Colors.cream },
  tight: { marginBottom: 0 },
  np: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 24, backgroundColor: Colors.purple, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
  npH: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  npHText: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: 'rgba(255,255,255,0.8)' },
  npText: { gap: 4 },
  // 문장 한 줄 높이 (npE lineHeight)
  npLoading: { height: 28.35, alignItems: 'flex-start', justifyContent: 'center' },
  npE: { fontFamily: Font.body900, fontSize: 21, lineHeight: 28.35, letterSpacing: -0.3, color: Colors.white },
  npEBlur: { color: 'transparent', textShadowColor: 'rgba(255,255,255,0.85)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } },
  npECover: { backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 8 },
  npK: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 19.6, color: 'rgba(255,255,255,0.8)' },
  retry: { alignSelf: 'flex-start', marginTop: 2 },
  retryText: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19.6, color: Colors.yellow, textDecorationLine: 'underline' },
  phase: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 18 },
  phaseText: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.yellow },
  eq: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 14 },
  eqBar: { width: 3, borderRadius: 2 },
  ctl: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, marginTop: 2 },
  ctlBtn: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  play: { width: 64, height: 64, borderRadius: 32, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center', boxShadow: `0 4px 0 ${Colors.ink}` },
  playPressed: { transform: [{ translateY: 3 }], boxShadow: `0 1px 0 ${Colors.ink}` },
  chipsRow: { marginHorizontal: -20, flexGrow: 0 },
  chips: { gap: 7, paddingHorizontal: 20, paddingBottom: 2 },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.yellow },
  chipSel: { backgroundColor: Colors.ink },
  chipText: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17, color: Colors.inkSub },
  chipB: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17, color: Colors.ink },
  list: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingRight: 8, paddingLeft: 10, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  rowNow: { backgroundColor: '#FFF8C2', borderColor: Colors.ink },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rn: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  rnNow: { backgroundColor: Colors.purple },
  rnDone: { backgroundColor: Colors.yellow },
  rnText: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 13 },
  rt: { flex: 1, minWidth: 0 },
  rtB: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 20.3 },
  rtCover: { backgroundColor: 'rgba(30,26,43,0.12)', borderRadius: 6 },
  rtBlur: { color: 'transparent', textShadowColor: 'rgba(30,26,43,0.7)', textShadowRadius: 7, textShadowOffset: { width: 0, height: 0 } },
  rtS: { marginTop: 1, fontFamily: Font.body600, fontSize: 12, lineHeight: 16.8, color: Colors.inkSub },
  pressed: { transform: [{ scale: 0.96 }] },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 48 },
});
