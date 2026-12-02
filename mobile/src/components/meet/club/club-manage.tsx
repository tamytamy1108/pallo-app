import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useApproveClubJoin, useClubMembers, useCreateClubPost, useKickClubMember, useRejectClubJoin, useSetClubCoHost, type PendingJoin } from '@/api/use-club-detail';

import { openProfileFromSheet } from '@/components/common/profile-tap';
import { SheetButton, SheetButtons, SheetDesc, SheetNote, SheetOptions, type SheetOption } from '@/components/common/sheet-parts';
import { GrowInput } from '@/components/ui/grow-input';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { showToast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { Font } from '@/constants/fonts';
import type { Club } from '@/data/meet';

import { closeMyClub, dropClubReq, setCohosts } from '../meet-store';
import type { Member } from '../model';

/**
 * 동아리 '관리' 시트 (docs/pages/10-roles.md 5장 · 관리 항목 자세히).
 * 지금 앱의 메뉴 시트 부품(SheetOptions · SheetButton · 토스트)만 써요. 단계별로 같은 시트 안에서 넘어가요.
 * 호스트 = 가입 신청 + 6가지, 코호스트 = 멤버 목록(보기만) · 공지 · 정기 모임 · 참석 확인 (2026-11-26).
 * 가입 신청 (2026-11-30): 목록 → 한 명 누르면 프로필 · [거절] [승인]. 거절은 이유를 골라요 (신청자에게 알림으로 가요). 승인 · 거절은 호스트만 (서버도 방장만).
 *   서버 동아리는 서버로, 기기 동아리는 기기 예시 신청(meet-store creq)으로 같은 흐름이에요.
 * 관리 시트는 운영 중인 동아리에서만 열려요 (관리자 승인 뒤 · 닫히기 전). 호스트는 내가 만든 동아리만.
 * server(서버 동아리 — api/use-club-detail): 멤버 목록 · 가입 신청 승인 · 거절 · 멤버 내보내기 · 공지(게시판 공지 글)를 서버로 해요.
 *   서버 가입은 방장 승인제라 '가입 신청' 메뉴가 있어요. 코호스트 정하기 · 빼기도 서버로 해요(POST · DELETE /members/{id}/co-host, 본인에게 알림).
 *   서버 코호스트는 멤버 목록 · 공지 · 정기 모임을 맡아요. 호스트 넘기기 · 동아리 닫기는 서버에 아직 없어 서버 동아리엔 안 보여요.
 *   '소개 · 사진 · 장소 · 시간 수정하기'는 동아리 고치기 화면(club/new?manage=)을 열어요 — 이름 · 카테고리 · 지점은 잠겨요.
 *   기기 예시 동아리는 고치기 화면이 없어 안내만 떠요. 고쳐도 멤버 알림은 없어요(2026-12-02 결정).
 */
export type ManageRole = 'host' | 'co';

type Stage =
  | { k: 'menu' }
  | { k: 'members' }
  | { k: 'cohost' }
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
  staff,
  onNewSession,
  server = false,
  pendingJoins,
}: {
  c: Club;
  role: ManageRole;
  open: boolean;
  onClose: () => void;
  members: Member[];
  staff: string[];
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
  const setCo = useSetClubCoHost(c.id);
  const notice = useCreateClubPost(c.id);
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

  const host = role === 'host';
  const co = staff;
  // 호스트 줄: 예시 호스트('호스트') · 내가 연 동아리의 나('호스트 · 나') · 관리 시트를 호스트로 연 나
  const isHost = (m: Member) => !!m.t?.startsWith('호스트') || (host && !!m.me);
  // 코호스트로 정하거나 호스트를 넘길 수 있는 멤버: 호스트(나)는 빼요
  const others = members.filter((m) => !isHost(m));
  const noOthers = <SheetNote>아직 다른 멤버가 없어요. 멤버가 가입하면 여기서 고를 수 있어요.</SheetNote>;

  if (stage.k === 'members') {
    // 호스트 → 코호스트 → 멤버 순서 (나도 넣어요)
    const rank = (m: Member) => (isHost(m) ? 0 : co.includes(m.n) ? 1 : 2);
    const list = [...members].sort((a, b) => rank(a) - rank(b));
    const tag = (m: Member) => (isHost(m) ? ' · 호스트' : co.includes(m.n) ? ' · 코호스트' : '');
    return (
      <Sheet open={open} onClose={onClose} title={`멤버 ${members.length}명`} label="멤버 목록" scrollKey="members">
        <SheetDesc>멤버를 누르면 프로필이 열려요.</SheetDesc>
        <SheetOptions items={list.map((m) => opt(m.n, m.me ? `${m.n} (나)` : m.n, `${m.b}${tag(m)}`))} onPick={(k) => openProfileFromSheet(k, onClose)} />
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

  if (stage.k === 'cohost') {
    return (
      <Sheet open={open} onClose={onClose} title={`코호스트 ${co.length}명`} label="코호스트 정하기" scrollKey="cohost">
        <SheetDesc>코호스트는 공지 · 정기 모임 · 참석 확인을 함께 맡아요. 누르면 정하거나 빼요.</SheetDesc>
        <SheetNote>{server ? '정하거나 빼면 그 멤버에게 알림이 가요.' : '정하거나 빼면 그 멤버와 지점 관리자에게 알림이 가요.'}</SheetNote>
        {others.length ? (
          <SheetOptions
            items={others.map((m) => opt(m.n, m.n, co.includes(m.n) ? '코호스트 · 누르면 빼요' : m.b))}
            onPick={(k) => {
              // 서버 동아리: 멤버십 id 로 정하거나 빼요 (서버가 본인에게 알려요)
              if (server) {
                const row = srvMembers.rows.find((r) => r.name === k && !r.host);
                if (!row || setCo.isPending) return;
                const on = !row.coHost;
                setCo.mutate(
                  { membershipId: row.membershipId, on },
                  { onSuccess: () => showToast(on ? `${k}님이 코호스트가 됐어요 · 알림을 보냈어요` : `${k}님을 코호스트에서 뺐어요 · 알림을 보냈어요`), onError: onErr },
                );
                return;
              }
              if (co.includes(k)) {
                setCohosts(c.id, co.filter((x) => x !== k));
                showToast(`${k}님을 코호스트에서 뺐어요 · 본인과 지점 관리자에게 알렸어요`);
              } else {
                setCohosts(c.id, [...co, k]);
                showToast(`${k}님이 코호스트가 됐어요 · 본인과 지점 관리자에게 알림을 보냈어요`);
              }
            }}
          />
        ) : (
          noOthers
        )}
        {back()}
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
        <SheetOptions radio items={[opt('pin', server ? '게시판 맨 위에 고정 (필독)' : '채팅방 위에 고정', pin ? '켜짐' : '꺼짐')]} selected={pin ? 'pin' : null} onPick={() => setPin((p) => !p)} />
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
    return (
      <Sheet open={open} onClose={onClose} title="누구에게 넘길까요?" label="호스트 넘기기" scrollKey="handover">
        <SheetDesc>받는 사람이 수락해야 넘어가요. 넘기면 나는 코호스트가 돼요.</SheetDesc>
        {others.length ? <SheetOptions radio items={others.map((m) => opt(m.n, m.n, m.b))} selected={pick} onPick={setPick} /> : noOthers}
        <SheetButton
          label="넘기기 요청 보내기"
          tone="bad"
          size="inline"
          disabled={!pick}
          onPress={() => {
            onClose();
            showToast(`${pick}님에게 호스트 요청을 보냈어요 · 수락하면 넘어가요`);
          }}
        />
        {back()}
      </Sheet>
    );
  }

  if (stage.k === 'close') {
    return (
      <Sheet open={open} onClose={onClose} title={`${c.name}을 닫을까요?`} label="동아리 닫기" scrollKey="close">
        <SheetDesc>멤버 {members.length}명에게 알림이 가고, 다가오는 정기 모임이 모두 취소돼요. 게시판 · 사진은 30일 동안 볼 수 있어요. 이 동아리의 호스트 · 코호스트 권한도 같이 없어져요.</SheetDesc>
        <SheetButtons>
          <SheetButton label="취소" tone="white" size="pair" style={styles.flex} sound="back" onPress={() => go({ k: 'menu' })} />
          <SheetButton
            label="닫기"
            tone="bad"
            size="pair" style={styles.flex}
            onPress={() => {
              onClose();
              // 내가 만든 동아리면 정말 닫혀요 → 호스트 · 코호스트 권한이 같이 없어지고 기록만 남아요
              if (c.mine) closeMyClub(c.id, 'host');
              showToast('동아리를 닫았어요 · 멤버 모두에게 알림을 보냈어요');
            }}
          />
        </SheetButtons>
      </Sheet>
    );
  }

  const menu: (SheetOption & { to: Stage })[] = server
    ? host
      ? [
          { ...opt('members', '멤버 목록', `멤버 ${members.length}명 · 누르면 프로필`), to: { k: 'members' } },
          { ...opt('requests', '가입 신청', reqs.length ? `${reqs.length}명 기다려요 · 승인하면 바로 멤버` : '기다리는 신청이 없어요'), to: { k: 'requests' } },
          { ...opt('cohost', '코호스트 정하기', `${co.length}명${co.length ? ' · ' + co.join(' · ') : ''} · 공지 · 정기 모임을 함께 맡아요`), to: { k: 'cohost' } },
          { ...opt('edit', '소개 · 사진 · 장소 · 시간 수정하기', '이름 · 카테고리 · 지점은 그대로예요'), to: { k: 'menu' } },
          { ...opt('meet', '공지 · 정기 모임 · 참석 확인', '공지는 게시판 공지 글로 올라가요'), to: { k: 'meet' } },
          { ...opt('kick', '멤버 내보내기', '이유와 함께 알림이 가요', true), to: { k: 'kick' } },
        ]
      : [
          // 서버 코호스트: 멤버 목록 · 공지 · 정기 모임
          { ...opt('members', '멤버 목록', `멤버 ${members.length}명 · 누르면 프로필`), to: { k: 'members' } },
          { ...opt('meet', '공지 · 정기 모임 · 참석 확인', '공지는 게시판 공지 글로 올라가요'), to: { k: 'meet' } },
        ]
    : host
    ? [
        { ...opt('requests', '가입 신청', reqs.length ? `${reqs.length}명 기다려요 · 승인하면 바로 멤버` : '기다리는 신청이 없어요'), to: { k: 'requests' } },
        { ...opt('members', '멤버 목록', `멤버 ${members.length}명 · 누르면 프로필`), to: { k: 'members' } },
        { ...opt('cohost', '코호스트 정하기', `${co.length}명${co.length ? ' · ' + co.join(' · ') : ''} · 지점 관리자에게도 알림`), to: { k: 'cohost' } },
        { ...opt('edit', '소개 · 사진 · 장소 · 시간 수정하기', '이름 · 카테고리 · 지점은 그대로예요'), to: { k: 'menu' } },
        { ...opt('meet', '공지 · 정기 모임 · 참석 확인', '참석 확인은 호스트 점수 ★에 쓰여요'), to: { k: 'meet' } },
        { ...opt('handover', '호스트 넘기기', '멤버 중 한 명에게 넘겨요', true), to: { k: 'handover' } },
        { ...opt('close', '동아리 닫기', '모든 멤버에게 알림이 가요', true), to: { k: 'close' } },
      ]
    : [
        // 코호스트도 멤버 목록은 봐요 — 코호스트 정하기 · 빼기는 호스트만 (2026-11-26)
        { ...opt('members', '멤버 목록', `멤버 ${members.length}명 · 누르면 프로필`), to: { k: 'members' } },
        { ...opt('meet', '공지 · 정기 모임 · 참석 확인', '공지는 멤버 모두에게 알림이 가요'), to: { k: 'meet' } },
      ];
  return (
    <Sheet open={open} onClose={onClose} title={`관리 · ${c.name}`} label="동아리 관리" scrollKey="menu">
      <SheetOptions
        items={menu}
        onPick={(k) => {
          const row = menu.find((r) => r.key === k);
          if (k === 'edit') {
            if (!server) return showToast('예시 동아리는 고칠 수 없어요');
            onClose();
            runAfterSheetClose(() => router.push(`/club/new?manage=${encodeURIComponent(c.id)}`));
          }
          else if (row) go(row.to);
        }}
      />
      {host ? null : server ? <SheetNote>호스트만 할 수 있어요: 가입 신청 승인 · 거절 · 코호스트 정하기 · 빼기 · 소개 · 사진 수정하기 · 멤버 내보내기</SheetNote> : <SheetNote>호스트만 할 수 있어요: 가입 신청 승인 · 거절 · 코호스트 정하기 · 빼기 · 소개 · 사진 · 장소 · 시간 수정하기 · 호스트 넘기기 · 동아리 닫기</SheetNote>}
      <SheetButton label="닫기" tone="white" size="inline" sound="back" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // 여러 줄 글쓰기 칸은 앱 전체 같아요 (ui/field TextField multiline: 처음 110 · 둥글기 18)
  input: { minHeight: 110, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingHorizontal: 14, paddingVertical: 12, fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.ink },
});
