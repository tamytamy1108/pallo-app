import { useState } from 'react';

import type { CommunityPost } from '@/api/community';
import { apiErrorMessage } from '@/api/errors';
import { toCardPost, useEditCommunityPost } from '@/api/use-community';
import { useEdited, useLeaveGuard } from '@/components/ui/leave-guard';
import { Sheet } from '@/components/ui/sheet';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { LG_PCAT } from '@/data/lounge';
import { clampPostRatio } from '@/lib/photo-framing';

import { LgButton } from './lg-button';
import { PostTextFields } from './post-text-fields';

/**
 * 내 글 고치기 시트 — 글과 '어떤 글인가요?'만 바꿔요 (사진 · 지점은 그대로, 2026-12-09 결정). 화면은 app/(app)/post/edit/[id].
 * 바꾼 게 없으면 [저장]이 꺼져 있고, 바꾸다 닫으면 한 번 물어요. 저장: PUT /community/posts/{id} (useEditCommunityPost).
 */
export function PostEditForm({ d, sheetProps, close }: { d: CommunityPost; sheetProps: { open: boolean; onClose: () => void; onClosed?: () => void }; close: () => void }) {
  const card = toCardPost(d);
  const startCat = (LG_PCAT.find((x) => x[0] === card.cat) ?? LG_PCAT[0])[1];
  const [cat, setCat] = useState(startCat);
  const [text, setText] = useState(d.body);
  const edit = useEditCommunityPost();
  // 바꾼 게 있으면 닫기 전에 한 번 물어요 (ui/leave-guard)
  const changed = useEdited([cat, text]);
  const guard = useLeaveGuard(changed);

  const save = () => {
    if (edit.isPending) return;
    const t = text.trim();
    if (!t) return showWarnToast('내용을 적어 주세요');
    const pc = LG_PCAT.find((x) => x[1] === cat) ?? LG_PCAT[0];
    edit.mutate(
      { id: d.id, cat: pc[0], text: t },
      {
        onSuccess: () => {
          close();
          showToast('글을 고쳤어요');
        },
        onError: (e: unknown) => showToast(apiErrorMessage(e)),
      },
    );
  };

  return (
    <>
      <Sheet
        {...sheetProps}
        beforeClose={() => guard.hold(sheetProps.onClose)}
        title="글 고치기"
        label="글 고치기"
        footer={<LgButton label={edit.isPending ? '저장하는 중…' : '저장'} wide height={52} fontSize={15.5} disabled={edit.isPending || !changed} onPress={save} />}>
        <PostTextFields
          thumb={d.images.length ? { uri: d.images[0], r: clampPostRatio(d.ratio), count: d.images.length } : null}
          note="사진 · 지점은 바꿀 수 없어요 · 바꾸려면 지우고 다시 올려 주세요"
          text={text}
          onText={setText}
          cat={cat}
          onCat={setCat}
        />
      </Sheet>
      {guard.dialog}
    </>
  );
}
