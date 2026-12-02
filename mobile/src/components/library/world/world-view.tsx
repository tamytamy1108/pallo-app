import { type ExpoWebGLRenderingContext } from 'expo-gl';
import { useIsFocused } from 'expo-router';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, PanResponder, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { MyCharacter } from '@/components/character/my-character';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { PText } from '@/components/ui/text';
import { haptic, sfx } from '@/lib/feedback';
import { diveInto } from '@/components/ui/start-burst';

import { FocusCard } from './focus-card';
import { flatMapOf, type FlatMap } from './flat-maps';
import { SafeGLView } from './safe-gl-view';
import { BOX, HERE_H, LabelBody } from './world-labels';
import { mountWorld, type WorldSC } from './scenes';
import { type FocusInfo, type Host, type LabelSpec, type Stage } from './stage';
import { WorldFlat } from './world-flat';
import { WorldPhoto } from './world-photo';
import { canTryWorld3D, devCapture, GL_START_TIMEOUT, liteWorld } from './world-support';
import type { QuizLevel } from '@/data/situation';

/** 이름표를 가운데 맞추려고 두는 상자 너비 (프로토타입 translate(-50%)) */
/** 그리기 판이 이만큼(ms) 안 오면 판을 새로 만들어 다시 (두 번까지 · 그래도 안 되면 GL_START_TIMEOUT 에 2D) */
const GL_RETRY_MS = 800;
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
  /** 사진판을 서서히가 아니라 바로 치워요 (3D 가 돌며 들어오는 중) */
  coverNow?: boolean;
  /** 첫 장면을 그렸어요 (GL 판을 새로 붙여 다시 그렸을 때도) */
  onDrawn?: () => void;
  ctlRef?: { current: WorldCtl | null };
  /** 다음 장면으로 점프할 차례 (장면 연습을 다 끝내고 '다음 장면하러 가볼까요?') — 지도가 그려지면 from → to 로 뛰고 onHop(to) */
  hop?: { from: number; to: number; at: number } | null;
  /** 점프가 끝났어요 → 그 장면을 열어요 */
  onHop?: (to: number) => void;
};

/** 지도가 보인 뒤 점프를 시작하기까지 (화면 바뀜이 끝나고 지도를 한 번 보게) */
const HOP_WAIT_MS = 250;
/** 착지 반동(눌림) 시간 — palloRun 의 slow post (착지 순간 = 점프 끝 - 이만큼) */
const LAND_POST_MS = 300;
/** 착지 터짐을 보여 주고 정류장 안으로 들어가기까지 */
const LAND_HOLD_MS = 620;
/** 뛰기 전 다음 정류장이 노랗게 번쩍하는 시간 ('여기로 가요' 예고) */
const FLASH_MS = 320;

/**
 * 섬 지도 한 장. 3D(WebGL)를 그려 보고, 이 기기에서 안 되면 2D 지도(WorldFlat)로 바꿔요.
 * 2D 로 바꾸는 때: 웹에 WebGL 이 없음 · GL 이 5초 안에 시작 안 함 · 만들다 오류 · 그리다 오류 · GL 화면이 터짐.
 * 한 번 바꾸면 이 지도는 2D 로 남아요 (깜빡임 없이). 데이터 · 누르면 아래 카드 동작은 같아요.
 */
export function WorldView(props: Props) {
  const [flat, setFlat] = useState(() => !canTryWorld3D());
  const { onDrawn, ctlRef } = props;
  const drawnCb = useRef(onDrawn);
  useEffect(() => {
    drawnCb.current = onDrawn;
  });
  // 2D 지도는 만들 것 없이 바로 보여 줄 수 있어요 (돌기 없이)
  useEffect(() => {
    if (!flat) return;
    if (ctlRef) ctlRef.current = { ready: () => true, replay: () => {} };
    drawnCb.current?.();
  }, [flat, ctlRef]);
  if (flat) return <FlatWithHop {...props} />;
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
function World3D({ id, sc, onOpen, visible = true, active = true, coverNow = false, onDrawn, ctlRef, onFail, hop, onHop }: Props & { onFail: () => void }) {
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
  // 첫 장면을 그렸어요 (그 전엔 사진판이 같은 구도로 덮어 둬요)
  const [drawn, setDrawn] = useState(false);
  const drawnNow = useRef(false);
  const building = useRef<ReturnType<typeof setTimeout> | null>(null);
  const left = useRef(false);
  /** 앱이 내려갔었어요 (안드로이드: 돌아오면 GL 판을 새로) */
  const gone = useRef(false);
  /** GL 판이 한 번이라도 붙었어요 (시간 초과 2D 판단용) */
  const glStarted = useRef(false);
  /** 판을 기다린 시간(앱이 움직일 수 있던 시간만) · 판을 새로 만든 횟수 */
  const glWaited = useRef(0);
  const glTries = useRef(0);
  const [glKey, setGlKey] = useState(0);
  /** 만드는 동안 보여 줄 지도 사진판 (2D 사진 지도 · 이름표 · 팔로까지 같은 자리). 없으면 바탕(하늘색)만 */
  const [cover] = useState<FlatMap | null>(() => {
    const m = flatMapOf(id);
    return m && sc.length <= m.stops.length ? m : null;
  });
  const drawnCb = useRef(onDrawn);
  const hopCb = useRef(onHop);
  const hopNow = useRef(hop);
  /** 마지막으로 뛴 점프 (같은 점프를 두 번 하지 않게) · 점프 타이머 (화면을 떠날 때만 지워요) */
  const hopDone = useRef(0);
  const hopTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** 착지 터짐 자리 (지도 칸 안 좌표) · 지도 쿵 */
  const [burst, setBurst] = useState<{ x: number; y: number; n: number; top: number; title: string; no: number } | null>(null);
  const scNow = useRef(sc);
  useEffect(() => {
    scNow.current = sc;
  });
  const thump = useSharedValue(0);

  useEffect(() => {
    hopCb.current = onHop;
    hopNow.current = hop;
    open.current = onOpen;
    fail.current = onFail;
    drawnCb.current = onDrawn;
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
  // 사진판 효과(자식)가 먼저 돌고 나서 알려요 → 바깥에서 바로 띄워도 사진판이 겹치지 않아요
  useEffect(() => {
    if (drawn) drawnCb.current?.();
  }, [drawn]);
  // GL 이 시작하지 않으면 (오래된 폰 · GL 없는 에뮬레이터) 2D 지도로. 탭에 돌아와 판을 새로 만들 때(glKey)도 같아요.
  // 앱이 움직일 수 있던 시간만 세요: 다른 지도를 만드느라 JS 가 멈춘 동안(프레임 사이는 최대 0.1초만) · 다른 탭에 가 있던 동안은 빼요.
  // 다 기다렸으면 이미 와 있던 '판 준비됨' 신호를 먼저 받게 두 프레임 더 보고 정해요.
  // 그리기 판이 안 오면 판을 새로 만들어 다시 (GL_RETRY_MS 마다 · 두 번까지) — 지도를 바꾸는 0.4초 동안은 두 지도가 GPU 를 같이 써서
  // 에뮬레이터 · 느린 폰에서 새 판이 안 만들어질 때가 있어요. 아래 지도가 치워진 뒤 다시 만들면 붙어요.
  useEffect(() => {
    if (!size) return;
    let raf = 0;
    let last = Date.now();
    let grace = 0;
    const tick = () => {
      if (glStarted.current || left.current) return;
      const now = Date.now();
      if (!gone.current) glWaited.current += Math.min(now - last, 100);
      last = now;
      if (glTries.current < 2 && glWaited.current >= (glTries.current + 1) * GL_RETRY_MS) {
        glTries.current += 1;
        setGlKey((k) => k + 1);
        return;
      }
      if (glWaited.current >= GL_START_TIMEOUT && grace++ >= 2) {
        console.warn('3D 지도가 시작하지 않아서 2D 지도로 바꿔요');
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
      if (!appActive && Platform.OS === 'android') gone.current = true;
      else if (gone.current && appActive && focused && active && stage.current) {
        gone.current = false;
        if (host.current) host.current.paused = true;
        drawnNow.current = false;
        setDrawn(false);
        glStarted.current = false;
        glWaited.current = 0;
        glTries.current = 0;
        setGlKey((k) => k + 1);
        return;
      }
      if (host.current) host.current.paused = !(focused && visible && active && appActive);
    };
    set(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', (st) => set(st === 'active'));
    return () => sub.remove();
  }, [focused, visible, active]);
  useEffect(
    () => () => {
      left.current = true;
      if (building.current) clearTimeout(building.current);
      stage.current?.dispose();
    },
    [],
  );

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    if (!size) return;
    glStarted.current = true;
    if (stage.current && host.current) {
      // 다시 만든 판: 이미 만든 지도를 새 GL 에 붙이기만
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
      onLabels: (l) => setLabels(l.map((x) => x.spec)),
      onFrame: (lxy, r, z) => {
        if (!drawnNow.current) {
          drawnNow.current = true;
          setDrawn(true);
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
    host.current = h;
    if (building.current) clearTimeout(building.current);
    // 지도를 만드는 동안(폰에서 0.4~0.8초) JS 가 멈춰요 → 지금 화면(버튼 · 사진판)이 먼저 그려지게 다음 차례에 시작해요
    building.current = setTimeout(() => {
      building.current = null;
      if (left.current) return;
      try {
        stage.current = mountWorld(h, id, devCapture() ? openAll(sc) : sc, (no) => open.current(no));
        if (devCapture()) (globalThis as { __world?: Record<string, unknown> }).__world = { ...(globalThis as { __world?: Record<string, unknown> }).__world, [id]: stage.current };
      } catch (e) {
        // 셰이더 · 확장 기능이 안 되는 기기: 2D 지도로
        console.warn('3D 지도를 만들지 못해서 2D 지도로 바꿔요', e);
        stage.current?.dispose();
        stage.current = null;
        fail.current();
      }
    }, 0);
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
      onPanResponderMove: (_, g) => {
        stage.current?.drag(g.dx - drag.current.lastDx);
        drag.current.lastDx = g.dx;
      },
      onPanResponderRelease: (_, g) => {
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
    if (!h || !hopReady || hopDone.current === hopAt) return;
    hopDone.current = hopAt;
    const { from, to } = h;
    // 예고: 다음 정류장이 노랗게 두 번 번쩍 → 그다음 뛰어요
    hopTimers.current.push(setTimeout(() => stage.current?.flashStop(to), HOP_WAIT_MS));
    hopTimers.current.push(
      setTimeout(() => {
        // 점프 시간은 지도가 알려줘요 (웅크림 · 공중 · 착지) → 착지를 보고 나서 바로 열어요
        const jumpMs = stage.current?.hop(from, to) ?? 0;
        if (jumpMs) {
          sfx('hop');
          // 착지 순간: 반짝이 · 고리가 팡 · 지도가 쿵 · 소리 · 진동 (듀오링고처럼 착지가 확실하게 · 2026-12-03)
          hopTimers.current.push(
            setTimeout(() => {
              const r = rider.get();
              if (r.length >= 3) setBurst({ x: r[0], y: r[1] - r[2] * 0.35, n: Date.now(), top: r[1] - r[2] * 1.15, title: scNow.current[to - 1]?.[0] ?? '', no: to });
              stage.current?.popStop(to);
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
      }, HOP_WAIT_MS + FLASH_MS),
    );
  }, [hopAt, hopReady, rider, thump]);
  useEffect(
    () => () => {
      hopTimers.current.forEach(clearTimeout);
    },
    [],
  );

  const thumpStyle = useAnimatedStyle(() => ({ transform: [{ translateY: thump.get() }] }));
  return (
    // 크기 0 은 받지 않아요: 웹은 가려진 화면(위에 퀘스트 화면)의 크기가 0 이라, 그때 만든 지도는 빈 흰 판에 이름표 · 팔로로만 왼쪽 위에 몰려 남았어요 (2026-12-03)
    <Animated.View style={[styles.fill, thumpStyle]} onLayout={(e) => !size && e.nativeEvent.layout.width > 0 && e.nativeEvent.layout.height > 0 && setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size && <SafeGLView key={glKey} style={styles.fill} onContextCreate={onContextCreate} msaaSamples={lite ? 0 : 2} />}
      {cover != null && <PhotoCover map={cover} sc={sc} hide={drawn} now={coverNow} />}
      <View style={styles.fill} {...pan.panHandlers} accessible={false} />
      <View style={styles.fill} pointerEvents="none">
        {labels.map((spec, i) => (
          <WorldLabel key={i} i={i} spec={spec} xy={xy} zoomed={zoomed} frameW={size?.w ?? 0} />
        ))}
        {/* 팔로로는 이름표 · 번호 동그라미 위에 — 정류장 옆에 서면 번호가 캐릭터를 가려서 (2026-12-02) */}
        <RiderView rider={rider} />
        {burst ? <LandBurst key={burst.n} x={burst.x} y={burst.y} /> : null}
        {burst?.title ? <QuestPop key={`q${burst.n}`} x={burst.x} y={burst.top} no={burst.no} title={burst.title} /> : null}
      </View>
      <FocusCard info={focus} onGo={(no, lv) => open.current(no, lv)} onClose={() => stage.current?.reset()} />
    </Animated.View>
  );
}

/** 착지하면 퀘스트 이름표가 팔로로 위로 통 튀어나와요 (0.6 → 1.1 → 1 · 다음 목표를 한 번 더 보여 줘요) */
function QuestPop({ x, y, no, title }: { x: number; y: number; no: number; title: string }) {
  const k = useSharedValue(0);
  useEffect(() => {
    k.set(withSpring(1, { damping: 8, stiffness: 260, mass: 0.7 }));
  }, [k]);
  const pop = useAnimatedStyle(() => ({ opacity: Math.min(1, k.get() * 2), transform: [{ translateY: (1 - k.get()) * 14 }, { scale: 0.6 + k.get() * 0.4 }] }));
  return (
    <View pointerEvents="none" style={[styles.popWrap, { left: x - POP_W / 2, top: y - 58 }]}>
      <Animated.View style={[styles.pop, pop]}>
        <PText style={styles.popK}>퀘스트 {no}</PText>
        <PText style={styles.popT} numberOfLines={1}>
          {title}
        </PText>
      </Animated.View>
    </View>
  );
}
const POP_W = 180;

/** 착지 터짐: 고리 하나가 퍼지고 반짝이 10개가 사방으로 (0.6초) */
const BURST_SPARKS = Array.from({ length: 10 }, (_, i) => ({
  a: (i / 10) * Math.PI * 2 - Math.PI / 2,
  d: 46 + (i % 3) * 14,
  c: i % 3 === 0 ? Colors.white : i % 3 === 1 ? Colors.yellow : '#F28CB1',
  s: 12 + (i % 2) * 5,
}));
const SPARK_PATH = 'M0-11C1.5-3 3-1.5 11 0 3 1.5 1.5 3 0 11-1.5 3-3 1.5-11 0-3-1.5-1.5-3 0-11Z';
function LandBurst({ x, y }: { x: number; y: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) }));
  }, [t]);
  const ring = useAnimatedStyle(() => ({ opacity: 1 - t.get(), transform: [{ scale: 0.3 + t.get() * 1.5 }] }));
  return (
    <View pointerEvents="none" style={[styles.burst, { left: x, top: y }]}>
      <Animated.View style={[styles.ring, ring]} />
      {BURST_SPARKS.map((p, i) => (
        <BurstSpark key={i} t={t} {...p} />
      ))}
    </View>
  );
}
function BurstSpark({ t, a, d, c, s }: { t: SharedValue<number>; a: number; d: number; c: string; s: number }) {
  const style = useAnimatedStyle(() => {
    const k = t.get();
    return { opacity: k < 0.75 ? 1 : (1 - k) / 0.25, transform: [{ translateX: Math.cos(a) * d * k }, { translateY: Math.sin(a) * d * k }, { scale: 0.4 + k * 0.8 }, { rotate: `${k * 90}deg` }] };
  });
  return (
    <Animated.View style={[styles.spark, style]}>
      <Svg width={s} height={s} viewBox="-12 -12 24 24">
        <Path d={SPARK_PATH} fill={c} stroke={Colors.ink} strokeWidth={1.6} />
      </Svg>
    </Animated.View>
  );
}

/**
 * 지도 사진판: 3D 가 그려질 때까지 덮어 두고(누르기는 3D 로), 그려지면 서서히 사라져요. 탭에 돌아와 판을 새로 만들 때도 다시 덮어요.
 * now: 3D 가 돌며 들어오는 중이라 바로 치워요 (사진은 끝 구도라 겹치면 어긋나 보여요)
 */
function PhotoCover({ map, sc, hide, now }: { map: FlatMap; sc: WorldSC; hide: boolean; now: boolean }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.set(!hide ? 1 : now ? 0 : withTiming(0, { duration: 260 }));
  }, [hide, now, o]);
  const fade = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={[styles.fill, fade]} pointerEvents="none">
      <WorldPhoto map={map} sc={sc} onOpen={() => {}} />
    </Animated.View>
  );
}

/** 이름표가 지도 테두리(2) + 틈 안쪽에 있어야 보여요 · 테두리 쪽으로 이만큼에 걸쳐 흐려져요 */
const LABEL_EDGE = 3;
const LABEL_FADE = 8;
/** 0 → 다 감춤 · 1 → 다 보임 (테두리까지 남은 거리로) */
const edgeFade = (room: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (room - LABEL_EDGE) / LABEL_FADE));
};

/** 이름표 하나: 3D 점의 화면 좌표를 따라가요.
 * 확대하면 먼 섬 · 옆 퀘스트 이름표가 지도 테두리에 걸려 잘려요 — 위 · 왼쪽 · 오른쪽 테두리에 가까워지면 서서히 감춰요 */
function WorldLabel({ i, spec, xy, zoomed, frameW }: { i: number; spec: LabelSpec; xy: SharedValue<number[]>; zoomed: boolean; frameW: number }) {
  const here = spec.kind === 'here';
  const labelW = useSharedValue(0);
  const pos = useAnimatedStyle(() => {
    const x = xy.value[2 * i];
    const y = xy.value[2 * i + 1];
    if (x === undefined || y === undefined) return { opacity: 0 };
    const top = here ? y - HERE_H : y;
    const half = labelW.value / 2;
    const opacity = Math.min(edgeFade(top), edgeFade(x - half), edgeFade(frameW - (x + half)));
    return { opacity, transform: [{ translateX: x - BOX / 2 }, { translateY: top }] };
  });
  return (
    <Animated.View style={[styles.labelBox, pos]}>
      <View onLayout={(e) => labelW.set(e.nativeEvent.layout.width)}>
        <LabelBody spec={spec} zoomed={zoomed} />
      </View>
    </Animated.View>
  );
}

/** 내 캐릭터 (프로토타입 .m3-me): 아래 가운데가 3D 점에 오고, 콩콩 뛸 때 눌림 · 방향 반전을 따라가요.
 * 그림은 정해진 크기(RIDER_W × RIDER_H, 프로토타입 .av-char 520:332)로 그리고 크기는 scale 로 맞춰요 */
const RIDER_H = 64;
const RIDER_W = (RIDER_H * 520) / 332;
function RiderView({ rider }: { rider: SharedValue<number[]> }) {
  const box = useAnimatedStyle(() => {
    const r = rider.value;
    if (r.length < 6) return { opacity: 0 };
    const [x, y, hh, fl, sx, sy] = r;
    const k = hh / RIDER_H;
    return { opacity: 1, transform: [{ translateX: x - RIDER_W / 2 }, { translateY: y - RIDER_H }, { scaleX: k * fl * sx }, { scaleY: k * sy }] };
  });
  return (
    <Animated.View style={[styles.rider, box]}>
      <MyCharacter style={styles.riderImg} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  labelBox: { position: 'absolute', left: 0, top: 0, width: BOX, alignItems: 'center' },
  popWrap: { position: 'absolute', width: POP_W, alignItems: 'center' },
  pop: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.yellow, boxShadow: `2px 3px 0 ${Colors.ink}`, alignItems: 'center' },
  popK: { fontFamily: Font.body900, fontSize: 10, lineHeight: 13, color: Colors.purple },
  popT: { fontFamily: Font.body900, fontSize: 16, lineHeight: 21 },
  burst: { position: 'absolute', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 70, height: 70, marginLeft: -35, marginTop: -35, left: 0, top: 0, borderRadius: 35, borderWidth: 3, borderColor: Colors.yellow },
  spark: { position: 'absolute', left: -9, top: -9 },
  rider: { position: 'absolute', left: 0, top: 0, width: RIDER_W, height: RIDER_H, transformOrigin: 'bottom' },
  riderImg: { width: RIDER_W, height: RIDER_H },
  pressed: { transform: [{ scale: 0.96 }] },
});

/** 개발용 사진 찍기: 모든 정류장 · 섬을 '열림'으로 (지금 섬 · 곧 열림은 2D 지도가 위에 그려요) */
function openAll(sc: WorldSC): WorldSC {
  return sc.map(([a, b]) => [a, b, 'open']) as WorldSC;
}
