import { useState } from 'react';

import { apiErrorMessage } from '@/api/errors';
import { useCreateClubPost, useJoinClub, useWriteClubJoinGreeting } from '@/api/use-club-detail';
import { StyleSheet, View } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { keepAll, SheetButton, SheetDesc } from '@/components/common/sheet-parts';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { Club } from '@/data/meet';
import { sfx } from '@/lib/feedback';

import { ConfirmCheck, DoneSheet } from '../detail/sheets';
import { Icon } from '../icons';
import { setClubState, setText } from '../meet-store';
import { seeSparks } from '@/lib/see';
import { sparkMonthTalk, sparkNote } from '@/state/sparks';

/**
 * 동아리 가입 신청 (프로토타입 lgClubJoinSheet → lgClubJoinDone → lgGreetAsk):
 * '동아리 안내를 확인했어요' 체크 → [가입 신청하기] → '가입 신청을 보냈어요 · 가입 인사 미리 남길래요?' [인사 남기기 / 다음에 할게요].
 * 가입은 신청제예요 (2026-11-30): 호스트가 관리 › 가입 신청에서 승인해야 멤버가 돼요. 거절 · 내보내진 뒤 다시 신청도 이 시트예요.
 * server(서버 동아리): POST /app/api/v2/clubs/{id}/members (api/use-club-detail) · 기기 동아리: 기기에 'ask'(meet-store).
 * 가입 인사는 선택이라 신청을 막지 않아요. 신청 뒤에 미리 남길지 물어요.
 * - 기기 동아리: 기기에 남아요 (가입되면 게시판 · 멤버 목록에 보여요).
 * - 서버 동아리 (2026-12-03): 대기 중이면 PUT /members/me/greeting 으로 신청에 붙여 두고, 방장이 승인하는 순간 서버가 게시판
 *   '가입 인사'(GREETING) 글로 올리고 첫 인사 스파크(+20)를 줘요. 바로 멤버가 됐으면 게시판 글쓰기로 바로 올려요 (응답 sparks 로 알려요).
 */
export function ClubJoin({ c, open, onClose, server = false }: { c: Club; open: boolean; onClose: () => void; server?: boolean }) {
  const join = useJoinClub(c.id);
  const greet = useWriteClubJoinGreeting(c.id);
  const post = useCreateClubPost(c.id);
  const greetBusy = greet.isPending || post.isPending;
  const [ok, setOk] = useState(false);
  const [done, setDone] = useState(false);
  // 서버가 바로 멤버로 받아 준 경우(승인 없이) — 인사 창 제목만 달라져요
  const [member, setMember] = useState(false);
  const sent = (asMember: boolean) => {
    setMember(asMember);
    sfx('save');
    onClose();
    // 가입 시트가 다 내려간 뒤에 열어요 (아이폰은 내려가는 중에 다른 시트를 못 띄워요)
    runAfterSheetClose(() => setDone(true));
  };
  const [hi, setHi] = useState('');
  // got: 받은 첫 인사 스파크 — 받았으면 [보기] → 내 리워드 › 스파크
  const greeted = (note: string, got = 0) => {
    setDone(false);
    setHi('');
    showToast('가입 인사를 남겼어요' + note, seeSparks(got));
  };
  const onErr = (e: unknown) => showWarnToast(apiErrorMessage(e));
  const sendGreeting = () => {
    const t = hi.trim();
    if (!t) return showWarnToast('가입 인사를 적어 주세요');
    if (!server) {
      setText('greet', c.id, t);
      const got = sparkMonthTalk();
      return greeted(sparkNote(got) || (member ? ' · 게시판에 올라갔어요' : ' · 가입되면 게시판에 올라가요'), got);
    }
    if (greetBusy) return;
    // 바로 멤버: 게시판 '가입 인사' 글로 바로 — 첫 인사 스파크는 서버 응답으로
    if (member) return post.mutate({ k: 'hi', title: GREETING_TITLE, content: t, pinned: false }, { onSuccess: (row) => greeted(sparkNote(row.sparks ?? 0) || ' · 게시판에 올라갔어요', row.sparks ?? 0), onError: onErr });
    // 승인 대기: 신청에 붙여 두면 승인될 때 서버가 올려요 (스파크도 그때)
    greet.mutate(t, { onSuccess: () => greeted(' · 가입되면 게시판에 올라가요'), onError: onErr });
  };
  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={c.name}
        label="동아리 가입"
        onClosed={() => setOk(false)}
        footer={
          <SheetButton
            label={join.isPending ? '보내는 중…' : '가입 신청하기'}
            size="foot"
            disabled={!ok || join.isPending}
            onPress={() => {
              if (server) {
                join.mutate(undefined, { onSuccess: (d) => sent(d.viewerRole === 'MEMBER'), onError: (e) => showWarnToast(apiErrorMessage(e)) });
                return;
              }
              setClubState(c.id, 'ask');
              sent(false);
            }}
          />
        }>
        <SheetDesc>{c.host ? `호스트 ${c.host}님이` : '호스트가'} 확인하면 가입돼요. 가입하면 정기 모임 참석, 게시판, 사진첩, 채팅을 함께 써요.</SheetDesc>
        <View style={styles.note}>
          <View style={{ marginTop: 2 }}>
            <Icon name="shield" size={15} color={Colors.inkSub} />
          </View>
          <PText style={[styles.noteT, keepAll]}>호스트에게만 내 지점이 보여요. 다른 정보는 공개되지 않아요.</PText>
        </View>
        <ConfirmCheck checked={ok} onChange={setOk} label="동아리 안내를 확인했어요" />
      </Sheet>
      <DoneSheet
        open={done}
        onClose={() => setDone(false)}
        label="가입 인사"
        title={member ? `${c.name}에 가입했어요!` : '가입 신청을 보냈어요'}
        desc={
          server
            ? member
              ? "가입 인사 남길래요? 게시판 '가입 인사'에 올라가요."
              : "호스트가 확인하면 알려 드려요. 그동안 가입 인사를 미리 남길래요? 가입되면 게시판 '가입 인사'에 올라가요."
            : member
              ? "가입 인사 남길래요? 게시판 '가입 인사'와 멤버 목록에 보여요."
              : "호스트가 확인하면 알려 드려요. 그동안 가입 인사를 미리 남길래요? 가입하면 게시판 '가입 인사'와 멤버 목록에 보여요."
        }
        button={greetBusy ? '보내는 중…' : '인사 남기기'}
        onMain={sendGreeting}
        onSkip={() => {
          setDone(false);
          if (server) return showToast(member ? "언제든 게시판 '가입 인사'에 남길 수 있어요" : "가입되면 게시판 '가입 인사'에 남길 수 있어요");
          showToast(member ? '언제든 멤버 목록에서 인사를 남길 수 있어요' : '가입되면 멤버 목록에서 인사를 남길 수 있어요');
        }}>
        <GrowInput value={hi} onChangeText={setHi} multiline maxLength={200} placeholder="예) 안녕하세요! 영어로 말하는 시간을 꾸준히 만들고 싶어요. 잘 부탁드려요!" placeholderTextColor="#8C8597" style={styles.ta} accessibilityLabel="가입 인사" />
      </DoneSheet>
    </>
  );
}

/** 가입 인사 글 제목 — 서버가 승인 때 올리는 글(ClubBoardPost.GREETING_TITLE) · 기기 게시판 인사 글과 같은 말 */
const GREETING_TITLE = '안녕하세요!';

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  noteT: { flex: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75, color: Colors.inkSub },
  ta: { minHeight: 110, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontFamily: Font.body600, fontSize: 14, lineHeight: 22.4, color: Colors.ink, textAlignVertical: 'top' },
});
