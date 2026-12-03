import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Raised } from '@/components/ui/raised';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { prefetchImages } from '@/lib/prefetch-images';
import { noteTouch, quietFor, useTabsFront } from '@/lib/quiet';

import type { WorldSC } from './world/scenes';
import { INTRO_MS } from './world/stage';
import { plateImages } from './world/flat-maps';
import { liteWorld, warmAllInBackground } from './world/world-support';
import { mapGlass, useGlassDark } from './world/map-glass';
import { WorldView, type WorldCtl } from './world/world-view';
import type { QuizLevel } from '@/data/situation';

/** 지도 칸에 올릴 지도 하나. slot: 자리 이름 (스터디 맵 · 상황 맵마다 하나) · order: 상황 맵 순서 (스터디 맵은 -1) */
export type LibWorld = { slot: string; id: string; sc: WorldSC; order: number };
type Layer = LibWorld & { key: string };
type Role = 'top' | 'under' | 'idle';

const keyOf = (w: LibWorld) => `${w.slot}|${w.id}|${JSON.stringify(w.sc)}|${w.sc.sel ?? ''}`;

/**
 * 아직 안 만든 지도로 바꾸면: 이만큼(ms) 안에 그려지면 돌며 들어오고, 넘으면 그 지도의 사진판부터 띄워요.
 * 1.5초까지 기다렸다가 돌며 들어와요 — 영어 → 일본어처럼 아직 안 만든 지도로 바꿔도 바로 뚝 나타나지 않고 맵 누를 때처럼 살짝 돌며 와요 (웹 · 폰 모두).
 * 폰은 한 장 만드는 데 0.4~1.3초라 그동안 앞 지도가 멈춰 보일 수 있어요. 1.5초를 넘기면 그 지도의 사진판(같은 구도)부터 뜨고, 3D 가 그려지면 이어서 움직여요
 */
// 0.12초로 (사용자 요청 2026-12-03 '더 빨랐으면'): 금방 그려지는 지도는 그대로 돌며 들어오고, 아니면 사진판이 바로 떠요 (앞 지도에 머물지 않게)
const SWAP_WAIT_MS = 120;
/** 영어 ↔ 일본어로 바꿀 때는 3D 가 그려질 때까지 이만큼 기다려 돌며 들어와요 (사진판이 뚝 뜨지 않게 · 사용자 요청 2026-12-03) */
const LANG_WAIT_MS = 1500;
const isJa = (id: string) => id === 'japan' || id.endsWith('-ja');
/** 아래쪽(이름 칸 · 난이도 띠 자리)이 어두운 지도 — 아이폰 유리 위 글자를 흰색으로 (사용자 요청 2026-12-03) */
const DARK_MAPS = new Set(['biz', 'cafe-ja']);
/**
 * 미리 만들기: 지금 지도가 다 뜨고(인트로 · 서서히 뜨기 끝) 하나씩 이어서 — 한 장 만드는 동안 JS 가 0.3~1.3초 멈춰요.
 * 그사이 이만큼(ms) 쉬어요 (누르기 · 화면 갱신이 끼어들 틈)
 */
const WARM_GAP_MS = 60;
/** 메모리가 적은 폰(liteWorld)은 다음에 갈 것 같은 지도 이만큼만 미리 만들어요 (그림자 · 안티에일리어싱이 꺼져서 한 장이 가벼워요) */
const LITE_WARM = 2;
/**
 * 미리 만들기는 만드는 동안 화면이 멈춰서, 사람이 화면을 만지는 중이면 기다려요:
 * 다음에 누를 것 같은 첫 장(상황 맵 탭을 누르면 뜰 맵)만 바로 만들고, 나머지는 마지막 터치 · 스크롤 뒤 이만큼(ms) 조용할 때 하나씩.
 */
const IDLE_MS = 1800;
/** 웹 · 지금 탭에서 첫 장(다음에 누를 것 같은 지도) 미리 만들기 전에 기다리는 조용한 시간 */
const FIRST_IDLE_MS = 900;
/** 다음 퀘스트 점프가 끝나고 미리 만들기를 쉬는 시간 (ms) */
const HOP_REST_MS = 4000;
/** 라이브러리 화면이 터치 · 스크롤 때마다 불러요 (미리 만들기가 끼어들지 않게) */
export const noteLibTouch = noteTouch;

/** 새 지도가 뜨는 시간 (프로토타입 m3Fade 0.4초 → 인트로를 빠르게 하면서 함께 줄였어요) */
const FADE = { duration: 200, easing: Easing.out(Easing.ease) };

/**
 * 라이브러리 섬 지도 칸 (프로토타입 .st-world.w3d): 340:430 · 잉크 테두리 · 하드 섀도.
 * 맵을 바꾸면 새 지도가 위에 0.3초 동안 서서히 뜨면서 3D 인트로(옆으로 돌며 커지기)로 들어오고, 다 뜨면 아래 지도는 숨어요.
 * 바로 바뀌게: 지금 지도가 다 뜬 뒤 warm 의 지도(앞에 둔 것부터 · 스터디 맵 · 다른 상황 맵)를 하나씩 미리 만들어 숨겨 둬요 (그리기는 멈춤).
 * 미리 만든 지도로 바꾸면 만들 것 없이 바로 돌며 들어와요. 아직 안 만든 지도면 그려질 때까지 앞 지도가 그대로 있다가
 * 그려지면 돌며 들어오고, SWAP_WAIT_MS 를 넘으면 사진판부터 떠요. 메모리가 적은 폰(liteWorld)은 LITE_WARM 장만 미리 만들어요.
 * 폰은 지도가 화면에 보이는 동안엔 미리 만들지 않고, 스크롤해서 지도가 화면 밖일 때 만들어요 (보는 지도가 멈칫거리지 않게).
 * 새 지도가 돌며 들어오는 동안 아래 지도는 그리기를 멈춰요 (한 프레임에 한 장만 그려서 더 매끄럽게).
 * 다른 지도를 만드는 그 순간에만 보이는 지도를 멈춰 둬요 (만드는 동안 JS 가 멈춰서 움직임이 끊겨 보여요).
 * 오른쪽 맵으로 가면 시계 방향, 왼쪽이면 반대로 돌며 들어와요.
 */
type HopProps = {
  /** 다음 장면 점프 (맨 위 지도에서만) — 장면 연습을 다 끝내고 '다음 장면하러 가볼까요?' */
  hop?: { from: number; to: number; at: number } | null;
  onHop?: (to: number) => void;
};

export function LibraryWorld({ world, warm = [], onOpen, visible = true, hop, onHop }: { world: LibWorld; warm?: LibWorld[]; onOpen: (no: number, lv?: QuizLevel) => void; visible?: boolean } & HopProps) {
  const key = keyOf(world);
  const [layers, setLayers] = useState<Layer[]>(() => [{ ...world, key }]);
  const [top, setTop] = useState(key);
  const [under, setUnder] = useState<string | null>(null);
  /**
   * 지금 맨 위 · 아래 지도 (바꾼 즉시) — 미리 만들기의 '숨은 지도 치우기' 타이머가 화면이 다시 그려지기 전에 돌면
   * 예전 top 으로 걸러서 방금 올린 새 지도를 치웠어요 (영어 → 일본어: 일본어 스터디 맵이 영영 안 뜨고 영어 섬이 그대로 · 2026-12-04)
   */
  const showing = useRef<{ top: string; under: string | null }>({ top: key, under: null });
  const [dir, setDir] = useState(1);
  /** 맵을 바꾼 횟수 (맨 위 지도가 새로 들어올 때마다 하나씩) */
  const [turn, setTurn] = useState(0);
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(() => new Set());
  /** 지금 미리 만드는 지도 */
  const [warming, setWarming] = useState<string | null>(null);
  /** 맨 위 지도가 돌며 들어오기 시작했어요 → 아래 지도는 그리기를 멈춰요 */
  const [topIn, setTopIn] = useState(true);
  const [lite] = useState(liteWorld);
  const last = useRef({ key, order: world.order, id: world.id });
  const [waitMs, setWaitMs] = useState(SWAP_WAIT_MS);
  const want = lite ? warm.slice(0, LITE_WARM) : warm;
  const warmNow = useRef(want);
  useEffect(() => {
    warmNow.current = want;
  });
  const warmSig = want.map(keyOf).join('\n');
  useEffect(() => {
    if (__DEV__) console.log(`[lib] 지도 칸 · 가벼운 폰 ${lite} · 미리 만들 지도 ${warmNow.current.length}장`);
    // 안 만든 지도로 바꾸면 바로 그 지도의 사진판이 떠요 → 사진을 미리 읽어 둬요 (열 장 · 1MB 쯤)
    void prefetchImages(plateImages());
  }, [lite]);

  const worldNow = useRef(world);
  useEffect(() => {
    worldNow.current = world;
  });
  // 맵이 바뀌면: 미리 만든 지도가 있으면 그걸 맨 위로, 없으면 새로 올려요. 앞 지도는 새 지도가 다 뜰 때까지 아래에.
  // key 가 바뀔 때만 다시 돌아요 — world 를 deps 에 두면 두 프레임 안에 화면이 다시 그려질 때(내용은 같고 객체만 새것: NEW 끄기 · 스크롤)
  // 정리 함수가 올리기를 취소하고, 다시 돌 때는 key 가 같아 그냥 나가서 새 지도가 영영 안 올라왔어요 (앞 지도가 그대로 남음)
  useEffect(() => {
    if (last.current.key === key) return;
    const world = worldNow.current;
    const prev = last.current;
    last.current = { key, order: world.order, id: world.id };
    setDir(world.order >= prev.order ? 1 : -1);
    setWaitMs(isJa(prev.id) !== isJa(world.id) ? LANG_WAIT_MS : SWAP_WAIT_MS);
    // 아직 안 만든 지도면 두 프레임 뒤에 올려요: 탭 · 칩 · 아래 목록이 먼저 바뀌어 보이고, 멈추는 지도 만들기는 그다음에
    let raf = 0;
    // 바꿀 때 앞 지도 · 지금 미리 만들 목록에 없는 숨은 지도(다른 언어 · 진도가 바뀐 옛 지도)는 바로 치워요.
    // 언어를 바꾸면 그 언어 지도 다섯 장이 한꺼번에 남아서 브라우저 WebGL 칸이 모자라 새 지도가 'Context Lost' 로 안 그려졌어요 (일본어 스터디 맵이 영어 놀이공원 섬 그대로)
    const keep = new Set([prev.key, key, ...warmNow.current.map(keyOf)]);
    const add = () => {
      setLayers((ls) => {
        if (__DEV__) console.log(`[lib] 맵 바꾸기 → ${world.slot} · ${ls.some((l) => l.key === key) ? '미리 만든 지도' : '새로 만들어요'} · 지도 ${ls.length}장`);
        const kept = ls.filter((l) => keep.has(l.key));
        return kept.some((l) => l.key === key) ? kept : [...kept, { ...world, key }];
      });
      setWarming((w) => (w && !keep.has(w) ? null : w));
    };
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(add);
    });
    showing.current = { top: key, under: prev.key };
    setUnder(prev.key);
    setTop(key);
    setTopIn(false);
    setTurn((t) => t + 1);
    return () => cancelAnimationFrame(raf);
  }, [key]);

  // 미리 만들기: 하나씩, 바꾸는 중이 아닐 때만. warm 에 없는 숨은 지도(진도가 바뀐 옛 지도 · 다른 언어)는 치워요
  const [idleTick, setIdleTick] = useState(0);
  // 다른 탭에 있을 때도(탭 바가 라이브러리를 미리 열어 둬요) 웹은 화면을 안 만질 때 이어서 만들어요 — 들어오면 이미 다 만들어져 있게.
  // 폰은 한 장에 JS 가 멈춰서 다른 탭에서는 보이는 지도만 (warmAllInBackground)
  // 레슨 · 장면 같은 화면이 위에 있으면 멈췄다가 돌아오면 이어서 — 만드는 동안 JS 가 멈춰서 그 화면 누르기가 씹혀요
  const focused = useIsFocused();
  const tabsFront = useTabsFront();
  // 점프가 끝나고도 문제 화면이 다 열릴 때까지는 미리 만들기를 쉬어요 (그동안 멈추면 화면 넘어가는 게 끊겨요)
  const hopRest = useRef(0);
  useEffect(() => {
    if (hop) hopRest.current = Infinity;
    else if (hopRest.current === Infinity) hopRest.current = Date.now() + HOP_REST_MS;
  }, [hop]);
  useEffect(() => {
    // 다음 퀘스트 점프 중엔 미리 만들지 않아요 — 한 장마다 JS 가 0.2~0.3초 멈춰서 점프가 뚝뚝 끊겼어요 (2026-12-03)
    if (hop) return;
    const rest = hopRest.current - Date.now();
    if (rest > 0) {
      const r = setTimeout(() => setIdleTick((n) => n + 1), rest + 30);
      return () => clearTimeout(r);
    }
    if (!(focused || (tabsFront && warmAllInBackground())) || under || warming || !drawn.has(top)) return;
    const keys = new Set(warmSig.split('\n'));
    // 폰은 지도가 화면에 보이는 동안 미리 만들지 않아요: 한 장마다 JS 가 멈춰서 보는 지도(캠퍼스 분수 · 배)가 멈췄다 움직였다를 되풀이해요 (버퍼링처럼).
    // 지도를 스크롤해 내리면 그때 만들어요. 안 만든 지도로 바꾸면 사진판이 바로 뜨고 3D 가 이어 받아요
    const watching = focused && visible && !warmAllInBackground();
    const next = watching ? undefined : warmNow.current.find((w) => !layers.some((l) => l.key === keyOf(w)));
    const stale = layers.some((l) => l.key !== top && !keys.has(l.key));
    if (!next && !stale) return;
    // 첫 장(다음에 누를 것 같은 지도)은 바로, 나머지는 화면을 안 만질 때만 (만지는 중이면 조용해질 때 다시 봐요)
    const first = !!next && keyOf(next) === keyOf(warmNow.current[0] ?? next);
    // 다른 탭에 있을 때는 첫 장도 조용할 때만 (그 탭 누르기가 씹히지 않게)
    const quiet = quietFor();
    // 첫 장도 조용할 때만 — 지도를 막 바꾼 직후에 만들면 방금 연 지도가 멈췄다 움직여요 (웹도 · 2026-12-03)
    // 라이브러리를 보고 있는 동안(웹)은 다음에 누를 것 같은 한 장만 — 나머지를 줄줄이 만들면 1초마다 지도가 멈칫했어요
    // (일본어로 바꾸면 다섯 장이 한꺼번에라 5초 동안 끊겼어요 · 2026-12-03). 나머지는 다른 탭에 가 있을 때 만들고, 누르면 사진판 → 3D 로 바로 떠요
    // 미리 만들 건 건너뛰어도, 지난 지도(진도가 바뀐 맵 등) 치우기는 해요
    const hold = !!next && !first && focused && warmAllInBackground();
    if (hold && !stale) return;
    const add = hold ? undefined : next;
    const wait = first && focused && warmAllInBackground() ? FIRST_IDLE_MS : IDLE_MS;
    if (add && quiet < wait) {
      const r = setTimeout(() => setIdleTick((n) => n + 1), wait - quiet + 30);
      return () => clearTimeout(r);
    }
    const t = setTimeout(() => {
      setLayers((ls) => {
        const now = showing.current;
        const kept = ls.filter((l) => l.key === now.top || l.key === now.under || keys.has(l.key));
        return add ? [...kept, { ...add, key: keyOf(add) }] : kept;
      });
      if (add) {
        if (__DEV__) console.log(`[lib] 미리 만들기 ${add.slot}`);
        setWarming(keyOf(add));
      }
    }, WARM_GAP_MS);
    return () => clearTimeout(t);
  }, [focused, tabsFront, visible, under, warming, drawn, top, layers, warmSig, idleTick, hop]);

  // 지금 다른 지도를 만드는 중이에요 → 그동안만 보이는 지도를 멈춰 둬요 (만드는 동안 JS 가 멈춰서 움직임이 뚝뚝 끊겨 보여요).
  // 전에는 만들 지도가 남아 있기만 해도 멈춰서, 화면을 만지는 동안(미리 만들기가 미뤄지는 동안) 지도가 계속 멈춰 있었어요
  const pending = !!warming;
  const wasPending = useRef(false);
  useEffect(() => {
    if (__DEV__ && wasPending.current !== pending) console.log(pending ? '[lib] 미리 만드는 동안 지도를 멈춰요' : '[lib] 미리 만들기 끝 · 지도가 움직여요');
    wasPending.current = pending;
  }, [pending]);

  const onDrawn = (k: string) => {
    setDrawn((d) => (d.has(k) ? d : new Set(d).add(k)));
    setWarming((w) => (w === k ? null : w));
  };
  const onEnter = (k: string) => {
    if (k === top) setTopIn(true);
  };
  // 새 지도가 다 떴어요: 아래 지도는 숨기고, 같은 자리의 옛 지도(진도가 바뀌어 새로 만든 경우)는 치워요
  const onShown = (k: string) => {
    if (k !== top) return;
    showing.current = { top: k, under: null };
    setUnder(null);
    const slot = layers.find((l) => l.key === k)?.slot;
    setLayers((ls) => ls.filter((l) => l.key === k || l.slot !== slot));
  };

  const shownWorld = layers.find((l) => l.key === (topIn || under == null ? top : under)) ?? world;
  const shownDark = DARK_MAPS.has(shownWorld.id);
  useEffect(() => {
    mapGlass.set((s) => (s.dark === shownDark ? s : { ...s, dark: shownDark }));
  }, [shownDark]);

  return (
    <Raised radius={26}>
      <View style={styles.box}>
        {layers.map((l) => {
          const role: Role = l.key === top ? 'top' : l.key === under ? 'under' : 'idle';
          return (
            <MapLayer
              key={l.key}
              layer={l}
              role={role}
              turn={role === 'top' ? turn : -1}
              waitMs={waitMs}
              live={role === 'top' ? !pending || under != null : role === 'under' && !topIn}
              dir={dir}
              visible={visible}
              onOpen={onOpen}
              hop={role === 'top' ? hop : null}
              onHop={onHop}
              instant={role === 'top' && !!hop}
              onDrawn={onDrawn}
              onEnter={onEnter}
              onShown={onShown}
            />
          );
        })}
        {/* 이름표는 지금 화면에 보이는 지도 기준 — 새 지도가 들어오기 전엔 앞 지도의 퀘스트 (언어를 바꿔 1.5초 기다리는 동안 이름만 먼저 바뀌지 않게) */}
        <CurQuest world={shownWorld} />
      </View>
    </Raised>
  );
}

/** 이름표 유리 느낌 (focus-card 와 같아요): 아이폰 리퀴드 글라스 · 웹은 흐림 · 안드로이드는 거의 불투명 (사용자 요청 2026-12-03 '글라시 처럼') */
const LIQUID = isLiquidGlassAvailable();
const webBlur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as ViewStyle) : null;

/** 상황 맵 왼쪽 아래: 지금 할 퀘스트 이름 (지도 위엔 노란 번호만 · 이름이 정류장 · 건물을 가리지 않게 · 사용자 요청 2026-12-03) */
function CurQuest({ world }: { world: LibWorld }) {
  const bandOpen = mapGlass.useStore((s) => s.open);
  const dark = useGlassDark();
  if (bandOpen || !world.slot.startsWith('sit:')) return null;
  const i = world.sc.findIndex((r) => r[2] === 'cur');
  if (i < 0) return null;
  return (
    <View style={[styles.cur, LIQUID ? null : [Platform.OS === 'web' ? styles.frost : styles.frostSolid, webBlur]]} pointerEvents="none">
      {LIQUID ? <GlassView pointerEvents="none" glassEffectStyle="regular" style={styles.glass} /> : null}
      <View style={styles.curNo}>
        <PText style={styles.curNoText}>{i + 1}</PText>
      </View>
      <PText style={[styles.curText, dark && styles.curTextLight]} numberOfLines={1}>
        {world.sc[i][0]}
      </PText>
    </View>
  );
}

type LayerProps = {
  layer: Layer;
  role: Role;
  /** 맨 위일 때 맵을 바꾼 횟수 (0 = 처음 연 지도 · 돌기 없이) · 아니면 -1 */
  turn: number;
  /** 안 그려진 지도를 이만큼(ms) 기다렸다가 사진판부터 */
  waitMs: number;
  /** 그리기를 계속해요 (맨 위 · 새 지도가 아직 안 들어온 동안의 아래 지도) */
  live: boolean;
  dir: number;
  visible: boolean;
  onOpen: (no: number, lv?: QuizLevel) => void;
  onDrawn: (key: string) => void;
  /** 돌며 들어오기 시작했어요 */
  onEnter: (key: string) => void;
  onShown: (key: string) => void;
  /** 다음 퀘스트 점프로 들어오는 지도: 돌기 · 기다림 없이 바로 (안 그려졌으면 같은 구도의 사진판부터) */
  instant?: boolean;
} & HopProps;

/**
 * 지도 한 장 (프로토타입 .m3-layer). 맨 위(top)로 들어올 때:
 * 그려져 있으면 바로 인트로를 다시 하며 서서히 떠요. 아직이면 그려지는 순간(SWAP_WAIT_MS 안) 돌며 뜨고, 늦으면 사진판부터 떠요.
 * 숨은 지도(idle)는 안 보이고 그리기도 멈춰요. 움직임 줄이기면 돌기 · 서서히 없이 바로 바꿔요.
 */
function MapLayer({ layer, role, turn, waitMs, live, dir, visible, onOpen, hop, onHop, onDrawn, onEnter, onShown, instant = false }: LayerProps) {
  const still = useReducedMotion();
  const ctl = useRef<WorldCtl | null>(null);
  const o = useSharedValue(role === 'top' && turn === 0 ? 1 : 0);
  /** 들어오라고 한 때 (그려지기를 기다리는 중) */
  const waitFrom = useRef<number | null>(null);
  const shownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [coverNow, setCoverNow] = useState(false);
  const cb = useRef({ onDrawn, onEnter, onShown, dir, key: layer.key, instant, wait: waitMs });
  useEffect(() => {
    cb.current = { onDrawn, onEnter, onShown, dir, key: layer.key, instant, wait: waitMs };
  });
  // 아래 두 함수는 ref · 공유 값만 써요
  const [act] = useState(() => {
    const shownAfter = (ms: number) => {
      if (shownTimer.current) clearTimeout(shownTimer.current);
      shownTimer.current = setTimeout(() => cb.current.onShown(cb.current.key), ms);
    };
    const spinIn = () => {
      ctl.current?.replay(cb.current.dir);
      o.set(0);
      o.set(withTiming(1, FADE));
      cb.current.onEnter(cb.current.key);
      // 다 돌고 나서 '다 떴어요' — 그 뒤에야 미리 만들기가 다시 시작돼요 (돌기가 끊기지 않게)
      shownAfter(Math.max(FADE.duration, INTRO_MS) + 30);
    };
    return { shownAfter, spinIn };
  });

  useEffect(() => {
    // 맨 위가 아니게 되면 기다리던 것은 잊어요 (빠르게 넘김) — 늦게 그려져도 돌며 뜨지 않게
    if (role !== 'top') waitFrom.current = null;
    if (role === 'idle') {
      if (shownTimer.current) clearTimeout(shownTimer.current);
      o.set(0);
      return;
    }
    if (role !== 'top' || turn <= 0) return;
    // 퀘스트를 끝내고 다음 퀘스트로 점프하러 왔어요: 앞 지도(스터디 맵 등)를 비추지 않고 바로 이 지도 — 안 그려졌으면 사진판이 덮고 있다가 3D 로 이어져요 (2026-12-03)
    if (still || cb.current.instant) {
      // 점프하러 온 지도는 돌지 않아요 (보던 자세 그대로 바로 뛰어요)
      if (!cb.current.instant) ctl.current?.replay(cb.current.dir);
      o.set(1);
      act.shownAfter(0);
      return;
    }
    if (ctl.current?.ready()) {
      waitFrom.current = null;
      act.spinIn();
      return;
    }
    // 아직 안 그려졌어요: 앞 지도를 두고 기다려요. 늦으면 사진판째로 떠요 (기다림은 UI 스레드에서 세요 — 만드는 동안 JS 가 멈춰도 제때)
    waitFrom.current = Date.now();
    o.set(0);
    o.set(withDelay(cb.current.wait, withTiming(1, FADE)));
    act.shownAfter(cb.current.wait + FADE.duration + 30);
  }, [role, turn, still, o, act]);
  useEffect(
    () => () => {
      if (shownTimer.current) clearTimeout(shownTimer.current);
    },
    [],
  );

  const drawnHere = () => {
    cb.current.onDrawn(layer.key);
    const from = waitFrom.current;
    if (from == null) return;
    waitFrom.current = null;
    // 늦었으면 사진판이 이미 떠 있어요 → 3D 는 같은 구도로 이어지고 사진판만 서서히 사라져요
    if (Date.now() - from >= cb.current.wait) return;
    setCoverNow(true);
    act.spinIn();
  };

  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: role === 'top' ? 3 : role === 'under' ? 2 : 1 }, style]} pointerEvents={role === 'top' ? 'auto' : 'none'}>
      <WorldView id={layer.id} sc={layer.sc} onOpen={onOpen} visible={visible} active={live} coverNow={coverNow} ctlRef={ctl} onDrawn={drawnHere} hop={hop} onHop={onHop} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cur: { position: 'absolute', zIndex: 10, left: 12, bottom: 12, maxWidth: '70%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 11, height: 30, borderRadius: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)', overflow: 'hidden', boxShadow: '0 4px 14px rgba(30,26,43,0.18)' },
  frost: { backgroundColor: 'rgba(255,255,255,0.55)' },
  frostSolid: { backgroundColor: 'rgba(255,255,255,0.86)' },
  glass: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 15 },
  curNo: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  curNoText: { fontFamily: Font.display, fontSize: 10, lineHeight: 12 },
  curText: { flexShrink: 1, fontFamily: Font.body900, fontSize: 12, lineHeight: 15 },
  curTextLight: { color: Colors.white },
  box: { aspectRatio: 340 / 430, borderWidth: 2, borderColor: Colors.ink, borderRadius: 26, overflow: 'hidden', backgroundColor: '#BFE4EC' },
});
