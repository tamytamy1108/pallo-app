import { useLocalSearchParams } from 'expo-router';

import { apiErrorMessage } from '@/api/errors';
import { useCommunityPost } from '@/api/use-community';
import { useMyCode } from '@/api/use-my-code';
import { PostEditForm } from '@/components/lounge/post-edit-form';
import { RouteSheetScreen, useRouteSheet } from '@/components/lounge/route-sheet';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';

/**
 * 내 글 고치기 (/post/edit/[id]) — 글 ⋯ 메뉴 '글 고치기'로 열어요 (components/lounge/post-card).
 * 칸 · 저장은 components/lounge/post-edit-form — 글쓰기 2단계와 같은 칸(components/lounge/post-text-fields)에서 <b>글과 '어떤 글인가요?'만</b> 바꿔요 — 사진 · 지점은 그대로
 * (바꾸려면 지우고 다시 올려요, 2026-12-09 결정). 저장: PUT /community/posts/{id} (api/use-community useEditCommunityPost).
 * 피드 · 글 하나에서 받아 둔 카드가 있으면 바로 칸을 채워요. 내 글이 아니거나 볼 수 없는 글이면 고칠 수 없다고만 보여요.
 */
export default function PostEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const server = useCommunityPost(String(id));
  const myCode = useMyCode();
  const { sheetProps, close } = useRouteSheet();
  const d = server.post;

  if (d && myCode && d.author.code === myCode) {
    return (
      <>
        <RouteSheetScreen />
        <PostEditForm key={d.id} d={d} sheetProps={sheetProps} close={close} />
      </>
    );
  }
  return (
    <>
      <RouteSheetScreen />
      <Sheet {...sheetProps} title="글 고치기" label="글 고치기">
        {d || server.notFound ? (
          <EmptyState title="고칠 수 없는 글이에요" />
        ) : server.error ? (
          <ErrorState message={apiErrorMessage(server.error)} onRetry={server.refetch} />
        ) : (
          <LoadingState />
        )}
      </Sheet>
    </>
  );
}
