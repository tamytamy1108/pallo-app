import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { ScrollView, StyleSheet, View, type ImageStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { downloadPdf, PAGE_RATIO, pdfPages } from '@/components/library/pdf-files';
import { Pressable } from '@/components/ui/pressable';
import { SafeAreaView } from '@/components/ui/safe-area';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { EmptyState } from '@/components/ui/state-view';
import { TOP_ICON, TopBar } from '@/components/ui/top-bar';
import { Colors } from '@/constants/theme';
import { SCREEN } from '@/lib/transitions';

/**
 * 자료 보기: 회차 자료 PDF 를 앱 안에서 바로 (쪽마다 그림 · 위아래로 넘겨 봐요 · 아이폰은 두 손가락으로 키워 봐요).
 * 주소: /material?path=assets/ja-lv3-19.pdf&name=…&size=… · 오른쪽 위 ↓ 로 내려받기 (사용자 요청 2026-12-03)
 */
export default function MaterialScreen() {
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd (홈 줄 위로 · components/ui/scroll-end)
  const endPad = useScrollEndPad();
  const { path = '', name = '', size = '' } = useLocalSearchParams<{ path?: string; name?: string; size?: string }>();
  const pages = pdfPages(path);
  const title = name.replace(/\.pdf$/i, '');
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <TopBar
        title={title || '자료 보기'}
        fallback="/library"
        right={
          pages.length ? (
            <Pressable onPress={() => downloadPdf({ path, name, size })} accessibilityRole="button" accessibilityLabel="자료 다운받기" hitSlop={6} style={TOP_ICON}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
              </Svg>
            </Pressable>
          ) : null
        }
      />
      {pages.length ? (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: endPad }]} maximumZoomScale={3} minimumZoomScale={1} bouncesZoom pinchGestureEnabled>
          {pages.map((src, i) => (
            <View key={i} style={styles.page}>
              <Image source={src} style={IMG} contentFit="contain" transition={0} accessibilityLabel={`${i + 1}쪽`} />
            </View>
          ))}
        </ScrollView>
      ) : (
        <EmptyState title="자료는 커밍순이에요" />
      )}
    </SafeAreaView>
  );
}

/** 쪽 그림: 칸 너비에 맞춰 A4 비율 */
const IMG: ImageStyle = { width: '100%', aspectRatio: PAGE_RATIO };

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  body: { padding: 12, gap: 12 },
  page: { borderRadius: 10, borderWidth: 1.5, borderColor: Colors.line, overflow: 'hidden', backgroundColor: Colors.white },
});
