import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { ClubAlbum } from '@/components/meet/club/club-album';
import { ClubBoard } from '@/components/meet/club/club-board';
import { ChatUnreadBadge, ClubChat, ClubChatInput } from '@/components/meet/club/club-chat';
import { ClubHome } from '@/components/meet/club/club-home';
import { ClubJoin } from '@/components/meet/club/club-join';
import { ClubApplySheet } from '@/components/meet/club-apply';
import { ClubHandoverAnswer, handoverUntil } from '@/components/meet/club/club-handover';
import { ClubManage, type ManageRole } from '@/components/meet/club/club-manage';
import { SessionNewSheet } from '@/components/meet/club/session-new';
import { SessionSheet } from '@/components/meet/club/session-sheet';
import { DetailFrame } from '@/components/meet/detail/detail-frame';
import { DetailStateFrame } from '@/components/meet/detail/state-frame';
import { MainBtn, SaveBtn } from '@/components/meet/detail/detail-parts';
import { AskSheet } from '@/components/meet/detail/sheets';
import { guardMember } from '@/components/common/trial-guide';
import { Icon } from '@/components/meet/icons';
import { removeSched, setClubState, useMeetStore } from '@/components/meet/meet-store';
import { clubCat, clubHost, clubOpen, clubSessions, clubX, joinBlock, clubLive, membersOf, useAllClubs, type Session } from '@/components/meet/model';
import { apiConfig } from '@/api/config';
import { useClubDetail, useSimilarClubs } from '@/api/use-meet-lounge';
import { useClubMembers, useClubSessions, useDeleteClubMeeting, useLeaveClub, usePendingJoins, type ServerSession } from '@/api/use-club-detail';
import { apiErrorMessage } from '@/api/errors';
import { useMeetSave } from '@/api/use-my-activity';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { runAfterSheetClose } from '@/components/ui/sheet';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, TAB_ROW_H } from '@/constants/theme';
import { C } from '@/data/meet';
import { devClubRole } from '@/lib/dev-profile';
import { sfx } from '@/lib/feedback';
import { joinDots } from '@/lib/join-dots';
import { seeAt, SEE } from '@/lib/see';
import { useMe } from '@/state/me';

type Tab = 'home' | 'board' | 'photo' | 'chat';
const TABS: [Tab, string][] = [
  ['home', '홈'],
  ['board', '게시판'],
  ['photo', '사진첩'],
  ['chat', '채팅'],
];

/**
 * 동아리 상세 (docs/pages/04-lounge.md '동아리 상세 탭' · '정기 모임' — 프로토타입 lgClubDetail).
 * 탭: 홈(누구나) · 게시판 · 사진첩 · 채팅(멤버 — 가입 전엔 흐린 미리보기). 탭은 위에 닿으면 위 막대 바로 아래에 붙고, 탭을 누르면 그 자리로 올라가요.
 * 아래 고정: 찜 + 가입 신청하기 ('최근 30일 동안 N명이 가입했어요' 줄은 2026-12-07 사용자 요청으로 뺐어요) (신청했으면 '가입 신청 중' — 누르면 취소, 가입했으면 '모임 멤버'). 채팅 탭에서는 그 자리에 메시지 입력 줄.
 * 가입은 신청제예요 (2026-11-30): 신청 → 호스트가 관리 › 가입 신청에서 승인 · 거절. 거절 · 내보내진 사람은 '다시 신청하기'. 호스트는 위 줄에 '가입 신청 n명'.
 * 서버 동아리(가짜 서버 아님)면 전부 서버(/app/api/v2/clubs/{id} · /members · /board-posts · /meetings · /photos · /chat-messages — api/use-club-detail),
 * 기기 동아리(예시 · 기기에서 만든 것)는 지금처럼 기기 상태(meet-store)로 그려요.
 * 기기 동아리(예시 · 가짜 서버)도 같은 흐름이에요: 신청하면 기기에 'ask', 내 동아리엔 예시 신청이 와 있어요. 코호스트는 없어요 (2026-12-02).
 * 호스트 넘기기(서버 동아리만): 요청을 받은 사람은 아래 버튼이 '호스트 요청 확인'으로 바뀌고 수락 · 거절해요 (club-handover).
 */
export default function ClubDetail() {
  // 개발용 ?as=host, 또는 마이 '개발 · 사람'의 동아리 역할(lib/dev-profile devClubRole): 호스트 · 멤버로 보기
  const { id, as } = useLocalSearchParams<{ id: string; as?: string }>();
  const key = String(id);
  // 기기에 있는 동아리(예시 · 내가 만든 것)는 그대로, 아니면 서버 첫머리(GET /clubs/{id}) — 탭 안 내용(게시판 · 사진첩 · 채팅 · 정기 모임)도 서버 동아리면 서버 값이에요 (api/use-club-detail)
  const detail = useClubDetail(key);
  const c = detail.club;
  const me = useMe();
  const st = useMeetStore((s) => s.club[key]);
  // 찜: 서버 동아리면 PUT · DELETE /clubs/{id}/save, 기기 동아리면 기기에 (api/use-my-activity useMeetSave)
  const heart = useMeetSave('CLUB', key, detail.isServer);
  const greet = useMeetStore((s) => s.greet[key] ?? '');
  const att = useMeetStore((s) => s.att);
  const clubs = useAllClubs();
  const [tab, setTab] = useState<Tab>('home');
  const [join, setJoin] = useState(false);
  const [leave, setLeave] = useState(false);
  const [sid, setSid] = useState<string | null>(null);
  const [manage, setManage] = useState(false);
  const [apply, setApply] = useState(false);
  const [newSess, setNewSess] = useState(false);
  const [answer, setAnswer] = useState(false);
  const [editSess, setEditSess] = useState<ServerSession | Session | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const made = useMeetStore((s) => s.sched[key]);
  // 서버 동아리 (가짜 서버면 서버 동아리가 없어요 — 예시 동아리는 기기 데이터)
  const remote = detail.isServer && !apiConfig.useMock;
  const srvMembers = useClubMembers(key, remote);
  const srvSessions = useClubSessions(key, remote);
  // 같은 카테고리 추천: 서버 동아리는 서버 목록에서, 기기 동아리는 예시 목록에서
  const similar = useSimilarClubs(c, remote);
  const leaveClub = useLeaveClub(key);
  const delMeeting = useDeleteClubMeeting(key);
  // 호스트: 기다리는 가입 신청 (운영 중인 내 동아리 · 개발용 호스트로 보기면 기기 동아리의 예시 신청)
  const devHost = __DEV__ && !remote && (as === 'host' || devClubRole === 'host');
  const pendingJoins = usePendingJoins(key, !!c && (!!c.mine || devHost) && clubLive(c), remote);

  if (!c) return <DetailStateFrame>{detail.isPending ? <LoadingState /> : detail.notFound ? <EmptyState title="동아리를 찾을 수 없어요" /> : <ErrorState onRetry={detail.refetch} />}</DetailStateFrame>;
  // 가입한 멤버인지 (서버 동아리는 서버 관계 · 기기 동아리는 호스트가 승인하면 'in' · 개발용 동아리 역할을 골랐으면 가입한 사람으로 봐요)
  const joined = st === 'in' || c.viewer === 'MEMBER' || (__DEV__ && devClubRole !== 'auto');
  // 서버 동아리 멤버 수는 서버 값 그대로
  const cur = c.viewer ? c.n : c.n + (joined ? 1 : 0);
  const meArg = { name: me.name, branch: me.branch };
  // 나와 이 동아리 — 서버 동아리는 서버 viewerRole, 기기 동아리는 기기 상태 (신청하면 'ask', 승인되면 'in')
  const rel = remote ? c.viewer ?? 'NONE' : st === 'ask' ? 'PENDING' : 'NONE';
  // 가입 신청 중 (호스트 승인 대기) · 거절됐거나 내보내져서 다시 신청할 수 있어요
  const pending = !joined && rel === 'PENDING';
  const again = !joined && (rel === 'REJECTED' || rel === 'KICKED');
  const members = remote ? srvMembers.members : membersOf(c, cur, joined || !!c.mine, greet, meArg, true);
  const x = clubX(c);
  const cat = clubCat(c);
  const recs = remote ? similar : clubs.filter((q) => q.id !== c.id && q.cc === c.cc).slice(0, 3);
  const q = sid ? (remote ? srvSessions.all.find((s) => s.id === sid) : clubSessions(c, att, 12, 91, made).find((s) => s.id === sid)) ?? null : null;
  const devAs = __DEV__ ? (as === 'host' ? as : devClubRole) : 'auto';
  const devRole: ManageRole | null = devAs === 'host' ? 'host' : null;
  // 호스트는 운영 중인 동아리에서만 (검토 중 · 거절 · 닫힘이면 관리 권한이 없어요). 서버 동아리는 지금 방장(넘겨받았으면 나)
  const live = clubLive(c);
  // 서버 동아리는 서버가 정한 내 관계만 (방장 = 호스트)
  const role: ManageRole | null = !live ? null : remote ? (c.mine ? 'host' : null) : devRole ?? (devAs === 'member' ? null : c.mine || clubHost(c) === me.name ? 'host' : null);
  // 잠금 없이 보기: 멤버 · 호스트. 가입 안 한 사람만 게시판 · 사진첩 · 채팅이 잠겨요
  const inC = clubOpen(joined, role);

  // 가입 조건이 안 맞으면 가입하기를 막아요 (호스트 · 이미 가입한 사람은 상관없어요)
  const block = role || joined || inC || pending ? null : joinBlock(c.cond, me);
  const nReq = role === 'host' ? pendingJoins.rows.length : 0;
  // 내가 받은 호스트 넘기기 요청 (서버 동아리)
  const askedHost = remote && live && c.handover?.toMe ? c.handover : null;

  const btn = role ? (
    <MainBtn label="관리" variant="pu" onPress={() => setManage(true)} />
  ) : c.closed ? (
    <MainBtn label="닫힌 동아리예요" variant="off" />
  ) : c.mine && (c.wait || c.rejected) ? (
    <MainBtn label={c.rejected ? '거절됐어요 · 이유 보기' : '매니저 검토 중 · 신청 보기'} variant="wh" onPress={() => setApply(true)} />
  ) : askedHost ? (
    <MainBtn label="호스트 요청 확인" variant="pu" onPress={() => setAnswer(true)} />
  ) : leaveClub.isPending ? (
    // 나가기 · 신청 취소를 보내는 동안은 버튼을 끄고 하는 중으로 (두 번 보내지 않게)
    <MainBtn label={pending ? '취소하는 중…' : '나가는 중…'} variant="off" />
  ) : pending ? (
    <MainBtn label="가입 신청 중" variant="on" onPress={() => setLeave(true)} />
  ) : joined ? (
    <MainBtn label="모임 멤버" variant="done" onPress={() => setLeave(true)} />
  ) : block ? (
    <MainBtn label="가입 조건이 안 맞아요" variant="off" />
  ) : (
    <MainBtn label={again ? '다시 신청하기' : '가입 신청하기'} variant="pu" onPress={() => guardMember(() => setJoin(true), '동아리에 가입하려면')} />
  );

  const tabs = (
    <View style={styles.tabs} accessibilityRole="tablist">
      {TABS.map(([k, l]) => (
        <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, tab === k && styles.tabOn]}>
          {/* 채팅: 안 읽은 메시지 수를 글자 오른쪽 위에 (탭 너비 · 밑줄 자리는 그대로) */}
          <View>
            <PText style={[styles.tabT, tab === k && styles.tabTOn]}>{l}</PText>
            {k === 'chat' && remote && inC && tab !== 'chat' ? <ChatUnreadBadge clubId={c.id} /> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );

  const body =
    tab === 'home' ? (
      <ClubHome c={c} inC={inC} block={block} sessions={remote ? srvSessions : undefined} membersPending={remote && srvMembers.isPending} onNewSession={role ? () => setNewSess(true) : undefined} members={members} recs={recs} myBranch={me.branch} onSession={(s) => setSid(s.id)} />
    ) : tab === 'board' ? (
      <ClubBoard c={c} inC={inC} myName={me.name} isHost={role === 'host'} server={remote} />
    ) : tab === 'photo' ? (
      <ClubAlbum c={c} inC={inC} server={remote} />
    ) : (
      <ClubChat c={c} inC={inC} joined={joined} myName={me.name} docked server={remote} live={tab === 'chat'} />
    );
  // 채팅 탭(잠금 없이 볼 때): 아래 가입 바 대신 입력 줄을 화면 맨 아래에 붙여요 (키보드가 오면 바로 위로)
  const dock = tab === 'chat' && inC ? <ClubChatInput c={c} joined={joined} myName={me.name} server={remote} /> : undefined;

  return (
    <>
      <DetailFrame
        id={c.id}
        club
        posters={c.posters}
        card={c.card}
        title={c.name}
        heading={c.name}
        kicker={
          <>
            <Icon name="flag" size={13} color={C.pu} strokeWidth={2.6} />
            <PText style={styles.kick}>{joinDots('동아리', cat?.[1])}</PText>
          </>
        }
        sub={
          <PText style={styles.meta}>
            {/* 빈 조각은 빼고 이어요 — 최근 대화가 없으면 끝에 ' ·' 가 남았어요 (2026-12-08) */}
            {joinDots(c.br, c.reg, `멤버 ${cur}명`)}
            {x.act ? (
              <>
                {' · '}
                <PText style={styles.metaEm}>{x.act}</PText>
              </>
            ) : null}
          </PText>
        }
        tabs={tabs}
        tabKey={tab}
        tabBody={body}
        dock={dock}
        ctaNote={
          c.closed ? (
            <PText style={styles.j30}>{c.closed.by === 'admin' ? '활동이 없어 관리자가 닫았어요' : '호스트가 닫은 동아리예요'}</PText>
          ) : askedHost ? (
            <PText style={styles.j30}>
              <PText style={styles.j30B}>{askedHost.fromName}님</PText>이 호스트를 맡아 달래요{handoverUntil(askedHost.expiresAt) ? ` · ${handoverUntil(askedHost.expiresAt)}까지` : ''}
            </PText>
          ) : nReq ? (
            <PText style={styles.j30}>
              가입 신청 <PText style={styles.j30B}>{nReq}명</PText> · 관리에서 승인해요
            </PText>
          ) : pending ? (
            <PText style={styles.j30}>호스트가 확인하면 알려 드려요</PText>
          ) : again ? (
            <PText style={styles.j30}>{rel === 'KICKED' ? '호스트가 동아리에서 내보냈어요' : '가입 신청이 거절됐어요'}</PText>
          ) : c.mine && c.wait ? (
            <PText style={styles.j30}>승인되면 지도에 보여요</PText>
          ) : block ? (
            <PText style={styles.j30}>{block}</PText>
          ) : null
        }
        cta={
          <>
            <SaveBtn
              on={heart.on}
              onPress={() => {
                sfx('toggle');
                if (heart.toggle((err) => showToast(apiErrorMessage(err)))) showToast('저장했어요', seeAt(SEE.savedMeets));
                else showToast('저장을 취소했어요');
              }}
            />
            {btn}
          </>
        }>
        {null}
      </DetailFrame>

      <ClubJoin c={c} open={join} onClose={() => setJoin(false)} server={remote} />
      {askedHost ? <ClubHandoverAnswer c={c} open={answer} onClose={() => setAnswer(false)} /> : null}
      {c.mine ? <ClubApplySheet c={c} open={apply} onClose={() => setApply(false)} /> : null}
      {role ? (
        <ClubManage
          c={c}
          role={role}
          open={manage}
          onClose={() => setManage(false)}
          members={members}
          server={remote}
          pendingJoins={pendingJoins}
          onNewSession={() => {
            setManage(false);
            runAfterSheetClose(() => setNewSess(true));
          }}
        />
      ) : null}
      {role ? <SessionNewSheet c={c} open={newSess} onClose={() => setNewSess(false)} server={remote} /> : null}
      {role && editSess ? (
        <SessionNewSheet
          key={editSess.id}
          c={c}
          open={editOpen}
          onClose={() => setEditOpen(false)}
          onClosed={() => setEditSess(null)}
          server={remote}
          edit={editSess}
        />
      ) : null}
      <AskSheet
        open={leave}
        onClose={() => setLeave(false)}
        title={pending ? '가입 신청을 취소할까요?' : '동아리에서 나갈까요?'}
        desc={
          pending
            ? '취소하면 호스트에게 간 신청이 사라져요. 언제든 다시 신청할 수 있어요.'
            : remote
              ? '나가면 게시판 · 사진첩 · 채팅을 볼 수 없어요. 참석하기로 한 정기 모임은 취소되지 않으니, 안 갈 모임은 나가기 전에 참석을 취소해 주세요.'
              : '나가면 게시판 · 사진첩 · 채팅을 볼 수 없고, 참석하기로 한 정기 모임도 함께 취소돼요.'
        }
        button={pending ? '신청 취소' : '나가기'}
        onConfirm={() => {
          setLeave(false);
          if (leaveClub.isPending) return;
          if (!remote) {
            setClubState(c.id, null);
            showToast(pending ? '가입 신청을 취소했어요' : '동아리에서 나왔어요');
            return;
          }
          leaveClub.mutate(undefined, {
            onSuccess: () => showToast(pending ? '가입 신청을 취소했어요' : '동아리에서 나왔어요'),
            onError: (e) => showToast(apiErrorMessage(e)),
          });
        }}
      />
      <SessionSheet
        c={c}
        q={q}
        inC={inC}
        all={members}
        me={meArg}
        server={remote ? (q as ServerSession | null) : null}
        onClose={() => setSid(null)}
        onEdit={
          role && q?.made
            ? () => {
                setSid(null);
                // 회차 시트는 q 가 비면 바로 사라져서(닫힘 신호 없음) 곧장 열어요
                setEditSess(q);
                setEditOpen(true);
              }
            : undefined
        }
        onCancel={
          role && q?.made
            ? () => {
                const id = q.id;
                setSid(null);
                if (delMeeting.isPending) return;
                if (!remote) {
                  removeSched(c.id, id);
                  showToast('일정을 취소했어요 · 참석하기로 한 멤버에게 알렸어요');
                  return;
                }
                delMeeting.mutate((q as ServerSession).meetingId, {
                  onSuccess: () => showToast('일정을 취소했어요 · 참석하기로 한 멤버에게 알렸어요'),
                  onError: (e) => showToast(apiErrorMessage(e)),
                });
              }
            : undefined
        }
        onJoinClub={() => {
          setSid(null);
          if (block) showToast(block);
          else guardMember(() => setJoin(true), '동아리에 가입하려면');
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  kick: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 19, color: Colors.purple },
  meta: { marginTop: 6, fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  metaEm: { fontFamily: Font.body900, fontSize: 13, color: C.pk },
  // 챌린지 상세 탭 줄과 같아요 (좌우 끝까지 · 아래 선 1.5). 위 여백은 상세 틀이 줘요 — 탭에 margin 을 주면 위에 붙을 때 띠가 생겨요
  tabs: { flexDirection: 'row', paddingHorizontal: 16, borderBottomWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.cream },
  tab: { flex: 1, height: TAB_ROW_H, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderColor: 'transparent', marginBottom: -1.5 },
  tabOn: { borderColor: Colors.ink },
  tabT: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 20, color: Colors.inkSub },
  tabTOn: { fontFamily: Font.body900, color: Colors.ink },
  j30: { textAlign: 'center', marginBottom: 8, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  j30B: { fontFamily: Font.body900, fontSize: 12.5, color: Colors.ink },
});
