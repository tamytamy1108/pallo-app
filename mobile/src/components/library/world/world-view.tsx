import { type ExpoWebGLRenderingContext } from 'expo-gl';
import { useIsFocused } from 'expo-router';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, PanResponder, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { haptic, sfx, warmSfx } from '@/lib/feedback';
import { quietFor } from '@/lib/quiet';
import { diveInto } from '@/components/ui/start-burst';

import { FocusCard } from './focus-card';
import { useMapAsk } from './map-glass';
import { SafeGLView } from './safe-gl-view';
import { HOP_WAIT_MS, LAND_HOLD_MS, LAND_POST_MS, LandBurst, RiderView, WorldLabel } from './world-overlays';
import { mountWorld, type WorldSC } from './scenes';
import { type FocusInfo, type Host, type LabelSpec, type Stage } from './stage';
import { WorldFlat } from './world-flat';
import { WorldPhoto, hasPhotoMap } from './world-photo';
import { canTryWorld3D, devCapture, devCaptureStatus, liteWorld, photoWorld } from './world-support';
import type { QuizLevel } from '@/data/situation';

/**
 * 그리기 판이 안 오면 판을 새로 만들어 다시: 처음 두 번은 GL_RETRY_MS 마다, 그 뒤로는 GL_RETRY_LATE_MS 마다.
 * 늦어도 사진판으로 바꾸지 않고 3D 를 기다려요 (사용자 요청 2026-12-08)
 */
const GL_RETRY_MS = 800;
const GL_RETRY_LATE_MS = 5000;
/** n 번째 다시 만들기를 할 때 (판을 기다린 ms) */
const retryAt = (n: number) => (n < 2 ? (n + 1) * GL_RETRY_MS : 2 * GL_RETRY_MS + (n - 1) * GL_RETRY_LATE_MS);
/**
 * 그래도 판이 끝내 안 오면(GL 이 아예 안 되는 기기) 이만큼(ms · 앱이 움직일 수 있던 시간만) 기다린 뒤 그린 2D 지도로 —
 * 도는 표시가 영영 남아 아무것도 못 누르지 않게 (사진판이 아니라 그린 지도예요)
 */
const GL_GIVE_UP_MS = 30_000;
/**
 * 첫 그림 준비(텍스처 칠하기 · GPU 올리기 · 셰이더)를 한 프레임에 이만큼(ms)까지만 하고 다음 프레임으로 넘겨요.
 * 한 번에 하면 폰에서 지도 한 장에 JS 가 1~3초 멈췄어요 (앞 지도 · 누르기가 다 멈춤)
 */
const PREP_SLICE_MS = 16;
/**
 * 지도 만들기 · 첫 그림 준비(무거운 일 · 폰에서 JS 가 오래 멈춰요)는 화면을 만진 뒤 이만큼 쉬고, 라이브러리를 보고 있을 때만 해요.
 * 칩 · 탭 · 언어를 누르면 그 화면(회색 칸)이 먼저 바뀌고, 다른 탭으로 가면 하던 준비를 멈춰요 (사용자 2026-12-10: 탭은 바로 바뀌어야)
 */
const WORK_REST_MS = 300;
/** 기다렸다가 다시 볼 때 */
const WORK_WAIT_MS = 120;
/**
 * 내려놓은 지도 (화면에서 치웠지만 장면은 그대로): 언어를 바꿨다 돌아오거나, 미리 만든 지도가 치워졌다 다시 필요하면
 * 다시 만들지 않고 새 GL 판에 붙이기만 해요 (폰에서 한 장 만들기 1~3초 → 붙이기는 텍스처 · 셰이더 올리기만).
 * 같은 지도 · 같은 진도 · 같은 크기일 때만 (parkKey). 오래된 것부터 치워요 — 장면 하나가 텍스처 그림을 들고 있어서 여덟 장까지만(한 언어 다섯 장 + 다른 언어에서 본 몇 장) · 가벼운 폰은 한 장.
 */
const parked = new Map<string, { stage: Stage; host: Host }>();
const parkMax = () => (liteWorld() ? 1 : 8);
const parkKey = (id: string, sc: WorldSC, w: number, h: number, lite: boolean, reduced: boolean) => `${id}|${JSON.stringify(sc)}|${sc.sel ?? ''}|${w}x${h}|${lite}|${reduced}`;
const park = (key: string, stage: Stage, host: Host) => {
  stage.park();
  parked.delete(key);
  parked.set(key, { stage, host });
  for (const [k, p] of parked) {
    if (parked.size <= parkMax()) break;
    parked.delete(k);
    p.stage.dispose();
  }
};
const unpark = (key: string) => {
  const p = parked.get(key);
  if (p) parked.delete(key);
  return p ?? null;
};

/** 바깥(library-world)에서 지도를 다루는 손잡이 */
export type WorldCtl = {
  /** 지금 바로 보여 줄 수 있어요 (만들어 그렸고 · GL 판이 살아 있어요) */
  ready: () => boolean;
  /** 이 지도로 바꿔 들어올 때: 처음 자리에서 도는 인트로를 다시 (dir: 1 시계 · -1 반대) */
  replay: (dir: number) => void;
};

type Props = {
  /** BUILD 이름 (study2 · travel · biz …) */
  id: string;
  sc: WorldSC;
  /** 아래 카드의 버튼 (교재 보기 · 장면 열기) */
  onOpen: (no: number, lv?: QuizLevel) => void;
  /** false 면 그리기를 멈춰요 (스크롤해서 지도가 화면 밖일 때) */
  visible?: boolean;
  /** false 면 미리 만들어 두기만 하는 숨은 지도: 그리기를 멈추고, 탭에 돌아와도 보일 때까지 GL 판을 새로 만들지 않아요 */
  active?: boolean;
  /** 첫 장면을 그렸어요 (GL 판을 새로 붙여 다시 그렸을 때도) */
  onDrawn?: () => void;
  /** 그렸던 지도가 다시 안 그려진 상태예요 (안드로이드: 앱으로 돌아와 GL 판을 새로 만드는 중) — 다시 onDrawn 이 올 때까지 */
  onUndrawn?: () => void;
  ctlRef?: { current: WorldCtl | null };
  /** 다음 장면으로 점프할 차례 (장면 연습을 다 끝내고 '다음 장면하러 가볼까요?') — 지도가 그려지면 from → to 로 뛰고 onHop(to) */
  hop?: { from: number; to: number; at: number } | null;
  /** 점프가 끝났어요 → 그 장면을 열어요 */
  onHop?: (to: number) => void;
};


/**
 * 섬 지도 한 장. 3D(WebGL)를 그려 보고, 이 기기에서 안 되면 2D 지도(WorldFlat)로 바꿔요.
 * 2D 로 바꾸는 때: 웹에 WebGL 이 없음 · 만들다 오류 · 그리다 오류 · GL 화면이 터짐 · 그리기 판이 30초 넘게 끝내 안 옴 (늦게 뜨는 건 기다려요 — 사진판은 안 써요).
 * 한 번 바꾸면 이 지도는 2D 로 남아요 (깜빡임 없이). 데이터 · 누르면 아래 카드 동작은 같아요.
 */
export function WorldView(props: Props) {
  // 폰: 찍어 둔 사진 지도 (3D 를 만들지 않아요) · 3D 를 못 그리는 기기도 사진이 있으면 사진 지도
  if (hasPhotoMap(props.id) && (photoWorld() || !canTryWorld3D())) return <WorldPhoto {...props} />;
  return <WorldGL {...props} />;
}

function WorldGL(props: Props) {
  const [flat, setFlat] = useState(() => !canTryWorld3D());
  const { onDrawn, ctlRef, id } = props;
  const drawnCb = useRef(onDrawn);
  useEffect(() => {
    drawnCb.current = onDrawn;
  });
  // 2D 지도는 만들 것 없이 바로 보여 줄 수 있어요 (돌기 없이)
  useEffect(() => {
    if (!flat || hasPhotoMap(id)) return;
    if (ctlRef) ctlRef.current = { ready: () => true, replay: () => {} };
    drawnCb.current?.();
  }, [flat, ctlRef, id]);
  if (flat) return hasPhotoMap(id) ? <WorldPhoto {...props} /> : <FlatWithHop {...props} />;
  return (
    <GLBoundary onFail={() => setFlat(true)}>
      <World3D {...props} onFail={() => setFlat(true)} />
    </GLBoundary>
  );
}

/** 2D 지도: 점프 없이 다음 장면을 바로 열어요 */
function FlatWithHop({ id, sc, onOpen, hop, onHop }: Props) {
  const done = useRef(0);
  const hopCb = useRef(onHop);
  useEffect(() => {
    hopCb.current = onHop;
  });
  useEffect(() => {
    if (!hop || done.current === hop.at) return;
    done.current = hop.at;
    const t = setTimeout(() => hopCb.current?.(hop.to), 300);
    return () => clearTimeout(t);
  }, [hop]);
  return <WorldFlat id={id} sc={sc} onOpen={onOpen} />;
}

/** GL 화면이 그리다 터지면 (네이티브 GL 모듈이 없음 등) 앱 대신 지도만 2D 로 */
class GLBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('3D 지도를 그리지 못해서 2D 지도로 바꿔요', e);
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * 3D 섬 지도 (프로토타입 .m3-layer): GL 그림 + 이름표 · 내 캐릭터 · 확대 카드(.m3-zp).
 * 크기는 부모가 정해요. 화면을 떠나면(탭 이동 · 앱 내려감) 그리기를 멈춰요.
 */
function World3D({ id, sc, onOpen, visible = true, active = true, onDrawn, onUndrawn, ctlRef, onFail, hop, onHop }: Props & { onFail: () => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [lite] = useState(liteWorld);
  const fail = useRef(onFail);
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const host = useRef<Host | null>(null);
  const stage = useRef<Stage | null>(null);
  const open = useRef(onOpen);
  const [labels, setLabels] = useState<LabelSpec[]>([]);
  const [zoomed, setZoomed] = useState(false);
  const [focus, setFocus] = useState<FocusInfo | null>(null);
  const xy = useSharedValue<number[]>([]);
  const rider = useSharedValue<number[]>([]);
  const zoomedNow = useRef(false);
  // 첫 장면을 그렸어요 (그 전엔 이름표 · 팔로로를 숨기고, 바깥 library-world 가 도는 표시를 띄워요)
  const [drawn, setDrawn] = useState(false);
  const drawnNow = useRef(false);
  /**
   * 몇 번째로 그려졌는지 (판을 다시 붙여 그릴 때마다 +1). 다시 붙이는 그 순간 옛 판이 한 번 더 그리면(안드로이드 expo-gl)
   * drawn 끄기 · 켜기가 한 번에 묶여 drawn 이 그대로라, 그걸 보는 점프 · 도는 표시 끄기가 다시 돌지 않았어요 (리뷰 2026-12-09)
   */
  const [drawnAt, setDrawnAt] = useState(0);
  // 왼쪽 아래 이름 알약을 누르면 (보이는 이 지도만) 그 정류장을 열어요 — 누를 때마다 한 번만 · 지도가 그려져 있을 때 (안 그려졌으면 그려진 뒤에)
  // 판이 사라졌거나(안드로이드) 다시 붙이는 중이면(drawnNow 꺼짐) 미뤄 두었다가(false) 다시 그려진 뒤에 열어요
  useMapAsk(id, drawn && active && visible, (no) => {
    if (gone.current || !drawnNow.current || !stage.current) return false;
    stage.current.focusNo(no);
  });
  const building = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 첫 그림 준비를 나눠 하는 중 (다음 조각 프레임) */
  const prepping = useRef(0);
  /** 내려놓을 때 쓸 이름 (만든 지도 · 진도) */
  const parkAs = useRef({ id, sc });
  const left = useRef(false);
  const focusedNow = useRef(focused);
  useEffect(() => {
    focusedNow.current = focused;
  }, [focused]);
  /** 지금 무거운 일을 해도 되나요: 라이브러리를 보고 있고 · 앱이 켜져 있고 · 방금 화면을 만지지 않았어요 */
  const canWork = () => !left.current && focusedNow.current && AppState.currentState === 'active' && quietFor() >= WORK_REST_MS;
  /** 앱이 내려갔었어요 (안드로이드: 돌아오면 GL 판을 새로) */
  const gone = useRef(false);
  /** GL 판이 한 번이라도 붙었어요 (판을 다시 만들기 · 끝내 안 오면 2D 판단용) */
  const glStarted = useRef(false);
  /** 판을 기다린 시간(앱이 움직일 수 있던 시간만) · 판을 새로 만든 횟수 */
  const glWaited = useRef(0);
  const glTries = useRef(0);
  const [glKey, setGlKey] = useState(0);
  const drawnCb = useRef(onDrawn);
  const undrawnCb = useRef(onUndrawn);
  const hopCb = useRef(onHop);
  const hopNow = useRef(hop);
  /** 마지막으로 뛴 점프 (같은 점프를 두 번 하지 않게) · 점프 타이머 (화면을 떠날 때만 지워요) */
  const hopDone = useRef(0);
  const hopTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** 착지 터짐 자리 (지도 칸 안 좌표) · 지도 쿵 */
  const [burst, setBurst] = useState<{ x: number; y: number; n: number } | null>(null);
  const thump = useSharedValue(0);

  useEffect(() => {
    parkAs.current = { id, sc };
    hopCb.current = onHop;
    hopNow.current = hop;
    open.current = onOpen;
    fail.current = onFail;
    drawnCb.current = onDrawn;
    undrawnCb.current = onUndrawn;
  });
  useEffect(() => {
    if (!ctlRef) return;
    ctlRef.current = {
      ready: () => drawnNow.current && !gone.current && stage.current != null,
      replay: (dir) => stage.current?.replay(dir),
    };
    return () => {
      ctlRef.current = null;
    };
  }, [ctlRef]);
  useEffect(() => {
    if (drawn) drawnCb.current?.();
  }, [drawn, drawnAt]);
  // 그리기 판이 안 오면 판을 새로 만들어 다시 (retryAt) — 지도를 바꾸는 0.4초 동안은 두 지도가 GPU 를 같이 써서
  // 에뮬레이터 · 느린 폰에서 새 판이 안 만들어질 때가 있어요. 아래 지도가 치워진 뒤 다시 만들면 붙어요. 앱으로 돌아와 판을 새로 만들 때(glKey)도 같아요.
  // 앱이 움직일 수 있던 시간만 세요: 다른 지도를 만드느라 JS 가 멈춘 동안(프레임 사이는 최대 0.1초만) · 안드로이드에서 앱이 내려가 있던 동안은 빼요 (다른 탭에 있던 동안은 세요).
  // 늦어도 사진으로 보이지 않게 기다려요 (사용자 요청 2026-12-08) — GL_GIVE_UP_MS 가 지나도 안 오면 그린 2D 지도로
  useEffect(() => {
    if (!size) return;
    let raf = 0;
    let last = Date.now();
    const tick = () => {
      if (glStarted.current || left.current) return;
      const now = Date.now();
      if (!gone.current) glWaited.current += Math.min(now - last, 100);
      last = now;
      if (glWaited.current >= retryAt(glTries.current)) {
        glTries.current += 1;
        setGlKey((k) => k + 1);
        return;
      }
      if (glWaited.current >= GL_GIVE_UP_MS) {
        console.warn('3D 지도 판이 끝내 오지 않아서 그린 2D 지도로 바꿔요');
        fail.current();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [size, glKey]);
  // 탭을 떠나거나 앱이 내려가면 그리기 멈춤.
  // 탭을 떠나도 GL 판은 그대로예요 (탭 바가 라이브러리 탭을 화면에서 떼지 않아요) → 돌아오면 바로 이어서 그려요.
  // 안드로이드는 앱이 내려가면 그리기 판(TextureView)이 사라져서, 돌아오면 판만 새로 만들어 붙여요 (지도는 다시 만들지 않아요 · stage.rebind)
  // 숨은 지도(active=false)는 보일 차례가 올 때 붙여요 — 돌아올 때 숨은 지도까지 한꺼번에 붙이면 멈칫해요
  useEffect(() => {
    const set = (appActive: boolean) => {
      // 판이 사라져요 (gone) → 다시 붙여 그릴 때까지 끌기 · 누르기 · 알약 · 점프를 받지 않아요. 이름표 · 팔로로는 그대로 두어요 —
      // 안드로이드는 권한 창 · 공유 창이 떠도 앱이 내려간 걸로 알려서, 그때 숨기면 창 뒤 지도에서 사라져 보여요 (리뷰 2026-12-09)
      if (!appActive && Platform.OS === 'android') gone.current = true;
      else if (gone.current && appActive && focused && active && stage.current) {
        gone.current = false;
        if (host.current) host.current.paused = true;
        drawnNow.current = false;
        setDrawn(false);
        undrawnCb.current?.();
        glStarted.current = false;
        glWaited.current = 0;
        glTries.current = 0;
        setGlKey((k) => k + 1);
        return;
      }
      // 판이 오기 전에 앱이 내려갔다 돌아왔어요 (안드로이드 · 아직 지도가 없어요): 기다린 시간을 다시 세요 — 안 그러면 다시 만들기 · 2D 로 바꾸기가 영영 안 돼요
      if (gone.current && appActive && !stage.current) gone.current = false;
      if (host.current) host.current.paused = !(focused && visible && active && appActive);
      // 멈춘 지도는 프레임을 더 부탁하지 않아요 (stage loop) — 다시 보이면 여기서 이어서 돌려요
      if (host.current && !host.current.paused) stage.current?.wake();
    };
    set(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', (st) => set(st === 'active'));
    return () => sub.remove();
  }, [focused, visible, active]);
  useEffect(
    () => () => {
      left.current = true;
      if (building.current) clearTimeout(building.current);
      cancelAnimationFrame(prepping.current);
      // 다 그린 지도는 내려놓아요 (다시 오면 붙이기만) · 만들다 만 지도 · 점프한 지도(팔로로가 다른 정류장에 서 있어요)는 정리
      const s = stage.current;
      const h = host.current;
      const { id: pid, sc: psc } = parkAs.current;
      if (s && h && drawnNow.current && !gone.current && !hopDone.current && !devCapture()) park(parkKey(pid, psc, h.width, h.height, !!h.lite, h.reduced), s, h);
      else s?.dispose();
    },
    [],
  );

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    if (!size) return;
    glStarted.current = true;
    if (stage.current && host.current) {
      // 다시 만든 판: 이미 만든 지도를 새 GL 에 붙이기만 (나눠 하던 첫 그림 준비는 그만 — rebind 가 한 번에 그려요)
      cancelAnimationFrame(prepping.current);
      prepping.current = 0;
      host.current.paused = !(focused && visible && active && AppState.currentState === 'active');
      try {
        stage.current.rebind(gl);
      } catch (e) {
        console.warn('3D 지도를 다시 붙이지 못해서 2D 지도로 바꿔요', e);
        fail.current();
      }
      return;
    }
    const h: Host = {
      gl,
      width: size.w,
      height: size.h,
      reduced,
      lite,
      paused: !(focused && active),
      noMerge: devCapture(),
      onLabels: (l) => setLabels(l.map((x) => x.spec)),
      onFrame: (lxy, r, z) => {
        if (!drawnNow.current) {
          drawnNow.current = true;
          setDrawn(true);
          setDrawnAt((n) => n + 1);
        }
        if (lxy.length) xy.set(lxy);
        if (r) rider.set(r);
        if (z !== zoomedNow.current) {
          zoomedNow.current = z;
          setZoomed(z);
        }
      },
      onFocus: setFocus,
      onError: (e) => {
        console.warn('3D 지도를 그리다 멈췄어요 → 2D 지도로 바꿔요', e);
        fail.current();
      },
    };
    // 내려놓았던 같은 지도가 있으면 다시 만들지 않고 붙이기만
    const kept = devCapture() ? null : unpark(parkKey(id, sc, size.w, size.h, lite, reduced));
    if (kept) {
      Object.assign(kept.host, h);
      host.current = kept.host;
      stage.current = kept.stage;
      try {
        const ms = kept.stage.resume(gl);
        if (__DEV__) console.log(`[gl] ${id} 내려놓았던 지도 다시 붙이기 ${ms}ms`);
        return;
      } catch (e) {
        console.warn('내려놓았던 3D 지도를 붙이지 못해서 새로 만들어요', e);
        kept.stage.dispose();
        stage.current = null;
      }
    }
    host.current = h;
    if (building.current) clearTimeout(building.current);
    // 지도를 만드는 동안 JS 가 멈춰요 → 지금 화면(버튼 · 도는 표시)이 먼저 그려지게 다음 차례에 시작해요.
    // 만들기(장면 짜기)만 한 번에 하고, 첫 그림 준비(텍스처 · 셰이더)는 프레임마다 조금씩 (prepSlices)
    // 만들기는 화면(누른 칩 · 회색 칸)이 한 번 그려진 뒤 · 할 수 있을 때 (canWork)
    const build = () => {
      building.current = null;
      if (left.current) return;
      if (!canWork()) {
        building.current = setTimeout(build, WORK_WAIT_MS);
        return;
      }
      try {
        stage.current = mountWorld(h, id, devCapture() ? openAll(sc) : sc, (no) => open.current(no), false);
        if (devCapture()) (globalThis as { __world?: Record<string, unknown> }).__world = { ...(globalThis as { __world?: Record<string, unknown> }).__world, [id]: stage.current };
      } catch (e) {
        failBuild(e);
        return;
      }
      prepSlices(stage.current);
    };
    requestAnimationFrame(() => {
      if (!left.current) building.current = setTimeout(build, 0);
    });
  };
  // 셰이더 · 확장 기능이 안 되는 기기: 2D 지도로
  const failBuild = (e: unknown) => {
    console.warn('3D 지도를 만들지 못해서 2D 지도로 바꿔요', e);
    stage.current?.dispose();
    stage.current = null;
    fail.current();
  };
  const prepSlices = (s: Stage) => {
    const steps = s.prepSteps();
    const t0 = Date.now();
    let longest = 0;
    const slice = () => {
      prepping.current = 0;
      if (left.current || stage.current !== s) return;
      // 다른 탭 · 화면을 만지는 중이면 쉬었다가 (하던 준비는 그대로 이어서)
      if (!canWork()) {
        prepping.current = requestAnimationFrame(slice);
        return;
      }
      const from = Date.now();
      try {
        while (steps.length && Date.now() - from < PREP_SLICE_MS) {
          const a = Date.now();
          steps.shift()?.();
          longest = Math.max(longest, Date.now() - a);
        }
        if (steps.length) {
          prepping.current = requestAnimationFrame(slice);
          return;
        }
        const d0 = Date.now();
        s.draw();
        if (__DEV__) console.log(`[gl] ${id} 첫 그림 준비 ${d0 - t0}ms (가장 긴 조각 ${longest}ms) · 첫 그림 ${Date.now() - d0}ms`);
      } catch (e) {
        failBuild(e);
      }
    };
    prepping.current = requestAnimationFrame(slice);
  };

  // 짧게 누르면 확대 · 옆으로 끌면 빙 돌기 (세로로 끌면 페이지 스크롤에 양보)
  const drag = useRef({ x: 0, y: 0, lastDx: 0 });
  // ref 는 손가락 이벤트가 올 때만 읽어요 (그리는 중엔 안 읽어요) — 컴파일러가 이걸 구분하지 못해서 이 줄만 규칙을 꺼요
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: (_, g) => Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: (e) => {
        drag.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, lastDx: 0 };
      },
      // 지도가 안 그려졌거나(도는 표시) 판이 사라진 동안(안드로이드 · 다시 붙이기 전)엔 끌기 · 누르기를 받지 않아요 —
      // 그 사이 끈 만큼 다시 그려질 때 훌쩍 돌았어요 (리뷰 2026-12-09)
      onPanResponderMove: (_, g) => {
        if (drawnNow.current && !gone.current) stage.current?.drag(g.dx - drag.current.lastDx);
        drag.current.lastDx = g.dx;
      },
      onPanResponderRelease: (_, g) => {
        if (!drawnNow.current || gone.current) return;
        if (Math.hypot(g.dx, g.dy) <= 6) stage.current?.tap(drag.current.x, drag.current.y);
        stage.current?.release();
      },
    }),
  );

  // 다음 장면 점프: 이 화면이 보이고 · 지도가 그려졌으면 (인트로가 끝나고) 끝낸 장면 → 다음 장면으로 뛰고, 착지하면 그 장면을 열어요.
  // 장면이 위에 열린 뒤에 카메라를 처음 자리로 돌려 둬요 (돌아오면 늘 보던 지도)
  const hopAt = hop?.at ?? 0;
  const hopReady = !!hop && drawn && focused && visible && active;
  // hop 은 at 으로만 구분해요 (같은 점프인데 객체만 새것이면 다시 뛰지 않게) — 내용은 ref 로 읽어요
  useEffect(() => {
    const h = hopNow.current;
    // 판이 사라졌거나 다시 붙이는 중이면 미뤄요 — 돌아오는 그 순간엔 AppState 효과가 gone 을 끄고 drawn 끄기는 다음 그리기라,
    // hopReady 는 아직 켜져 있어요 (drawnNow 는 바로 꺼져요 · 리뷰 2026-12-09). 다시 붙여 그리면 drawn 이 켜지며 이 효과가 다시 돌아요
    if (!h || !hopReady || hopDone.current === hopAt || gone.current || !drawnNow.current) return;
    hopDone.current = hopAt;
    const { from, to } = h;
    hopTimers.current.push(
      setTimeout(() => {
        // 점프 시간은 지도가 알려줘요 (웅크림 · 공중 · 착지) → 착지를 보고 나서 바로 열어요
        const jumpMs = stage.current?.hop(from, to) ?? 0;
        if (jumpMs) {
          sfx('hop');
          warmSfx(['sparkle']); // 착지 '반짝'은 맨 나중에 미리 만들어요 → 아직이면 뛸 때 만들어 두면 착지에 제때 나요
          // 착지 순간: 반짝이 · 고리가 팡 · 지도가 쿵 · 소리 · 진동 (듀오링고처럼 착지가 확실하게 · 2026-12-03)
          hopTimers.current.push(
            setTimeout(() => {
              const r = rider.get();
              if (r.length >= 3) setBurst({ x: r[0], y: r[1] - r[2] * 0.35, n: Date.now() });
              thump.set(withSequence(withTiming(6, { duration: 70, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 9, stiffness: 320 })));
              sfx('sparkle');
              haptic('success');
            }, Math.max(0, jumpMs - LAND_POST_MS)),
          );
        }
        hopTimers.current.push(
          setTimeout(
            () => {
              const open = () => {
                hopCb.current?.(to);
                hopTimers.current.push(setTimeout(() => stage.current?.reset(), 600));
              };
              // 착지한 정류장으로 카메라가 다가가며 화면이 크림색으로 스르르 → 문제 화면이 스르르 (그 정류장 안으로 들어가는 느낌)
              if (!jumpMs) return open();
              stage.current?.dive(to);
              diveInto(open);
            },
            jumpMs ? jumpMs + LAND_HOLD_MS : 0,
          ),
        );
      }, HOP_WAIT_MS),
    );
  }, [hopAt, hopReady, rider, thump, drawnAt]);
  useEffect(
    () => () => {
      hopTimers.current.forEach(clearTimeout);
    },
    [],
  );

  const thumpStyle = useAnimatedStyle(() => ({ transform: [{ translateY: thump.get() }] }));
  return (
    // 크기 0 은 받지 않아요: 웹은 가려진 화면(위에 퀘스트 화면)의 크기가 0 이라, 그때 만든 지도는 빈 흰 판에 이름표 · 팔로로만 왼쪽 위에 몰려 남았어요 (2026-12-03)
    <Animated.View testID="world-3d" style={[styles.fill, thumpStyle]} onLayout={(e) => !size && e.nativeEvent.layout.width > 0 && e.nativeEvent.layout.height > 0 && setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size && <SafeGLView key={glKey} style={styles.fill} onContextCreate={onContextCreate} msaaSamples={lite ? 0 : 2} />}
      <View testID="world-pan" style={styles.fill} {...pan.panHandlers} accessible={false} />
      {/* 이름표 · 팔로로는 3D 가 그려진 뒤에 (그 전엔 빈 판 위에 떠 보여요) */}
      <View testID="world-labels" style={[styles.fill, !drawn && styles.hidden]} pointerEvents="none">
        {labels.map((spec, i) => (
          <WorldLabel key={i} i={i} spec={spec} xy={xy} zoomed={zoomed} frameW={size?.w ?? 0} />
        ))}
        {/* 팔로로는 이름표 · 번호 동그라미 위에 — 정류장 옆에 서면 번호가 캐릭터를 가려서 (2026-12-02) */}
        <RiderView rider={rider} />
        {burst ? <LandBurst key={burst.n} x={burst.x} y={burst.y} /> : null}
      </View>
      <FocusCard info={focus} onGo={(no, lv) => open.current(no, lv)} onClose={() => stage.current?.reset()} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hidden: { opacity: 0 },
  pressed: { transform: [{ scale: 0.96 }] },
});

/** 개발용 사진 찍기: 모든 정류장 · 섬을 '열림'으로 (지금 섬 · 곧 열림은 2D 지도가 위에 그려요) */
function openAll(sc: WorldSC): WorldSC {
  const st = devCaptureStatus() ?? 'open';
  return sc.map(([a, b]) => [a, b, st]) as WorldSC;
}
