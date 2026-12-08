import { StyleSheet, View } from 'react-native';

import { CloseIcon } from '@/components/lesson/icons';
import { EmptyIsland } from '@/components/library/empty-island';
import { leaveToLibrary } from '@/components/library/library-state';
import { BigBtn } from '@/components/scene/parts';
import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { SafeAreaView } from '@/components/ui/safe-area';
import { FOOT } from '@/components/ui/foot';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/**
 * 과 · 단계 데이터가 아직 없을 때 (예전 '준비 중' 화면 · 2026-12-03): 라이브러리 커밍순과 같은 섬 그림 + 라이브러리로 돌아가는 버튼.
 * 라이브러리 · 홈에서는 데이터 없는 과를 커밍순으로 막아서 보통은 안 와요 — 옛 링크 · 주소로 바로 열었을 때만.
 */
/** inner: 이미 위쪽 안전 여백이 있는 화면(레슨 본문) 안에서 그릴 때 — 위 여백을 한 번 더 넣지 않아요 */
export function LessonSoon({ title = '이 과는 커밍순이에요', sub = '열리면 바로 공부할 수 있어요.', inner = false }: { title?: string; sub?: string; inner?: boolean }) {
  const back = () => leaveToLibrary({});
  return (
    <SafeAreaView style={styles.safe} edges={inner ? ['bottom'] : ['top', 'bottom']}>
      <View style={styles.top}>
        <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel="닫기">
          <CloseIcon size={22} />
        </Pressable>
      </View>
      <View style={styles.body}>
        <Raised radius={26}>
          <View style={styles.art}>
            <EmptyIsland tag="커밍순" />
          </View>
        </Raised>
        <PText style={styles.title} accessibilityRole="header">
          {title}
        </PText>
        <PText style={styles.sub}>{sub}</PText>
      </View>
      <View style={styles.foot}>
        <BigBtn label="라이브러리로" onPress={back} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  top: { paddingHorizontal: 20, paddingTop: 8, height: 44, justifyContent: 'center' },
  body: { flex: 1, paddingHorizontal: 20, justifyContent: 'center', gap: 8 },
  art: { aspectRatio: 340 / 300, borderWidth: 2, borderColor: Colors.ink, borderRadius: 26, overflow: 'hidden', backgroundColor: '#BFE4EC' },
  title: { marginTop: 18, textAlign: 'center', fontFamily: Font.body900, fontSize: 22, lineHeight: 30, color: Colors.ink },
  sub: { textAlign: 'center', fontFamily: Font.body700, fontSize: 14, lineHeight: 20, color: Colors.inkSub },
  // 아래 버튼 자리는 앱 전체 규칙 (ui/foot): 안전 영역 위 18
  foot: { paddingHorizontal: 20, paddingBottom: FOOT.bottom },
});
