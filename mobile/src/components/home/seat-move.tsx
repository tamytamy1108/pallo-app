import { router } from '@/lib/router';
import { useState } from 'react';

import { apiErrorMessage } from '@/api/errors';
import type { TodayCourse } from '@/api/home';
import { useCurrentDraft, useMoveSeat } from '@/api/use-pro-note-write';
import { SheetButton, SheetDesc } from '@/components/common/sheet-parts';
import { QrScanner } from '@/components/home/qr-scanner';
import { Sheet } from '@/components/ui/sheet';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { sfx } from '@/lib/feedback';

/**
 * 홈 출석 카드 '자리 이동' — 이미 출석한 수업에서 다른 테이블 QR 을 찍어요 (이어 쓰기 없음 · 백엔드는 그대로, api/pro-note-write moveSeat).
 * 멤버: 바로 QR. 프로(리더): 쓰던 노트가 어떻게 되는지 먼저 알려 주고 QR → 새 자리 노트를 열어요.
 * course 가 있으면 열려요 · 끝나면 onClose.
 */
export function SeatMove({ course, onClose }: { course: TodayCourse | null; onClose: () => void }) {
  const leader = course?.role === 'LEADER';
  const draft = useCurrentDraft(leader).data ?? null;
  const move = useMoveSeat();
  // 프로는 확인 창부터, 멤버는 바로 스캐너
  const [step, setStep] = useState<'ask' | 'scan'>('ask');
  const [seen, setSeen] = useState<string | null>(null);
  const key = course?.sessionId ?? null;
  if (key !== seen) {
    setSeen(key);
    setStep(leader ? 'ask' : 'scan');
  }

  const answered = draft ? draft.questions.filter((x) => x.status === 'ANSWERED').length : 0;
  const willSend = !!draft && answered > 0 && draft.attendees.length > 0;
  const table = draft?.tableName ? `${draft.tableName} 테이블` : '지금 테이블';
  const desc = !draft
    ? '옮긴 테이블에서 노트가 열려요.'
    : willSend
      ? `지금 노트는 ${table} 멤버 ${draft.attendees.length}명에게 보내지고,\n옮긴 테이블에서 새 노트가 열려요.${answered < draft.questions.length ? '\n답이 없는 질문은 빠져요.' : ''}`
      : '아직 보낼 질문이 없어서 지금 노트는 지워지고,\n옮긴 테이블에서 새 노트가 열려요.';

  const scanned = (qr: string) => {
    const sessionId = course?.sessionId;
    onClose();
    if (!sessionId) return;
    move.mutate(
      { sessionId, qr, role: leader ? 'LEADER' : 'MEMBER' },
      {
        onSuccess: (r) => {
          sfx('save');
          showToast(`${r.tableName} 테이블로 옮겼어요${willSend ? ` · ${draft?.attendees.length}명에게 노트를 보냈어요` : ''}`);
          if (leader && r.prosNoteId) router.push(`/me/notes/write?id=${encodeURIComponent(r.prosNoteId)}`);
        },
        onError: (e) => showWarnToast(apiErrorMessage(e)),
      },
    );
  };

  return (
    <>
      <Sheet
        open={!!course && step === 'ask'}
        onClose={onClose}
        title="자리를 옮길까요?"
        footer={
          <>
            <SheetButton label="아직이요" tone="white" onPress={onClose} />
            <SheetButton label="QR 찍기" onPress={() => setTimeout(() => setStep('scan'), 220)} />
          </>
        }>
        <SheetDesc>{desc}</SheetDesc>
      </Sheet>
      <QrScanner open={!!course && step === 'scan'} summaryText="옮길 테이블의 QR을 찍어요" onClose={onClose} onScanned={scanned} />
    </>
  );
}
