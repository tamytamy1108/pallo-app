import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { keepAll } from '@/components/common/sheet-parts';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

import { Icon, type IconName } from '../icons';

/**
 * 잠금 칸 위 여백 — 탭 줄 아래(게시판은 칩 줄 아래) 이만큼에서 잠금 칸이 시작해요.
 * 게시판 · 사진첩 · 채팅 모두 같은 자리예요 (2026-12-08 사용자 '가려진 칸 위치 통일'). 멤버가 보는 탭 첫 줄 위 여백(14)과 같아요.
 */
export const PEEK_TOP = 14;
/** 잠금 칸 ↔ 아래 흐린 미리보기 */
const PEEK_PREVIEW_GAP = 12;
/** 흐린 미리보기는 이만큼까지만 (길면 잘려요) */
const PEEK_PREVIEW_MAX = 220;

/**
 * 가입 전 잠금 칸 (점선 칸, 프로토타입 .lg-lock) + 아래 흐린 미리보기.
 * 잠금 칸은 미리보기가 있든 없든 늘 같은 자리(PEEK_TOP)에 오고, 미리보기는 그 아래에서 점점 흐려져요 —
 * 전엔 미리보기 위에 26 겹쳐 올라와서 미리보기가 비면 위 칩 줄 · 탭 줄을 덮었어요 (2026-12-08).
 * children 이 없으면(서버가 미리보기를 안 줬거나 아직 글 · 사진이 없으면) 잠금 칸만.
 */
export function Peek({ children, icon, title, desc }: { children?: ReactNode; icon: IconName; title: string; desc: string }) {
  return (
    <View style={styles.peek}>
      <View style={styles.lock}>
        <Icon name={icon} size={26} />
        <PText style={[styles.lockB, keepAll]}>{title}</PText>
        <PText style={[styles.lockS, keepAll]}>{desc}</PText>
      </View>
      {children ? (
        <View pointerEvents="none" style={styles.preview}>
          {children}
          <LinearGradient colors={['rgba(251,246,234,0)', 'rgba(251,246,234,1)']} locations={[0.2, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        </View>
      ) : null}
    </View>
  );
}

/** 게시판 칩 줄 · 정렬 칩 (.lg-csort) */
export const chipStyles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, marginTop: 14 },
  b: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.white, justifyContent: 'center' },
  on: { borderWidth: 2, borderColor: Colors.ink },
  t: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17, color: Colors.inkSub },
  tOn: { fontFamily: Font.body900, color: Colors.ink },
});

const styles = StyleSheet.create({
  peek: { marginTop: PEEK_TOP },
  preview: { marginTop: PEEK_PREVIEW_GAP, maxHeight: PEEK_PREVIEW_MAX, overflow: 'hidden' },
  lock: { alignItems: 'center', gap: 6, paddingVertical: 30, paddingHorizontal: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.cream },
  lockB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  lockS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub, textAlign: 'center' },
});
