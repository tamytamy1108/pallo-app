import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_BTN_GAP, EMPTY_PAD } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

import { SkeletonRows } from './skeleton';
import { PText } from './text';

/**
 * 빈 화면 · 불러오는 중 · 오류. API 를 붙일 때 모든 목록에서 같이 써요.
 * 프로토타입 빈 상태는 캐릭터 없이 글만 있어요 (.lg-empty: 가운데 · 14px · 700 · 보조색, 줄바꿈 + 보라 글자 링크).
 * 예) <EmptyState title={'이날은 번개가 없어요.'} link={{ label: '이날 번개 열기 ›', onPress }} />
 * 자리: 위아래 EMPTY_PAD(40) · 글 ↔ 링크 · 버튼 EMPTY_BTN_GAP(14) — 앱의 모든 빈 상태가 같아요 (constants/theme · 2026-12-08).
 * 담당: 공통 부품. props 는 바꾸지 않아요(늘리기만).
 */
export function EmptyState({ title, action, link, compact = false }: { title: string; action?: ReactNode; link?: { label: string; onPress: () => void }; compact?: boolean }) {
  return (
    <View style={[styles.empty, compact && styles.compact]}>
      <PText style={styles.emptyText}>{title}</PText>
      {link ? <TextLink label={link.label} onPress={link.onPress} /> : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

/** 불러오는 중 — 빙글빙글 대신 회색 목록 칸이 숨 쉬듯 깜빡여요 (2026-12-10 사용자: 로딩은 회색 그림자로 · 로딩 표시 별로) */
export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <View style={styles.skel} accessibilityLabel="불러오는 중" accessibilityRole="progressbar">
      <SkeletonRows rows={rows} />
    </View>
  );
}

export function ErrorState({ message = '불러오지 못했어요', onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <View style={styles.box}>
      <PText style={styles.emptyText}>{message}</PText>
      {onRetry ? <TextLink label="다시 시도" onPress={onRetry} /> : null}
    </View>
  );
}

/** 빈 화면 · 오류 칸의 보라 글자 링크 (다시 시도 · 홈으로 …) */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        sfx('soft');
        onPress();
      }}
      accessibilityRole="button"
      hitSlop={10}
      style={styles.link}>
      <PText color={Colors.purple} style={styles.linkText}>
        {label}
      </PText>
    </Pressable>
  );
}

/** 링크 위아래 누를 자리 */
const LINK_PAD = 6;

const styles = StyleSheet.create({
  // .lg-empty { text-align: center; padding: 30px 10px; font-size: 14px; font-weight: 700; color: var(--sub) }
  // 위아래 EMPTY_PAD — 프로토타입 .lg-empty 는 30 이었어요 (2026-12-08 40 으로 · 불러오는 중 · 오류 칸과 같게)
  empty: { alignItems: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10 },
  compact: { paddingVertical: 12, paddingHorizontal: 0 },
  emptyText: { textAlign: 'center', fontFamily: Font.body700, fontSize: 14, lineHeight: 14 * 1.55, color: Colors.inkSub },
  box: { alignItems: 'center', justifyContent: 'center', paddingVertical: EMPTY_PAD },
  // 회색 칸은 내용이 올 자리(맨 위)부터 · 폭 끝까지
  skel: { alignSelf: 'stretch', paddingVertical: 12 },
  // .lg-link { padding: 6px 2px; font-size: 13px; font-weight: 900; color: var(--purple) } — 글과 링크 글자 사이가 EMPTY_BTN_GAP 이 되게 (누를 자리 6 빼고)
  link: { marginTop: EMPTY_BTN_GAP - LINK_PAD, paddingVertical: LINK_PAD, paddingHorizontal: 2 },
  action: { marginTop: EMPTY_BTN_GAP },
  linkText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
});
