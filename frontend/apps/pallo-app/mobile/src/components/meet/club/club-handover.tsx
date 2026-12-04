import { apiErrorMessage } from '@/api/errors';
import { useAnswerHostHandover } from '@/api/use-club-detail';
import { SheetButton, SheetButtons, SheetDesc } from '@/components/common/sheet-parts';
import { Sheet } from '@/components/ui/sheet';
import { showToast } from '@/components/ui/toast';
import type { Club } from '@/data/meet';
import { StyleSheet } from 'react-native';

/** '2026-12-09T…' → '12월 9일' (못 읽으면 빈 글) */
export const handoverUntil = (at: string) => {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일`;
};

/**
 * 받은 호스트 요청에 답하기 (서버 동아리 · 받는 사람만 — c.handover.toMe, POST /host-handover/accept · /decline).
 * 수락하면 내가 호스트가 되고 보낸 사람은 멤버가 돼요. 멤버들에게 새 호스트 알림이 가요. 거절하면 보낸 사람에게 알림이 가요.
 */
export function ClubHandoverAnswer({ c, open, onClose }: { c: Club; open: boolean; onClose: () => void }) {
  const answer = useAnswerHostHandover(c.id);
  const h = c.handover;
  if (!h?.toMe) return null;
  const reply = (accept: boolean) =>
    answer.mutate(accept, {
      onSuccess: () => {
        onClose();
        showToast(accept ? `${c.name}의 호스트가 됐어요 · 관리에서 운영할 수 있어요` : '호스트 요청을 거절했어요');
      },
      onError: (e) => showToast(apiErrorMessage(e)),
    });
  const until = handoverUntil(h.expiresAt);
  return (
    <Sheet open={open} onClose={onClose} title="호스트를 맡아 줄래요?" label="호스트 요청">
      <SheetDesc>
        {h.fromName}님이 {c.name} 호스트를 넘기고 싶어 해요. 수락하면 가입 승인 · 공지 · 정기 모임 · 동아리 닫기까지 내가 맡고, {h.fromName}님은 멤버가 돼요.
        {until ? ` ${until}까지 답하지 않으면 요청이 끝나요.` : ''}
      </SheetDesc>
      <SheetButtons>
        <SheetButton label="거절" tone="white" size="pair" style={styles.flex} disabled={answer.isPending} onPress={() => reply(false)} />
        <SheetButton label={answer.isPending ? '보내는 중…' : '수락'} tone="purple" size="pair" style={styles.flex} disabled={answer.isPending} onPress={() => reply(true)} />
      </SheetButtons>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
