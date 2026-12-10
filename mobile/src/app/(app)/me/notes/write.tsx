import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Keyboard, StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { FAREWELL_MAX, QUESTION_MAX, type WriteNote, type WriteQuestion } from '@/api/pro-note-write';
import {
  isPendingQuestion,
  newQuestionRequestId,
  summarize,
  useAddQuestion,
  useMoveSeat,
  useNoteSessionId,
  useDiscardNote,
  useEditAnswer,
  useEditQuestion,
  useRemoveQuestion,
  useRestoreQuestion,
  useRetryQuestion,
  useSendNote,
  useStartDraft,
  useUnsentNotes,
  useWriteNote,
} from '@/api/use-pro-note-write';
import { AccountPage, Bar, Icon, TextLink } from '@/components/account/parts';
import { AskInput, hhmm, QuestionCard, Recipients, UnsentBanner } from '@/components/account/pro-note-write-parts';
import { nowDate } from '@/components/home/attendance';
import { SheetButton, SheetDesc } from '@/components/common/sheet-parts';
import { QrScanner } from '@/components/home/qr-scanner';
import { Button } from '@/components/ui/button';
import { Pressable } from '@/components/ui/pressable';
import { ConfirmDialog } from '@/components/ui/dialog';
import { GrowInput } from '@/components/ui/grow-input';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { keyboardTopY } from '@/lib/keyboard';
import { createStore } from '@/lib/store';
import { isMember } from '@/state/access';
import { useMe } from '@/state/me';
import { dayKey } from '@/state/today-goal';

/** 입력 칸에 적다 만 글 — 노트마다 기기에 남겨요 (나갔다 와도 그대로) */
const typed = createStore<Record<string, string>>({}, { persist: { key: 'pro-note-typed' } });

/**
 * 프로스 노트 쓰기 (프로 · 지점 관리자) — 시안 prototype/pro-note-write.html.
 * ?id= 가 있으면 그 노트(지난 수업 노트 · 보낸 노트), 없으면 오늘 노트를 열어요(쓰던 게 있으면 그것 · POST /pros-notes/draft).
 * 질문을 하나씩 등록(확인 창) → AI가 답 → ✎ 질문 · 답 고치기 · × 지우기(되돌리기) → 노트 보내기.
 * 보낸 노트는 그대로 잠겨 있어요 → '재전송하기' → [수정하기] 면 질문을 더하고 고친 뒤 '수정한 노트 보내기'(받은 멤버 노트가 수정돼요),
 * [그대로 보내기] 면 늦게 출석한 멤버에게만 노트가 가요.
 * 저장 버튼은 없어요: 질문은 등록하는 순간 서버에, 적다 만 글은 기기에.
 */
function WriteScreen() {
  const { id: idParam } = useLocalSearchParams<{ id?: string }>();
  const start = useStartDraft();
  const startNote = start.mutate;
  // ?id= 가 없으면 오늘 노트를 열어요 (쓰던 게 있으면 그것)
  useEffect(() => {
    if (!idParam) startNote();
  }, [idParam, startNote]);
  const id = idParam ?? start.data?.id ?? null;

  const q = useWriteNote(id);
  if (start.isError && !id) return <Page><ErrorState message={apiErrorMessage(start.error)} onRetry={() => startNote()} /></Page>;
  if (!id || q.isPending) return <Page><LoadingState /></Page>;
  if (q.isError) return <Page><ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} /></Page>;
  // 자리를 옮기면 새 노트로 바뀌어요 — 노트마다 처음 상태로 (key)
  return <Writer key={q.data.id} note={q.data} />;
}

function Page({ children }: { children: ReactNode }) {
  return <AccountPage title="PRO'S NOTE">{children}</AccountPage>;
}

/** 방금 등록한 카드 아래로 남길 틈 (아래 바 바로 위) */
const NEWEST_ROOM = 12;

/**
 * 방금 등록한 질문이 아래 바 · 키보드에 가리지 않게 맞춰요 (키보드를 닫지 않아도 바로 보여요).
 * 새 카드가 그려질 때 · 답이 달려 카드가 커질 때 · 키보드가 오르내린 뒤에 아래로만 내려요.
 * 카드가 보이는 칸보다 길면 카드 위 끝까지만 내려요.
 */
function useShowNewest(scroll: RefObject<ScrollViewInstance | null>) {
  const card = useRef<ViewInstance>(null);
  // 카드의 스크롤 안 위치 (onLayout) — 지금 스크롤 위치를 여기서 거꾸로 구해요
  const cardY = useRef(0);
  const follow = useRef(false);
  const show = () => {
    const c = card.current;
    const sv = scroll.current;
    if (!follow.current || !c || !sv) return;
    c.measureInWindow((_cx, cy, _cw, ch) => {
      sv.measureInWindow((_sx, sy, _sw, sh) => {
        const bottom = Math.min(sy + sh, keyboardTopY());
        const over = Math.min(cy + ch + NEWEST_ROOM - bottom, cy - sy - NEWEST_ROOM);
        if (over > 1) sv.scrollTo({ y: cardY.current - (cy - sy) + over, animated: true });
      });
    });
  };
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });
  // 키보드가 다 올라오거나 내려간 뒤 (KeyboardAvoidingView 가 칸을 맞춘 다음) 한 번
  useEffect(() => {
    const later = () => setTimeout(() => showRef.current(), 0);
    const subs = [Keyboard.addListener('keyboardDidShow', later), Keyboard.addListener('keyboardDidHide', later)];
    return () => subs.forEach((x) => x.remove());
  }, []);
  const onLayout = (e: LayoutChangeEvent) => {
    cardY.current = e.nativeEvent.layout.y;
    requestAnimationFrame(() => showRef.current());
  };
  return {
    card,
    onLayout,
    start: () => {
      follow.current = true;
    },
    stop: () => {
      follow.current = false;
    },
  };
}

type Pending = { kind: 'ask'; text: string } | { kind: 'send' } | { kind: 'resend' } | { kind: 'move' } | { kind: 'discard' } | null;

function Writer({ note }: { note: WriteNote }) {
  const today = dayKey(nowDate().getTime());
  const s = summarize(note, today);
  const unsent = useUnsentNotes().data?.filter((x) => x.id !== note.id) ?? [];
  // React Compiler 가 x.use() 를 React use() 로 보고 건너뛰지 않게 useStore 로 불러요
  const draft = typed.useStore((m) => m[note.id] ?? '');
  const setDraft = (v: string) => typed.set((m) => ({ ...m, [note.id]: v }));
  const [pending, setPending] = useState<Pending>(null);
  const [editing, setEditing] = useState<WriteQuestion | null>(null);
  // 보낸 노트는 '재전송하기 → 수정하기' 를 골라야 고칠 수 있어요 (수정한 게 남아 있으면 계속 수정 중)
  const [revising, setRevising] = useState(false);
  const editable = !s.sent || s.changed || revising;
  // 반에 남길 인사 — 처음 보낼 때만 (보낸 뒤엔 못 고쳐요)
  const [farewell, setFarewell] = useState('');

  const add = useAddQuestion(note.id);
  const retry = useRetryQuestion(note.id);
  const remove = useRemoveQuestion(note.id);
  const restore = useRestoreQuestion(note.id);
  const send = useSendNote(note.id);
  const discard = useDiscardNote(note.id);
  const sessionId = useNoteSessionId(note);
  const move = useMoveSeat();
  const [scanning, setScanning] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const newest = useShowNewest(scroll);
  const fail = (e: unknown) => showWarnToast(apiErrorMessage(e));

  // 나갈 때: 쓰던 노트면 '저장했어요' (저장은 이미 돼 있어요)
  const keep = useRef({ sent: s.sent, n: note.questions.length, moved: false });
  useEffect(() => {
    keep.current = { ...keep.current, sent: s.sent, n: note.questions.length };
  });
  useEffect(() => () => {
    if (!keep.current.moved && !keep.current.sent && keep.current.n > 0) showToast('저장했어요 · 홈에서 이어 써요');
  }, []);

  // 자리 이동: 확인 → 옮길 테이블 QR → 쓰던 노트는 서버가 옛 테이블에 보내고(질문이 없으면 지우고) 새 자리 노트를 열어요
  const answeredN = note.questions.filter((x) => x.status === 'ANSWERED').length;
  const willSend = !s.sent && answeredN > 0 && note.attendees.length > 0;
  const table = note.tableName ? `${note.tableName} 테이블` : '지금 테이블';
  const moveDesc = s.sent
    ? '옮긴 테이블에서 새 노트가 열려요.'
    : willSend
      ? `지금 노트는 ${table} 멤버 ${note.attendees.length}명에게 보내지고,\n옮긴 테이블에서 새 노트가 열려요.${answeredN < note.questions.length ? '\n답이 없는 질문은 빠져요.' : ''}`
      : `아직 보낼 질문이 없어서 지금 노트는 지워지고,\n옮긴 테이블에서 새 노트가 열려요.`;
  const scannedSeat = (qr: string) => {
    setScanning(false);
    if (!sessionId) return;
    move.mutate(
      { sessionId, qr },
      {
        onSuccess: (r) => {
          sfx('save');
          keep.current.moved = true;
          showToast(`${r.tableName} 테이블로 옮겼어요${willSend ? ` · ${note.attendees.length}명에게 노트를 보냈어요` : ''}`);
          if (r.prosNoteId) router.replace(`/me/notes/write?id=${encodeURIComponent(r.prosNoteId)}`);
          else router.back();
        },
        onError: fail,
      },
    );
  };

  const ask = () => {
    const text = draft.trim();
    if (!text) return;
    setPending({ kind: 'ask', text });
  };
  // 확인하면 입력 칸을 바로 비우고 다음 질문을 받아요 (답은 카드에서 기다려요). 실패하면 적은 글을 되돌려 놔요
  const confirmAsk = (text: string) => {
    setPending(null);
    sfx('send');
    setDraft('');
    newest.start();
    add.mutate(
      { question: text, requestId: newQuestionRequestId() },
      {
        onError: (e) => {
          fail(e);
          typed.set((m) => (m[note.id] ? m : { ...m, [note.id]: text }));
        },
      },
    );
  };
  const removeQ = (item: WriteQuestion, no: number) => {
    sfx('tap');
    newest.stop();
    // 카드는 바로 빠지고(실패하면 돌아와요), 되돌리기는 지운 카드를 원래 자리에 다시 끼워요
    remove.mutate(item.id, {
      onSuccess: () => showToast(`${no}번 질문을 지웠어요`, { label: '되돌리기', onPress: () => restore.mutate({ item, index: no - 1 }, { onError: fail }) }),
      onError: fail,
    });
  };
  const doSend = (excludeFailed: boolean) => {
    setPending(null);
    const done = !s.sent ? `${note.attendees.length}명에게 노트를 보냈어요` : s.changed ? (s.newcomers ? `수정한 노트를 보냈어요 · 새로 온 ${s.newcomers}명도 받았어요` : `수정한 노트를 보냈어요`) : `새로 온 ${s.newcomers}명에게 보냈어요`;
    send.mutate(
      { excludeFailed, farewell: s.sent ? undefined : farewell },
      {
        onSuccess: (r) => {
          sfx('save');
          haptic('success');
          setRevising(false);
          setFarewell('');
          if (r.queued) showToast('답이 다 달리면 바로 보내져요');
          else showToast(done);
        },
        onError: fail,
      },
    );
  };
  const doDiscard = () => {
    setPending(null);
    discard.mutate(undefined, {
      onSuccess: () => {
        showToast('노트를 버렸어요');
        router.back();
      },
      onError: fail,
    });
  };

  const [y, m, d] = note.course.date.split('-').map(Number);
  const wd = '일월화수목금토'[new Date(y, m - 1, d).getDay()];
  const meta = s.sent
    ? [`전송됨 ${hhmm(note.sentAt)}`, note.resentAt ? `수정됨 ${hhmm(note.resentAt)}` : '', `${note.readCount ?? 0}/${s.received}명 읽음`].filter(Boolean).join(' · ')
    : s.past
      ? '지난 수업 · 전송 전'
      : `${note.course.time}~${note.course.endTime} · 저장됨`;
  // 보낸 노트인데 아직 안 나간 것 (빨간 글씨)
  const waitMeta = s.sent ? [s.changed ? '수정한 내용 전송 전' : '', s.newcomers ? `새로 온 ${s.newcomers}명` : ''].filter(Boolean).join(' · ') : '';
  const failedNos = note.questions.map((x, i) => (x.status === 'FAILED' ? i + 1 : 0)).filter(Boolean);
  const answeringNos = note.questions.map((x, i) => (x.status === 'ANSWERING' ? i + 1 : 0)).filter(Boolean);
  const people = note.attendees.length;

  const sendLabel = s.queued ? '답이 달리면 보내져요' : !s.sent ? '노트 보내기' : editable ? '수정한 노트 보내기' : '재전송하기';
  const sendOn = s.sent && !editable ? !s.queued : s.canSend;
  const bottom = (
    <Bar>
      <View style={styles.dock}>
        <Button label={sendLabel} wide icon={s.sent && !editable && !s.queued ? <Icon name="pen" size={18} color={Colors.ink} strokeWidth={2.4} /> : undefined} disabled={!sendOn || send.isPending} onPress={() => setPending({ kind: s.sent && !editable ? 'resend' : 'send' })} />
        {editable ? <AskInput value={draft} onChange={setDraft} onSubmit={ask} disabled={s.queued} /> : null}
      </View>
    </Bar>
  );

  const sendDialog = (() => {
    if (pending?.kind !== 'send') return null;
    if (failedNos.length && !s.answering) {
      return { title: `${people}명에게 노트를 보낼까요?`, message: `${failedNos.join(' · ')}번은 AI가 답을 쓰지 못했어요`, confirm: `${failedNos.join(' · ')}번은 빼고 보내기`, cancel: '다시 받아 볼게요', exclude: true };
    }
    const wait = answeringNos.length ? `${answeringNos.join(' · ')}번 답을 쓰고 있어요 · 답이 달리면 바로 보내져요` : `질문 ${note.questions.length}개`;
    if (s.sent) {
      const lines = [
        s.changed && s.received ? `받은 ${s.received}명 · 노트가 수정돼요` : '',
        s.newcomers ? `새로 온 ${s.newcomers}명 · 노트가 새로 가요 (알림)` : '',
        wait,
      ].filter(Boolean);
      const title = s.changed ? '수정한 노트를 보낼까요?' : `새로 온 ${s.newcomers}명에게 보낼까요?`;
      return { title, message: lines.join('\n'), confirm: s.changed ? '수정한 노트 보내기' : `${s.newcomers}명에게 보내기`, cancel: '아직이요', exclude: true };
    }
    return { title: `${people}명에게 노트를 보낼까요?`, message: wait, confirm: '보내기', cancel: '아직이요', exclude: true };
  })();

  return (
    <AccountPage
      title={`${m}/${d}(${wd}) PRO'S NOTE`}
      right={s.canDiscard ? <TextLink label="버리기" color={Colors.inkSub} onPress={() => setPending({ kind: 'discard' })} style={styles.right} /> : null}
      bodyStyle={styles.body}
      scrollRef={scroll}
      bottom={bottom}>
      <UnsentBanner notes={unsent} />
      <View style={styles.dh}>
        <View style={styles.dhRow}>
          <PText style={styles.dhB}>{`${m}월 ${d}일`}</PText>
          {!s.past && sessionId ? (
            <Pressable onPress={() => setPending({ kind: 'move' })} disabled={move.isPending} accessibilityRole="button" accessibilityLabel="자리 이동" style={styles.moveBtn}>
              <PText style={styles.moveT}>{note.tableName ? `${note.tableName} 테이블 · 자리 이동` : '자리 이동'}</PText>
            </Pressable>
          ) : null}
        </View>
        <PText style={styles.dhS}>
          {`${note.course.title} · `}
          <PText style={[styles.dhS, s.past && !s.sent ? styles.warn : styles.saved]}>{meta}</PText>
        </PText>
        {waitMeta ? <PText style={[styles.dhS, styles.warn]}>{waitMeta}</PText> : null}
      </View>
      <View style={styles.sec}>
        <PText style={styles.secT}>{`질문 ${note.questions.length}개`}</PText>
        {s.answering ? <PText style={styles.secAi}>{`AI 답 쓰는 중 ${s.answering}개`}</PText> : null}
      </View>
      {note.questions.length ? (
        note.questions.map((item, i) => {
          const last = i === note.questions.length - 1;
          return (
            <View key={item.id} ref={last ? newest.card : undefined} onLayout={last ? newest.onLayout : undefined} collapsable={false}>
              <QuestionCard
                q={item}
                no={i + 1}
                readOnly={!editable || isPendingQuestion(item)}
                onEdit={() => {
                  newest.stop();
                  setEditing(item);
                }}
                onRemove={() => removeQ(item, i + 1)}
                onRetry={() => {
                  // 두 번 누르면 AI 답 쓰기가 두 번 돌아요 — 이 카드가 다시 받는 중이면 무시
                  if (retry.isPending && retry.variables === item.id) return;
                  retry.mutate(item.id, { onError: fail });
                }}
              />
            </View>
          );
        })
      ) : (
        <View style={styles.empty}>
          <PText style={styles.emptyB}>{'오늘 나온 질문이나\n멤버들이 기억했으면 하는 표현을 등록해요'}</PText>
          <PText style={styles.emptyS}>등록하면 AI가 하나마다 바로 답을 달아요.</PText>
        </View>
      )}
      <Recipients people={note.attendees} sent={s.sent} />

      <ConfirmDialog
        variant="card"
        open={pending?.kind === 'ask'}
        title="이 질문을 등록할까요?"
        message={pending?.kind === 'ask' ? `"${pending.text}"\n등록하면 AI가 바로 답을 달아요` : ''}
        confirmLabel="등록"
        cancelLabel="수정할게요"
        onConfirm={() => pending?.kind === 'ask' && confirmAsk(pending.text)}
        onCancel={() => setPending(null)}
      />
      {/* 처음 보내기: 반에 남길 인사(선택)를 같이 적어요 */}
      <Sheet
        open={!!sendDialog && !s.sent}
        onClose={() => setPending(null)}
        title={sendDialog?.title ?? ''}
        footer={
          <>
            <SheetButton label={sendDialog?.cancel ?? '아직이요'} tone="white" onPress={() => setPending(null)} />
            <SheetButton label={sendDialog?.confirm ?? '보내기'} disabled={send.isPending} onPress={() => doSend(!!sendDialog?.exclude)} />
          </>
        }>
        {sendDialog?.message ? <SheetDesc>{sendDialog.message}</SheetDesc> : null}
        <PText style={styles.byeL}>반에 남길 인사 (선택)</PText>
        <GrowInput
          value={farewell}
          onChangeText={setFarewell}
          maxLines={4}
          maxLength={FAREWELL_MAX}
          placeholder="예: 오늘 이야기 재밌었어요! 다음 시간에 봐요"
          placeholderTextColor="#9B94A6"
          style={styles.in}
          accessibilityLabel="반에 남길 인사"
        />
        <PText style={styles.byeS}>노트 맨 아래에 보여요 · 보낸 뒤에는 고칠 수 없어요</PText>
      </Sheet>
      <ConfirmDialog
        variant="card"
        open={!!sendDialog && s.sent}
        title={sendDialog?.title ?? ''}
        message={sendDialog?.message}
        confirmLabel={sendDialog?.confirm ?? ''}
        cancelLabel={sendDialog?.cancel}
        onConfirm={() => doSend(!!sendDialog?.exclude)}
        onCancel={() => setPending(null)}
      />
      <Sheet
        open={pending?.kind === 'resend'}
        onClose={() => setPending(null)}
        title="재전송할까요?"
        footer={
          <>
            <SheetButton
              label="수정하기"
              tone="white"
              onPress={() => {
                setPending(null);
                setRevising(true);
              }}
            />
            <SheetButton label="그대로 보내기" disabled={!s.newcomers} onPress={() => doSend(true)} />
          </>
        }>
        <SheetDesc>{s.newcomers ? `그대로 보내면 새로 온 ${s.newcomers}명에게 노트가 가요.\n수정하면 받은 ${s.received}명의 노트도 수정돼요.` : `${s.received}명 모두 이미 받았어요.\n수정하면 받은 멤버의 노트가 수정돼요.`}</SheetDesc>
      </Sheet>
      <Sheet
        open={pending?.kind === 'move'}
        onClose={() => setPending(null)}
        title="자리를 옮길까요?"
        footer={
          <>
            <SheetButton label="아직이요" tone="white" onPress={() => setPending(null)} />
            <SheetButton
              label="QR 찍기"
              onPress={() => {
                setPending(null);
                setTimeout(() => setScanning(true), 220);
              }}
            />
          </>
        }>
        <SheetDesc>{moveDesc}</SheetDesc>
      </Sheet>
      <QrScanner open={scanning} summaryText="옮길 테이블의 QR을 찍어요" onClose={() => setScanning(false)} onScanned={scannedSeat} />
      <ConfirmDialog
        variant="card"
        destructive
        open={pending?.kind === 'discard'}
        title="이 노트를 버릴까요?"
        message="출석한 멤버가 없어서 버릴 수 있어요. 버리면 되돌릴 수 없어요"
        confirmLabel="버리기"
        cancelLabel="그냥 둘게요"
        onConfirm={doDiscard}
        onCancel={() => setPending(null)}
      />
      <EditSheet note={note} item={editing} onClose={() => setEditing(null)} />
    </AccountPage>
  );
}

/** ✎ 고치기: 질문 · 답 두 칸. 답만 고치면 그대로 저장, 질문을 고치면 AI가 답을 새로 써요 */
function EditSheet({ note, item, onClose }: { note: WriteNote; item: WriteQuestion | null; onClose: () => void }) {
  const no = item ? note.questions.findIndex((x) => x.id === item.id) + 1 : 0;
  return (
    <Sheet open={!!item} onClose={onClose} title={`${no}번 수정`}>
      {item ? <EditForm key={item.id} note={note} item={item} onDone={onClose} /> : null}
    </Sheet>
  );
}

function EditForm({ note, item, onDone }: { note: WriteNote; item: WriteQuestion; onDone: () => void }) {
  const [question, setQuestion] = useState(item.question);
  const [answer, setAnswer] = useState(item.answer ?? '');
  const editQ = useEditQuestion(note.id);
  const editA = useEditAnswer(note.id);
  const qChanged = question.trim() !== item.question && !!question.trim();
  const aChanged = answer.trim() !== (item.answer ?? '') && !!answer.trim();
  const done = (msg: string) => {
    sfx('save');
    showToast(msg);
    onDone();
  };
  const fail = (e: unknown) => showWarnToast(apiErrorMessage(e));
  const save = () => {
    if (qChanged) editQ.mutate({ questionId: item.id, question: question.trim() }, { onSuccess: () => done('수정했어요 · AI가 새 답을 써요'), onError: fail });
    else if (aChanged) editA.mutate({ questionId: item.id, answer: answer.trim() }, { onSuccess: () => done(note.status === 'SENT' ? '수정했어요 · 보내야 멤버 노트에 반영돼요' : '답을 수정했어요'), onError: fail });
  };
  return (
    <>
      <PText style={styles.lb}>질문</PText>
      <GrowInput value={question} onChangeText={setQuestion} maxLines={4} maxLength={QUESTION_MAX} style={styles.in} accessibilityLabel="질문" />
      <PText style={styles.lb}>답</PText>
      <GrowInput
        value={qChanged ? '' : answer}
        onChangeText={setAnswer}
        editable={!qChanged}
        maxLines={10}
        maxLength={2000}
        placeholder={qChanged ? '질문을 수정하면 AI가 답을 새로 써요' : '답을 적어요'}
        placeholderTextColor="#8C8597"
        style={[styles.in, styles.inTall, qChanged && styles.inOff]}
        accessibilityLabel="답"
      />
      <PText style={styles.hint}>{qChanged ? '질문을 수정하면 AI가 답을 새로 써요' : '답만 수정하면 AI는 다시 쓰지 않아요'}</PText>
      <Button label={qChanged ? '수정하고 새 답 받기' : '수정'} wide disabled={!(qChanged || aChanged) || editQ.isPending || editA.isPending} onPress={save} />
    </>
  );
}

/**
 * 노트 주인(그 수업의 리더)만 — 서버가 판정해요 (리더 배정 · 노트 주인). ?id= 가 있으면 그 노트, 없으면 오늘 노트 열기:
 * 리더가 아니면 서버가 409 · 남의 노트면 404 를 줘요 → 오류 화면. 회원이 아니면 막아요.
 */
export default function ProNoteWriteGate() {
  const member = useMe(isMember);
  if (!member) {
    return (
      <AccountPage title="PRO'S NOTE">
        <EmptyState title="노트 쓰기는 수업을 맡은 프로만 할 수 있어요." />
      </AccountPage>
    );
  }
  return <WriteScreen />;
}

const styles = StyleSheet.create({
  // 제목 줄 아래 첫 칸까지 16 (안 보낸 노트 띠든 날짜 줄이든 · 화면 공통 — 날짜 줄은 위 여백 0)
  body: { paddingTop: 16, gap: 10 },
  right: { alignSelf: 'center', paddingHorizontal: 4 },
  dock: { flex: 1, gap: 10 },
  dh: { gap: 2, paddingBottom: 2, paddingHorizontal: 2 },
  dhRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dhB: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  moveBtn: { height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  moveT: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16 },
  dhS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  saved: { color: Colors.inkSub },
  warn: { color: Colors.matchBadInk, fontFamily: Font.body800 },
  sec: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: 2 },
  secT: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  secAi: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  empty: { gap: 4, paddingVertical: 22, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#B9B2A3', alignItems: 'center' },
  emptyB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  emptyS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub, textAlign: 'center' },
  lb: { marginBottom: -6, fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  // 한 줄에서 시작해 늘어나는 칸 · 긴 칸 — 앱 전체 입력칸과 같은 높이 · 둥글기 (46 · 14 / 110 · 18)
  byeL: { marginTop: 14, marginBottom: 6, fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.ink },
  byeS: { marginTop: 6, fontFamily: Font.body600, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  in: { minHeight: 46, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, fontFamily: Font.body600, fontSize: 14, lineHeight: 21, color: Colors.ink, textAlignVertical: 'top' },
  inTall: { minHeight: 110, borderRadius: 18 },
  inOff: { borderColor: Colors.line, backgroundColor: Colors.cream },
  hint: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
});
