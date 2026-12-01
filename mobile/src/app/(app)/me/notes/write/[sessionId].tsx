import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage, isApiError } from '@/api/errors';
import { PROS_NOTE_QUESTION_MAX, type ProsNoteDraft } from '@/api/pros-note-write';
import { isAnswered, useProsNoteWrite, type NoteWriteItem } from '@/api/use-pros-note-write';
import { MemberFace } from '@/components/account/member-face';
import { AccountPage, Bar, Box, Icon, Lift, TextLink } from '@/components/account/parts';
import { MemberOnly } from '@/components/common/member-lock';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { Sheet } from '@/components/ui/sheet';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { PN_TAG_COLOR } from '@/data/account';
import { haptic, sfx } from '@/lib/feedback';

const WD = '일월화수목금토';
/** 받는 사람 얼굴 색 (이름 순서대로 돌려 써요) */
const FACE = [Colors.yellow, Colors.sky, Colors.rosePink, Colors.lavender];

/** 확인 창 하나 — 무엇을 묻는지 */
type Ask = { kind: 'send' } | { kind: 'remove'; item: NoteWriteItem } | { kind: 'leave' } | { kind: 'discard' };

/**
 * PRO'S NOTE 쓰기 (리더 · 프로토타입 '노트 한 개 · 쓰는 중'). 수업 회차(sessionId)로 열어요 — 리더로 출석하면 서버가 이 회차 노트를 만들어 둬요.
 * 받은 노트 화면(me/notes/[id])과 같은 모양: 날짜 머리 · 번호 카드 · 아래 고정 바([질문 더하기] · [반에 보내기]).
 * 질문을 하나씩 더하면 AI 가 질문마다 답을 달아요 — 여러 개를 연달아 더해도 서로 기다리지 않아요 (옛 앱 note/live.tsx).
 * 다 답을 받으면 내가 앉은 테이블 출석자에게 보내요. 수업 날이 지난 노트는 보내기 · 질문 지우기 · 버리기만 돼요.
 * 값: api/use-pros-note-write.ts (PUT /me/sessions/{sessionId}/pros-note …).
 */
function NoteWriteScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const w = useProsNoteWrite(sessionId);
  const [sheet, setSheet] = useState<{ edit: NoteWriteItem | null } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);

  if (!w.draft && w.draftQuery.isPending) {
    return (
      <AccountPage title="PRO'S NOTE">
        <LoadingState />
      </AccountPage>
    );
  }
  // 받아 둔 노트가 있으면 다시 받기가 실패해도 그대로 보여요
  if (!w.draft) {
    const e = w.draftQuery.error;
    // 못 여는 이유(리더 아님 · 출석 전 · 이미 보냄)는 서버 글 그대로
    const blocked = isApiError(e) && e.status === 409 ? e.message : undefined;
    return (
      <AccountPage title="PRO'S NOTE">
        {blocked ? (
          <View style={styles.blocked}>
            <PText style={styles.blockedText}>{blocked}</PText>
            <Button label="PRO'S NOTE 보기" variant="secondary" onPress={() => router.replace('/me/notes')} />
          </View>
        ) : (
          <ErrorState message={apiErrorMessage(e)} onRetry={() => w.draftQuery.refetch()} />
        )}
      </AccountPage>
    );
  }

  const d = w.draft;
  const [y, m, day] = d.course.date.split('-').map(Number);
  const wd = WD[new Date(y, m - 1, day).getDay()];

  const leave = () => {
    if (w.unregistered > 0) return setAsk({ kind: 'leave' });
    router.back();
  };
  const remove = (item: NoteWriteItem) => {
    // 답까지 받은 질문만 한 번 더 물어요 (등록 중 · 실패한 건 바로)
    if (isAnswered(item)) return setAsk({ kind: 'remove', item });
    sfx('tap');
    w.removeItem(item);
  };
  const confirm = async () => {
    const a = ask;
    setAsk(null);
    if (!a) return;
    if (a.kind === 'remove') return w.removeItem(a.item);
    if (a.kind === 'leave') {
      w.dropUnregistered();
      return router.back();
    }
    try {
      if (a.kind === 'discard') {
        await w.discard();
        showToast('노트를 버렸어요');
        return router.back();
      }
      const id = await w.send();
      sfx('save');
      haptic('success');
      showToast('반에 노트를 보냈어요');
      // replace — 보낸 노트에서 뒤로 가도 쓰기 화면으로 돌아오지 않게
      router.replace({ pathname: '/me/notes/[id]', params: { id, from: 'list' } });
    } catch (e) {
      sfx('wrong');
      showToast(apiErrorMessage(e));
    }
  };

  return (
    <AccountPage
      title={`${m}/${day}(${wd}) PRO'S NOTE · 쓰는 중`}
      onBack={leave}
      right={d.closed ? <TextLink label="버리기" color={Colors.inkSub} onPress={() => setAsk({ kind: 'discard' })} style={styles.right} /> : null}
      bodyStyle={styles.body}
      bottom={
        <Bar>
          <Pressable
            onPress={() => {
              sfx('tap');
              setSheet({ edit: null });
            }}
            disabled={!w.canAsk}
            accessibilityRole="button"
            accessibilityState={{ disabled: !w.canAsk }}
            style={[styles.addWrap, !w.canAsk && styles.dim]}>
            {({ pressed }) => (
              <Lift radius={30} pressed={pressed}>
                <View style={styles.add}>
                  <Icon name="plus" size={18} />
                  <PText style={styles.addText}>질문 더하기</PText>
                </View>
              </Lift>
            )}
          </Pressable>
          <View style={styles.flex}>
            <Button label={w.busy ? '보내는 중…' : '반에 보내기'} wide disabled={!w.canSend} onPress={() => setAsk({ kind: 'send' })} />
          </View>
        </Bar>
      }>
      <View style={styles.dh}>
        <PText style={styles.dhB}>{`${m}월 ${day}일 ${wd}요일`}</PText>
        <PText style={styles.dhS}>{`${d.course.title} · 내 노트 · 질문 ${w.items.length}개${w.answering ? ` · 답 받는 중 ${w.answering}` : ''}`}</PText>
      </View>

      {d.closed ? (
        <Box color={Colors.yellow} style={styles.notice}>
          <PText style={styles.noticeB}>수업이 끝났는데 아직 안 보낸 노트예요</PText>
          <PText style={styles.noticeS}>질문 더하기 · 고치기는 수업 날만 돼요. 답을 못 받은 질문은 지우고 보내 주세요.</PText>
        </Box>
      ) : null}

      {w.items.length === 0 ? (
        <Box style={styles.empty}>
          <PText style={styles.emptyB}>수업 중 나온 질문을 하나씩 더해요</PText>
          <PText style={styles.emptyS}>AI가 질문마다 바로 답을 달아요. 여러 개를 연달아 더해도 돼요.</PText>
        </Box>
      ) : (
        w.items.map((item, i) => (
          <WriteItem
            key={item.key}
            no={i + 1}
            item={item}
            onEdit={w.canEdit(item) ? () => setSheet({ edit: item }) : undefined}
            onRemove={w.busy ? undefined : () => remove(item)}
            onRetry={!d.closed && item.status === 'FAILED' ? () => w.retryItem(item) : undefined}
          />
        ))
      )}

      <PText style={styles.hint}>{sendHint(w, d)}</PText>
      <Recipients d={d} />

      <AskSheet
        key={sheet?.edit?.key ?? 'new'}
        open={!!sheet}
        edit={sheet?.edit ?? null}
        onClose={() => setSheet(null)}
        onSubmit={(text) => {
          const edit = sheet?.edit;
          setSheet(null);
          sfx('save');
          if (edit?.questionId) w.editQuestion(edit.questionId, text);
          else w.addQuestion(text);
        }}
      />
      <ConfirmDialog
        open={!!ask}
        {...askCopy(ask, w.items.length, d)}
        onConfirm={() => void confirm()}
        onCancel={() => setAsk(null)}
      />
    </AccountPage>
  );
}

/** 보내기 버튼 아래 한 줄 — 왜 아직 못 보내는지 / 누구에게 가는지 */
function sendHint(w: ReturnType<typeof useProsNoteWrite>, d: ProsNoteDraft) {
  if (w.answering) return `AI가 질문 ${w.answering}개에 답하는 중이에요. 끝나면 보낼 수 있어요.`;
  if (w.failed) return d.closed ? '답을 받지 못한 질문을 지우면 보낼 수 있어요.' : '답을 받지 못한 질문을 다시 받거나 지워 주세요.';
  if (!w.items.length) return '질문을 하나 이상 더하면 반에 보낼 수 있어요.';
  return `질문 ${w.items.length}개 · ${d.tableName ?? '내 테이블'} ${d.attendees.length}명에게 보내요.`;
}

function askCopy(ask: Ask | null, count: number, d: ProsNoteDraft) {
  switch (ask?.kind) {
    case 'remove':
      return { title: '질문을 지울까요?', message: '받은 AI 답도 함께 사라져요.', confirmLabel: '지우기', cancelLabel: '그대로 두기', destructive: true };
    case 'leave':
      return { title: '노트에서 나갈까요?', message: '등록하지 못한 질문은 사라져요.\n등록한 질문과 답은 그대로 남아요.', confirmLabel: '나가기', cancelLabel: '계속 쓰기', destructive: true };
    case 'discard':
      return { title: '노트를 버릴까요?', message: '보내지 않고 지워요. 되돌릴 수 없어요.', confirmLabel: '버리기', cancelLabel: '그대로 두기', destructive: true };
    default:
      return { title: '반에 보낼까요?', message: `질문 ${count}개와 AI 답을 ${d.tableName ?? '내 테이블'} 출석자 ${d.attendees.length}명에게 보내요. 보낸 뒤엔 고칠 수 없어요.`, confirmLabel: '보내기', cancelLabel: '더 쓸게요' };
  }
}

/** 질문 카드 하나 — 받은 노트 항목(번호 · 태그 · 제목 · 설명)과 같은 모양 + 아래 고치기 · 지우기 · 다시 받기 */
function WriteItem({ no, item, onEdit, onRemove, onRetry }: { no: number; item: NoteWriteItem; onEdit?: () => void; onRemove?: () => void; onRetry?: () => void }) {
  const waiting = item.status === 'ANSWERING';
  const failed = item.status === 'FAILED';
  return (
    <Box style={styles.it}>
      <View style={styles.no}>
        <PText style={styles.noText}>{no}</PText>
      </View>
      <View style={styles.itB}>
        <PText style={[styles.itTag, { color: PN_TAG_COLOR['질문'] }]}>질문</PText>
        <PText style={styles.itTitle}>{item.question}</PText>
        {item.answer ? (
          <PText style={styles.itP}>{item.answer}</PText>
        ) : (
          <PText style={[styles.itP, styles.wait]} color={failed ? '#B23A5A' : Colors.inkSub} accessibilityLiveRegion="polite">
            {waiting ? 'AI가 답을 만들고 있어요…' : (item.requestError ?? '답을 받지 못했어요')}
          </PText>
        )}
        {item.answer && item.requestError ? (
          <PText style={styles.reqErr} color="#B23A5A">
            {item.requestError}
          </PText>
        ) : null}
        <View style={styles.acts}>
          {onRetry ? <TextLink label="다시 받기" onPress={onRetry} /> : null}
          {onEdit ? <TextLink label="고치기" onPress={onEdit} /> : null}
          {onRemove ? <TextLink label="지우기" color={Colors.inkSub} onPress={onRemove} /> : null}
        </View>
      </View>
    </Box>
  );
}

/** 받는 사람 — 내가 앉은 테이블 출석자 */
function Recipients({ d }: { d: ProsNoteDraft }) {
  return (
    <View style={styles.to}>
      <PText style={styles.toH}>{`받는 사람 · ${d.tableName ?? '내 테이블'} ${d.attendees.length}명`}</PText>
      {d.attendees.length ? (
        <View style={styles.faces}>
          {d.attendees.map((a, i) => (
            <View key={a.code ?? `${a.name}-${i}`} style={styles.face}>
              <MemberFace name={a.name} color={FACE[i % FACE.length]} size={34} />
              <PText style={styles.faceName} numberOfLines={1}>
                {a.name}
              </PText>
              <PText style={styles.faceTime}>{a.checkedInAt}</PText>
            </View>
          ))}
        </View>
      ) : (
        <PText style={styles.toEmpty}>아직 이 테이블에 출석한 사람이 없어요.</PText>
      )}
      <PText style={styles.toEmpty}>보내면 앱 알림으로 전달돼요.</PText>
    </View>
  );
}

/** 질문 더하기 · 고치기 시트 — 등록하면 AI 가 바로 답을 달아요 */
function AskSheet({ open, edit, onClose, onSubmit }: { open: boolean; edit: NoteWriteItem | null; onClose: () => void; onSubmit: (text: string) => void }) {
  const [text, setText] = useState(edit?.question ?? '');
  const ok = !!text.trim() && text.trim() !== edit?.question;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={edit ? '질문 고치기' : '질문 더하기'}
      footer={
        <View>
          <Button label={edit ? '고치고 답 다시 받기' : '등록하기'} wide disabled={!ok} onPress={() => onSubmit(text)} />
        </View>
      }>
      <PText style={styles.sheetDesc}>{edit ? '고치면 AI가 답을 새로 달아요.' : '수업 중 나온 질문 하나를 써 주세요. 등록하면 AI가 바로 답을 달아요.'}</PText>
      <GrowInput
        value={text}
        onChangeText={setText}
        multiline
        autoFocus
        maxLength={PROS_NOTE_QUESTION_MAX}
        placeholder="예) 'I'm running late' 는 언제 써요?"
        placeholderTextColor="#9B94A6"
        accessibilityLabel="질문"
        style={styles.input}
      />
      <PText style={styles.count}>{`${text.length}/${PROS_NOTE_QUESTION_MAX}`}</PText>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { opacity: 0.45 },
  right: { alignSelf: 'center', paddingHorizontal: 4 },
  body: { paddingTop: 8, gap: 12 },
  blocked: { gap: 14, paddingVertical: 24, paddingHorizontal: 4 },
  blockedText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
  // 받은 노트 화면(me/notes/[id])과 같은 머리 · 항목 모양
  dh: { gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
  dhB: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  dhS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  notice: { gap: 2, paddingVertical: 12, paddingHorizontal: 14 },
  noticeB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  noticeS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  empty: { gap: 4, paddingVertical: 18, paddingHorizontal: 16 },
  emptyB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  emptyS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  it: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, paddingLeft: 14, paddingRight: 12 },
  no: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: Font.display, fontSize: 13, lineHeight: 16, color: Colors.white },
  itB: { flex: 1, minWidth: 0, gap: 3 },
  itTag: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  itTitle: { fontFamily: Font.body900, fontSize: 16, lineHeight: 21.6 },
  itP: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 21 },
  wait: { fontFamily: Font.body700 },
  reqErr: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  acts: { flexDirection: 'row', gap: 14, marginTop: 2 },
  hint: { paddingHorizontal: 2, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  to: { gap: 10, paddingTop: 8, paddingHorizontal: 2, paddingBottom: 8 },
  toH: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  face: { width: 62, alignItems: 'center', gap: 2 },
  faceName: { maxWidth: '100%', fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  faceTime: { fontFamily: Font.body700, fontSize: 11, lineHeight: 15, color: Colors.inkSub },
  toEmpty: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  // 받은 노트 [고마워요] 와 같은 흰 알약 버튼
  addWrap: { width: 148 },
  add: { height: 60, borderRadius: 30, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  addText: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  sheetDesc: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20, color: Colors.inkSub },
  // 여러 줄 글쓰기 칸은 앱 전체 같아요 (ui/field TextField multiline: 처음 110 · 둥글기 18)
  input: { minHeight: 110, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, fontFamily: Font.body600, fontSize: 14, color: Colors.ink, textAlignVertical: 'top' },
  count: { alignSelf: 'flex-end', fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
});

/** 회원 전용 (state/access 'proNote') — 받은 노트 화면과 같아요 */
export default function NoteWriteScreenGate() {
  return (
    <MemberOnly feature="proNote" title="PRO'S NOTE">
      <NoteWriteScreen />
    </MemberOnly>
  );
}
