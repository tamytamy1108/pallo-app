import { useLocalSearchParams } from 'expo-router';
import { joinDots } from '@/lib/join-dots';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useChangeHistory, type ChangeHistoryItem } from '@/api/change-requests';
import { apiErrorMessage } from '@/api/errors';
import { langColor, studySectionTitle, studyTabsOf, type MyPageProClass, type MyPageStudy } from '@/api/my-page';
import { useMyPage } from '@/api/use-my-page';
import { StudyTabs } from '@/components/account/my-study-tabs';
import { AccountPage, Box, TextLink } from '@/components/account/parts';
import { RequestSummary } from '@/components/account/request-summary';
import { MemberOnly } from '@/components/common/member-lock';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/**
 * 내 스터디 (마이 › 내 스터디 '전체 보기' · 알림 · 홈에서 바로 여는 주소).
 * 위 = 마이와 같은 카드 (탭 · 확인 중인 신청 + [신청 취소]), 아래 = 고른 탭에 따라:
 *  - 리딩 팀(프로) → 이번 주 맡은 세션 (GET /me/mypage myClasses)
 *  - 멤버십 → 지난 연기 · 팀 · 지점 변경 신청 (GET /me/change-requests/history · 승인 · 반려 · 취소)
 *  - 프로 혜택 → 홀딩 중인 멤버십(멤버였다가 프로) + 지난 신청 · 서포터 스텝 → 지난 신청 (최근 출석은 안 보여요)
 * ?tab= = 마이에서 보던 탭. 이용 중인 멤버십도 리딩 팀도 없으면 빈 상태.
 */
function MyStudyScreen() {
  const page = useMyPage();
  const q = useLocalSearchParams<{ tab?: string }>();
  const tabs = page.data ? studyTabsOf(page.data) : [];
  const [picked, setPicked] = useState(q.tab ?? '');
  const tab = tabs.find((t) => t.key === picked) ?? tabs[0];
  return (
    <AccountPage title={tabs.length ? studySectionTitle(tabs) : '내 스터디'} bodyStyle={styles.body}>
      {page.isPending ? (
        <LoadingState />
      ) : page.isError ? (
        <ErrorState message={apiErrorMessage(page.error)} onRetry={() => page.refetch()} />
      ) : tab ? (
        <>
          <StudyTabs tabs={tabs} value={tab.key} onChange={setPicked} />
          {tab.kind === 'lead' ? (
            <LeadSessions sessions={page.data.myClasses?.thisWeek ?? []} />
          ) : (tab.study.kind ?? 'MEMBERSHIP') === 'MEMBERSHIP' ? (
            <History />
          ) : (
            <>
              {tab.study.heldMembership ? <HeldMembership held={tab.study.heldMembership} /> : null}
              {/* 최근 출석은 안 보여요 — 신청 이력만 (2026-12-01 사용자) */}
              <History />
            </>
          )}
        </>
      ) : (
        <EmptyState title="이용 중인 이용권이 없어요" />
      )}
    </AccountPage>
  );
}

const WD = '일월화수목금토';
/** 'YYYY-MM-DD' + 'HH:mm' → '12.1 (월) 21:00' */
const whenLabel = (iso: string, time: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}.${d} (${WD[new Date(y, m - 1, d).getDay()]}) ${time}`;
};
/** 'YYYY-MM-DD' → 'YYYY.MM.DD' */
const dotDate = (iso: string) => iso.replaceAll('-', '.');

/** 리딩 팀: 이번 주 맡은 세션 — 날짜 · 시간 · 팀 · 테이블 (모르면 지점) */
function LeadSessions({ sessions }: { sessions: MyPageProClass[] }) {
  return (
    <View style={styles.hist}>
      <PText style={styles.histTitle} accessibilityRole="header">
        이번 주 맡은 세션
      </PText>
      {sessions.length ? (
        <Box style={styles.list}>
          {sessions.map((c, i) => (
            <View key={c.courseId + c.date} style={[styles.line, i > 0 && styles.lineTop]}>
              <View style={[styles.dot, { backgroundColor: langColor(c.languageLabel) }]} />
              <View style={styles.lineTx}>
                <PText style={styles.lineB}>{whenLabel(c.date, c.time)}</PText>
                <PText style={styles.lineS}>{joinDots(c.courseTitle, c.tableName ?? c.branchName)}</PText>
              </View>
            </View>
          ))}
        </Box>
      ) : (
        <PText style={styles.empty}>이번 주에 맡은 세션이 없어요</PText>
      )}
    </View>
  );
}

/** 프로 혜택: 멤버였을 때의 멤버십 — 프로 활동하는 동안 무한 홀딩 */
function HeldMembership({ held }: { held: NonNullable<MyPageStudy['heldMembership']> }) {
  return (
    <View style={styles.hist}>
      <PText style={styles.histTitle} accessibilityRole="header">
        홀딩 중인 멤버십
      </PText>
      <Box style={styles.row}>
        <View style={styles.rowHead}>
          <PText style={styles.kind}>{held.name}</PText>
          <View style={styles.chip}>
            <View style={[styles.chipDot, { backgroundColor: Colors.purple }]} />
            <PText style={styles.chipT}>홀딩 중</PText>
          </View>
        </View>
        <PText style={styles.holdB}>{`${dotDate(held.since)}부터 · 남은 기간 ${held.leftText}`}</PText>
        <PText style={styles.holdS}>프로 활동을 마치면 남은 기간부터 다시 이어져요</PText>
      </Box>
    </View>
  );
}

/** 지난 신청 — 최근 순 · 칸마다 종류 · 상태 · 신청한 날 + 신청 글(지금 · 바뀌면) · 반려면 사유 */
/** 지난 신청은 처음 5건 · [더 보기]마다 5건씩 (신청이 많아도 화면이 끝없이 길어지지 않게 · 2026-12-01) */
const HISTORY_STEP = 5;

function History() {
  const q = useChangeHistory();
  const [shown, setShown] = useState(HISTORY_STEP);
  return (
    <View style={styles.hist}>
      <PText style={styles.histTitle} accessibilityRole="header">
        지난 신청
      </PText>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <PText style={styles.empty}>아직 신청한 연기 · 변경이 없어요</PText>
      ) : (
        <>
          {q.data.slice(0, shown).map((h) => (
            <HistoryRow key={h.id} h={h} />
          ))}
          {q.data.length > shown ? <TextLink label="지난 신청 더 보기 ›" onPress={() => setShown((n) => n + HISTORY_STEP)} style={styles.more} /> : null}
        </>
      )}
    </View>
  );
}

/** 신청 상태 이름표 — 마이 '연동됨'과 같은 모양 (흰 바탕 · 잉크 테두리 · 색 점 · 짧은 말 · 2026-12-01) */
const STATUS: Record<ChangeHistoryItem['status'], { text: string; dot: string }> = {
  pending: { text: '확인 중', dot: Colors.pastelGold },
  approved: { text: '승인됨', dot: Colors.rateHigh },
  rejected: { text: '반려됨', dot: Colors.rateLow },
  canceled: { text: '취소됨', dot: Colors.line },
};

/**
 * 'YYYY-MM-DD' → 올해면 '9/18 신청', 올해가 아니면 '2025.9.18 신청' (글 날짜 dateLabel 과 같은 규칙 · 한국 시간 기준 올해 · 수정 메모 3 #68)
 */
const askedOn = (iso: string, now = Date.now()) => {
  const [y, m, d] = iso.split('-').map(Number);
  const thisYear = new Date(now + 9 * 3_600_000).getUTCFullYear();
  return y === thisYear ? `${m}/${d} 신청` : `${y}.${m}.${d} 신청`;
};

function HistoryRow({ h }: { h: ChangeHistoryItem }) {
  const st = STATUS[h.status];
  return (
    <Box style={styles.row}>
      <View style={styles.rowHead}>
        <PText style={styles.kind}>{h.label}</PText>
        <View style={styles.chip}>
          <View style={[styles.chipDot, { backgroundColor: st.dot }]} />
          <PText style={styles.chipT}>{st.text}</PText>
        </View>
        <View style={styles.sp} />
        <PText style={styles.date}>{askedOn(h.requestedAt)}</PText>
      </View>
      <RequestSummary txt={h.txt} />
      {h.status === 'rejected' && h.reason ? (
        <View style={styles.reason}>
          <PText style={styles.reasonK}>반려 사유</PText>
          <PText style={styles.reasonT}>{h.reason}</PText>
        </View>
      ) : null}
    </Box>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 16 },
  hist: { gap: 10, marginTop: 22 },
  more: { alignSelf: 'center', marginTop: 4 },
  histTitle: { marginHorizontal: 2, fontFamily: Font.display, fontSize: 17, lineHeight: 24 },
  empty: { marginHorizontal: 2, fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  row: { paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kind: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  chip: { height: 22, paddingLeft: 7, paddingRight: 9, borderRadius: 11, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipT: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 15, color: Colors.ink },
  sp: { flex: 1 },
  date: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  reason: { gap: 2, paddingTop: 10, borderTopWidth: 1.5, borderColor: Colors.line },
  reasonK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17, color: Colors.rateLow },
  reasonT: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.ink },
  // 맡은 세션 줄 (내 수업 카드와 같은 모양)
  list: { paddingVertical: 6, paddingHorizontal: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  lineTop: { borderTopWidth: 1.5, borderColor: Colors.line },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: Colors.ink },
  lineTx: { flex: 1, minWidth: 0 },
  lineB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  lineS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  holdB: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  holdS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
});

/** 회원 전용 화면 (state/access 'myStudy'): 비회원이 알림 · 주소로 바로 들어와도 '지점 회원이 되면 열려요' 칸만 보여요 */
export default function MyStudyScreenGate() {
  return (
    <MemberOnly feature="myStudy" title="내 스터디">
      <MyStudyScreen />
    </MemberOnly>
  );
}
