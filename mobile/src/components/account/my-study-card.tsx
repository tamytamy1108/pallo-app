import { router } from '@/lib/router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useCancelChange, usePendingChange } from '@/api/change-requests';
import { apiErrorMessage } from '@/api/errors';
import { langColor, type DayOfWeekName, type MyPageLeading, type MyPageStudy, type MyPageStudyTeam } from '@/api/my-page';
import { MemberFace } from '@/components/common/member-face';
import { Pressable } from '@/components/ui/pressable';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { levelShort } from '@/data/account';
import { sfx } from '@/lib/feedback';
import { useMe } from '@/state/me';

import { Box, Lift } from './parts';
import { RequestSummary } from './request-summary';

const DAY_ORDER: DayOfWeekName[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const DAY_KO = '월화수목금토일';

/** 팀 목록 = 시간 순 타임라인: 월요일부터 가는 순서 (프로토타입 myStudyHTML 의 first()) */
const firstDay = (t: MyPageStudyTeam) => Math.min(7, ...t.days.map((d) => DAY_ORDER.indexOf(d)));
/** 남은 횟수 글자 (null = 제한 없음) */
/** 남은 변경 횟수 — 연기 · 팀 변경 · 지점 이동이 한 횟수를 같이 써요 (null = 무제한) */
const leftText = (n: number | null) => (n == null ? '무제한' : `${n}회`);
/** 'YYYY-MM-DD' → 'YYYY.MM.DD' */
const dot = (iso: string) => iso.replaceAll('-', '.');

/**
 * 마이 화면의 '내 스터디' 카드 (내 프로필 · 이용권 · 팀 시간표 · [연기 · 팀 · 지점 변경]) — 남은 횟수 고리 · 무료 줄은 뺐어요 (D안) — 마이 화면이 그대로 넣어요.
 * 프로토타입 myStudyHTML (.my-study.ms-a). 신청 중이면 '○○ 신청 · 운영진 확인 중' + [신청 취소].
 * 값은 마이 BFF(GET /me/mypage study) 그대로 — 이용 중인 멤버십 하나와 그 지점에서 듣는 팀. 신청 중 표시는 신청 목록(GET /me/change-requests/history)의 대기 건.
 * title={false} 면 위 '내 스터디' 제목 없이. head = 카드 맨 위 칸 (리딩 팀 · 내 스터디 · 지점 탭 — StudyTabs).
 * 멤버십 종류(kind): 프로 혜택 · 서포터 스텝은 기간 대신 안내 · 레벨 · 홀딩 중인 멤버십을 보여 주고, 앱에서 연기 · 변경을 신청하지 않아요
 * (버튼 대신 '매니저에게 직접' 안내 · 팀 등록과 상관없이 출석해요 — 2026-12-01 사용자).
 */
export function MyStudyCard({ study, title = true, head }: { study: MyPageStudy; title?: boolean; head?: ReactNode }) {
  const me = useMe();
  const kind = study.kind ?? 'MEMBERSHIP';
  // 프로 혜택 · 서포터 스텝: 앱에서 신청하지 않아요
  const byManager = kind !== 'MEMBERSHIP';
  // 운영진이 승인 · 반려하기 전(대기)에만 '확인 중' + [신청 취소] 를 보여요 (api/change-requests — 서버 신청 목록의 대기 건)
  const req = usePendingChange();
  const cancel = useCancelChange();
  const [askCancel, setAskCancel] = useState(false);
  // 두 지점을 같이 다니면 지점 안내 보드처럼 위 칸에서 지점을 골라 그 지점 팀만 봐요 (내 지점이 먼저)
  const brOf = (t: MyPageStudyTeam) => t.branchName ?? study.branchName;
  const branches = [...new Set([study.branchName, ...study.teams.map(brOf)])].filter((b) => study.teams.some((t) => brOf(t) === b));
  const [br, setBr] = useState(branches[0] ?? study.branchName);
  const teams = study.teams
    .filter((t) => branches.length < 2 || brOf(t) === br)
    .sort((p, q) => firstDay(p) - firstDay(q));
  // 서버가 이용 기간을 안 정한 멤버십(날짜 null → '')이면 기간 줄을 통째로 빼요 (' ~ ' 만 남지 않게)
  const period = study.startDate || study.endDate ? `${dot(study.startDate)} ~ ${dot(study.endDate)}`.trim() : '';
  const weekly = study.teams.reduce((a, t) => a + t.days.length, 0);

  return (
    <View style={styles.wrap}>
      {title ? (
        <PText style={styles.secTitle} accessibilityRole="header">
          내 스터디
        </PText>
      ) : null}
      <Box style={styles.card}>
        {head}
        <View style={styles.top}>
          {/* 왼쪽: 내 프로필 (D안, 2026-11-25) — 남은 횟수 고리 대신 내 캐릭터 · 이름 */}
          <Profile name={me.name} />
          <View style={styles.info}>
            {kind === 'PRO_BENEFIT' ? (
              <>
                {/* 프로 혜택: 멤버였다가 프로면 원래 멤버십은 무한 홀딩 · 본인 레벨(멤버로 참여하는 레벨) */}
                <View style={styles.pl}>
                  <PText style={styles.plan}>{study.membershipName}</PText>
                  <PText style={styles.period}>{study.heldMembership ? '프로 활동하는 동안 들어요' : '멤버십 없이 들어요'}</PText>
                </View>
                {study.heldMembership ? <KV k="멤버십" v={`${study.heldMembership.name} · 홀딩 중`} /> : null}
                {study.level ? <KV k="레벨" v={levelShort(study.level)} /> : null}
              </>
            ) : kind === 'SUPPORTER' ? (
              // 서포터 스텝 (워킹 · 기타 스텝): 멤버십 이름 · 시작한 날 (끝나는 날은 정해지지 않아요) · 본인 레벨
              <>
                <View style={styles.pl}>
                  <PText style={styles.plan}>{study.membershipName}</PText>
                  {study.startDate ? (
                    <PText style={styles.period} accessibilityLabel={`${dot(study.startDate)}부터`}>{`${dot(study.startDate)} ~`}</PText>
                  ) : null}
                </View>
                {study.level ? <KV k="레벨" v={levelShort(study.level)} /> : null}
              </>
            ) : (
              <>
                <View style={styles.pl}>
                  <PText style={styles.plan}>{study.membershipName}</PText>
                  {/* 이 날까지 남은 횟수를 써요 (멤버십마다 사용 가능 기간이 달라요) */}
                  {period ? (
                    <>
                      <PText style={styles.periodK}>잔여 횟수 유효기간</PText>
                      <PText style={styles.period} accessibilityLabel={`잔여 횟수 유효기간 ${period}${study.endDate ? `, ${dot(study.endDate)}까지` : ''}`}>
                        {period}
                      </PText>
                    </>
                  ) : null}
                </View>
                {/* 연기 · 변경은 한 횟수를 같이 써요 — 둘로 나눠 보이지 않고 남은 횟수 하나만 (BFF 는 아직 두 칸이라 연기 칸 값을 써요) */}
                {/* 남은 횟수만 ('무제한' · '3회') — 사용 가능 기간(study.usablePeriod)은 보여 주지 않아요 (2026-11-28) */}
                <KV k="연기 · 변경" v={leftText(study.remainingHoldingCount)} />
                {/* 멤버십 정책 (PREMIUM = 최대 3팀 · 주 4회) — 서버가 안 주면 지금 팀 수 · 요일 수 */}
                <KV k="팀" v={study.planRule ?? `${study.teams.length}팀 · 주 ${weekly}회`} />
              </>
            )}
          </View>
        </View>

        {branches.length > 1 ? (
          <View style={styles.seg} accessibilityRole="tablist">
            {branches.map((b) => {
              const on = b === br;
              return (
                <Pressable
                  key={b}
                  onPress={() => {
                    sfx('tap');
                    setBr(b);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={[styles.segBtn, on && styles.segOn]}>
                  <PText style={[styles.segT, on && styles.segTOn]}>{b}</PText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* 등록된 팀이 없으면(프로 혜택 · 서포터 스텝) 시간표 칸을 안 그려요 */}
        {teams.length ? <Timeline teams={teams} branchOf={brOf} /> : null}

        {byManager ? <ByManagerNote /> : null}

        {byManager ? null : req ? (
          <View style={styles.rq}>
            <PText style={styles.rqB}>{`${req.label} 신청 · 운영진 확인 중`}</PText>
            <RequestSummary txt={req.txt} />
            <Pressable
              onPress={() => {
                sfx('tap');
                setAskCancel(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${req.label} 신청 취소`}
              hitSlop={8}
              style={styles.rqCancel}>
              <PText style={styles.rqCancelText}>신청 취소</PText>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => {
              sfx('tap');
              router.push('/me/change');
            }}
            accessibilityRole="button"
            accessibilityLabel="연기 · 팀 · 지점 변경"
            style={styles.goWrap}>
            {({ pressed }) => (
              <Lift radius={23} dx={3} dy={3} pressed={pressed}>
                <View style={styles.go}>
                  <PText style={styles.goText}>연기 · 팀 · 지점 변경</PText>
                </View>
              </Lift>
            )}
          </Pressable>
        )}
      </Box>

      {/* 신청 취소 확인 (프로토타입 lgSheet '신청을 취소할까요?') */}
      <Sheet
        open={askCancel}
        onClose={() => setAskCancel(false)}
        title="신청을 취소할까요?"
        footer={
          <View>
            <Button
              label={cancel.isPending ? '취소하는 중…' : '신청 취소'}
              variant="secondary"
              wide
              onPress={() => {
                if (!req || cancel.isPending) return;
                cancel.mutate(
                  { id: req.id, kind: req.kind },
                  {
                    onSuccess: () => {
                      setAskCancel(false);
                      showToast('신청을 취소했어요');
                    },
                    onError: (e) => showWarnToast(apiErrorMessage(e)),
                  },
                );
              }}
            />
          </View>
        }>
        <PText style={styles.ds}>{`${req?.label ?? ''} 신청을 취소해요. 지금 일정은 그대로예요.`}</PText>
      </Sheet>
    </View>
  );
}

/**
 * 리딩 팀 카드 (프로) — 내 스터디 카드와 같은 모양에 정보만 달라요 (2026-12-01 시안 A안):
 * 프로 · PRO 글자 · 리딩 시작한 날 · 담당 팀 수 · 지점 + 맡은 팀 시간표. 연기 · 변경 버튼은 없어요.
 */
export function MyLeadCard({ leading, head }: { leading: MyPageLeading; head?: ReactNode }) {
  const me = useMe();
  const teams = [...leading.teams].sort((p, q) => firstDay(p) - firstDay(q));
  const weekly = leading.teams.reduce((a, t) => a + t.days.length, 0);
  return (
    <Box style={styles.card}>
      {head}
      <View style={styles.top}>
        <Profile name={me.name} />
        <View style={styles.info}>
          <View style={styles.pl}>
            <View style={styles.planRow}>
              <PText style={styles.plan}>프로</PText>
              <View style={styles.proTag}>
                <PText style={styles.proTagT} color={Colors.white}>
                  PRO
                </PText>
              </View>
            </View>
            <PText style={styles.period} accessibilityLabel={`${dot(leading.since)}부터 리딩`}>{`${dot(leading.since)} ~`}</PText>
          </View>
          <KV k="담당 팀" v={`${leading.teams.length}팀 · 주 ${weekly}회`} />
          <KV k="지점" v={leading.branchName} />
        </View>
      </View>
      {teams.length ? <Timeline teams={teams} branchOf={(t) => t.branchName ?? leading.branchName} /> : null}
    </Box>
  );
}

/** 카드 맨 위 탭 (리딩 팀 · 내 스터디 · 지점마다 멤버십) — 지점 고르기 칸과 같은 모양 */
export function CardTabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={[styles.seg, styles.segTop]} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            onPress={() => {
              sfx('tap');
              onChange(t.key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segBtn, on && styles.segOn]}>
            <PText style={[styles.segT, on && styles.segTOn]}>{t.label}</PText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 왼쪽: 내 캐릭터 · 이름 */
function Profile({ name }: { name: string }) {
  return (
    <View style={styles.prof}>
      <MemberFace name={name} me size={96} />
      <PText style={styles.profName} numberOfLines={1}>
        {name}
      </PText>
    </View>
  );
}

/** 팀 시간표 (월요일부터) — 아래 줄은 지점만 (프로 이름은 안 보여요) */
function Timeline({ teams, branchOf }: { teams: MyPageStudyTeam[]; branchOf: (t: MyPageStudyTeam) => string }) {
  return (
    <View style={styles.tl}>
      {teams.length > 1 ? <View style={styles.tlLine} /> : null}
      {teams.map((t) => {
        const [h, m] = t.time.split(':').map(Number);
        const ap = h < 12 ? '오전' : h < 18 ? '오후' : '저녁';
        const ds = t.days.map((d) => DAY_KO[DAY_ORDER.indexOf(d)]).join(' · ');
        return (
          <View key={t.courseId} style={styles.r}>
            <View style={[styles.dot, { backgroundColor: langColor(t.languageLabel) }]} />
            <View style={styles.tm}>
              <PText style={styles.tmB}>{`${h % 12 || 12}:${String(m || 0).padStart(2, '0')}`}</PText>
              <PText style={styles.tmS}>{`${ds} ${ap}`}</PText>
            </View>
            <View style={styles.tx}>
              <PText style={styles.txB}>{t.courseTitle}</PText>
              <PText style={styles.txS}>{branchOf(t)}</PText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** 프로 혜택 · 서포터 스텝: 팀 등록과 상관없이 출석 · 연기 · 변경은 매니저에게 직접 (버튼 자리) */
function ByManagerNote() {
  return (
    <View style={styles.note}>
      <PText style={styles.noteB}>팀에 등록되어 있지 않아도 출석 체크를 지원해요</PText>
      <PText style={styles.noteS}>연기 · 팀 · 지점 이동은 매니저에게 직접 말해 주세요</PText>
    </View>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kv}>
      <PText style={styles.kvK}>{k}</PText>
      <PText style={styles.kvV} numberOfLines={1}>
        {v}
      </PText>
    </View>
  );
}

const styles = StyleSheet.create({
  // 지점 고르기 칸 (지점 안내 보드 BranchSeg 와 같은 모양)
  seg: { flexDirection: 'row', gap: 4, marginTop: 14, padding: 4, borderRadius: 14, backgroundColor: '#EFE8D8' },
  segBtn: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink },
  segT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.inkSub },
  segTOn: { color: Colors.ink },
  // 카드 맨 위 탭 (리딩 팀 · 내 스터디 · 지점마다 멤버십)
  segTop: { marginTop: 0, marginBottom: 16 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  proTag: { height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center', backgroundColor: Colors.purple },
  proTagT: { fontFamily: Font.display, fontSize: 11, lineHeight: 14, letterSpacing: 0.4 },
  note: { marginTop: 16, paddingTop: 12, paddingBottom: 2, gap: 4, borderTopWidth: 1.5, borderColor: Colors.line },
  noteB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  noteS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  wrap: { gap: 12 },
  flex: { flex: 1 },
  secTitle: { marginTop: 6, marginHorizontal: 2, fontFamily: Font.display, fontSize: 17, lineHeight: 24 },
  card: { padding: 18 },
  // 멤버십 이름(PREMIUM · 프로 혜택 · 서포터 스텝 · 프로)은 늘 카드 위쪽에 — 줄이 적어도 가운데로 내려가지 않게 (2026-12-01)
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  prof: { width: 104, alignItems: 'center', gap: 8 },
  profName: { maxWidth: 104, fontFamily: Font.body900, fontSize: 14, lineHeight: 18 },
  info: { flex: 1, minWidth: 0 },
  pl: { gap: 2, marginBottom: 8 },
  plan: { fontFamily: Font.body900, fontSize: 18, lineHeight: 26 },
  periodK: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15, color: Colors.inkSub, marginTop: 2 },
  period: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  kv: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, borderTopWidth: 1.5, borderColor: Colors.line },
  kvK: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  kvV: { flexShrink: 1, fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  tl: { marginTop: 16, paddingTop: 8, paddingBottom: 2, paddingLeft: 22, borderTopWidth: 1.5, borderColor: Colors.line },
  tlLine: { position: 'absolute', left: 6, top: 26, bottom: 26, width: 2, borderRadius: 1, backgroundColor: Colors.line },
  r: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12 },
  dot: { position: 'absolute', left: -22, top: '50%', marginTop: -7, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: Colors.ink },
  tm: { width: 66, gap: 2 },
  tmB: { fontFamily: Font.display, fontSize: 14, lineHeight: 16 },
  tmS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  tx: { flex: 1, minWidth: 0, gap: 2 },
  txB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  txS: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  goWrap: { marginTop: 4 },
  go: { height: 46, borderRadius: 23, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  goText: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  rq: { marginTop: 12, paddingTop: 12, paddingBottom: 4, gap: 6, borderTopWidth: 1.5, borderColor: Colors.line },
  rqB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20, color: Colors.purple },
  rqCancel: { alignSelf: 'flex-start', marginTop: 6, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.white, paddingHorizontal: 14, justifyContent: 'center' },
  rqCancelText: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
  ds: { fontFamily: Font.body700, fontSize: 15, lineHeight: 23, color: Colors.inkSub },
});
