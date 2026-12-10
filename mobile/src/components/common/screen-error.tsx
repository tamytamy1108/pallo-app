import { type ErrorBoundaryProps } from 'expo-router';
import { router } from '@/lib/router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, TextLink } from '@/components/ui/state-view';
import { Colors } from '@/constants/theme';

/**
 * 화면을 그리다 오류가 나면 앱 전체가 흰 화면으로 멈추지 않고 이 칸이 떠요 (expo-router ErrorBoundary — app/_layout · app/(app)/_layout).
 * [다시 시도] 는 그 화면을 다시 그리고, [홈으로] 는 홈으로 옮긴 뒤 다시 그려요 (2026-12-09 전체 점검).
 */
export function ScreenError({ retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaView style={styles.root}>
      <EmptyState
        title="화면을 여는 중에 문제가 생겼어요"
        link={{ label: '다시 시도', onPress: () => void retry() }}
        action={
          <TextLink
            label="홈으로"
            onPress={() => {
              router.replace('/home');
              void retry();
            }}
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, justifyContent: 'center', backgroundColor: Colors.cream } });
