import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

/** 리액션 띠 · 아래 고정 칸 위 흐림 높이 */
export const BAND_FADE_H = 34;

/**
 * 리액션 띠 위 흐림 (사용자 규칙 2026-12-04 '리액션 띠는 무조건 그라데이션으로' · 모든 레벨 · 상황 맵 같아요).
 * 리액션 띠(FeedbackBand)가 놓이는 아래 고정 칸 맨 위에 붙어 위로 BAND_FADE_H 만큼 뻗어요 —
 * 위 내용(단어 카드 · 보기 · 대화)이 칸 끝에서 딱 잘리지 않고 바탕 크림색으로 스르르 사라져요.
 * 아래 칸(크림 바탕 · 위치 relative)의 **첫 자식**으로 두세요: 뒤에 그려지는 띠 · 팔로 · 버튼은 흐림 위에 그대로 보여요.
 * 아래 고정 칸 틀(TaskLayout · StudyLayout · lesson34 Foot · 상황 맵 Foot · 말하기 카드 문제)이 모두 이걸 써요 — 화면마다 따로 만들지 않아요.
 * 끝으로 갈수록 빨리 진해지게 (직선 흐림은 위쪽 절반이 거의 그대로 보여 '잘린' 느낌이 남아요).
 */
export function BandFade() {
  return <LinearGradient pointerEvents="none" colors={FADE_COLORS} locations={FADE_STOPS} style={styles.fade} />;
}

// 바탕 크림(Colors.cream #FBF6EA)과 같은 색 — 투명 → 크림
const FADE_COLORS = ['rgba(251,246,234,0)', 'rgba(251,246,234,0.55)', 'rgba(251,246,234,0.88)', Colors.cream] as const;
const FADE_STOPS = [0, 0.35, 0.68, 1] as const;

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, top: -BAND_FADE_H, height: BAND_FADE_H },
});
