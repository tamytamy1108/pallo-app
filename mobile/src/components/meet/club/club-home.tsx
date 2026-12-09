import { useState } from 'react';
import { ProfileTap } from '@/components/common/profile-tap';
import { StyleSheet, View } from 'react-native';

import { keepAll } from '@/components/common/sheet-parts';
import { Sheet } from '@/components/ui/sheet';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { catKey, clubStartLine, HOST_INTRO, hashId, type Club } from '@/data/meet';
import { useMe } from '@/state/me';

import { ClubRow } from '../club-list';
import { DSec, HostRow, InfoRow, InfoRows, MemberSection } from '../detail/detail-parts';
import { setText, useMeetStore } from '../meet-store';
import { joinDots } from '@/lib/join-dots';
import { seeSparks } from '@/lib/see';
import { sparkMonthTalk, sparkNote } from '@/state/sparks';
import { CrownFace } from '../member-face';
import { clubCapLine, clubContent, clubDesc, clubHost, clubLangLine, clubSessions, type Member, type Session } from '../model';
import { LgLink } from '../parts';
import { SessionRow } from './schedule';

/**
 * 동아리 홈 탭 (프로토타입 lgClubDetail tab 'home'): 소개 · 모임 정보 · 다가오는 정기 모임 · 호스트 소개 · 멤버 · 같은 카테고리 추천.
 */
export function ClubHome({
  c,
  inC,
  block,
  members,
  membersPending = false,
  recs,
  myBranch,
  onSession,
  onNewSession,
  sessions,
}: {
  c: Club;
  inC: boolean;
  block?: string | null;
  members: Member[];
  /** 서버 멤버를 처음 받는 중 — '멤버 0명' 대신 회색 칸 */
  membersPending?: boolean;
  recs: Club[];
  myBranch: string;
  onSession: (q: Session) => void;
  /** 호스트만: 일정 만들기 */ onNewSession?: () => void;
  /** 서버 동아리: 서버 일정 (soon = 4주 안 4개 · all = 12주 안 12개, api/use-club-detail useClubSessions) · 받는 중 · 실패 */
  sessions?: { soon: Session[]; all: Session[]; isPending?: boolean; isError?: boolean; refetch?: () => void };
}) {
  const att = useMeetStore((s) => s.att);
  const made = useMeetStore((s) => s.sched[c.id]);
  const me = useMe();
  const [all, setAll] = useState(false);
  const SS = sessions ? sessions.soon : clubSessions(c, att, 4, 29, made);
  const S12 = sessions ? sessions.all : clubSessions(c, att, 12, 91, made);
  const { album } = clubContent(c);
  const h = hashId(c.id);
  // 호스트 소개 숫자: 서버 동아리는 서버가 센 값(hostStats — null 이면 운영 전이라 0), 기기 예시 동아리는 예시 숫자.
  // '또 만나고 싶어요'는 셀 데이터가 없어 뺐어요 (2026-12-02)
  const st = c.hostStats === undefined ? { runningMonths: 3 + (h % 10), meetingCount: 12 + (h % 40), attendeesThisMonth: 4 + (h % 9) } : c.hostStats;
  const host = clubHost(c);
  const intro = c.mine ? '' : HOST_INTRO[catKey(c)] || HOST_INTRO.study;
  // 내 지점 멤버 수 (이 회차 참석 멤버 중 내 지점)
  const mineN = (q: Session) => members.filter((m) => !m.me && m.b.split(' · ').includes(myBranch)).slice(0, q.cur).length;
  // 모이는 때: 다가오는 모임이 있으면 그 모임 · 없으면 (예전 동아리) 정해 둔 요일 · 시간 · 그것도 없으면 준비 중
  // 새 동아리는 요일 · 시간을 정하지 않고 호스트가 모임마다 정해요 (session-new)
  const next = SS[0];
  const whenMain = next ? `다음 모임 · ${next.label}` : c.when || '모임 일정 준비 중';
  const whenSub = next ? next.th || '다가오는 모임' : c.when ? (clubStartLine(c) ?? '매주 모여요') : onNewSession ? '모임을 만들면 여기에 보여요' : '모임이 잡히면 알려 드려요';
  const row = (q: Session, i: number) => <SessionRow key={q.id} c={c} q={q} i={i} album={album} mine={mineN(q)} onPress={() => onSession(q)} />;

  return (
    <View>
      <DSec>소개</DSec>
      <PText style={[styles.desc, keepAll]}>{clubDesc(c)}</PText>
      <InfoRows>
        <InfoRow first icon="cal" main={whenMain} sub={whenSub} />
        <InfoRow icon="pin" main={joinDots(c.br, c.reg)} sub={clubLangLine(c)} />
        <InfoRow icon="users" main={membersPending ? <SkeletonGroup testID="skeleton-club-members"><Bone style={styles.countBone} /></SkeletonGroup> : `멤버 ${members.length}명`} sub={clubCapLine(c)} />
        <HostRow name={c.mine ? me.name : host} code={c.hostCode} uri={c.hostFace} branch={c.br} me={!!c.mine} sub={c.br} />
        <InfoRow icon="check" main={`가입 조건 · ${c.cond}`} sub={block ?? '신청하면 호스트가 확인하고 가입돼요'} />
      </InfoRows>

      <View style={styles.schhd}>
        <PText style={styles.schT}>일정</PText>
        {sessions?.isPending || sessions?.isError ? null : <PText style={styles.schN}>{S12.length}</PText>}
        <View style={{ flex: 1 }} />
        {onNewSession ? <LgLink label="+ 일정 만들기" onPress={onNewSession} /> : null}
        {S12.length ? <LgLink label="더보기 ›" color={Colors.inkSub} onPress={() => setAll(true)} /> : null}
      </View>
      {/* 처음 받는 동안 · 못 받았을 때 '잡힌 모임이 없어요' 가 뜨지 않게 */}
      {sessions?.isPending ? (
        <SessionSkeleton />
      ) : sessions?.isError ? (
        <ErrorState message="일정을 불러오지 못했어요" onRetry={sessions.refetch} />
      ) : SS.length ? (
        <>
          <View style={styles.sch}>{SS.map(row)}</View>
          {inC ? null : <PText style={styles.hi0}>가입하면 회차마다 참석할 수 있어요.</PText>}
        </>
      ) : (
        <PText style={styles.empty}>{onNewSession ? '아직 잡힌 모임이 없어요. 위 + 일정 만들기로 첫 모임을 올려 주세요.' : '4주 안에 잡힌 모임이 없어요.'}</PText>
      )}

      <DSec>호스트 소개</DSec>
      <View style={styles.host}>
        <View style={styles.hd}>
          <ProfileTap name={host} code={c.hostCode}>
            <CrownFace name={host} uri={c.hostFace} size={44} role="호스트" />
          </ProfileTap>
          <View>
            <PText style={styles.hdB}>{host}</PText>
            <PText style={styles.hdS}>{st?.runningMonths != null ? `${st.runningMonths}개월째 모임 운영 중` : '곧 첫 모임을 시작해요'}</PText>
          </View>
        </View>
        <PText style={[styles.intro, keepAll]}>{intro || '아직 소개글이 없어요.'}</PText>
        <View style={styles.st}>
          {(
            [
              ['정기 모임', `${st?.meetingCount ?? 0}회`],
              ['이번 달 참석', `${st?.attendeesThisMonth ?? 0}명`],
            ] as const
          ).map(([l, v]) => (
            <View key={l} style={styles.stI}>
              <PText style={styles.stS}>{l}</PText>
              <PText style={styles.stB}>{v}</PText>
            </View>
          ))}
        </View>
      </View>

      <MemberSection
        title="멤버"
        club
        members={members}
        // 서버 동아리는 멤버 목록 인사 칸이 없어요 — 가입 인사는 게시판 '가입 인사' 글로 (2026-12-02)
        onHi={sessions ? undefined : (t) => {
          // 처음 남길 때만 이달의 소통 (고쳐 저장하면 안 줘요 · 마지막 점검 2026-12-07)
          const had = !!members.find((m) => m.me)?.hi;
          setText('greet', c.id, t);
          const got = had ? 0 : sparkMonthTalk();
          showToast('인사를 남겼어요' + sparkNote(got), seeSparks(got));
        }}
        onHiDel={sessions ? undefined : () => {
          const keep = members.find((m) => m.me)?.hi ?? '';
          setText('greet', c.id, null);
          showToast('인사를 지웠어요', { label: '되돌리기', onPress: () => setText('greet', c.id, keep) });
        }}
      />

      {recs.length ? (
        <>
          <DSec>이런 동아리도 추천해요</DSec>
          <View>
            {recs.map((r, i) => (
              <ClubRow key={r.id} c={r} first={i === 0} />
            ))}
          </View>
        </>
      ) : null}

      <Sheet open={all} onClose={() => setAll(false)} title={`일정 ${S12.length}`} label="전체 일정" tall>
        <PText style={styles.ds}>{c.name} · 앞으로 12주</PText>
        <View style={styles.sch}>
          {S12.map((q, i) => (
            <SessionRow
              key={q.id}
              c={c}
              q={q}
              i={i}
              album={album}
              mine={mineN(q)}
              onPress={() => {
                setAll(false);
                onSession(q);
              }}
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

/** 일정을 처음 받는 동안 — 회차 줄 두 개 모양 (날짜 칸 · 글 세 줄 · schedule SessionRow 크기) */
function SessionSkeleton() {
  return (
    <SkeletonGroup testID="skeleton-club-sessions" style={styles.sch}>
      {[0, 1].map((k) => (
        <View key={k} style={styles.skRow}>
          <Bone style={styles.skDate} />
          <View style={styles.skTx}>
            <Bone style={styles.skT} />
            <Bone style={styles.skM} />
            <Bone style={styles.skS} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  countBone: { width: 72, height: 16, marginVertical: 2 },
  skRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skDate: { width: 52, height: 78, borderRadius: 14 },
  skTx: { flex: 1, gap: 8 },
  skT: { width: '70%', height: 17 },
  skM: { width: '45%', height: 15 },
  skS: { width: '30%', height: 13 },
  desc: { fontFamily: Font.body600, fontSize: 14.5, lineHeight: 24.65 },
  schhd: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 20, marginBottom: 8, minHeight: 31 },
  schT: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  schN: { fontFamily: Font.display, fontSize: 15, lineHeight: 19 },
  sch: { gap: 16 },
  hi0: { marginTop: 8, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  empty: { paddingVertical: 12, textAlign: 'center', fontFamily: Font.body700, fontSize: 14, color: Colors.inkSub },
  host: { padding: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white },
  hd: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hdB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  hdS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub, marginTop: 4 },
  intro: { marginTop: 10, fontFamily: Font.body600, fontSize: 13.5, lineHeight: 21.6 },
  st: { flexDirection: 'row', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: Colors.line },
  stI: { flex: 1, alignItems: 'center', gap: 2 },
  stS: { fontFamily: Font.body700, fontSize: 11, lineHeight: 16, color: Colors.inkSub },
  stB: { fontFamily: Font.display, fontSize: 15, lineHeight: 19 },
  ds: { fontFamily: Font.body600, fontSize: 14, lineHeight: 21, color: Colors.inkSub },
});
