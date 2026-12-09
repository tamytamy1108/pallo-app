import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { guardMember } from '@/components/common/trial-guide';
import { accountOf, eventAddr, eventDesc, findEvent, joinSurveyOf, surveyOf, toServerAnswers } from '@/components/event/event-model';
import { EventReviewsSheet } from '@/components/event/event-reviews-sheet';
import { MyApplication } from '@/components/event/my-application';
import { surveyAnswerLines } from '@/components/event/survey';
import { DetailFrame } from '@/components/meet/detail/detail-frame';
import { CopyBtn, Desc, DSec, FeeBlock, HostRow, InfoRow, InfoRows, infoStyles, MainBtn, MemberSection, SaveBtn } from '@/components/meet/detail/detail-parts';
import { AskSheet, JoinSheet } from '@/components/meet/detail/sheets';
import { setAnswers, useMeetStore } from '@/components/meet/meet-store';
import { CapBar } from '@/components/meet/parts';
import { CallButton, CopyButton, SmsButton } from '@/components/ui/contact-buttons';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { SafeAreaView } from '@/components/ui/safe-area';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { TopBar } from '@/components/ui/top-bar';
import { apiConfig } from '@/api/config';
import { useEventApplication, useEventGreeting, useEventMembers, useServerEvent } from '@/api/use-events';
import { useEventVacancyAlert, useSetEventVacancyAlert } from '@/api/use-event-extras';
import { apiErrorMessage, isNotFound } from '@/api/errors';
import { useMeetSave } from '@/api/use-my-activity';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { dday, isPast, MONTHS, won } from '@/data/meet';
import { sfx } from '@/lib/feedback';
import { seeAt, SEE } from '@/lib/see';
import { useMe } from '@/state/me';

/**
 * 이벤트 상세 (docs/pages/06-event.md '이벤트 상세' — 라운지 상세 공통 틀 + 차이).
 * 정보 줄: 날짜 · 장소(복사) · 참가비 · 인원 · 신청 설문 · 주최 · 문의(복사 · 전화 · 문자 버튼) → 소개 → 함께하는 멤버 → 아래 고정 [찜][참가비][참여하기].
 * 신청하면 제목 바로 아래 '내 신청' 카드가 떠요.
 * 진짜 서버 모드는 GET /events/{id} 가 준 값만 그려요 — 입금 계좌 · 주최 문의 전화는 지점 안내 설정 값(account · contact)이고, 지점이 안 적었으면 그 칸은 안 보여요.
 * 신청 설문 = 서버 참여 전 설문(applicationSurvey): 응답 받는 중이면 참여 확인 시트에서 답해 신청과 함께 보내고, 내 답은 서버에서 와요.
 * 가짜 서버 모드는 예시 이벤트(e1 …)와 예시 값까지 모두 보여요 (event-model withSampleExtras).
 * 참여 신청 · 취소 = POST · DELETE /events/{id}/application (인원 · 내 신청 여부는 서버 값), 함께하는 멤버 = GET /events/{id}/members,
 * 인사 = PUT /events/{id}/application/greeting. 찜 = /events/{id}/save.
 * 빈자리 알림(정원 참) = GET · PUT · DELETE /events/{id}/vacancy-alert — 자리가 나면 서버가 한 번 알리고 저절로 꺼요.
 * 후기(지난 이벤트) = /events/{id}/reviews (components/event/event-reviews-sheet) — 쓰기는 주최 · 신청한 멤버만.
 * 아직 기기에만: 예시 이벤트(가짜 서버)의 설문 답.
 */
export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // 예시 이벤트(e1 …)는 가짜 서버 모드에서만 — 진짜 서버 모드는 서버 이벤트뿐이에요
  // 가짜 서버도 예시 이벤트를 같은 id 로 들고 있어서 상세는 늘 GET /events/{id} 로 받아요 (예시 값은 itemOf 가 얹어요)
  const sample = apiConfig.useMock ? findEvent(String(id)) : undefined;
  const server = useServerEvent(String(id), true);
  const e = server.data;
  const me = useMe();
  const key = String(id);
  const joined = !!e?.applied;
  const app = useEventApplication(key);
  const greet = useEventGreeting(key);
  // 함께하는 멤버는 id 만 있으면 돼요 — 상세를 기다리지 않고 같이 받아요
  const memberQ = useEventMembers(key, !!key);
  // 빈자리 알림 — 정원이 찬(내가 신청 안 한 · 주최 아닌 · 안 지난 · 모집 중) 이벤트에서만 서버에 물어요
  const vacOpen = !!e && !e.mine && !joined && !e.closed && !isPast(e) && !e.noCap && e.cur >= e.max;
  const vac = useEventVacancyAlert(key, vacOpen).on;
  const setVac = useSetEventVacancyAlert(key);
  // 찜: 서버 이벤트면 PUT · DELETE /events/{id}/save, 예시 이벤트(e1 …)면 기기에 (api/use-my-activity useMeetSave)
  const heart = useMeetSave('EVENT', key, !sample);
  const ans = useMeetStore((s) => s.ans[key]);
  const [join, setJoin] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [reviews, setReviews] = useState(false);
  // 방금 신청했으면 '내 신청' 카드로 화면을 옮겨요 (이미 신청한 채로 들어온 경우는 그대로)
  const [justJoined, setJustJoined] = useState(false);

  // 받는 중 · 못 찾음 · 실패: 뒤로 버튼이 있는 빈 화면 (전엔 상태 바 아래 빙글빙글만 · 네트워크 오류도 '찾을 수 없어요'였어요)
  if (!e)
    return (
      <StateFrame>
        {server.isPending ? (
          <LoadingState />
        ) : server.isError && !isNotFound(server.error) ? (
          <ErrorState message={apiErrorMessage(server.error)} onRetry={() => void server.refetch()} />
        ) : (
          <EmptyState title="이벤트를 찾을 수 없어요" />
        )}
      </StateFrame>
    );
  // 목록에서 받아 둔 줄을 먼저 보여 주는 중 — 신청 설문 · 계좌가 아직 없어서 신청은 상세가 온 뒤에 받아요
  const loadingDetail = server.isPlaceholderData;
  const past = isPast(e);
  // 서버 인원 = 주최 1명 + 신청(나 포함)
  const cur = e.cur;
  const full = cur >= e.max && !joined;
  const Q = surveyOf(e);
  // 참여 확인 시트에서 답할 질문 — 서버 설문이 마감됐으면 없어요
  const joinQ = joinSurveyOf(e);
  // 내 답: 서버 설문이면 서버 값, 예시 이벤트(가짜 서버)면 기기에 남긴 값
  const myAns = e.surveyQs ? e.myAnswers : ans;
  const tel = e.contact;
  const dd = dday(e);
  const addr = eventAddr(e);
  // 함께하는 멤버 = 서버 순서 그대로 (주최가 맨 앞 — 내가 주최면 '호스트 · 나')
  const members = memberQ.data ?? [];
  const myHi = members.find((m) => m.me)?.hi ?? '';
  const fail = (err: unknown) => showToast(apiErrorMessage(err));

  // 아래 버튼 글자는 짧게 — 옆에 참가비가 있어 버튼이 좁아요. 잘리면 글을 줄여요 (남은 자리는 위 인원 줄에 · 2026-12-07 사용자)
  const main = e.mine && !past ? (
    <MainBtn label="내가 주최해요" variant="done" onPress={() => showToast('함께하는 멤버가 모이면 알려 드릴게요')} />
  ) : past ? (
    <MainBtn label="후기 보기" variant="wh" onPress={() => setReviews(true)} />
  ) : e.closed && !joined ? (
    // 지점이 신청을 마감함 — 신청한 사람은 아래 '참여 완료'(취소 가능) 그대로
    <MainBtn label="신청 마감" variant="done" onPress={() => showToast('지점이 신청을 마감한 이벤트예요')} />
  ) : full ? (
    <MainBtn
      label={vac ? '알림 받는 중' : '빈자리 알림 받기'}
      variant={vac ? 'on' : 'wh'}
      onPress={() =>
        guardMember(() => {
          if (setVac.isPending) return;
          setVac.mutate(!vac, {
            onSuccess: (v) => showToast(v.on ? '자리가 나면 바로 알려 드릴게요' : '빈자리 알림을 껐어요'),
            onError: fail,
          });
        }, '빈자리 알림을 받으려면')
      }
    />
  ) : app.busy ? (
    // 신청 · 취소를 보내는 동안은 버튼을 끄고 하는 중으로 (두 번 보내지 않게 · 확인 시트도 열지 않아요)
    <MainBtn label={app.cancel.isPending ? '취소하는 중…' : '신청하는 중…'} variant="off" />
  ) : (
    <MainBtn
      label={joined ? '참여 완료' : '참여하기'}
      // 목록 줄로 먼저 보이는 동안(설문 · 계좌가 아직 없음)은 흐리게 — 눌러도 반응이 없는 이유가 보이게
      variant={joined ? 'done' : loadingDetail ? 'off' : 'y'}
      onPress={() => {
        if (loadingDetail) return;
        if (joined) setCancel(true);
        else guardMember(() => setJoin(true), '파티에 가려면');
      }}
    />
  );

  return (
    <>
      <DetailFrame
        id={e.id}
        kind={past ? 'eventPast' : 'event'}
        posters={e.posters}
        card={e.card}
        title={e.title}
        heading={e.title}
        kicker={
          <PText style={styles.kick}>
            {e.kind} · {e.br || '전 지점'}
          </PText>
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
            {/* 끝난 이벤트는 참가비 대신 후기 보기가 줄을 꽉 채워요 */}
            {past ? null : <FeeBlock fee={e.fee} />}
            {main}
          </>
        }>
        {joined && !past ? <MyApplication e={e} answers={myAns ? surveyAnswerLines(Q, myAns) : []} reveal={justJoined} /> : null}
        <InfoRows>
          <InfoRow first icon="cal" main={`${MONTHS.indexOf(e.mon) + 1}월 ${Number(e.day)}일 ${e.wd}`} sub={past ? '끝난 모임이에요' : dd + (dd === 'D-DAY' ? ' · 오늘이에요' : ' 남았어요')} />
          <InfoRow icon="pin" main={e.place} sub={addr !== e.place ? addr : ''} end={<CopyBtn text={addr} />} />
          {e.fee ? (
            <InfoRow
              icon="heart"
              main={
                <PText style={infoStyles.main}>참가비 {won(e.fee)}</PText>
              }
              sub={past ? undefined : joined ? '입금 계좌는 위 ‘내 신청’에 있어요' : '신청하면 입금 계좌를 알려 드려요'}
            />
          ) : (
            <InfoRow icon="heart" main="참가비 무료" sub={past ? undefined : '신청만 하면 바로 확정돼요'} />
          )}
          {/* 끝난 이벤트는 남은 자리 · 신청 설문 대신 몇 명이 함께했는지만 (목록 'n명 참여'와 같게) */}
          {past ? (
            <InfoRow icon="users" main={`${cur}명 참여`} />
          ) : (
            e.noCap ? (
              <InfoRow icon="users" main={`${cur}명 함께해요 · 인원 무관`} />
            ) : (
              <InfoRow icon="users" main={`${cur} / ${e.max}명 ${cur >= e.max ? '· 마감' : `· 남은 자리 ${e.max - cur}`}`} sub={<CapBar cur={cur} max={e.max} width={140} />} />
            )
          )}
          {joinQ.length && !joined && !past ? <InfoRow icon="check" main={`신청 설문 ${joinQ.length}개`} sub="신청할 때 주최가 준비한 질문에 답해요" /> : null}
          {/* 멤버가 제안해 열린 이벤트는 주최가 멤버 — 라운지 모임 상세와 같은 호스트 줄(얼굴 · 닉네임 · HOST · 프로필). 지점 · 본사 주최만 연락처 · 운영 시간 · 문자 문의 */}
          {e.hostMember ? (
            <HostRow name={e.hostMember.name} code={e.hostMember.code} branch={e.hostMember.branch} me={e.mine ?? e.hostMember.name === me.name} />
          ) : !tel ? (
            // 지점이 지점 안내에 전화번호를 안 적었어요 — 주최 이름만
            <InfoRow icon="crown" main={`주최 ${e.host}`} />
          ) : (
            <InfoRow
              icon="crown"
              main={`주최 ${tel[0]}`}
              sub={[tel[1], [tel[2].replace(' ~ ', '~'), tel[0].includes(e.host) ? '' : `담당 ${e.host}`].filter(Boolean).join(' · ')].filter(Boolean).join('\n')}
              end={
                <View style={styles.ctBtns}>
                  <CopyButton text={tel[1]} label={`${tel[0]} 번호 복사`} />
                  <CallButton tel={tel[1]} label={`${tel[0]}에 전화하기`} />
                  <SmsButton tel={tel[1]} label={`${tel[0]}에 문자 보내기`} />
                </View>
              }
            />
          )}
        </InfoRows>
        <DSec>소개</DSec>
        <Desc text={eventDesc(e)} />
        {memberQ.isPending ? (
          <MembersSkeleton title={past ? '함께한 멤버' : '함께하는 멤버'} />
        ) : memberQ.isError && !memberQ.data ? (
          <>
            <DSec>{past ? '함께한 멤버' : '함께하는 멤버'}</DSec>
            <ErrorState onRetry={() => void memberQ.refetch()} />
          </>
        ) : (
          <MemberSection
            title={past ? '함께한 멤버' : '함께하는 멤버'}
            // 주최는 신청 행이 없어 인사 칸이 없어요 (서버에 주최 인사 자리가 없어요)
            ended={past || !!e.mine}
            members={members}
            onHi={(t) => greet.mutate(t, { onSuccess: () => showToast('인사를 남겼어요'), onError: fail })}
            onHiDel={() => {
              const keep = myHi;
              greet.mutate('', {
                onSuccess: () => showToast('인사를 지웠어요', { label: '되돌리기', onPress: () => greet.mutate(keep, { onError: fail }) }),
                onError: fail,
              });
            }}
          />
        )}
      </DetailFrame>

      <JoinSheet
        open={join}
        onClose={() => setJoin(false)}
        it={{ ...e, party: true }}
        questions={joinQ}
        acct={accountOf(e)}
        onJoin={(a) => {
          setJoin(false);
          if (app.busy) return;
          // 서버 설문이면 답을 신청과 함께 보내요 (틀리면 400 — 신청도 안 돼요). 예시 이벤트(가짜 서버)는 기기에만 남겨요
          app.apply.mutate(a && e.surveyQs ? toServerAnswers(joinQ, a) : undefined, {
            onSuccess: () => {
              if (a && !e.surveyQs) setAnswers(e.id, a);
              setJustJoined(true);
              sfx('save');
              showToast(`${e.title} 참여했어요 · ${e.wd}`, seeAt(SEE.joinedMeets));
            },
            onError: fail,
          });
        }}
      />
      <AskSheet
        open={cancel}
        onClose={() => setCancel(false)}
        title="참여를 취소할까요?"
        desc={`${e.title} · ${MONTHS.indexOf(e.mon) + 1}월 ${Number(e.day)}일${e.fee ? '\n입금한 참가비는 환불 규정에 따라 돌려드려요.' : ''}`}
        button="참여 취소"
        onConfirm={() => {
          setCancel(false);
          if (app.busy) return;
          app.cancel.mutate(undefined, {
            onSuccess: () => {
              setJustJoined(false);
              setAnswers(e.id, null);
              showToast('참여를 취소했어요');
            },
            onError: fail,
          });
        }}
      />
      {/* 후기는 함께한 사람(주최 · 신청한 멤버)만 써요 — 나머지는 읽기 · 하트만 */}
      <EventReviewsSheet open={reviews} eventId={e.id} canWrite={!!e.mine || joined} onClose={() => setReviews(false)} />
    </>
  );
}

/** 받는 중 · 못 찾음 · 실패일 때의 빈 화면 — 위 줄(뒤로)만 (챌린지 상세 Frame 과 같아요) */
function StateFrame({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <TopBar fallback="/event" />
      <View style={styles.frameBody}>{children}</View>
    </SafeAreaView>
  );
}

/** 함께하는 멤버를 받는 동안: 제목 + 멤버 줄 모양 회색 칸 3줄 (멤버 0명 · 빈 목록이 잠깐 보이지 않게) */
function MembersSkeleton({ title }: { title: string }) {
  return (
    <>
      <DSec>{title}</DSec>
      <SkeletonGroup testID="skeleton-event-members">
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.skRow}>
            <Bone style={styles.skFace} />
            <View style={styles.skText}>
              <Bone style={styles.skName} />
              <Bone style={[styles.skLine, i === 1 && styles.skLineShort]} />
            </View>
          </View>
        ))}
      </SkeletonGroup>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  frameBody: { flex: 1 },
  // 멤버 줄(detail-parts mrow)과 같은 높이 — 얼굴 36 · 위아래 10
  skRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10 },
  skFace: { width: 36, height: 36, borderRadius: 18 },
  skText: { flex: 1, gap: 8, paddingTop: 3 },
  skName: { width: 120, height: 14 },
  skLine: { width: '80%', height: 12 },
  skLineShort: { width: '55%' },
  kick: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 19, color: Colors.purple },
  ctBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
