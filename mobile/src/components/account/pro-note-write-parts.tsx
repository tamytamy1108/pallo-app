/**
 * 프로스 노트 쓰기 화면 부품 — 질문 카드 · 받는 사람 · 지난 수업 노트 띠 · 아래 입력 칸.
 * 시안: prototype/pro-note-write.html. 카드는 회원이 받는 노트 카드(app/me/notes/[id].tsx)를 조금 작게 한 모양이에요
 * (한 화면에 질문이 더 많이 보이게 · 2026-11-30).
 */
import { router } from '@/lib/router';
import { StyleSheet, View } from 'react-native';

import { SkeletonLine } from '@/components/ui/skeleton';

import { QUESTION_MAX, type UnsentNote, type WriteAttendee, type WriteQuestion } from '@/api/pro-note-write';
import { splitAnswer } from '@/api/use-pro-note-write';
import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

import { Icon, Lift } from './parts';

const X = 'M6 6l12 12M18 6L6 18';
const SPARK = 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z';
const PEOPLE = 'M9 11.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5M17 11.6a2.6 2.6 0 100-5.2M16.5 14c2.3.2 4 1.7 4.5 4.5';

const WD = '일월화수목금토';
/** 'YYYY-MM-DD' → '11/29(일)' */
export function dayLabel(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}/${d}(${WD[new Date(y, m - 1, d).getDay()]})`;
}
/** ISO → 'HH:mm' (기기 시각) */
export function hhmm(iso: string | null | undefined) {
  if (!iso) return '';
  const t = new Date(iso);
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

/** 질문 카드 한 장: 번호 · 질문 · ✎ · × / AI 답(쓰는 중 · 못 씀 · 프로가 고침) */
export function QuestionCard({ q, no, readOnly, onEdit, onRemove, onRetry }: { q: WriteQuestion; no: number; readOnly?: boolean; onEdit: () => void; onRemove: () => void; onRetry: () => void }) {
  const { body, examples } = splitAnswer(q);
  // 답을 쓰는 중이면 고칠 수 없어요 (새 답이 곧 와요)
  const canEdit = !readOnly && q.status !== 'ANSWERING';
  return (
    <Lift radius={18} dx={3} dy={3}>
      <View style={styles.card}>
        <View style={styles.qh}>
          <View style={styles.no}>
            <PText style={styles.noT}>{no}</PText>
          </View>
          <PText style={styles.qt}>{q.question}</PText>
          {readOnly ? null : (
            <View style={styles.icons}>
              {canEdit ? (
                <Pressable onPress={onEdit} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${no}번 수정`} style={styles.ib}>
                  <Icon name="pen" size={15} color={Colors.inkSub} strokeWidth={2.2} />
                </Pressable>
              ) : null}
              <Pressable onPress={onRemove} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${no}번 지우기`} style={styles.ib}>
                <Icon d={X} size={15} color={Colors.inkSub} strokeWidth={2.2} />
              </Pressable>
            </View>
          )}
        </View>
        {q.status === 'ANSWERING' && !q.answer ? (
          <View style={[styles.ans, styles.waitBox]}>
            <PText style={styles.wait}>답을 쓰고 있어요…</PText>
            <SkeletonLine width="85%" />
            <SkeletonLine width="55%" />
          </View>
        ) : q.status === 'FAILED' ? (
          <View style={[styles.ans, styles.row, styles.fail]}>
            <PText style={styles.failT}>AI가 답을 쓰지 못했어요</PText>
            {readOnly ? null : (
              <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={`${no}번 답 다시 받기`} style={styles.retry}>
                <PText style={styles.retryT}>다시 받기</PText>
              </Pressable>
            )}
          </View>
        ) : (
          <>
            <View style={styles.label}>
              <Icon d={q.answerEdited ? undefined : SPARK} name={q.answerEdited ? 'pen' : undefined} size={11} color={Colors.purple} strokeWidth={2.4} />
              <PText style={styles.labelT}>{q.answerEdited ? '프로가 수정한 답' : 'AI 답'}</PText>
              {q.status === 'ANSWERING' ? <PText style={styles.labelSub}>· 새 답을 쓰고 있어요</PText> : null}
            </View>
            <View style={styles.ans}>
              <PText style={styles.ansT}>{body}</PText>
              {examples.length ? (
                <View style={styles.exs}>
                  {examples.map((e, i) => (
                    <PText key={`${i}-${e}`} style={styles.ex}>
                      {e}
                    </PText>
                  ))}
                </View>
              ) : null}
            </View>
          </>
        )}
      </View>
    </Lift>
  );
}

/** 받는 사람 = 이 테이블에 출석한 학생 */
/** 받는 사람 — 보낸 뒤 늦게 출석해서 아직 못 받은 사람은 '새로' 표시 */
export function Recipients({ people, sent = false }: { people: WriteAttendee[]; sent?: boolean }) {
  return (
    <View style={styles.rc}>
      <View style={styles.rcH}>
        <Icon d={PEOPLE} size={17} color={Colors.purple} strokeWidth={2.2} />
        <PText style={styles.rcT}>받는 사람</PText>
        <View style={styles.flex} />
        <PText style={styles.rcN}>{`출석 ${people.length}명`}</PText>
      </View>
      {people.length ? (
        <View style={styles.chips}>
          {people.map((p) => (
            <View key={p.code ?? p.name} style={styles.chip}>
              <PText style={styles.chipT}>{p.name}</PText>
              {sent && !p.receivedAt ? <PText style={styles.chipNewT}>NEW</PText> : null}
            </View>
          ))}
        </View>
      ) : (
        <PText style={styles.rcP}>아직 이 테이블에 출석한 멤버가 없어요.</PText>
      )}
      <PText style={styles.rcP}>
        {sent ? '재전송하면 새로 온 멤버에게 노트가 가요. 수정해서 보내면 받은 멤버 노트도 수정돼요.' : '보내면 이 테이블에 출석한 멤버에게 알림이 가요.'}
      </PText>
    </View>
  );
}

/** 수업이 끝났는데 안 보낸 노트 — 닫을 수 없어요. 보내야(또는 출석자가 없으면 버려야) 사라져요 */
export function UnsentBanner({ notes }: { notes: UnsentNote[] }) {
  if (!notes.length) return null;
  const n = notes[0];
  const more = notes.length > 1 ? ` 외 ${notes.length - 1}개` : '';
  return (
    <Pressable
      onPress={() => {
        sfx('tap');
        router.push('/me/notes/unsent');
      }}
      accessibilityRole="button"
      accessibilityLabel={`지난 수업 노트 보내기 · ${dayLabel(n.course.date)} ${n.course.title}`}>
      {({ pressed }) => (
        <Lift radius={16} dx={3} dy={3} pressed={pressed}>
          <View style={styles.ub}>
            <View style={styles.flex}>
              <PText style={styles.ubT}>{`지난 수업 노트를 아직 안 보냈어요${more}`}</PText>
              <PText style={styles.ubS}>{`${dayLabel(n.course.date)} · ${n.course.title} · 질문 ${n.questionCount}개`}</PText>
            </View>
            <View style={styles.ubGo}>
              <PText style={styles.ubGoT}>보내기 ›</PText>
            </View>
          </View>
        </Lift>
      )}
    </Pressable>
  );
}

/** 아래 입력 칸: 질문 한 개 + 등록 */
export function AskInput({ value, onChange, onSubmit, disabled }: { value: string; onChange: (v: string) => void; onSubmit: () => void; disabled?: boolean }) {
  const on = !!value.trim() && !disabled;
  return (
    <View style={styles.ask}>
      <GrowInput
        value={value}
        onChangeText={onChange}
        onSubmitEditing={on ? onSubmit : undefined}
        submitBehavior="submit"
        returnKeyType="done"
        maxLines={4}
        maxLength={QUESTION_MAX}
        placeholder="질문이나 표현을 하나씩 적어요"
        placeholderTextColor="#8C8597"
        style={styles.input}
        accessibilityLabel="질문"
      />
      <Pressable onPress={on ? onSubmit : undefined} disabled={!on} accessibilityRole="button" accessibilityLabel="등록" accessibilityState={{ disabled: !on }} style={[styles.reg, !on && styles.regOff]}>
        <PText style={[styles.regT, !on && styles.regTOff]}>등록</PText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { gap: 5, paddingVertical: 10, paddingLeft: 11, paddingRight: 6, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  qh: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  no: { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  noT: { fontFamily: Font.display, fontSize: 11.5, lineHeight: 14, color: Colors.white },
  qt: { flex: 1, minWidth: 0, paddingTop: 1, fontFamily: Font.body900, fontSize: 14, lineHeight: 19 },
  icons: { flexDirection: 'row', marginTop: -5 },
  ib: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 30 },
  labelT: { fontFamily: Font.body900, fontSize: 10.5, lineHeight: 14, color: Colors.purple },
  labelSub: { fontFamily: Font.body800, fontSize: 10.5, lineHeight: 14, color: Colors.inkSub },
  ans: { marginLeft: 30, marginRight: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: Colors.cream },
  ansT: { fontFamily: Font.body600, fontSize: 12.5, lineHeight: 18 },
  exs: { marginTop: 6, paddingTop: 6, gap: 2, borderTopWidth: 1, borderTopColor: Colors.line },
  ex: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  waitBox: { gap: 6 },
  wait: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  fail: { justifyContent: 'space-between', backgroundColor: Colors.matchBad },
  failT: { flexShrink: 1, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.matchBadInk },
  retry: { height: 28, paddingHorizontal: 10, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, justifyContent: 'center' },
  retryT: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16 },
  rc: { gap: 8, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  rcH: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rcT: { fontFamily: Font.body900, fontSize: 14, lineHeight: 19 },
  rcN: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17, color: Colors.purple },
  rcP: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 28, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.cream },
  chipNewT: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.matchBadInk },
  chipT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  ub: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.rosePink },
  ubT: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19, color: Colors.white },
  ubS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.white },
  ubGo: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  ubGoT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 17 },
  ask: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 46, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 23, paddingHorizontal: 16, paddingVertical: 11, includeFontPadding: false, fontFamily: Font.body700, fontSize: 14, lineHeight: 20, backgroundColor: Colors.white, color: Colors.ink },
  reg: { height: 46, paddingHorizontal: 16, borderRadius: 23, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  regOff: { backgroundColor: '#EEE8DA', borderColor: '#B9B2A3' },
  regT: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  regTOff: { color: '#B9B2A3' },
});
