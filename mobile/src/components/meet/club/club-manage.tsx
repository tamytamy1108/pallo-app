import { router } from '@/lib/router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useApproveClubJoin, useCancelHostHandover, useClubMembers, useCloseClub, useCreateClubPost, useKickClubMember, useRejectClubJoin, useRequestHostHandover, type PendingJoin } from '@/api/use-club-detail';

import { openProfileFromSheet } from '@/components/common/profile-tap';
import { SheetButton, SheetButtons, SheetDesc, SheetNote, SheetOptions, type SheetOption } from '@/components/common/sheet-parts';
import { GrowInput } from '@/components/ui/grow-input';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { showToast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { Font } from '@/constants/fonts';
import type { Club } from '@/data/meet';

import { closeMyClub, dropClubReq } from '../meet-store';
import type { Member } from '../model';

/**
 * 동아리 '관리' 시트 (docs/pages/10-roles.md 5장 · 관리 항목 자세히).
 * 지금 앱의 메뉴 시트 부품(SheetOptions · SheetButton · 토스트)만 써요. 단계별로 같은 시트 안에서 넘어가요.
 * 호스트만 열어요 (코호스트는 없어요 — 2026-12-02 결정).
 * 가입 신청 (2026-11-30): 목록 → 한 명 누르면 프로필 · [거절] [승인]. 거절은 이유를 골라요 (신청자에게 알림으로 가요). 승인 · 거절은 호스트만 (서버도 방장만).
 *   서버 동아리는 서버로, 기기 동아리는 기기 예시 신청(meet-store creq)으로 같은 흐름이에요.
 * 관리 시트는 운영 중인 동아리에서만 열려요 (관리자 승인 뒤 · 닫히기 전). 호스트는 내가 만든 동아리만.
 * server(서버 동아리 — api/use-club-detail): 멤버 목록 · 가입 신청 승인 · 거절 · 멤버 내보내기 · 공지(게시판 공지 글)를 서버로 해요.
 *   서버 가입은 방장 승인제라 '가입 신청' 메뉴가 있어요.
 *   호스트 넘기기(POST · DELETE /host-handover, 2026-12-02): 멤버 한 명에게 요청 → 받는 사람이 7일 안에 수락하면 넘어가고 나는 멤버가 돼요.
 *   걸린 요청이 있으면 '요청 중'과 [요청 취소]가 보여요. 다른 사람에게 다시 보내면 이전 요청은 서버가 거둬요. 여러 번 넘길 수 있어요.
 *   기기 예시 동아리엔 넘기기가 없어요 (서버 없이 흉내 내지 않아요).
 *   동아리 닫기(POST /close, 2026-12-02): 멤버에게 알림이 가고, 닫히면 방장 말고는 게시판 · 사진 · 채팅을 볼 수 없어요(열람 유예 없음).
 *   '소개 · 사진 · 장소 · 시간 수정하기'는 동아리 고치기 화면(club/new?manage=)을 열어요 — 이름 · 카테고리 · 지점은 잠겨요.
 *   기기 예시 동아리는 고치기 화면이 없어 안내만 떠요. 고쳐도 멤버 알림은 없어요(2026-12-02 결정).
 */
export type ManageRole = 'host';

type Stage =
  | { k: 'menu' }
  | { k: 'members' }
  | { k: 'meet' }
  | { k: 'notice' }
  | { k: 'handover' }
  | { k: 'close' }
  | { k: 'requests' }
  | { k: 'decide'; r: PendingJoin }
  | { k: 'reject'; r: PendingJoin }
  | { k: 'kick' }
  | { k: 'kickWhy'; id: number; name: string };

const opt = (key: string, label: string, sub?: string, bad?: boolean): SheetOption => ({ key, label, sub, bad });

/** 거절 이유 (고른 글이 그대로 신청자에게 가요) · '직접 쓰기'는 적은 글 */
const REJECT_REASONS = ['정원이 찼어요', '가입 조건이 안 맞아요', '모임 분위기와 맞지 않아요'];
const OWN = '직접 쓰기';

/** '2026-11-30T…' → '11월 30일 신청' (기기 예시 신청은 날짜가 없어요) */
const askedOn = (at: string | null) => {
  const d = at ? new Date(at) : null;
  return d && !Number.isNaN(d.getTime()) ? `${d.getMonth() + 1}월 ${d.getDate()}일 신청` : '가입 신청';
};

/** 기다리는 가입 신청 (api/use-club-detail usePendingJoins — 상세 화면이 받아서 넘겨요) */
type PendingJoins = { rows: PendingJoin[]; isPending: boolean; isError: boolean; refetch: () => void };

export function ClubManage({
  c,
  role,
  open,
  onClose,
  members,
  onNewSession,
  server = false,
  pendingJoins,
}: {
  c: Club;
  role: ManageRole;
  open: boolean;
  onClose: () => void;
  members: Member[];
  /** 정기 모임 일정 → 일정 만들기 시트 */
  onNewSession: () => void;
  server?: boolean;
  pendingJoins: PendingJoins;
}) {
  const [stage, setStage] = useState<Stage>({ k: 'menu' });
  const [why, setWhy] = useState('');
  const [reason, setReason] = useState<string | null>(null);
  const srvMembers = useClubMembers(c.id, server);
  const approve = useApproveClubJoin(c.id);
  const reject = useRejectClubJoin(c.id);
  const kick = useKickClubMember(c.id);
  const closeClub = useCloseClub(c.id);
  const notice = useCreateClubPost(c.id);
  const handover = useRequestHostHandover(c.id);
  const cancelHandover = useCancelHostHandover(c.id);
  const onErr = (e: unknown) => showToast(apiErrorMessage(e));
  const reqs = pendingJoins.rows;
  // 승인 · 거절: 서버 동아리는 서버로, 기기 동아리는 기기 예시 신청에서 빼요
  const decide = (r: PendingJoin, ok: boolean, text = '') => {
    const done = () => {
      go({ k: 'requests' });
      showToast(ok ? `${r.name}님이 ${c.name}에 가입했어요 · 알림을 보냈어요` : `${r.name}님의 신청을 거절했어요`);
    };
    if (!server) {
      dropClubReq(c.id, r.name);
      return done();
    }
    if (ok) approve.mutate(r.id, { onSuccess: done, onError: onErr });
    else reject.mutate({ membershipId: r.id, reason: text }, { onSuccess: done, onError: onErr });
  };
  const [wasOpen, setWasOpen] = useState(open);
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [pin, setPin] = useState(true);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setStage({ k: 'menu' });
  }
  const go = (s: Stage) => {
    setPick(null);
    setWhy('');
    setReason(null);
    setStage(s);
  };
  const back = (to: Stage = { k: 'menu' }) => <SheetButton label="뒤로" tone="white" size="inline" sound="back" onPress={() => go(to)} />;

  // 호스트 줄: 예시 호스트('호스트') · 내가 연 동아리의 나('호스트 · 나') · 관리 시트를 연 나(호스트)
  const isHost = (m: Member) => !!m.t?.startsWith('호스트') || !!m.me;
  // 걸려 있는 호스트 넘기기 요청 (서버 동아리 · 내가 보낸 것)
  const pendingTo = server && c.handover && !c.handover.toMe ? c.handover : null;
  // 서버 멤버를 처음 받는 동안은 '멤버 0명' · '다른 멤버가 없어요' 대신 회색 칸
  const membersLoading = server && srvMembers.isPending;
  const membersSkeleton = (
    <SkeletonGroup testID="skeleton-club-members">
      <Bone style={styles.listBone} />
    </SkeletonGroup>
  );
  const noOthers = membersLoading ? membersSkeleton : <SheetNote>아직 다른 멤버가 없어요. 멤버가 가입하면 여기서 고를 수 있어요.</SheetNote>;
  const membersSub = membersLoading ? '누르면 프로필' : `멤버 ${members.length}명 · 누르면 프로필`;

  if (stage.k === 'members') {
    // 호스트 → 멤버 순서 (나도 넣어요)
    const list = [...members].sort((a, b) => Number(!isHost(a)) - Number(!isHost(b)));
    const tag = (m: Member) => (isHost(m) ? ' · 호스트' : '');
    return (
      <Sheet open={open} onClose={onClose} title={membersLoading ? '멤버' : `멤버 ${members.length}명`} label="멤버 목록" scrollKey="members">
        <SheetDesc>멤버를 누르면 프로필이 열려요.</SheetDesc>
        {/* 줄 key 는 순서 번호 — 닉네임은 겹칠 수 있고, 프로필은 회원 code 로 열어요 (실서버는 이름으로 못 찾아요) */}
        {membersLoading ? (
          membersSkeleton
        ) : (
          <SheetOptions
            items={list.map((m, i) => opt(String(i), m.me ? `${m.n} (나)` : m.n, `${m.b}${tag(m)}`))}
            onPick={(k) => {
              const m = list[Number(k)];
              if (m) openProfileFromSheet({ name: m.n, code: m.code, me: m.me || undefined }, onClose);
            }}
          />
        )}
        {back()}
      </Sheet>
    );
  }

  if (stage.k === 'requests') {
    return (
      <Sheet open={open} onClose={onClose} title={`가입 신청 ${reqs.length}명`} label="가입 신청" scrollKey="requests">
        <SheetDesc>누르면 승인하거나 거절해요. 승인하면 바로 멤버가 되고, 신청한 사람에게 알림이 가요.</SheetDesc>
        {pendingJoins.isPending ? (
          <SheetNote>신청을 불러오고 있어요.</SheetNote>
        ) : pendingJoins.isError ? (
          <SheetOptions items={[opt('retry', '신청 목록을 불러오지 못했어요', '누르면 다시 불러와요')]} onPick={pendingJoins.refetch} />
        ) : reqs.length ? (
          <SheetOptions
            items={reqs.map((r) => opt(String(r.id), r.name, askedOn(r.at)))}
            onPick={(k) => {
              const r = reqs.find((x) => String(x.id) === k);
              if (r) go({ k: 'decide', r });
            }}
          />
        ) : (
          <SheetNote>기다리는 가입 신청이 없어요.</SheetNote>
        )}
        {back()}
      </Sheet>
    );
  }

  if (stage.k === 'decide') {
    const { r } = stage;
    const busy = approve.isPending || reject.isPending;
    return (
      <Sheet open={open} onClose={onClose} title={`${r.name}님의 가입 신청`} label={`${r.name} 가입 신청`} scrollKey={`ap-${r.id}`}>
        <SheetDesc>{askedOn(r.at)}</SheetDesc>
        <SheetOptions items={[opt('profile', `${r.name} 프로필 보기`)]} onPick={() => openProfileFromSheet(r.code, onClose)} />
        <SheetButtons>
          <SheetButton label="거절" tone="white" size="pair" style={styles.flex} disabled={busy} onPress={() => go({ k: 'reject', r })} />
          <SheetButton label={approve.isPending ? '승인하는 중…' : '승인'} tone="purple" size="pair" style={styles.flex} disabled={busy} onPress={() => decide(r, true)} />
        </SheetButtons>
        {back({ k: 'requests' })}
      </Sheet>
    );
  }

  if (stage.k === 'reject') {
    const { r } = stage;
    const text = reason === OWN ? why.trim() : reason ?? '';
    return (
      <Sheet open={open} onClose={onClose} title="왜 거절하나요?" label="가입 거절" scrollKey={`rj-${r.id}`}>
        <SheetDesc>고른 이유가 {r.name}님에게 알림으로 가요.</SheetDesc>
        <SheetOptions radio items={[...REJECT_REASONS, OWN].map((x) => opt(x, x))} selected={reason} onPick={setReason} />
        {reason === OWN ? <GrowInput value={why} onChangeText={setWhy} placeholder="거절 이유를 적어 주세요" placeholderTextColor="#9B94A6" maxLength={500} style={styles.input} accessibilityLabel="거절 이유" /> : null}
        <SheetButton label={reject.isPending ? '거절하는 중…' : '거절하기'} tone="bad" size="inline" disabled={!text || reject.isPending} onPress={() => decide(r, false, text)} />
        {back({ k: 'decide', r })}
      </Sheet>
    );
  }

  if (stage.k === 'kick') {
    const rows = srvMembers.rows.filter((r) => !r.host);
    return (
      <Sheet open={open} onClose={onClose} title="멤버 내보내기" label="멤버 내보내기" scrollKey="kick">
        <SheetDesc>내보낼 멤버를 골라요. 내보내면 그 멤버에게 이유와 함께 알림이 가요.</SheetDesc>
        {rows.length ? <SheetOptions items={rows.map((r) => opt(String(r.membershipId), r.name))} onPick={(k) => go({ k: 'kickWhy', id: Number(k), name: rows.find((r) => String(r.membershipId) === k)?.name ?? '' })} /> : noOthers}
        {back()}
      </Sheet>
    );
  }

  if (stage.k === 'kickWhy') {
    const { id, name } = stage;
    return (
      <Sheet open={open} onClose={onClose} title={`${name}님을 내보낼까요?`} label="멤버 내보내기" scrollKey="kickWhy">
        <GrowInput value={why} onChangeText={setWhy} placeholder="이유를 적어 주세요 · 내보내는 멤버에게 보여요" placeholderTextColor="#9B94A6" maxLength={500} style={styles.input} accessibilityLabel="내보내는 이유" />
        <SheetButton
          label="내보내기"
          tone="bad"
          size="inline"
          disabled={!why.trim() || kick.isPending}
          onPress={() =>
            kick.mutate(
              { membershipId: id, reason: why.trim() },
              {
                onSuccess: () => {
                  showToast(`${name}님을 내보냈어요`);
                  go({ k: 'menu' });
                },
                onError: onErr,
              },
            )
          }
        />
        {back({ k: 'kick' })}
      </Sheet>
    );
  }

  if (stage.k === 'meet') {
    return (
      <Sheet open={open} onClose={onClose} title="공지 · 정기 모임 · 참석 확인" label="모임 운영" scrollKey="meet">
        <SheetOptions
          items={[opt('notice', '공지 쓰기', '게시판 공지 + 채팅방 위 고정 · 멤버 모두에게 알림'), opt('when', '정기 모임 일정 만들기', '날짜 · 시간 · 주제 · 인원 · 장소 · 멤버 모두에게 알림'), opt('check', '참석 확인', '지난 회차에 누가 왔는지 · 호스트 점수 ★에 쓰여요')]}
          onPick={(k) => (k === 'notice' ? go({ k: 'notice' }) : k === 'when' ? onNewSession() : showToast('참석 확인 화면은 다음에 붙여요'))}
        />
        {back()}
      </Sheet>
    );
  }

  if (stage.k === 'notice') {
    return (
      <Sheet open={open} onClose={onClose} title="공지 쓰기" label="공지 쓰기" scrollKey="notice">
        <GrowInput value={note} onChangeText={setNote} placeholder="멤버들에게 알릴 내용을 적어요" placeholderTextColor="#9B94A6" maxLength={300} style={styles.input} accessibilityLabel="공지 내용" />
        {/* 켜짐 · 꺼짐 글은 빼요 — 고른 표시가 이미 보여 주고, '꺼짐'은 알아보기 어려웠어요 (사용자 2026-11-30) */}
        <SheetOptions radio items={[opt('pin', server ? '게시판 맨 위에 고정 (필독)' : '채팅방 위에 고정')]} selected={pin ? 'pin' : null} onPick={() => setPin((p) => !p)} />
        <SheetButton
          label="올리기"
          tone="purple"
          size="inline"
          disabled={!note.trim() || notice.isPending}
          onPress={() => {
            if (server) {
              // 서버: 게시판 공지 글로 올려요 (고정을 켜면 필독 — 맨 위). 멤버 알림은 아직 없어요
              const t = note.trim();
              notice.mutate(
                { k: 'note', title: t.split('\n')[0].slice(0, 50), content: t, pinned: pin },
                {
                  onSuccess: () => {
                    setNote('');
                    go({ k: 'menu' });
                    showToast('공지를 올렸어요 · 게시판에서 볼 수 있어요');
                  },
                  onError: onErr,
                },
              );
              return;
            }
            setNote('');
            go({ k: 'menu' });
            showToast('공지를 올렸어요 · 멤버 모두에게 알림을 보냈어요');
          }}
        />
        {back({ k: 'meet' })}
      </Sheet>
    );
  }

  if (stage.k === 'handover') {
    // 넘겨받을 수 있는 사람: 승인된 멤버 (나 · 지금 요청을 받은 사람 빼고)
    const rows = srvMembers.rows.filter((r) => !r.host && r.code !== pendingTo?.toCode);
    const until = pendingTo ? new Date(pendingTo.expiresAt) : null;
    const busy = handover.isPending || cancelHandover.isPending;
    return (
      <Sheet open={open} onClose={onClose} title={pendingTo ? '호스트 요청 중' : '누구에게 넘길까요?'} label="호스트 넘기기" scrollKey="handover">
        <SheetDesc>받는 사람이 7일 안에 수락하면 넘어가요. 넘기면 나는 멤버가 되고, 관리는 새 호스트가 해요.</SheetDesc>
        {pendingTo ? (
          <>
            <SheetNote>
              {pendingTo.toName}님에게 요청을 보냈어요{until && !Number.isNaN(until.getTime()) ? ` · ${until.getMonth() + 1}월 ${until.getDate()}일까지 답을 기다려요` : ''}
            </SheetNote>
            <SheetButton
              label={cancelHandover.isPending ? '취소하는 중…' : '요청 취소'}
              tone="white"
              size="inline"
              disabled={busy}
              onPress={() =>
                cancelHandover.mutate(undefined, {
                  onSuccess: () => {
                    go({ k: 'menu' });
                    showToast(`${pendingTo.toName}님에게 보낸 호스트 요청을 취소했어요`);
                  },
                  onError: onErr,
                })
              }
            />
          </>
        ) : null}
        {rows.length ? (
          <SheetOptions radio items={rows.map((r) => opt(String(r.membershipId), r.name))} selected={pick} onPick={setPick} />
        ) : pendingTo ? null : (
          noOthers
        )}
        {rows.length ? (
          <SheetButton
            label={handover.isPending ? '보내는 중…' : pendingTo ? '이 사람에게 다시 보내기' : '넘기기 요청 보내기'}
            tone="bad"
            size="inline"
            disabled={!pick || busy}
            onPress={() => {
              const to = rows.find((r) => String(r.membershipId) === pick);
              if (!to) return;
              handover.mutate(to.membershipId, {
                onSuccess: () => {
                  onClose();
                  showToast(`${to.name}님에게 호스트 요청을 보냈어요 · 수락하면 넘어가요`);
                },
                onError: onErr,
              });
            }}
          />
        ) : null}
        {back()}
      </Sheet>
    );
  }

  if (stage.k === 'close') {
    return (
      <Sheet open={open} onClose={onClose} title={`${c.name}을 닫을까요?`} label="동아리 닫기" scrollKey="close">
        <SheetDesc>멤버 {Math.max(members.length - 1, 0)}명에게 알림이 가요. 닫으면 멤버는 게시판 · 사진 · 채팅과 다가오는 정기 모임을 더 볼 수 없어요. 다시 열 수 없어요.</SheetDesc>
        <SheetButtons>
          <SheetButton label="취소" tone="white" size="pair" style={styles.flex} sound="back" onPress={() => go({ k: 'menu' })} />
          <SheetButton
            label={closeClub.isPending ? '닫는 중…' : '닫기'}
            tone="bad"
            size="pair" style={styles.flex}
            disabled={closeClub.isPending}
            onPress={() => {
              if (server) {
                closeClub.mutate(undefined, {
                  onSuccess: () => {
                    onClose();
                    showToast('동아리를 닫았어요 · 멤버 모두에게 알림을 보냈어요');
                  },
                  onError: onErr,
                });
                return;
              }
              onClose();
              // 내가 만든 동아리면 정말 닫혀요 → 호스트 권한이 같이 없어지고 기록만 남아요
              if (c.mine) closeMyClub(c.id, 'host');
              showToast('동아리를 닫았어요 · 멤버 모두에게 알림을 보냈어요');
            }}
          />
        </SheetButtons>
      </Sheet>
    );
  }

  const handoverSub = pendingTo ? `${pendingTo.toName}님에게 요청 중 · 수락을 기다려요` : '멤버 중 한 명에게 넘겨요 · 여러 번 넘길 수 있어요';
  const menu: (SheetOption & { to: Stage })[] = server
    ? [
        { ...opt('members', '멤버 목록', membersSub), to: { k: 'members' } },
        { ...opt('requests', '가입 신청', reqs.length ? `${reqs.length}명 기다려요 · 승인하면 바로 멤버` : '기다리는 신청이 없어요'), to: { k: 'requests' } },
        { ...opt('edit', '소개 · 사진 · 장소 · 시간 수정하기', '이름 · 카테고리 · 지점은 그대로예요'), to: { k: 'menu' } },
        { ...opt('meet', '공지 · 정기 모임 · 참석 확인', '공지는 게시판 공지 글로 올라가요'), to: { k: 'meet' } },
        { ...opt('kick', '멤버 내보내기', '이유와 함께 알림이 가요', true), to: { k: 'kick' } },
        { ...opt('handover', '호스트 넘기기', handoverSub, true), to: { k: 'handover' } },
        { ...opt('close', '동아리 닫기', '모든 멤버에게 알림이 가요', true), to: { k: 'close' } },
      ]
    : [
        { ...opt('requests', '가입 신청', reqs.length ? `${reqs.length}명 기다려요 · 승인하면 바로 멤버` : '기다리는 신청이 없어요'), to: { k: 'requests' } },
        { ...opt('members', '멤버 목록', membersSub), to: { k: 'members' } },
        { ...opt('edit', '소개 · 사진 · 장소 · 시간 수정하기', '이름 · 카테고리 · 지점은 그대로예요'), to: { k: 'menu' } },
        { ...opt('meet', '공지 · 정기 모임 · 참석 확인', '참석 확인은 호스트 점수 ★에 쓰여요'), to: { k: 'meet' } },
        { ...opt('close', '동아리 닫기', '모든 멤버에게 알림이 가요', true), to: { k: 'close' } },
      ];
  return (
    <Sheet open={open} onClose={onClose} title={`관리 · ${c.name}`} label="동아리 관리" scrollKey="menu">
      <SheetOptions
        items={menu}
        onPick={(k) => {
          const row = menu.find((r) => r.key === k);
          if (k === 'edit') {
            if (!server) return showToast('예시 동아리는 수정할 수 없어요');
            onClose();
            runAfterSheetClose(() => router.push(`/club/new?manage=${encodeURIComponent(c.id)}`));
          }
          else if (row) go(row.to);
        }}
      />
      <SheetButton label="닫기" tone="white" size="inline" sound="back" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // 멤버 목록 칸(SheetOptions) 세 줄 크기 — 줄 54 × 3
  listBone: { height: 162, borderRadius: 18 },
  // 여러 줄 글쓰기 칸은 앱 전체 같아요 (ui/field TextField multiline: 처음 110 · 둥글기 18)
  input: { minHeight: 110, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingHorizontal: 14, paddingVertical: 12, fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.ink },
});
