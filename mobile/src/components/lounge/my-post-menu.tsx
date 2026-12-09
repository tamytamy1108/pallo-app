import { router } from 'expo-router';
import { useState } from 'react';

import { apiErrorMessage } from '@/api/errors';
import { useDeleteCommunityPost } from '@/api/use-community';
import { SheetButton, SheetOptions, type SheetOption } from '@/components/common/sheet-parts';
import { ConfirmDialog } from '@/components/ui/dialog';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { showToast } from '@/components/ui/toast';

const MY_POST_ROWS: SheetOption[] = [
  { key: 'edit', label: '글 고치기', sub: '글과 어떤 글인지를 바꿀 수 있어요' },
  { key: 'delete', label: '지우기', sub: '사진 · 댓글도 함께 사라져요', bad: true },
];

/**
 * 내 글 ⋯ 메뉴: 글 고치기(/post/edit/[id] — 글 · 주제만) · 지우기(확인 창을 거쳐 DELETE /community/posts/{id}).
 * 메뉴 시트가 다 내려간 뒤에 고치기 화면 · 확인 창을 열어요 (시트 위에 겹치지 않게). 지우면 onDeleted (글 하나 화면은 뒤로).
 * 남의 글 ⋯ 는 신고 · 차단(components/common/report-sheet) — 나를 신고 · 차단하지 않게 둘을 나눠요.
 */
export function MyPostMenu({ open, id, onClose, onDeleted }: { open: boolean; id: string; onClose: () => void; onDeleted?: () => void }) {
  const [ask, setAsk] = useState(false);
  const pick = (k: string) => {
    runAfterSheetClose(() => (k === 'edit' ? router.push({ pathname: '/post/edit/[id]', params: { id } }) : setAsk(true)));
    onClose();
  };
  return (
    <>
      <Sheet open={open} onClose={onClose} title="내 글" label="내 글 메뉴">
        <SheetOptions items={MY_POST_ROWS} onPick={pick} />
        <SheetButton label="닫기" tone="white" size="inline" sound="back" onPress={onClose} />
      </Sheet>
      <DeletePostConfirm open={ask} id={id} onClose={() => setAsk(false)} onDeleted={onDeleted} />
    </>
  );
}

/** '글을 지울까요?' 확인 창 — [지우기] 면 지우고 '글을 지웠어요', 실패하면 서버 문구 */
export function DeletePostConfirm({ open, id, onClose, onDeleted }: { open: boolean; id: string; onClose: () => void; onDeleted?: () => void }) {
  const del = useDeleteCommunityPost();
  return (
    <ConfirmDialog
      open={open}
      destructive
      title="글을 지울까요?"
      message="지우면 사진 · 댓글도 함께 사라지고 되돌릴 수 없어요"
      confirmLabel={del.isPending ? '지우는 중…' : '지우기'}
      cancelLabel="그냥 둘게요"
      onConfirm={() => {
        onClose();
        if (del.isPending) return;
        del.mutate(id, {
          onSuccess: () => {
            showToast('글을 지웠어요');
            onDeleted?.();
          },
          onError: (e: unknown) => showToast(apiErrorMessage(e)),
        });
      }}
      onCancel={onClose}
    />
  );
}
