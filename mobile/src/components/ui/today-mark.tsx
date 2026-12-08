import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';

/**
 * 모든 달력의 '오늘' 표시 — 칸 색은 그대로 두고 숫자 아래에 짧은 막대 하나. 고른 날(꽉 찬 보라)과 헷갈리지 않아요.
 * 글자 밑줄(textDecorationLine)은 안드로이드 APK 에서 안 보이고, 보여도 숫자에 딱 붙어서 (사용자 사진 2026-12-08) 따로 그린 막대예요.
 * 막대: 폭 14 · 두께 2 · 숫자 글자 상자 아래 1pt (숫자 바닥에서 눈으로 약 4pt) · 보통 잉크, 꽉 찬 칸(고른 날) 위에선 흰색.
 * 막대 자리는 위아래 여백으로 상쇄해서 오늘 칸 숫자도 다른 칸과 같은 높이에 있어요.
 */
export const TODAY_BAR = { width: 14, height: 2, gap: 1 } as const;
/** 막대가 숫자 글자 상자 아래로 차지하는 높이 — 숫자 바로 아래 다른 것(번개 개수 · '오늘' 글자)이 있으면 이만큼 띄워요 */
export const TODAY_MARK_ROOM = TODAY_BAR.gap + TODAY_BAR.height;

type Props = {
  /** 오늘인 칸만 true — 다른 칸도 같은 상자로 감싸 두면 칸마다 숫자 자리가 같아요 */
  show: boolean;
  /** 칸이 꽉 찬 색(고른 날 보라 · 잉크)이면 흰 막대 */
  on?: boolean;
  /** 날짜 숫자 (PText 하나) */
  children: ReactNode;
};

/** 달력 날짜 숫자를 감싸서, 오늘이면 아래에 막대를 그어요 */
export function TodayMark({ show, on, children }: Props) {
  return (
    <View style={styles.wrap}>
      {children}
      {show ? <View pointerEvents="none" testID="today-mark" style={[styles.bar, on && styles.barOn]} /> : null}
    </View>
  );
}

export const isSameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const styles = StyleSheet.create({
  // 아래 여백(막대 자리)만큼 음수 바깥 여백 — 칸 가운데 맞춤 · 줄 높이가 숫자만 있을 때와 같아요
  wrap: { alignItems: 'center', minWidth: TODAY_BAR.width, paddingBottom: TODAY_MARK_ROOM, marginBottom: -TODAY_MARK_ROOM },
  bar: { position: 'absolute', bottom: 0, left: '50%', marginLeft: -TODAY_BAR.width / 2, width: TODAY_BAR.width, height: TODAY_BAR.height, borderRadius: TODAY_BAR.height / 2, backgroundColor: Colors.ink },
  barOn: { backgroundColor: Colors.white },
});
