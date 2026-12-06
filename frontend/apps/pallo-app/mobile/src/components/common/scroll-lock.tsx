import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { EVENT_OPENS, LOUNGE_OPENS, MemberLock, type Open } from '@/components/common/member-lock';
import { memberGate } from '@/components/common/trial-guide';
import { Pressable } from '@/components/ui/pressable';
import { Colors } from '@/constants/theme';
import { canUse } from '@/state/access';
import { lockView } from '@/state/lock-hits';
import { useMe } from '@/state/me';

export type LockScreen = 'lounge' | 'event' | 'my' | 'detail';

const LOCK_TOAST = '지점 회원이 되면 다 볼 수 있어요';
/** 잠긴 아래쪽 흐림 · 다 보여 줄 때는 옅게 (글자가 읽혀요) */
const FADE = ['rgba(251,246,234,0)', 'rgba(251,246,234,0.85)', Colors.cream] as const;
/** 화면 높이에서 이만큼 덜 채워요 — 잠김 칸 위 칸은 탭 제목 · 칩 줄 · 상세 사진(100 넘게) 아래에서 시작하니 잠김 칸은 그래도 첫 화면 밖 · 탭 바 뒤로도 안 비쳐요 (빈 칸을 줄여요) */
const BELOW_FOLD_TRIM = 60;
const SOFT_FADE = ['rgba(251,246,234,0)', 'rgba(251,246,234,0.5)', 'rgba(251,246,234,0.9)'] as const;
/** 화면마다 '잠긴 칸이 보이는지' 재는 함수 (화면의 onScroll 이 checkScrollLock 으로 불러요) */
const sensors = new Map<LockScreen, () => void>();

/** 스크롤할 때마다 불러요: 잠긴 칸이 화면 안으로 들어오면 잠김 보기 1번 (한 번 들어올 때 한 번만) */
export function checkScrollLock(screen: LockScreen) {
  sensors.get(screen)?.();
}

/**
 * 스크롤 잠김 (09-onboarding '회원 · 비회원 권한'): 라운지(모든 탭) · 이벤트 · 마이 · 상세(이벤트 · 번개 · 동아리 · 챌린지) 공통.
 * 회원은 그대로. 비회원은 children 을 peek 높이까지만 보여 주고, 아래쪽을 크림색으로 흐리게 덮은 뒤
 * '지점 회원이 되면 다 볼 수 있어요' 칸(누구냐에 따라 버튼이 달라요 · MemberLock)을 붙여요.
 * 흐린 곳을 누르면 늘 체험 안내 시트 (memberGate '끝까지 보려면'). 잠긴 칸까지 스크롤하면 잠김 1번 — 화면에 들어올 때마다 한 번만,
 * 3번째마다 권유 시트 (state/lock-hits lockView).
 */
/**
 * inset: 잠김 칸 양옆 여백 — 바깥에 여백이 없는 화면(라운지)은 16.
 * locked: 화면이 서버 판정을 받아 왔으면 그 값(마이 = GET /me/mypage branchMember). 안 주면 기기의 /me 판정(canUse 'fullScroll').
 */
export function ScrollLock({
  screen,
  peek,
  panel,
  inset = 0,
  locked: given,
  opens,
  children,
}: {
  screen: LockScreen;
  peek: number;
  panel?: ReactNode;
  inset?: number;
  locked?: boolean;
  /** 잠김 칸 아이콘 줄 — 안 주면 화면에 맞게 (라운지 · 이벤트 탭) · 상세는 종류마다 (DetailFrame) */
  opens?: Open[];
  children: ReactNode;
}) {
  const byMe = useMe((m) => !canUse(m, 'fullScroll'));
  const locked = given ?? byMe;
  if (!locked) return children;
  return (
    <LockedTail screen={screen} peek={peek} panel={panel} inset={inset} opens={opens}>
      {children}
    </LockedTail>
  );
}

function LockedTail({ screen, peek, panel, inset, opens, children }: { screen: LockScreen; peek: number; panel?: ReactNode; inset: number; opens?: Open[]; children: ReactNode }) {
  const { height } = useWindowDimensions();
  const panelRef = useRef<ComponentRef<typeof View>>(null);
  const counted = useRef(false);
  // 내용이 잠김 높이보다 짧으면(이벤트 두 개뿐 등) 끝까지 보여 주고, 마지막 카드 아래쪽만 살짝 흐려요 (2026-12-07 사용자).
  // 그래도 잠김 칸은 들어오자마자 보이지 않게 — 이 칸을 화면 높이만큼은 채워서, 한 번은 내려야 보여요 (탭 · 상세 모두)
  const [contentH, setContentH] = useState(0);
  const shown = Math.max(peek, height - BELOW_FOLD_TRIM);
  const fits = contentH > 0 && contentH <= shown;

  // 화면에 다시 들어오면 다시 셀 수 있어요
  useFocusEffect(
    useCallback(() => {
      counted.current = false;
    }, []),
  );

  // 스크롤로 잠긴 칸이 보였을 때만 세요 (화면에 들어올 때마다 한 번) — 3번째마다 권유 시트 (state/lock-hits)
  const seen = useCallback(() => {
    if (counted.current) return;
    counted.current = true;
    lockView(LOCK_TOAST);
  }, []);

  useEffect(() => {
    sensors.set(screen, () => {
      if (counted.current) return;
      panelRef.current?.measureInWindow((_x, y) => {
        // 잠긴 칸 윗부분이 화면 아래쪽(탭 바 위)까지 올라왔으면
        if (y > 0 && y < height - 140) seen();
      });
    });
    return () => {
      sensors.delete(screen);
    };
  }, [screen, height, seen]);

  return (
    <View>
      <View style={[styles.clip, fits ? { minHeight: height - BELOW_FOLD_TRIM } : { maxHeight: shown }]}>
        <View onLayout={(e) => setContentH(e.nativeEvent.layout.height)}>
          {children}
          {fits ? <Fade soft /> : null}
        </View>
        {fits ? null : <Fade />}
      </View>
      <View ref={panelRef} collapsable={false} style={[styles.panel, { paddingHorizontal: inset }]}>
        {/* 아이콘 줄은 화면에 맞게 — 라운지는 글쓰기 · 댓글 · 번개 · 동아리, 이벤트는 참여 · 제안 · 빈자리 알림 */}
        {panel ?? <MemberLock title={LOCK_TOAST} sub="지금은 위쪽만 미리 볼 수 있어요. 지점에서 연동하면 끝까지 열려요." opens={opens ?? (screen === 'lounge' ? LOUNGE_OPENS : screen === 'event' ? EVENT_OPENS : undefined)} />}
      </View>
    </View>
  );
}

/** 흐린 곳 — 누르면 체험 안내 시트. soft: 다 보여 줄 때 마지막 카드 아래쪽만 옅게 */
function Fade({ soft = false }: { soft?: boolean }) {
  return (
    <Pressable onPress={() => memberGate('끝까지 보려면')} sound={false} accessibilityRole="button" accessibilityLabel={LOCK_TOAST} style={soft ? styles.fadeSoft : styles.fade}>
      <LinearGradient colors={soft ? SOFT_FADE : FADE} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 170 },
  // 다 보여 줄 때: 마지막 카드 아래 1/3 쯤만
  fadeSoft: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 64 },
  panel: { marginTop: -24 },
});
