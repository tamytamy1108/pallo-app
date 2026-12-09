import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useAttendClubMeeting, useClubMeetingVacancyAlert, useGreetClubMeeting, type ServerSession } from '@/api/use-club-detail';

import { Pressable } from '@/components/ui/pressable';
import { FieldLabel, keepAll, SheetButton } from '@/components/common/sheet-parts';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { BRING, catKey, type Club } from '@/data/meet';

import { CopyBtn, HiForm, MemberRow } from '../detail/detail-parts';
import { DoneSheet, SumCard, sumText } from '../detail/sheets';
import { Icon } from '../icons';
import { setText, toggleIn, useMeetStore } from '../meet-store';
import { sparkMeetJoin, sparkMeetLeave } from '@/state/sparks';
import { areaLine } from '../area';
import { clubSpot, sessionMembers, type Member, type Session } from '../model';

type Me = { name: string; branch: string };

/**
 * 정기 모임 회차 상세 (프로토타입 lgSessSheet): D-day · 동아리 이름 · 회차 주제 · 일시 · 장소(복사) · 인원 · 준비물 · 참석 멤버.
 * 아래 버튼: 가입하고 참석하기 / 참석하기 · 남은 자리 / 참석 완료(취소) / 빈자리 알림.
 * 참석하면 '참석 완료!' 창 → [인사말 남기기](내 줄 입력칸 열림) / [다음에 할게요].
 * server(서버 동아리 회차): 참석 · 취소는 서버로(POST · DELETE /clubs/{id}/meetings/{meetingId}/participants), 참석 멤버 · 주소도 서버 값.
 *   인사말(PUT …/participants/me/greeting)과 빈자리 알림(PUT · DELETE …/vacancy-alert)도 서버로 해요 (2026-12-02). 기기 동아리 회차는 이 기기에만 남아요.
 *   전날 알림은 서버에 없어 약속하지 않아요 (문구 뺌, 2026-12-02).
 */
export function SessionSheet({ c, q, inC, all, me, onClose, onJoinClub, onCancel, onEdit, server = null }: { c: Club; q: Session | null; inC: boolean; all: Member[]; me: Me; onClose: () => void; onJoinClub: () => void; /** 호스트가 만든 일정이면: 이 일정 취소 */ onCancel?: () => void; onEdit?: () => void, server?: ServerSession | null }) {
  const attendM = useAttendClubMeeting(c.id);
  const vacM = useClubMeetingVacancyAlert(c.id);
  const greetM = useGreetClubMeeting(c.id);
  const localVac = useMeetStore((s) => (q ? !!s.vac[q.id] : false));
  const localHi = useMeetStore((s) => (q ? (s.shi[q.id] ?? '') : ''));
  // 서버 회차는 서버 값(내 빈자리 알림 · 내 인사말), 기기 회차는 기기 값
  const vac = server ? server.vacancyAlert : localVac;
  const myHi = server ? (server.people.find((m) => m.me)?.hi ?? '') : localHi;
  const onErr = (e: unknown) => showToast(apiErrorMessage(e));
  /** 인사말 저장 · 지우기(빈 글) — 끝나면 다른 인사 칸(번개 · 동아리)처럼 토스트로 알려요 */
  const saveHi = (t: string | null, after?: () => void) => {
    if (!q) return;
    const said = !t ? '인사말을 지웠어요' : myHi ? '인사말을 수정했어요' : '인사말을 남겼어요';
    if (!server) {
      setText('shi', q.id, t);
      after?.();
      showToast(said);
      return;
    }
    greetM.mutate(
      { meetingId: server.meetingId, greeting: t ?? '' },
      {
        onSuccess: () => {
          after?.();
          showToast(said);
        },
        onError: onErr,
      },
    );
  };
  const [edit, setEdit] = useState(false);
  const [done, setDone] = useState(false);
  // 상세 시트 ↔ '참석 완료!' 시트는 하나가 다 내려간 뒤에 다른 하나를 올려요 (아이폰은 내려가는 중에 다른 시트를 못 띄워요)
  const [away, setAway] = useState(false);
  const open = !!q && !away;
  const showDone = () => {
    setAway(true);
    runAfterSheetClose(() => setDone(true));
  };
  const backToDetail = () => {
    setDone(false);
    runAfterSheetClose(() => setAway(false));
  };
  if (!q) return null;
  const full = (server ? server.full : q.cur >= q.cap) && !q.me;
  const at = server ? server.people : sessionMembers(all, q, me, myHi);
  // 만든 일정은 호스트가 적은 장소 (없으면 동아리 장소) · 서버 회차는 서버가 준 장소 · 주소(멤버에게만)
  const spot0: [string, string] = server
    ? [server.place ?? '', server.address && server.address !== server.place ? server.address : '호스트가 정한 장소예요']
    : q.made ? [q.place || clubSpot(c)[0], q.place ? '호스트가 정한 장소예요' : clubSpot(c)[1]] : clubSpot(c);
  // 자세한 주소 · 복사는 멤버 · 호스트만 (inC = model clubOpen). 가입 안 한 사람은 장소 이름 + 시 · 구 · 역 근처만 봐요
  const area = areaLine(spot0[1], '', spot0[0]);
  const spot: [string, string] = inC ? spot0 : [spot0[0], [area, '가입하면 자세한 주소가 보여요'].filter(Boolean).join(' · ')];

  const attend = () => {
    if (server) {
      if (attendM.isPending) return;
      const on = !q.me;
      attendM.mutate(
        { meetingId: server.meetingId, on },
        { onSuccess: () => (on ? showDone() : showToast('참석을 취소했어요')), onError: (e) => showToast(apiErrorMessage(e)) },
      );
      return;
    }
    toggleIn('att', q.id);
    // 정기 모임 참석 스파크 (일정마다 한 번 · 취소하면 도로)
    if (!q.me) {
      sparkMeetJoin(q.id);
      showDone();
    } else {
      sparkMeetLeave(q.id);
      showToast('참석을 취소했어요');
    }
  };

  const footer = !inC ? (
    <SheetButton label="가입하고 참석하기" size="foot" onPress={onJoinClub} />
  ) : q.me ? (
    <View style={styles.attW}>
      <View style={styles.attS} />
      <View style={styles.att}>
        <View style={styles.attL}>
          <Icon name="check" size={18} color="#fff" strokeWidth={3} />
          <PText style={styles.attT}>참석 완료</PText>
        </View>
        <Pressable onPress={attend} disabled={attendM.isPending} accessibilityRole="button" accessibilityState={{ disabled: attendM.isPending }} hitSlop={10}>
          <PText style={styles.attX}>{attendM.isPending ? '취소하는 중…' : '취소'}</PText>
        </Pressable>
      </View>
    </View>
  ) : full ? (
    <SheetButton
      label={vac ? '빈자리 알림 받는 중' : '빈자리 알림 받기'}
      tone="white"
      size="foot"
      // 알림 표시는 누르는 순간 바뀌어요 (낙관적) — 보내는 동안은 다시 못 누르게만
      disabled={vacM.isPending}
      onPress={() => {
        const done = () => showToast(vac ? '빈자리 알림을 껐어요' : '자리가 나면 한 번 알려 드릴게요');
        if (server) {
          if (vacM.isPending) return;
          vacM.mutate({ meetingId: server.meetingId, on: !vac }, { onSuccess: done, onError: onErr });
          return;
        }
        toggleIn('vac', q.id);
        done();
      }}
    />
  ) : (
    // 남은 자리는 위 정보 줄에 있어요 — 버튼은 할 일만 (버튼 글자 잘림 규칙 2026-12-07)
    <SheetButton label={attendM.isPending ? '참석하는 중…' : '참석하기'} size="foot" disabled={attendM.isPending} onPress={attend} />
  );

  return (
    <>
      <Sheet open={open} onClose={onClose} label="정기 모임 상세" footer={footer} onClosed={() => setEdit(false)}>
        <PText style={styles.dk}>
          {q.k ? 'D-' + q.k : '오늘'} · {c.name}
          {q.me ? ' · 참석 완료' : ''}
        </PText>
        <PText variant="title">{q.th}</PText>
        <SumCard
          rows={[
            ['cal', q.label],
            [
              'pin',
              <View key="a" style={styles.addr}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <PText style={styles.addrB}>{spot[0]}</PText>
                  <PText style={[styles.addrS, keepAll]}>{spot[1]}</PText>
                </View>
                {inC ? <CopyBtn text={q.made ? spot[0] : spot[1]} /> : null}
              </View>,
            ],
            ['users', `${q.cur} / ${q.cap}명${q.cur >= q.cap ? ' · 마감' : ` · 남은 자리 ${q.cap - q.cur}`}`],
            ['save', <PText key="b" style={sumText.t}>{`준비물 · ${BRING[catKey(c)] || BRING.study}`}</PText>],
          ]}
        />
        {q.memo ? (
          <View style={styles.memo}>
            <PText style={styles.memoK}>호스트 한마디</PText>
            <PText style={[styles.memoT, keepAll]}>{q.memo}</PText>
          </View>
        ) : null}
        {onEdit || onCancel ? (
          <View style={styles.acts}>
            {onEdit ? (
              <Pressable onPress={onEdit} accessibilityRole="button" hitSlop={8}>
                <PText style={styles.editT}>이 일정 수정하기</PText>
              </Pressable>
            ) : null}
            {onCancel ? (
              <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={8}>
                <PText style={styles.cancelT}>이 일정 취소하기</PText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View style={{ gap: 6 }}>
          <FieldLabel>참석 멤버 {q.cur}명</FieldLabel>
          <View>
            {at.map((m, i) =>
              m.me ? (
                <MemberRow
                  key="me"
                  m={m}
                  first={i === 0}
                  tail={
                    edit ? (
                      <HiForm
                        initial={m.hi}
                        placeholder="예) 퇴근하고 바로 갈게요!"
                        button={m.hi ? '저장' : '남기기'}
                        onSave={(t) => saveHi(t, () => setEdit(false))}
                        onCancel={() => setEdit(false)}
                      />
                    ) : (
                      <>
                        <PText style={[styles.mp, !m.hi && { color: Colors.inkSub }]}>{m.hi || '아직 인사말을 안 남겼어요'}</PText>
                        <View style={styles.hiact}>
                          <Pressable onPress={() => setEdit(true)} accessibilityRole="button" hitSlop={6}>
                            <PText style={styles.hiactT}>{m.hi ? '수정' : '인사말 남기기'}</PText>
                          </Pressable>
                          {m.hi ? (
                            <Pressable onPress={() => saveHi(null)} accessibilityRole="button" hitSlop={6}>
                              <PText style={styles.hiactT}>삭제</PText>
                            </Pressable>
                          ) : null}
                        </View>
                      </>
                    )
                  }
                />
              ) : (
                <MemberRow key={m.n + i} m={m} first={i === 0} />
              ),
            )}
          </View>
          {q.me ? null : <PText style={styles.hi0}>참석하면 이 모임 멤버들에게 한마디 남길 수 있어요.</PText>}
        </View>
      </Sheet>
      <DoneSheet
        open={done}
        onClose={backToDetail}
        label="참석 완료"
        title="참석 완료!"
        desc={`${q.label} · ${q.th}\n함께할 멤버들에게 인사말 남겨 보세요!`}
        button="인사말 남기기"
        onMain={() => {
          setEdit(true);
          backToDetail();
        }}
        onSkip={backToDetail}
      />
    </>
  );
}

const styles = StyleSheet.create({
  memo: { borderWidth: 1.5, borderColor: Colors.line, borderRadius: 14, backgroundColor: Colors.white, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  memoK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17, color: Colors.purple },
  memoT: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20 },
  acts: { flexDirection: 'row', gap: 16, alignSelf: 'flex-start' },
  editT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.ink, textDecorationLine: 'underline' },
  cancelT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: '#B23A5A', textDecorationLine: 'underline' },
  dk: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple, marginBottom: -8 },
  addr: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  addrB: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19.6 },
  addrS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub, marginTop: 2 },
  mp: { fontFamily: Font.body600, fontSize: 13, lineHeight: 19.5, marginTop: 3 },
  hiact: { flexDirection: 'row', gap: 10, marginTop: 4 },
  hiactT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  hi0: { marginTop: 4, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  // '참석 완료' 칸: 아래 고정 칸의 시트 버튼(SheetButton foot)과 같은 모양 · 자리 — 높이 52 · 둥글기 20 · 잉크 2 · 그림자 3 (칸 안에 그려요).
  // 전엔 flex: 1 이라 폰(네이티브)에서 높이가 0 으로 접혀 버튼이 아래 칸 밖으로 넘쳐 내비게이션 바 뒤에 가렸어요 (2026-12-08 APK · 웹에선 멀쩡해 보였어요)
  attW: { alignSelf: 'stretch', paddingRight: 3, paddingBottom: 3 },
  attS: { position: 'absolute', top: 3, left: 3, right: 0, height: 52, borderRadius: 20, backgroundColor: Colors.ink },
  att: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingLeft: 18, paddingRight: 16, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.purple },
  attL: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  attT: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 21, color: '#fff' },
  attX: { fontFamily: Font.body900, fontSize: 13, color: '#fff', opacity: 0.85 },
});
