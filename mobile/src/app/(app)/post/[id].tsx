import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { Stack } from 'expo-router/js-stack';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { TopBar } from '@/components/ui/top-bar';
import { SCREEN } from '@/lib/transitions';
import { useIsBlocked } from '@/components/common/report-sheet';
import { AbroadCard, CommunityPostCard, PostCard } from '@/components/lounge/post-card';
import { apiErrorMessage } from '@/api/errors';
import { useCommunityPost } from '@/api/use-community';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { Colors } from '@/constants/theme';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { useItem, useLounge } from '@/data/lounge-store';
import { usePullRefresh } from '@/components/ui/pull-refresh';

/**
 * 글 하나 보기 (/post/[id]) — 알림 · 프로필 · 공유 링크 · 저장함으로 들어올 때. 피드 카드와 똑같은 모양이에요 (프로토타입 LG_CARD.post).
 * 좋아요 · 댓글 · 신고 · 차단 · 내 글 고치기 · 지우기는 카드 그대로 (내 글을 지우면 뒤로 가요).
 * 기기 예시 글이면 기기 글로, 아니면 서버 글 하나(GET /community/posts/{id})로 그려요 — 피드 · 저장함에서 받아 둔 카드가 있으면 먼저 보여 줘요.
 * 지운 글 · 없는 글 · 볼 수 없는 글은 '글을 볼 수 없어요'.
 */
export default function PostScreen() {
  const endPad = useScrollEndPad();
  const pull = usePullRefresh();
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useItem(String(id));
  const server = useCommunityPost(String(id), !p);
  const hidden = useLounge((s) => (p && 'who' in p ? !!s.hidden[p.who] : false));
  const blocked = useIsBlocked(p && 'who' in p ? p.who : '') || hidden;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/lounge'));
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <TopBar onBack={back} />
      <ScrollView {...pull.scrollProps} contentContainerStyle={[styles.body, { paddingBottom: endPad }]} keyboardShouldPersistTaps="handled">
        {p ? (
          blocked || (p.k !== 'post' && p.k !== 'abroad') ? <EmptyState title="글을 볼 수 없어요" /> : p.k === 'post' ? <PostCard p={p} onDeleted={back} /> : <AbroadCard p={p} />
        ) : server.post ? (
          <CommunityPostCard d={server.post} onDeleted={back} />
        ) : server.notFound ? (
          <EmptyState title="글을 볼 수 없어요" />
        ) : server.error ? (
          <ErrorState message={apiErrorMessage(server.error)} onRetry={server.refetch} />
        ) : (
          <LoadingState />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  body: { paddingHorizontal: 16, paddingTop: 4 },
});
