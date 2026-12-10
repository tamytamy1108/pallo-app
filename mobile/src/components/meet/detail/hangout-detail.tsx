import { router } from '@/lib/router';
import { useState } from 'react';

import { apiErrorMessage } from '@/api/errors';
import { useMeetSave } from '@/api/use-my-activity';
import type { HangoutDetail } from '@/api/meet-lounge';
import { meetOfDetail } from '@/api/meet-lounge';
import { useSetVacancyAlert, useVacancyAlert } from '@/api/use-hangout-extras';
import { useApproveHangoutJoin, useCloseHangoutRecruit, useGreetHangout, useHangoutJoinRequests, useHangoutMembers, useJoinHangout, useLeaveHangout, useRejectHangoutJoin } from '@/api/use-meet-lounge';
import { guardMember } from '@/components/common/trial-guide';
import { DetailFrame } from '@/components/meet/detail/detail-frame';
import { HangoutReviewsSheet } from '@/components/meet/detail/hangout-reviews-sheet';
import { CopyBtn, Desc, DSec, HostRow, InfoRow, InfoRows, infoStyles, JoinRequestSection, MainBtn, MemberSection, SafetyNote, SaveBtn } from '@/components/meet/detail/detail-parts';
import { RejectSheet } from '@/components/meet/detail/reject-sheet';
import { AskSheet, DoneSheet, JoinSheet } from '@/components/meet/detail/sheets';
import { Bolt } from '@/components/meet/icons';
import { askClosed, askDeadline, deadlineText, meetStart } from '@/components/meet/join-rules';
import type { Member } from '@/components/meet/model';
import { CapBar } from '@/components/meet/parts';
import { runAfterSheetClose } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { C, capText, dday, MONTHS, won } from '@/data/meet';
import { sfx } from '@/lib/feedback';
import { seeAt, SEE } from '@/lib/see';
import { useMe } from '@/state/me';

const MEMBER_COLORS = [C.sky, C.pk, '#CDEBD0', C.lsky];

/**
 * 서버 번개 상세 (GET /hangouts/{id}) — 기기 번개 상세(app/(app)/meet/[id])와 같은 모양.
 * 참여 상태 · 신청 기한 · 거절 사유 · 다시 신청 가능 · 멤버 · 모집 닫힘은 서버 값 그대로.
 * 참여 신청 · 취소 · (호스트) 수락 · 거절 · 모집 닫기 · 찜 · 빈자리 알림 · 후기 모두 서버로 보내요 (빈자리 알림 · 후기는 api/use-hangout-extras).
 */
export function HangoutDetailView({ d }: { d: HangoutDetail }) {
  const m = meetOfDetail(d);
  const me = useMe();
  // 찜 · 찜 취소는 서버로 (PUT · DELETE /hangouts/{id}/save — api/use-my-activity)
  const heart = useMeetSave('HANGOUT', d.id, true);
  const [join, setJoin] = useState(false);
  // 신청한 뒤 '신청되었어요!' 팝업 (결과는 알림함으로 와요 — 서버 HANGOUT 알림)
  const [askedPop, setAskedPop] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [closeAsk, setCloseAsk] = useState(false);
  const [reviews, setReviews] = useState(false);
  // 거절할 신청 줄 (이름은 시트 제목 · rid 로 답해요)
  const [rejectFor, setRejectFor] = useState<Member | null>(null);
  const [now] = useState(() => Date.now());

  const mine = d.viewerRole === 'HOST';
  const joined = d.viewerRole === 'MEMBER';
  const asked = d.viewerRole === 'PENDING';
  const rejected = d.viewerRole === 'REJECTED';
  const past = d.past;
  const closed = d.recruitClosed;
  // 일시 중지(SUSPENDED) · 닫힌(호스트 취소 · 관리자 닫기 CLOSED) 번개는 서버가 신청 · 모집 닫기 · 빈자리 알림을 막아요(409) — 버튼 대신 안내만 (참여 · 신청 취소는 그대로)
  const inactive = d.status !== 'ACTIVE';
  const inactiveLabel = d.status === 'SUSPENDED' ? '일시 중지된 번개예요' : '닫힌 번개예요';
  const cur = d.participantCount;
  const full = d.full && !joined && !asked;
  const seeAddr = mine || joined;
  const placeShown = d.placeName ?? d.area ?? d.branchName;
  const askShut = askClosed(meetStart(m), now);
  const deadline = d.viewerRequestExpiresAt ? new Date(d.viewerRequestExpiresAt).getTime() : null;
  const dd = dday(m);
  // 빈자리 알림은 꽉 찼고 아직 신청을 받는 번개에서만 — 모집 닫힘 · 더 신청할 수 없음 · 시작 3시간 전부터는 서버도 409
  const vacOpen = full && !closed && !inactive && d.viewerCanReapply && !askShut && !past;
  const vacQ = useVacancyAlert(d.id, vacOpen);
  const vac = vacQ.on;
  const vacM = useSetVacancyAlert(d.id);

  const reqQ = useHangoutJoinRequests(d.id, mine && !past && !inactive);
  const reqRows = reqQ.data ?? [];
  const reqs: Member[] = reqRows.map((r, i) => ({ n: r.memberName, c: MEMBER_COLORS[i % MEMBER_COLORS.length], b: d.branchName, t: '참여 신청', hi: '', uri: r.avatarPath, rid: r.id, code: r.memberCode }));
  const members = useHangoutMembers(d);
  const myHi = members.find((x) => x.me)?.hi ?? '';

  const joinM = useJoinHangout(d.id);
  const leaveM = useLeaveHangout(d.id);
  const approveM = useApproveHangoutJoin(d.id);
  const rejectM = useRejectHangoutJoin(d.id);
  const closeM = useCloseHangoutRecruit(d.id);
  const greetM = useGreetHangout(d.id);
  const fail = (e: unknown) => showToast(apiErrorMessage(e));

  const main = past ? (
    <MainBtn label="후기 보기" variant="wh" onPress={() => setReviews(true)} />
  ) : mine ? (
    inactive ? (
      <MainBtn label={inactiveLabel} variant="off" />
    ) : (
      <MainBtn label={closed ? '모집 닫음' : '모집 닫기'} variant={closed ? 'off' : 'wh'} grow={false} onPress={() => !closed && setCloseAsk(true)} />
    )
  ) : joinM.isPending || leaveM.isPending ? (
    // 신청 · 취소를 보내는 동안은 버튼을 끄고 하는 중으로 (두 번 보내지 않게)
    <MainBtn label="보내는 중…" variant="off" />
  ) : vacOpen ? (
    <MainBtn
      label={vac ? '알림 받는 중' : '빈자리 알림 받기'}
      variant={vac ? 'on' : 'wh'}
      onPress={() =>
        guardMember(() => {
          if (!vacQ.ready || vacM.isPending) return;
          vacM.mutate(!vac, { onSuccess: (r) => showToast(r.on ? '자리가 나면 바로 알려 드릴게요' : '빈자리 알림을 껐어요'), onError: fail });
        }, '빈자리 알림을 받으려면')
      }
    />
  ) : joined || asked ? (
    <MainBtn label={joined ? '참여 확정' : '수락 기다리는 중'} variant={joined ? 'done' : 'on'} onPress={() => setCancel(true)} />
  ) : inactive ? (
    <MainBtn label={inactiveLabel} variant="off" />
  ) : closed ? (
    <MainBtn label="모집이 닫혔어요" variant="off" />
  ) : rejected && !d.viewerCanReapply ? (
    <MainBtn label="이 번개는 더 신청할 수 없어요" variant="off" />
  ) : askShut ? (
    <MainBtn label="신청 마감 · 시작 3시간 전" variant="off" />
  ) : (
    <MainBtn
      label={rejected ? '다시 신청하기' : '참여 신청하기'}
      variant="y"
      onPress={() => guardMember(() => setJoin(true), '번개에 참여하려면')}
    />
  );

  return (
    <>
      <DetailFrame
        id={d.id}
        kind={past ? 'meetPast' : 'meet'}
        posters={m.posters}
        card={m.card}
        title={d.title}
        heading={d.title}
        kicker={
          <>
            <Bolt />
            <PText style={kick}>번개 · 한 번 만나요</PText>
          </>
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
            {main}
          </>
        }>
        <InfoRows>
          <InfoRow first icon="cal" main={`${MONTHS.indexOf(m.mon) + 1}월 ${Number(m.day)}일 ${m.wd}`} sub={past ? '끝난 모임이에요' : dd + (dd === 'D-DAY' ? ' · 오늘이에요' : ' 남았어요')} />
          <InfoRow
            icon="pin"
            main={placeShown}
            sub={
              <PText style={infoStyles.sub}>
                {seeAddr
                  ? d.placeAddress || d.area
                  : asked
                    ? `호스트가 수락하면 장소와 주소가 보여요${deadline ? ` · ${deadlineText(deadline, now)}까지 답이 없으면 신청이 끝나요` : ''}`
                    : rejected
                      ? `거절됐어요${d.viewerRejectReason ? ` · ${d.viewerRejectReason}` : ''}`
                      : '참여가 확정되면 장소와 주소가 보여요'}
              </PText>
            }
            end={seeAddr ? <CopyBtn text={d.placeAddress || placeShown} /> : undefined}
          />
          <InfoRow icon="heart" main={d.estimatedCost ? `1인 약 ${won(d.estimatedCost)} · 각자 계산` : '참가비 없음 · 각자 계산'} />
          <InfoRow
            icon="users"
            main={d.maxCapacity > 0 ? `${capText(cur, d.maxCapacity)} ${cur >= d.maxCapacity ? '· 마감' : `· 남은 자리 ${d.maxCapacity - cur}`}` : capText(cur, d.maxCapacity)}
            sub={d.maxCapacity > 0 ? <CapBar cur={cur} max={d.maxCapacity} width={140} /> : '누구나 함께해요'}
          />
          <HostRow name={mine ? me.name : d.hostNickname} code={d.hostCode} uri={d.hostAvatarPath} branch={d.branchName} me={mine} />
        </InfoRows>
        <DSec>소개</DSec>
        <Desc text={d.description || `${placeShown}에서 만나요. 영어로 먼저 인사하고, 그다음은 편하게 이야기해요. 처음 오는 분도 환영이에요.`} />
        {mine && !past && !inactive ? (
          <JoinRequestSection
            members={reqs}
            onDecide={(r, ok) => {
              if (!ok) return setRejectFor(r);
              // 같은 신청을 두 번 수락하지 않게 (줄은 누르는 순간 빠지지만 빠지기 전 두 번 눌림)
              if (r.rid == null || (approveM.isPending && approveM.variables === r.rid)) return;
              approveM.mutate(r.rid, { onSuccess: () => showToast(`${r.n}님 참여를 수락했어요 · 장소와 주소가 보여요`), onError: fail });
            }}
          />
        ) : null}
        {/* 인사말: 호스트 · 확정 참여자만 남기고 함께하는 사람에게만 보여요 (PUT /hangouts/{id}/participants/me/greeting) */}
        <MemberSection
          title={past ? '함께한 멤버' : '함께하는 멤버'}
          ended={past}
          members={members}
          onHi={(t) => greetM.mutate(t, { onSuccess: () => showToast('인사를 남겼어요'), onError: fail })}
          onHiDel={() => {
            const keep = myHi;
            greetM.mutate('', {
              onSuccess: () => showToast('인사를 지웠어요', { label: '되돌리기', onPress: () => greetM.mutate(keep, { onError: fail }) }),
              onError: fail,
            });
          }}
        />
        <SafetyNote />
      </DetailFrame>

      <JoinSheet
        open={join}
        onClose={() => setJoin(false)}
        it={{ ...m, place: placeShown, party: false }}
        ask
        onJoin={() => {
          setJoin(false);
          if (joinM.isPending) return;
          joinM.mutate(undefined, {
            onSuccess: () => {
              sfx('save');
              // 신청 시트가 다 내려간 뒤에 열어요 (아이폰은 내려가는 중에 다른 시트를 못 띄워요)
              runAfterSheetClose(() => setAskedPop(true));
            },
            onError: fail,
          });
        }}
      />
      <DoneSheet
        open={askedPop}
        onClose={() => setAskedPop(false)}
        label="참여 신청 완료"
        title="신청되었어요!"
        desc={`호스트가 수락하거나 거절하면 알림으로 알려 드려요. ${deadlineText(askDeadline(now, meetStart(m)))}까지 답이 없으면 신청이 끝나요.`}
        button="확인"
        onMain={() => setAskedPop(false)}
        skip="알림함 보기"
        onSkip={() => {
          setAskedPop(false);
          router.push('/notifications');
        }}
      />
      <AskSheet
        open={cancel}
        onClose={() => setCancel(false)}
        title={asked ? '신청을 취소할까요?' : '참여를 취소할까요?'}
        desc={`${d.title} · ${MONTHS.indexOf(m.mon) + 1}월 ${Number(m.day)}일${asked ? '' : ' · 다시 참여하려면 신청부터 다시 해요'}`}
        button={asked ? '신청 취소' : '참여 취소'}
        onConfirm={() => {
          setCancel(false);
          if (leaveM.isPending) return;
          leaveM.mutate(undefined, { onSuccess: () => showToast(asked ? '신청을 취소했어요' : '참여를 취소했어요'), onError: fail });
        }}
      />
      <RejectSheet
        name={rejectFor?.n ?? null}
        onClose={() => setRejectFor(null)}
        onReject={(phrase, code, text) => {
          const pid = rejectFor?.rid;
          setRejectFor(null);
          if (pid == null) return;
          rejectM.mutate({ participantId: pid, body: { reasonCode: code, reasonText: text || undefined } }, { onSuccess: () => showToast(`거절했어요 · 신청자에게는 '${phrase}' 로 보여요`), onError: fail });
        }}
      />
      <AskSheet
        open={closeAsk}
        onClose={() => setCloseAsk(false)}
        title="모집을 닫을까요?"
        desc="더는 참여 신청을 받지 않아요. 닫으면 되돌릴 수 없어요"
        button="모집 닫기"
        onConfirm={() => {
          setCloseAsk(false);
          closeM.mutate(undefined, { onSuccess: () => showToast('모집을 닫았어요 · 지도에서 빠져요'), onError: fail });
        }}
      />
      <HangoutReviewsSheet open={reviews} hangoutId={d.id} canWrite={past && (mine || joined)} onClose={() => setReviews(false)} />
    </>
  );
}

const kick = { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 19, color: Colors.purple };
