/**
 * 사진 지도 — 폰의 상황 맵 (사용자 결정 2026-12-10).
 * 폰에서 3D 를 만들면 맵 · 언어를 바꿀 때 몇 초~몇 분 JS 가 멈춰서, 미리 찍어 둔 사진(scripts/capture-map-photos)을 보여 줘요.
 * 3D 와 같은 것: 정류장 기둥(상태 색) · 이름표 · 팔로로(제자리 콩 · 정류장으로 점프) · 누르면 다가가기 + 아래 카드 · 왼쪽 아래 알약 · 다음 장면 점프.
 * 다른 것: 물결 · 배 같은 움직임은 멈춘 사진이에요 · 옆으로 끌어 돌리기가 없어요 · 들어올 때 돌기 대신 서서히 (바깥 MapLayer).
 * 카메라가 직교라 다가가기 = 사진을 키우고 옮기기예요. 다 다가가면 그 자리를 크게 찍은 사진으로 바꿔 또렷하게 보여요.
 * 움직임은 모두 UI 스레드(Reanimated)에서 — JS 가 바빠도 팔로로 · 다가가기가 끊기지 않아요.
 */
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { diveInto } from '@/components/ui/start-burst';
import { Colors } from '@/constants/theme';
import type { QuizLevel } from '@/data/situation';
import { haptic, sfx, warmSfx } from '@/lib/feedback';

import { FocusCard, type CardInfo } from './focus-card';
import { useMapAsk } from './map-glass';
import { PHOTO_MAPS, PHOTO_ZOOM, type PhotoAsset, type PhotoMap, type PhotoStatus, type PhotoStop } from './photo-maps';
import type { WorldSC } from './scenes';
import type { LabelSpec } from './stage';
import { BLINK_MS, HOP_WAIT_MS, LAND_HOLD_MS, LAND_POST_MS, RiderView, StarBlink, WorldLabel } from './world-overlays';

/** 이 맵을 사진으로 보여 줄 수 있어요 (찍어 둔 사진이 있어요) */
export const hasPhotoMap = (id: string) => id in PHOTO_MAPS;

type Props = {
  id: string;
  sc: WorldSC;
  onOpen: (no: number, lv?: QuizLevel) => void;
  visible?: boolean;
  active?: boolean;
  onDrawn?: () => void;
  ctlRef?: { current: { ready: () => boolean; replay: (dir: number) => void } | null };
  hop?: { from: number; to: number; at: number } | null;
  onHop?: (to: number) => void;
};

/** 3D 카메라가 다가가는 시간 (stage fly 속도 0.045 · 점프 0.038 · 들어가기 0.06 → 프레임 수) · 끝으로 갈수록 느려지게 */
const FLY_MS = 370;
const HOP_FLY_MS = 440;
const DIVE_FLY_MS = 280;
const DIVE_ZOOM = 3.6;
const fly = (ms: number) => ({ duration: ms, easing: Easing.out(Easing.cubic) });
/**
 * 또렷한 사진은 다가가기를 시작하자마자(이만큼 지난 때) 떠올라 다가가기의 CRISP_UNTIL 쯤에 다 떠요 (남은 시간은 또렷한 채로 다가가요).
 * 전엔 다 다가간 뒤에 떠올라서 0.5초쯤 흐릿했고 (사용자 2026-12-10 "화면이 깜빡 서리는"), 그다음엔 40% 부터 끝까지라 여전히 느렸어요 (사용자 2026-12-11 "또렷해지는게 조금 느려")
 */
const CRISP_FROM = 0.1;
const CRISP_UNTIL = 0.6;
/** 스터디 맵: 또렷한 사진이 다 뜬 뒤 섬 그림을 걷는 시간 (둘이 함께 반투명이면 섬이 뿌옇게 비쳤어요) */
const ISLE_OUT_MS = 120;
const CRISP_OUT_MS = 180;
/** 또렷한 사진이 늦게 읽혔을 때 떠오르는 시간 (이미 다가간 뒤라도 툭 바뀌지 않게) */
const CRISP_READY_MS = 150;
/** 가만히 있을 때 2.6초마다 제자리에서 콩 (0.5초 · 3D 와 같아요) */
const IDLE_S = 2.6;
/** 3D 의 '오른쪽' (팔로로가 이쪽으로 가면 오른쪽을 봐요) */
const RIGHT = (() => {
  const l = Math.hypot(13, 11);
  return [13 / l, -11 / l];
})();
/** 이름표를 누른 걸로 보는 범위 (stage.labelAt 와 같아요) */
const LABEL_H = 20;
const LABEL_PAD = 8;
const LABEL_HALF_W = 44;
const LABEL_MIN_HALF_W = 16;
/** 이만큼 넘게 움직이면 누르기가 아니에요 (스크롤) */
const TAP_SLOP = 6;

type Fit = { ox: number; oy: number; dw: number; dh: number };
type Pt = [number, number];
type St = PhotoStatus;

/** 사진을 칸에 꽉 차게 (넘치는 쪽은 가운데 기준으로 잘려요) */
function cover(w: number, h: number, aspect: number): Fit {
  if (w / h > aspect) {
    const dh = w / aspect;
    return { ox: 0, oy: (h - dh) / 2, dw: w, dh };
  }
  const dw = h * aspect;
  return { ox: (w - dw) / 2, oy: 0, dw, dh: h };
}

const statusOf = (sc: WorldSC, i: number): St => (sc[i]?.[2] as St | undefined) ?? 'open';

/** 정류장 옆 팔로로 자리: 화면 몫 · 3D 땅 자리 (상황 맵은 지금 정류장이면 조금 더 멀리 · 스터디 맵은 섬 가운데에서 같은 만큼 · map.spot) */
function spotOf(map: PhotoMap, s: PhotoStop, st: St): { n: Pt; w: Pt } {
  const cur = st === 'cur';
  const [cx, cz, ox, oz] = map.spot;
  return { n: cur ? s.rider.cur : s.rider.other, w: [s.world[0] + (cur ? cx : ox), s.world[1] + (cur ? cz : oz)] };
}

/** 다가간 사진: 상황 맵은 하나 · 스터디 맵은 섬 상태마다 (커밍순 섬은 색이 빠져요) */
// 상태별 사진 묶음(스터디 맵 섬)인지 — 웹에서는 require 가 숫자가 아니라 {uri, width, height} 라서 uri 로 가려요
// (전에는 typeof number 로 갈라서 웹 상황 맵의 또렷한 사진이 빈 칸이었어요 · 사용자 2026-12-11 "화질이 개선된거 맞아?")
const byStatus = (z: PhotoStop['zoom']): z is Partial<Record<St, PhotoAsset>> => typeof z === 'object' && z !== null && !('uri' in z);
/** 웹에서 맵의 다가간 사진 주소 (폰은 require 가 숫자라 빈 목록) */
const webUris = (m: PhotoMap) =>
  m.stops.flatMap((s) => (byStatus(s.zoom) ? Object.values(s.zoom) : [s.zoom])).flatMap((z) => (z != null && typeof z === 'object' && 'uri' in z ? [z.uri] : []));
const zoomOf = (s: PhotoStop, st: St) => (byStatus(s.zoom) ? (s.zoom[st] ?? s.zoom.open ?? 0) : s.zoom);
/** 정류장 그림: 스터디 맵 섬은 열림 · 커밍순 둘이라 지금 · 끝낸 섬은 열림 그림 */
const spriteOf = (s: PhotoStop, st: St) => s.sprite[st] ?? s.sprite.open;

/** 처음 팔로로 자리: 지금 정류장 옆 · 없으면 마지막으로 끝낸 정류장 옆 · 둘 다 없으면 없어요 */
function homeOf(map: PhotoMap, sc: WorldSC): { no: number; st: St } | null {
  // 스터디 맵: 고른 섬(SC.sel)이 있으면 그 섬 · 없으면 지금 섬 (scenes study2 · japan)
  const sel = map.study ? (sc as WorldSC & { sel?: number }).sel : undefined;
  if (sel != null && map.stops[sel] && sc[sel]) return { no: sel + 1, st: 'cur' };
  const cur = sc.findIndex((r) => r[2] === 'cur');
  if (cur >= 0 && map.stops[cur]) return { no: cur + 1, st: 'cur' };
  for (let i = Math.min(sc.length, map.stops.length) - 1; i >= 0; i--) if (sc[i][2] === 'done') return { no: i + 1, st: 'done' };
  return null;
}

/** 점프 중 지금 발이 닿아 있는 자리 (사진 좌표 · 위로 뜬 높이는 빼고) — 끝났으면 도착점 */
export function groundAt(a: number[], b: number[], [pre, fl, post]: number[], t: number): number[] {
  if (t >= pre + fl + post) return [b[0], b[1]];
  if (t < pre) return [a[0], a[1]];
  if (t >= pre + fl) return [b[0], b[1]];
  const k = (t - pre) / fl;
  const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
}

export function WorldPhoto(props: Props) {
  const map = PHOTO_MAPS[props.id];
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <View
      testID="world-photo"
      style={styles.fill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        // 칸 크기가 바뀌면(웹 창 · 화면 분할 · 폴더블) 새 크기로 다시 그려요 — 처음 크기로 남으면 사진 · 이름표 · 누르기가 어긋났어요 (리뷰 2026-12-10)
        const w = Math.round(width);
        const h = Math.round(height);
        if (w > 0 && h > 0 && (size?.w !== w || size?.h !== h)) setSize({ w, h });
      }}
    >
      {map && size ? <PhotoStage key={`${size.w}x${size.h}`} {...props} map={map} w={size.w} h={size.h} /> : null}
    </View>
  );
}

function PhotoStage({ id, sc, onOpen, visible = true, active = true, onDrawn, ctlRef, hop, onHop, map, w, h }: Props & { map: PhotoMap; w: number; h: number }) {
  const still = useReducedMotion();
  const focused = useIsFocused();
  const fit = cover(w, h, map.aspect);
  const px = (n: Pt): Pt => [fit.ox + n[0] * fit.dw, fit.oy + n[1] * fit.dh];
  const count = Math.min(sc.length, map.stops.length);
  // 서버 퀘스트가 사진의 정류장보다 많으면 남는 퀘스트는 지도에 안 보여요 — 지도 모양(scenes.js)에 정류장을 더하고 사진을 다시 찍어야 해요
  if (__DEV__ && sc.length > map.stops.length) console.warn(`[photo] ${id} 퀘스트 ${sc.length}개 > 사진 정류장 ${map.stops.length}개 — scripts/capture-map-photos.mjs 로 다시 찍어요`);
  const stops = map.stops.slice(0, count);
  /** 팔로로 키 · 3D 위로 1 의 화면 길이 (확대 전 px) */
  const riderH = map.riderH * fit.dw;
  const up = map.up * fit.dw;

  // ---- 카메라: 화면 가운데에 오는 점(fx, fy · 확대 전 px) · 배율 ----
  const fx = useSharedValue(w / 2);
  const fy = useSharedValue(h / 2);
  const zm = useSharedValue(1);
  const [zoomed, setZoomed] = useState(false);
  useAnimatedReaction(
    () => zm.value > 1.5,
    (z, prev) => {
      if (z !== prev) scheduleOnRN(setZoomed, z);
    },
  );
  const flyTo = (p: Pt, z: number, ms: number) => {
    if (still) {
      fx.set(p[0]);
      fy.set(p[1]);
      zm.set(z);
      return;
    }
    fx.set(withTiming(p[0], fly(ms)));
    fy.set(withTiming(p[1], fly(ms)));
    zm.set(withTiming(z, fly(ms)));
  };
  const home = (ms: number) => flyTo([w / 2, h / 2], 1, ms);
  const layer = useAnimatedStyle(() => {
    const z = zm.value;
    return { transform: [{ translateX: w / 2 - z * fx.value }, { translateY: h / 2 - z * fy.value }, { scale: z }] };
  });

  // ---- 다가간 자리를 또렷하게: 그 정류장을 크게 찍은 사진을 다 다가간 뒤 서서히 (아직 안 읽혔으면 읽히는 대로 — 아래 사진과 같은 그림이라 티가 안 나요) ----
  const [crisp, setCrisp] = useState<number | null>(null);
  const crispO = useSharedValue(0);
  // 0 → 1: 또렷한 사진이 떠올라요 · 1 → 2 (스터디 맵): 그 위의 섬 그림을 걷어요 — 아래가 다 덮인 뒤라 비치지 않아요
  // 또렷한 사진이 다 읽혔는지 (0 → 1, 읽히면 스르르) — 처음 누를 때는 사진이 늦게 읽혀서, 읽히는 순간 툭 바뀌면 번쩍였어요 (사용자 2026-12-11)
  const crispReady = useSharedValue(0);
  const crispStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, crispO.value) * crispReady.value }));
  // 지금 또렷한 사진이 덮는 섬 번호 (0 = 없음) — 섬 그림은 늘 같은 자리에 두고 이 값으로 투명도만 바꿔요
  const crispNo = useSharedValue(0);
  const crispFull = map.study ? 2 : 1;
  /** 다가가기(ms)와 함께 떠올라 끝날 때 다 떠요 (스터디 맵은 이어서 섬 그림을 걷어요) */
  const crispIn = (ms: number) => {
    const into = withDelay(Math.max(0, ms * CRISP_FROM), withTiming(1, { duration: Math.max(80, ms * (CRISP_UNTIL - CRISP_FROM)) }));
    return map.study ? withSequence(into, withTiming(2, { duration: ISLE_OUT_MS })) : into;
  };
  // 또렷한 사진은 키우는 판 안에 있어서 다가가고 물러나는 동안에도 아래 사진과 딱 겹쳐요 — 툭 사라지지 않고 서서히 걷어요
  // (다른 정류장으로 바로 옮길 때 · 물러날 때 · 사용자 2026-12-10 "클릭했을 때랑 줌인 됐을 때랑 더 자연스럽게")
  const crispNow = useRef<number | null>(null);
  const crispTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (crispTimer.current) clearTimeout(crispTimer.current);
    },
    [],
  );
  const showCrisp = (no: number, ms: number) => {
    if (crispTimer.current) clearTimeout(crispTimer.current);
    const swap = (wait: number) => {
      // 같은 섬을 다시 누르면 사진이 그대로 붙어 있어 다시 읽히지 않아요 → 읽힘 표시를 지우면 또렷한 사진이 안 보여요 (움직임 줄이기 · 리뷰 2026-12-11)
      if (crispNow.current !== no) crispReady.set(0);
      crispNow.current = no;
      setCrisp(no);
      crispNo.set(no);
      // 늘 0 에서 시작해요 — 그냥 set(0) 뒤에 바로 움직임을 걸면 앞 값(2)에서 출발해, 누르자마자 섬 그림이 반쯤 비쳤다 돌아왔어요 (번쩍 · 사용자 2026-12-11)
      cancelAnimation(crispO);
      crispO.set(still ? crispFull : withSequence(withTiming(0, { duration: 0 }), crispIn(wait)));
    };
    if (still || crispNow.current == null) return swap(ms);
    if (crispNow.current === no) {
      // 걷던 중에 같은 정류장으로 돌아왔어요: 이미 다 떠 있으면 남은 것만 (섬 그림이 다시 비치지 않게)
      crispO.set(crispO.get() >= 1 ? withTiming(crispFull, { duration: ISLE_OUT_MS }) : crispIn(ms));
      return;
    }
    // 앞 정류장 사진을 서서히 걷은 뒤 새 정류장 사진으로
    crispO.set(withTiming(0, { duration: CRISP_OUT_MS }));
    crispTimer.current = setTimeout(() => swap(ms - CRISP_OUT_MS), CRISP_OUT_MS);
  };
  // 늦게 온 앞 사진의 읽힘 알림은 버려요 (안 그러면 새 사진이 아직 비었는데 섬 그림이 걷혀 번쩍여요)
  const crispLoaded = (no: number) => {
    if (crispNow.current === no) crispReady.set(withTiming(1, { duration: CRISP_READY_MS }));
  };
  const hideCrisp = (fade = !still) => {
    if (crispTimer.current) clearTimeout(crispTimer.current);
    const done = () => {
      crispNow.current = null;
      setCrisp(null);
      crispNo.set(0);
    };
    if (!fade || crispNow.current == null) {
      cancelAnimation(crispO);
      crispO.set(0);
      return done();
    }
    crispO.set(withTiming(0, { duration: CRISP_OUT_MS }));
    crispTimer.current = setTimeout(done, CRISP_OUT_MS);
  };

  // ---- 팔로로: 점프 시작 · 끝 자리(확대 전 px), 점프 시각(초) · 단계 길이, 방향 ----
  const homeAt = homeOf(map, sc);
  const riderSpot = useRef<{ no: number; w: Pt } | null>(null);
  const p0 = useSharedValue<number[]>([0, 0]);
  const p1 = useSharedValue<number[]>([0, 0]);
  /** [pre, flight, post, arc(px)] — 끝나면 jt 가 합보다 커요 */
  const jump = useSharedValue<number[]>([0, 0, 0, 0]);
  const jt = useSharedValue(1);
  const dir = useSharedValue(1);
  const has = useSharedValue(false);
  const clock = useSharedValue(IDLE_S);
  const homeSig = homeAt ? `${homeAt.no}:${homeAt.st}` : '';
  useEffect(() => {
    if (!homeAt || !map.stops[homeAt.no - 1]) {
      has.set(false);
      riderSpot.current = null;
      return;
    }
    const sp = spotOf(map, map.stops[homeAt.no - 1], homeAt.st);
    const p = px(sp.n);
    riderSpot.current = { no: homeAt.no, w: sp.w };
    cancelAnimation(jt);
    jt.set(1);
    jump.set([0, 0, 0, 0]);
    p0.set(p);
    p1.set(p);
    has.set(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 자리는 진도(homeSig) · 칸 크기로만 바꿔요
  }, [homeSig, w, h]);
  /** 팔로로를 no 정류장 옆으로 점프 (slow = 다음 장면 점프: 더 높이 · 리듬은 빠르게). 다 끝나기까지 ms */
  const runTo = (no: number, slow: boolean) => {
    const from = riderSpot.current;
    const s = stops[no - 1];
    if (!from || !s) return 0;
    const sp = spotOf(map, s, statusOf(sc, no - 1));
    const to = px(sp.n);
    riderSpot.current = { no, w: sp.w };
    const dx = sp.w[0] - from.w[0];
    const dz = sp.w[1] - from.w[1];
    const d = Math.hypot(dx, dz);
    const side = dx * RIGHT[0] + dz * RIGHT[1];
    if (Math.abs(side) > 0.05) dir.set(side < 0 ? -1 : 1);
    // 지금 화면에 보이는 자리에서 뛰어요 — 점프 도중에 다른 정류장을 누르면 전엔 앞 도착점으로 순간 이동했다가 뛰었어요 (리뷰 2026-12-10)
    const now = groundAt(p0.get(), p1.get(), jump.get(), jt.get());
    p0.set(now);
    p1.set(to);
    if (still) {
      jt.set(1);
      jump.set([0, 0, 0, 0]);
      return 0;
    }
    const fl = slow ? Math.min(0.85, 0.62 + d * 0.03) : d < 0.1 ? 0.5 : Math.min(1.25, 0.6 + d * 0.06);
    const arc = slow ? Math.min(1.7, 1.0 + d * 0.1) : d < 0.1 ? 0.45 : Math.min(1.5, 0.7 + d * 0.1);
    const pre = slow ? 0.12 : 0.14;
    const post = slow ? 0.22 : 0.18;
    const total = pre + fl + post;
    jump.set([pre, fl, post, arc * up]);
    jt.set(0);
    jt.set(withTiming(total, { duration: total * 1000, easing: Easing.linear }));
    return Math.round(total * 1000);
  };
  // 제자리 콩: 이 지도가 보이고 · 움직임 줄이기가 아닐 때만 (UI 스레드에서 돌아요)
  const moving = focused && visible && active && !still;
  useEffect(() => {
    if (!moving) {
      cancelAnimation(clock);
      clock.set(IDLE_S);
      return;
    }
    clock.set(0);
    clock.set(withRepeat(withTiming(IDLE_S, { duration: IDLE_S * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(clock);
  }, [moving, clock]);
  const rider = useDerivedValue(() => {
    if (!has.value) return [];
    const [pre, fl, post, arc] = jump.value;
    const t = jt.value;
    const a = p0.value;
    const b = p1.value;
    let x = b[0];
    let y = b[1];
    let sx = 1;
    let sy = 1;
    if (t < pre + fl + post) {
      if (t < pre) {
        const sq = 1 - Math.sin((t / pre) * Math.PI) * 0.22;
        x = a[0];
        y = a[1];
        sx = 2 - sq;
        sy = sq;
      } else if (t < pre + fl) {
        const k = (t - pre) / fl;
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        x = a[0] + (b[0] - a[0]) * e;
        y = a[1] + (b[1] - a[1]) * e - 4 * k * (1 - k) * arc;
        const st = 1 + Math.sin(k * Math.PI) * 0.1;
        sx = 1 / st;
        sy = st;
      } else {
        const sq = 1 - Math.sin(((t - pre - fl) / post) * Math.PI) * 0.25;
        sx = 2 - sq;
        sy = sq;
      }
    } else {
      const c = clock.value;
      if (c < 0.5) {
        const k = c / 0.5;
        const air = Math.sin(k * Math.PI);
        y -= air * 0.38 * up;
        const sq = k < 0.12 || k > 0.88 ? 0.9 : 1 + air * 0.05;
        sx = 2 - sq;
        sy = sq;
      }
    }
    const z = zm.value;
    return [w / 2 + z * (x - fx.value), h / 2 + z * (y - fy.value), riderH * z, dir.value, sx, sy];
  });

  // ---- 이름표: 지금 정류장은 노란 이름표 · 나머지는 번호 동그라미 (scenes stops 와 같아요) ----
  // 스터디 맵은 섬 아래 레벨 이름표 (scenes lvTag)
  const specs: LabelSpec[] = stops.map((_, i) => {
    const [n, sub, st] = sc[i];
    if (map.study) return { kind: 'lv', title: n, sub, st };
    return st === 'cur' ? { kind: 'tag', text: n, no: i + 1 } : { kind: 'min', num: i + 1, text: n, soon: st === 'soon' };
  });
  const anchors = stops.map((s, i) => px(statusOf(sc, i) === 'cur' ? s.label.cur : s.label.other));
  const anchorFlat = anchors.flat();
  const labelSig = anchorFlat.map((v) => v.toFixed(1)).join(',');
  const lab = useSharedValue<number[]>(anchorFlat);
  useEffect(() => {
    lab.set(anchorFlat);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 자리 값이 바뀔 때만
  }, [labelSig]);
  const xy = useDerivedValue(() => {
    const a = lab.value;
    const z = zm.value;
    const out: number[] = new Array(a.length);
    for (let i = 0; i < a.length; i += 2) {
      out[i] = w / 2 + z * (a[i] - fx.value);
      out[i + 1] = h / 2 + z * (a[i + 1] - fy.value);
    }
    return out;
  });

  // ---- 그림이 떴어요 (바깥 도는 표시 · 회색 칸을 걷어요) ----
  const [loaded, setLoaded] = useState(false);
  const loadedNow = useRef(false);
  const drawnCb = useRef(onDrawn);
  const open = useRef(onOpen);
  const hopCb = useRef(onHop);
  const hopNow = useRef(hop);
  useEffect(() => {
    drawnCb.current = onDrawn;
    open.current = onOpen;
    hopCb.current = onHop;
    hopNow.current = hop;
  });
  const baseLoaded = () => {
    if (loadedNow.current) return;
    loadedNow.current = true;
    setLoaded(true);
    drawnCb.current?.();
    // 웹: 다가간 사진들을 미리 받아 둬요 — 처음 누를 때 받느라 또렷해지는 게 늦었어요 (폰은 앱 안 그림이라 바로 읽혀요)
    const uris = webUris(map);
    if (uris.length) Image.prefetch(uris).catch(() => {});
  };
  useEffect(() => {
    if (!ctlRef) return;
    // 들어올 때 돌기는 없어요 — 바깥 MapLayer 가 서서히 띄워요
    ctlRef.current = { ready: () => loadedNow.current, replay: () => {} };
    return () => {
      ctlRef.current = null;
    };
  }, [ctlRef]);

  // 정류장을 누르거나 다음 장면으로 뛰어 내려앉는 순간 팔로로 뒤에서 빛줄기가 반짝 (UI 스레드 움직임 · 0.55초만 · 사용자 2026-12-10)
  const [blink, setBlink] = useState<{ h: number; n: number } | null>(null);
  const blinkTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const blinkAt = (jumpMs: number) => {
    blinkTimers.current.forEach(clearTimeout);
    blinkTimers.current = [];
    // 앞 반짝이 남아 있으면 지워요 (안 지우면 팔로로를 따라 공중으로 날아가요)
    setBlink(null);
    if (!jumpMs) return;
    warmSfx(['twinkle']); // 앱을 막 연 참이라 아직 안 만들었으면 내려앉기 전에 만들어 둬요
    blinkTimers.current.push(
      setTimeout(
        () => {
          // 자리는 그리는 동안 팔로로를 따라가요 (줌이 아직 끝나지 않았으면 화면 속 자리가 움직여요)
          const r = rider.get();
          if (r.length < 3) return;
          setBlink({ h: r[2], n: Date.now() });
          // 별이 터지며 '차르르' (사용자 2026-12-11)
          sfx('twinkle');
          blinkTimers.current.push(setTimeout(() => setBlink(null), BLINK_MS + 50));
        },
        Math.max(0, jumpMs - LAND_POST_MS),
      ),
    );
  };
  useEffect(() => () => blinkTimers.current.forEach(clearTimeout), []);

  // ---- 누르기: 이름표 · 기둥 → 그 정류장 / 다가간 상태에서 다른 곳 → 처음 자리 ----
  const [focus, setFocus] = useState<CardInfo | null>(null);
  const focusNo = (no: number) => {
    const s = stops[no - 1];
    if (!s) return;
    const st = statusOf(sc, no - 1);
    flyTo(px(s.zc ?? s.at), PHOTO_ZOOM, FLY_MS);
    showCrisp(no, FLY_MS);
    blinkAt(runTo(no, false));
    // 스터디 맵 카드: 윗줄 진도 · 버튼 '교재 보기' / 커밍순 (scenes lvInfo)
    setFocus(map.study ? { n: sc[no - 1][0], st, no, k: sc[no - 1][1], goT: '교재 보기', soonT: '커밍순' } : { n: sc[no - 1][0], st, no });
  };
  const reset = () => {
    setFocus(null);
    // 돌아갈 때 반짝이 남아 있으면 팔로로를 따라 날아가요
    blinkAt(0);
    hideCrisp();
    home(FLY_MS);
  };
  const hitAt = (x: number, y: number) => {
    const z = zm.get();
    const cx = fx.get();
    const cy = fy.get();
    const scr = (p: Pt): Pt => [w / 2 + z * (p[0] - cx), h / 2 + z * (p[1] - cy)];
    let best: { d: number; no: number } | null = null;
    const take = (d: number, no: number) => {
      if (!best || d < best.d) best = { d, no };
    };
    stops.forEach((s, i) => {
      const st = statusOf(sc, i);
      const [lx, ly] = scr(anchors[i]);
      // 가장자리에 걸려 흐려진(안 보이는) 이름표는 누르기에서 빼요
      const labelOn = lx >= 0 && lx <= w && ly >= 0 && ly <= h;
      // 이름표가 보일 때만 이름표 자리로 고를 수 있어요
      const half = map.study || st === 'cur' || z > 1.5 ? LABEL_HALF_W : LABEL_MIN_HALF_W;
      const dx = Math.abs(x - lx);
      if (labelOn && dx <= half && y >= ly - LABEL_PAD && y <= ly + LABEL_H + LABEL_PAD) take(dx + Math.abs(y - (ly + LABEL_H / 2)), i + 1);
      const box = spriteOf(s, st)?.box;
      if (!box) return;
      const [bx, by] = scr(px([box[0], box[1]]));
      const bw = box[2] * fit.dw * z;
      const bh = box[3] * fit.dh * z;
      if (x >= bx - 4 && x <= bx + bw + 4 && y >= by - 4 && y <= by + bh + 4) take(Math.hypot(x - (bx + bw / 2), y - (by + bh / 2)), i + 1);
    });
    return best as { d: number; no: number } | null;
  };
  const down = useRef<Pt>([0, 0]);
  const onRelease = (e: GestureResponderEvent) => {
    const [x0, y0] = down.current;
    const { locationX: x, locationY: y } = e.nativeEvent;
    if (!loadedNow.current || Math.hypot(x - x0, y - y0) > TAP_SLOP) return;
    const hit = hitAt(x0, y0);
    if (hit) focusNo(hit.no);
    else if (zm.get() > 1.3) reset();
  };

  // 왼쪽 아래 이름 알약: 그 정류장을 눌렀을 때와 같아요 (사진이 뜬 뒤에)
  useMapAsk(id, loaded && active && visible, (no) => {
    if (!loadedNow.current) return false;
    focusNo(no);
  });

  // ---- 다음 장면 점프 (3D 와 같은 흐름): 끝낸 장면 옆 → 다음 장면으로 포물선 · 착지 터짐 · 쿵 → 그 정류장 안으로 ----
  const hopDone = useRef(0);
  const hopTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const alive = useRef(true);
  const thump = useSharedValue(0);
  const hopAt = hop?.at ?? 0;
  const hopReady = !!hop && loaded && focused && visible && active;
  useEffect(() => {
    const hp = hopNow.current;
    if (!hp || !hopReady || hopDone.current === hopAt) return;
    hopDone.current = hopAt;
    const { from, to } = hp;
    // 앞 점프의 남은 타이머는 치우고 시작해요 (점프마다 쌓이지 않게)
    hopTimers.current.forEach(clearTimeout);
    hopTimers.current = [];
    const later = (fn: () => void, ms: number) => hopTimers.current.push(setTimeout(fn, ms));
    later(() => {
      const target = stops[to - 1];
      const enter = () => {
        // 크림색으로 들어가는 사이 지도가 사라졌거나(다른 탭 · 칸 크기 바뀜) 화면이 점프를 거뒀으면(늦어서 장면을 먼저 열었어요 · HOP_GIVE_UP_MS)
        // 장면을 열지 않아요 — 안 그러면 같은 퀘스트가 두 번 열렸어요 (리뷰 2026-12-10)
        if (!alive.current || hopNow.current?.at !== hopAt) return;
        hopCb.current?.(to);
        // 장면이 위에 열린 뒤에 처음 자리로 (돌아오면 늘 보던 지도)
        later(() => {
          setFocus(null);
          hideCrisp(false);
          home(0);
        }, 600);
      };
      if (!target) return enter();
      // 끝낸 장면 옆에 바로 놓고 (stage place) 다음 장면으로
      const a = stops[from - 1];
      if (a && riderSpot.current) {
        const sp = spotOf(map, a, statusOf(sc, from - 1));
        riderSpot.current = { no: from, w: sp.w };
        cancelAnimation(jt);
        jt.set(1);
        p1.set(px(sp.n));
      }
      flyTo(px(target.zc ?? target.at), PHOTO_ZOOM, HOP_FLY_MS);
      showCrisp(to, HOP_FLY_MS);
      const jumpMs = runTo(to, true);
      if (!jumpMs) return enter();
      // 반짝은 누를 때와 같은 길로 — 0.55초 뒤 지우고, 그사이 다른 정류장을 누르면 거둬요
      blinkAt(jumpMs);
      sfx('hop');
      // 착지 순간: 지도가 쿵 · 진동 (반짝 · '차르르' 는 위 blinkAt)
      later(
        () => {
          thump.set(withSequence(withTiming(6, { duration: 70, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 9, stiffness: 320 })));
          haptic('success');
        },
        Math.max(0, jumpMs - LAND_POST_MS),
      );
      // 착지한 정류장으로 더 다가가며 화면이 크림색으로 스르르 → 문제 화면
      later(() => {
        flyTo(px(target.zc ?? target.at), DIVE_ZOOM, DIVE_FLY_MS);
        diveInto(enter);
      }, jumpMs + LAND_HOLD_MS);
    }, HOP_WAIT_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 점프는 at 으로만 구분해요 (내용은 ref)
  }, [hopAt, hopReady]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      hopTimers.current.forEach(clearTimeout);
    };
  }, []);
  const thumpStyle = useAnimatedStyle(() => ({ transform: [{ translateY: thump.value }] }));

  const crispStop = crisp ? stops[crisp - 1] : undefined;
  const place = (n: Pt, nw: number, nh: number) => ({ left: fit.ox + n[0] * fit.dw, top: fit.oy + n[1] * fit.dh, width: nw * fit.dw, height: nh * fit.dh });
  return (
    <Animated.View style={[styles.fill, thumpStyle]}>
      <Animated.View style={[styles.layer, { width: w, height: h }, layer]} pointerEvents="none">
        <Image source={map.img} style={[styles.abs, place([0, 0], 1, 1)]} contentFit="fill" transition={0} onLoad={baseLoaded} onError={baseLoaded} />
        {crispStop ? (
          <Animated.View style={[styles.abs, place([(crispStop.zc ?? crispStop.at)[0] - 0.5 / PHOTO_ZOOM, (crispStop.zc ?? crispStop.at)[1] - 0.5 / PHOTO_ZOOM], 1 / PHOTO_ZOOM, 1 / PHOTO_ZOOM), crispStyle]}>
            <Image key={crispStop.no} source={zoomOf(crispStop, statusOf(sc, crispStop.no - 1))} style={styles.fill} contentFit="fill" transition={0} onLoad={() => crispLoaded(crispStop.no)} onError={() => crispNow.current === crispStop.no && crispReady.set(0)} />
          </Animated.View>
        ) : null}
        {stops.map((s, i) => {
          const sp = spriteOf(s, statusOf(sc, i));
          if (!sp) return null;
          const img = <Image source={sp.img} style={styles.fill} contentFit="fill" transition={0} />;
          // 스터디 맵: 다가간 섬은 그 섬만 또렷하게 찍은 사진이 덮어요 (섬 그림은 지도 크기라 키우면 흐려요) — 또렷한 사진이 떠오르는 만큼 섬 그림은 걷어요
          // 섬 그림은 누를 때 · 물러날 때 다시 만들지 않아요 — 다시 만들면 한 순간 비어 번쩍였어요 (사용자 2026-12-11)
          return map.study ? (
            <IsleSprite key={s.no} no={s.no} crispNo={crispNo} crispO={crispO} ready={crispReady} style={[styles.abs, place([sp.box[0], sp.box[1]], sp.box[2], sp.box[3])]}>
              {img}
            </IsleSprite>
          ) : (
            <View key={s.no} style={[styles.abs, place([sp.box[0], sp.box[1]], sp.box[2], sp.box[3])]}>
              {img}
            </View>
          );
        })}
      </Animated.View>
      <View
        testID="world-photo-tap"
        style={styles.fill}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          down.current = [e.nativeEvent.locationX, e.nativeEvent.locationY];
        }}
        onResponderRelease={onRelease}
        onResponderTerminationRequest={() => true}
      />
      <Overlay show={loaded}>
        {specs.map((spec, i) => (
          <WorldLabel key={i} i={i} spec={spec} xy={xy} zoomed={zoomed} frameW={w} />
        ))}
        {/* 착지 반짝은 팔로로 뒤에서 터져요 — 팔로로가 늘 맨 앞 (사용자 2026-12-10) */}
        {blink ? <StarBlink key={blink.n} rider={rider} h={blink.h} /> : null}
        <RiderView rider={rider} />
      </Overlay>
      <FocusCard info={focus} onGo={(no, lv) => open.current(no, lv)} onClose={reset} />
    </Animated.View>
  );
}

/** 이름표 · 팔로로는 사진이 뜬 뒤에 (그 전엔 빈 칸 위에 떠 보여요) */
/** 스터디 맵 섬 그림: 또렷한 사진이 그 섬을 다 덮은 뒤(1 → 2)에만 걷어요 · 사진이 아직 안 읽혔으면 그대로 둬요 */
function IsleSprite({ no, crispNo, crispO, ready, style, children }: { no: number; crispNo: SharedValue<number>; crispO: SharedValue<number>; ready: SharedValue<number>; style: object[]; children: ReactNode }) {
  const fade = useAnimatedStyle(() => ({ opacity: crispNo.value === no ? 1 - ready.value * Math.min(1, Math.max(0, crispO.value - 1)) : 1 }));
  return <Animated.View style={[...style, fade]}>{children}</Animated.View>;
}

function Overlay({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <View testID="world-photo-labels" style={[styles.fill, !show && styles.hidden]} pointerEvents="none">
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', backgroundColor: 'transparent' },
  layer: { position: 'absolute', left: 0, top: 0, transformOrigin: 'left top', backgroundColor: Colors.cream },
  abs: { position: 'absolute' },
  hidden: { opacity: 0 },
});
