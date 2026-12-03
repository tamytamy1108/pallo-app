import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage, isNotFound } from '@/api/errors';
import { PROS_NOTE_MESSAGE_MAX, type ProsNoteMember, type ProsNoteMessage } from '@/api/pros-notes';
import { useProsNote, useSendProsNoteMessage, useThankProsNote, type NoteView } from '@/api/use-pros-note';

import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { openProfile, ProfileTap } from '@/components/common/profile-tap';
import { MemberFace } from '@/components/character/avatar';
import { AccountPage, Bar, Box, Icon, Lift, TextLink } from '@/components/account/parts';
import { DiaryCard, noteExpression } from '@/components/account/pro-note-parts';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { PN_TAG_COLOR, PN_THANKS, type ProNote } from '@/data/account';
import { haptic, sfx } from '@/lib/feedback';
import { toggleExpression, useIsSaved } from '@/state/expressions';
import { useMe } from '@/state/me';
import { MemberOnly } from '@/components/common/member-lock';
import { HeartPop } from '@/components/ui/heart-pop';
import { seeAt } from '@/lib/see';
import { agoLabel } from '@/lib/when';

/**
 * PRO'S NOTE 한 장 (프로토타입 pnDetHTML): 항목(항목별 저장 → 내 표현함) · 스터디 일기 · 프로님께 보낸 마음.
 * 값은 GET /me/pros-notes/{id} (api/use-pros-note.ts) — 받은 노트면 열 때 열람을 남겨요(마이 '새 노트 n' · 리더의 읽음 수).
 * 서버 노트 항목 = 리더가 정리한 질문 + AI 답변(종류는 '질문'). 서버에 아직 없는 칸(예문 · 반에 남긴 인사)은 안 그려요 — 가짜 서버는 예시 노트로 채워요.
 * 고마워요 · 감사 인사 · 스터디 일기는 서버(PUT /thanks · POST /messages · PUT /diary). 보낸 마음(누른 사람 · 감사 인사)은 같은 노트를 받은 사람과 리더가 봐요.
 * 다른 멤버 얼굴은 서버가 합성한 이미지(avatarPath), 내 것은 내 캐릭터.
 * 아래 고정(받은 노트): [고마워요] · [감사 인사 보내기]. 알림 · 마이 카드에서 바로 열면 위에 '전체 보기'.
 */
function ProNoteScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const q = useProsNote(id);
  if (q.isPending) {
    return (
      <AccountPage title="PRO'S NOTE">
        <LoadingState />
      </AccountPage>
    );
  }
  if (q.isError) {
    return (
      <AccountPage title="PRO'S NOTE">
        {isNotFound(q.error) ? (
          <PText style={styles.missing}>노트를 찾을 수 없어요.</PText>
        ) : (
          <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
        )}
      </AccountPage>
    );
  }
  // 프로가 보낸 노트 (마이 › PRO'S NOTE › 보낸 노트)
  if (q.data.sent) return <SentNoteView n={q.data} />;
  return <Note n={q.data} fromList={from === 'list' || from === 'diary'} />;
}

function Note({ n, fromList }: { n: NoteView; fromList: boolean }) {
  const [sheet, setSheet] = useState(false);
  const thank = useThankProsNote(n.id);
  // 누르는 동안(다시 받을 때까지)은 바꿀 값으로 먼저 보여요
  const ty = thank.isPending && thank.variables != null ? thank.variables : n.thanked;

  return (
    <AccountPage
      title={`${n.m}/${n.d}(${n.wd}) PRO'S NOTE`}
      right={
        fromList ? null : (
          <TextLink
            label="전체 보기"
            onPress={() => {
              sfx('tap');
              router.replace('/me/notes');
            }}
            style={styles.all}
          />
        )
      }
      bodyStyle={styles.body}
      bottom={
        <Bar>
          <Pressable
            onPress={() =>
              thank.mutate(!ty, {
                onSuccess: (r) => {
                  if (!r.thanked) return;
                  sfx('save');
                  haptic('success');
                  showToast('고마워요를 보냈어요');
                },
                onError: (e) => showWarnToast(apiErrorMessage(e)),
              })
            }
            disabled={thank.isPending}
            accessibilityRole="button"
            accessibilityState={{ selected: ty, busy: thank.isPending }}
            accessibilityLabel={ty ? '고마워요 보냈어요' : '고마워요'}
            style={styles.tyWrap}>
            {({ pressed }) => (
              <Lift radius={30} pressed={pressed}>
                <View style={[styles.ty, ty && styles.tyOn]}>
                  <HeartPop on={ty}><Icon name="heart" size={18} color={ty ? '#C2416B' : Colors.ink} fill={ty ? '#C2416B' : 'none'} /></HeartPop>
                  <PText style={styles.tyText} color={ty ? '#C2416B' : Colors.ink}>
                    {ty ? '보냈어요' : '고마워요'}
                  </PText>
                </View>
              </Lift>
            )}
          </Pressable>
          <View style={styles.flex}>
            <Button label="감사 인사 보내기" wide onPress={() => setSheet(true)} />
          </View>
        </Bar>
      }>
      <View style={styles.dh}>
        <PText style={styles.dhB}>{`${n.m}월 ${n.d}일 ${n.wd}요일`}</PText>
        <PText style={styles.dhS}>{`${n.place} · ${n.pro} 프로 · 정리 ${n.items.length}개`}</PText>
      </View>
      {n.items.map((_, i) => (
        <NoteItem key={i} n={n} i={i} />
      ))}
      <DiaryCard n={n} />
      {n.thankedBy.length || n.messages.length ? (
        <View style={styles.sent}>
          <PText style={styles.sentH}>{`${n.pro} 프로님께 보낸 마음`}</PText>
          <Hearts members={n.thankedBy} />
          {n.messages.map((m) => (
            <Msg key={m.id} m={m} />
          ))}
        </View>
      ) : null}
      <ThanksSheet n={n} open={sheet} onClose={() => setSheet(false)} />
    </AccountPage>
  );
}

/**
 * 내가 보낸 노트 (프로): 같은 노트 모양 · 아래는 고마워요 버튼 대신 반에서 몇 명 읽었는지 · 받은 고마워요 · 감사 인사(서버 값).
 * 반에 남긴 인사는 서버에 아직 없어 가짜 서버일 때만.
 */
function SentNoteView({ n }: { n: NoteView }) {
  return (
    <AccountPage title={`${n.m}/${n.d}(${n.wd}) PRO'S NOTE`} bodyStyle={styles.body}>
      <View style={styles.dh}>
        <PText style={styles.dhB}>{`${n.m}월 ${n.d}일 ${n.wd}요일`}</PText>
        <PText style={styles.dhS}>{`${n.place} · 보낸 노트 · 정리 ${n.items.length}개`}</PText>
      </View>
      {n.items.map((_, i) => (
        <NoteItem key={i} n={n} i={i} />
      ))}
      <View style={styles.sent}>
        {n.bye ? (
          <>
            <PText style={styles.sentH}>반에 남긴 인사</PText>
            <PText style={styles.byeT}>{n.bye}</PText>
          </>
        ) : null}
        <PText style={styles.sentH}>{`${n.readN}/${n.total}명 읽음 · 고마워요 ${n.thanksN}`}</PText>
        {/* 받은 마음: 누가 고마워요를 눌렀는지 (받은 노트의 '보낸 마음'과 같은 줄) · 감사 인사 */}
        <Hearts members={n.thankedBy} />
        {n.messages.length ? <PText style={styles.sentH}>{`감사 인사 ${n.messages.length}`}</PText> : null}
        {n.messages.map((m) => (
          <Msg key={m.id} m={m} />
        ))}
      </View>
    </AccountPage>
  );
}

/** 멤버 얼굴 — 나는 내 캐릭터, 다른 멤버는 서버 합성 얼굴(없으면 이름으로 그린 얼굴). 누르면 프로필 */
function Face({ m, size }: { m: ProsNoteMember; size: number }) {
  const me = useMe();
  const name = m.me ? me.name : m.name;
  return (
    <ProfileTap name={name} onPress={() => openProfile(m.me ? me.name : (m.code ?? m.name))}>
      <MemberFace name={name} uri={m.me ? null : m.avatarPath} size={size} />
    </ProfileTap>
  );
}

/** 고마워요 누른 사람 줄 — 얼굴 다섯까지 겹쳐서 · '나 외 n명이 고마워요를 보냈어요' (아무도 없으면 안 그려요) */
function Hearts({ members }: { members: ProsNoteMember[] }) {
  if (!members.length) return null;
  const first = members[0];
  return (
    <View style={styles.hearts}>
      <View style={styles.avs}>
        {members.slice(0, 5).map((m, i) => (
          <View key={m.code ?? `${m.name}-${i}`} style={i ? styles.avOver : undefined}>
            <Face m={m} size={26} />
          </View>
        ))}
      </View>
      <Icon name="heart" size={14} color={Colors.rosePink} />
      <PText style={styles.heartsText}>
        <PText style={styles.heartsName}>{first.me ? '나' : first.name}</PText>
        {`${members.length > 1 ? ` 외 ${members.length - 1}명` : ''}이 고마워요를 보냈어요`}
      </PText>
    </View>
  );
}

/** 노트 항목 하나 (프로토타입 .pn-it: 번호 · 태그 · 제목 · 설명 · 예문 · 책갈피) */
function NoteItem({ n, i }: { n: NoteView; i: number }) {
  const [tg, t, b, ex] = n.items[i];
  const expr = noteExpression(n, i);
  const on = useIsSaved(expr.en);
  return (
    <Box style={styles.it}>
      <View style={styles.no}>
        <PText style={styles.noText}>{i + 1}</PText>
      </View>
      <View style={styles.itB}>
        <PText style={[styles.itTag, { color: PN_TAG_COLOR[tg] }]}>{tg}</PText>
        <PText style={styles.itTitle}>{t}</PText>
        <PText style={styles.itP}>{b}</PText>
        {ex.length ? (
          <View style={styles.ul}>
            {ex.map((e) => (
              <PText key={e} style={styles.li}>
                {e}
              </PText>
            ))}
          </View>
        ) : null}
      </View>
      <Pressable
        onPress={() => {
          const saved = toggleExpression(expr);
          sfx(saved ? 'save' : 'tap');
          if (saved) showToast("PRO'S NOTE › 저장한 표현에 담았어요", seeAt('/me/notes?tab=saved'));
          else showToast('저장을 취소했어요');
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={on ? '저장 취소' : '내 표현함에 저장'}
        hitSlop={4}
        style={[styles.mk, on && styles.mkOn]}>
        <HeartPop on={on}><Icon name="save" size={18} color={on ? Colors.white : Colors.inkSub} /></HeartPop>
      </Pressable>
    </Box>
  );
}

function Msg({ m }: { m: ProsNoteMessage }) {
  const me = useMe();
  const who = m.from.me ? me.name : m.from.name;
  return (
    <View style={[styles.m, m.from.me && styles.mMe]}>
      <Face m={m.from} size={34} />
      <View style={styles.mTx}>
        <View style={styles.mHd}>
          <PText style={styles.mWho}>{who}</PText>
          {m.from.me ? <PText style={styles.mMeTag}>나</PText> : null}
          <PText style={styles.mTime}>{agoLabel(Date.parse(m.sentAt))}</PText>
        </View>
        <PText style={styles.mText}>{m.text}</PText>
      </View>
    </View>
  );
}

/** 프로님께 감사 인사 (프로토타입 pnMsgSheet: 고르기 5개 + 직접 쓰기) */
function ThanksSheet({ n, open, onClose }: { n: ProNote; open: boolean; onClose: () => void }) {
  const [pick, setPick] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const message = useSendProsNoteMessage(n.id);
  const send = () => {
    const t = typed.trim() || (pick != null ? PN_THANKS[pick] : '');
    if (!t) {
      showWarnToast('감사 인사를 고르거나 써 주세요');
      return;
    }
    message.mutate(t, {
      onSuccess: () => {
        sfx('save');
        setPick(null);
        setTyped('');
        onClose();
        showToast('감사 인사를 보냈어요');
      },
      onError: (e) => showWarnToast(apiErrorMessage(e)),
    });
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`${n.pro} 프로님께 감사 인사`}
      footer={
        <View>
          <Button label={message.isPending ? '보내는 중…' : '감사 인사 보내기'} wide disabled={message.isPending} onPress={send} />
        </View>
      }>
      <View style={styles.thx}>
        {PN_THANKS.map((t, i) => {
          const on = pick === i;
          return (
            <Pressable
              key={t}
              onPress={() => {
                sfx('tap');
                setPick(i);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[styles.thxBtn, on && styles.thxOn]}>
              <View style={[styles.rd, on && styles.rdOn]} />
              <PText style={styles.thxText}>{t}</PText>
            </Pressable>
          );
        })}
        <GrowInput value={typed} onChangeText={setTyped} maxLength={PROS_NOTE_MESSAGE_MAX} multiline placeholder="직접 써도 돼요" placeholderTextColor="#9B94A6" accessibilityLabel="감사 인사 직접 쓰기" style={styles.thxIn} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  missing: { padding: 20 },
  all: { alignSelf: 'center', paddingHorizontal: 4 },
  body: { paddingTop: 8, gap: 12 },
  dh: { gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
  dhB: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  dhS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  it: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, paddingLeft: 14, paddingRight: 12 },
  no: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: Font.display, fontSize: 13, lineHeight: 16, color: Colors.white },
  itB: { flex: 1, minWidth: 0, gap: 3 },
  itTag: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  itTitle: { fontFamily: Font.body900, fontSize: 16, lineHeight: 21.6 },
  itP: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 21 },
  ul: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 12, gap: 4, borderRadius: 12, backgroundColor: Colors.cream },
  li: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19.6 },
  mk: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  mkOn: { backgroundColor: Colors.purple, borderColor: Colors.purple },
  sent: { gap: 10, paddingTop: 16, paddingHorizontal: 2, paddingBottom: 8 },
  sentH: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  byeT: { fontFamily: Font.body700, fontSize: 14, lineHeight: 22 },
  hearts: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avs: { flexDirection: 'row', marginRight: 2 },
  avOver: { marginLeft: -8 },
  heartsText: { flexShrink: 1, fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  heartsName: { fontFamily: Font.body900, color: Colors.ink },
  m: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white },
  mMe: { backgroundColor: '#F3EEFB', borderColor: 'transparent' },
  mTx: { flex: 1, minWidth: 0, gap: 2 },
  mHd: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mWho: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19 },
  mMeTag: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.purple },
  mTime: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  mText: { fontFamily: Font.body700, fontSize: 14, lineHeight: 21 },
  tyWrap: { width: 136 },
  ty: { height: 60, borderRadius: 30, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tyOn: { backgroundColor: '#FFE7EE' },
  tyText: { fontFamily: Font.body900, fontSize: 17, lineHeight: 22 },
  thx: { gap: 8 },
  thxBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  thxOn: { backgroundColor: '#F3EEFB', borderColor: Colors.purple },
  rd: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.ink },
  rdOn: { borderWidth: 6, borderColor: Colors.purple },
  thxText: { flex: 1, fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  // 여러 줄 글쓰기 칸은 앱 전체 같아요 (ui/field TextField multiline: 처음 110 · 둥글기 18)
  thxIn: { minHeight: 110, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, fontFamily: Font.body600, fontSize: 14, color: Colors.ink, textAlignVertical: 'top' },
});

/** 회원 전용 화면 (state/access 'proNote'): 비회원이 알림 · 주소로 바로 들어와도 '지점 회원이 되면 열려요' 칸만 보여요 */
export default function ProNoteScreenGate() {
  return (
    <MemberOnly feature="proNote" title="PRO'S NOTE">
      <ProNoteScreen />
    </MemberOnly>
  );
}
