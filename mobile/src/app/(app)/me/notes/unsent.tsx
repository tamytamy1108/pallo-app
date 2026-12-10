import { router } from '@/lib/router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import type { UnsentNote } from '@/api/pro-note-write';
import { useDiscardNote, useSendNote, useUnsentNotes } from '@/api/use-pro-note-write';
import { AccountPage, Lift } from '@/components/account/parts';
import { dayLabel } from '@/components/account/pro-note-write-parts';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { useMe } from '@/state/me';

/**
 * 안 보낸 노트 (프로) — 홈 · 노트 쓰기 위 '지난 수업 노트를 아직 안 보냈어요' 띠를 누르면 와요.
 * 노트마다 열어 보기 · 바로 보내기(출석자가 없으면 버리기). 다 보내면 띠가 사라져요.
 */
function UnsentScreen() {
  const q = useUnsentNotes();
  return (
    <AccountPage title="안 보낸 노트" bodyStyle={styles.body}>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data.length ? (
        <>
          <PText style={styles.lead}>{`수업이 끝났는데 아직 안 보낸 노트가 ${q.data.length}개 있어요.\n보내기 전까지 알림이 계속 가요.`}</PText>
          {q.data.map((n) => (
            <UnsentRow key={n.id} note={n} />
          ))}
        </>
      ) : (
        <EmptyState title="안 보낸 노트가 없어요." />
      )}
    </AccountPage>
  );
}

function UnsentRow({ note }: { note: UnsentNote }) {
  const [ask, setAsk] = useState<'send' | 'discard' | null>(null);
  const send = useSendNote(note.id);
  const discard = useDiscardNote(note.id);
  const people = note.attendeeCount ?? 0;
  const discardable = note.discardable ?? people === 0;
  const fail = (e: unknown) => showWarnToast(apiErrorMessage(e));
  const open = () => {
    sfx('tap');
    router.push(`/me/notes/write?id=${encodeURIComponent(note.id)}`);
  };
  const doSend = () => {
    setAsk(null);
    send.mutate(
      { excludeFailed: false },
      {
        onSuccess: (r) => {
          sfx('save');
          haptic('success');
          showToast(r.queued ? '답이 다 달리면 바로 보내져요' : `${people}명에게 노트를 보냈어요`);
        },
        onError: fail,
      },
    );
  };
  const doDiscard = () => {
    setAsk(null);
    discard.mutate(undefined, { onSuccess: () => showToast('노트를 버렸어요'), onError: fail });
  };
  const empty = note.questionCount === 0;
  const busy = send.isPending || discard.isPending;
  return (
    <Lift radius={18} dx={3} dy={3}>
      <View style={styles.card}>
        <PText style={styles.t}>{`${dayLabel(note.course.date)} · ${note.course.title}`}</PText>
        <PText style={styles.s}>{[note.tableName ? `${note.tableName} 테이블` : '', `질문 ${note.questionCount}개`, `답 ${note.answeredCount}개`, `출석 ${people}명`].filter(Boolean).join(' · ')}</PText>
        <View style={styles.btns}>
          <View style={styles.flex}>
            <Button label={empty ? '열어서 쓰기' : '열어 보기'} variant="secondary" wide onPress={open} />
          </View>
          {empty && !discardable ? null : (
            <View style={styles.flex}>
              {!discardable ? (
                <Button label="보내기" wide disabled={busy} onPress={() => setAsk('send')} />
              ) : (
                <Button label="버리기" variant="secondary" wide disabled={busy} onPress={() => setAsk('discard')} />
              )}
            </View>
          )}
        </View>
      </View>
      <ConfirmDialog
        variant="card"
        open={ask === 'send'}
        title={`${people}명에게 노트를 보낼까요?`}
        message={`${dayLabel(note.course.date)} ${note.course.title} · 질문 ${note.questionCount}개`}
        confirmLabel="보내기"
        cancelLabel="아직이요"
        onConfirm={doSend}
        onCancel={() => setAsk(null)}
      />
      <ConfirmDialog
        variant="card"
        destructive
        open={ask === 'discard'}
        title="이 노트를 버릴까요?"
        message="출석한 멤버가 없어서 버릴 수 있어요. 버리면 되돌릴 수 없어요"
        confirmLabel="버리기"
        cancelLabel="그냥 둘게요"
        onConfirm={doDiscard}
        onCancel={() => setAsk(null)}
      />
    </Lift>
  );
}

/** 프로만 (서버 /me 의 pro) */
export default function UnsentGate() {
  const pro = useMe((m) => m.pro);
  if (!pro) {
    return (
      <AccountPage title="안 보낸 노트">
        <EmptyState title="프로만 볼 수 있어요." />
      </AccountPage>
    );
  }
  return <UnsentScreen />;
}

const styles = StyleSheet.create({
  // 제목 줄 아래 첫 줄까지 16 (화면 공통)
  body: { paddingTop: 16, gap: 12 },
  lead: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub, paddingHorizontal: 2 },
  card: { gap: 4, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  t: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  s: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  btns: { flexDirection: 'row', gap: 8, marginTop: 8 },
  flex: { flex: 1 },
});
