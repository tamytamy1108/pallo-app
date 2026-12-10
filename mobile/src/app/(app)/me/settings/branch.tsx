import { router } from '@/lib/router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LinkRequestStatus } from '@/api/branch-link';
import { useMyLinkRequests, type LinkRequestRow } from '@/api/use-link-requests';
import { AccountPage, Head, TextLink } from '@/components/account/parts';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/pill';
import { Pressable } from '@/components/ui/pressable';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { isMember } from '@/state/access';
import { myBranches, useMe } from '@/state/me';
import { getOnboarding, updateOnboarding } from '@/state/onboarding';

const STATUS: Record<LinkRequestStatus, { label: string; variant: 'yellow' | 'soft' | 'dark' }> = {
  PENDING: { label: '확인 중', variant: 'yellow' },
  APPROVED: { label: '연동됨', variant: 'dark' },
  REJECTED: { label: '반려됨', variant: 'soft' },
};

const pad = (n: number) => String(n).padStart(2, '0');
/** 'YYYY.MM.DD' (기기 시간대) */
const day = (instant: string) => {
  const d = new Date(instant);
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
};
/** 'YYYY.MM.DD HH:mm' (기기 시간대) */
const dayTime = (instant: string) => {
  const d = new Date(instant);
  return `${day(instant)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 연동 요청 화면으로 — 지점 회원 길로 맞추고, 다시 요청이면 그 지점 · 보냈던 이름 · 번호를 미리 채워요 */
function openLinkRequest(from?: LinkRequestRow) {
  const s = getOnboarding();
  updateOnboarding(
    from
      ? { path: 'member', branch: from.branchName, branchCode: from.branchCode, realName: from.realName ?? s.realName, phone: from.phone ?? s.phone }
      : { path: 'member', branch: '', branchCode: '' },
  );
  router.push('/onboarding/link');
}

/**
 * 설정 › 내 지점 (/me/settings/branch) — 내가 보낸 지점 연동 요청 전부 (가입 때 · 가입 뒤). 누구나 열어요.
 * 연동된 지점(회원만 · 지금 연동된 지점 모두) / 확인 중(최근 순) / 연동 이력(연동됨 · 반려됨, 최근 순). 줄을 누르면 요청 내용 시트 — 보낸 이름 · 번호 · 요청 · 처리 시각 · 지점이 남긴 말.
 * 이미 연동된 회원은 결과만: 연동된 지점 + 연동 이력 (확인 중 · 다른 지점 요청 · 다시 요청하기 없음 — 지점 하나만 연동되면 돼요).
 * 반려된 요청이 그 지점의 가장 최근 요청이면 [다시 요청하기] (보냈던 값으로 칸을 채워 연동 요청 화면으로). 아래 '다른 지점 연동 요청하기'.
 * API: GET /me/branch-link-requests (api/use-link-requests) — mock 을 끄면 실제 서버. 상세는 목록 값으로 그려요 (서버에 단건 조회 없음).
 */
export default function MyBranchLinksScreen() {
  const q = useMyLinkRequests();
  const me = useMe();
  const linked = isMember(me) ? myBranches(me) : [];
  const [open, setOpen] = useState<LinkRequestRow | null>(null);
  // 맨 위에 오는 칸 (그 칸 머리만 위 여백 없이 제목 줄 아래 16 에)
  const top = linked.length ? 'linked' : q.data?.pending.length ? 'pending' : 'done';

  let body;
  if (q.isPending) body = <LoadingState />;
  else if (q.isError) body = <ErrorState onRetry={() => q.refetch()} />;
  else if (!linked.length && !q.data.pending.length && !q.data.done.length)
    body = <EmptyState title={'아직 보낸 지점 연동 요청이 없어요.'} link={{ label: '지점 연동 요청하기 ›', onPress: () => openLinkRequest() }} />;
  else
    body = (
      <>
        {/* 지금 연동된 지점 (회원만 · 2026-11-28): 요청 이력이 없어도 보여요. 그 지점의 마지막 '연동됨' 요청이 있으면 날짜 · 누르면 요청 내용 */}
        {linked.length ? (
          <View>
            <Head style={top === 'linked' ? styles.first : undefined}>연동된 지점</Head>
            {linked.map((b) => {
              const r = q.data.done.find((x) => x.branchName === b && x.status === 'APPROVED');
              return <LinkedRow key={b} branch={b} r={r} onPress={r ? () => setOpen(r) : undefined} />;
            })}
          </View>
        ) : null}
        {/* 이미 연동된 회원은 연동 결과(연동됨 · 반려됨)만 — 확인 중 요청 · 다른 지점 요청 · 다시 요청하기는 안 보여요 (2026-11-28) */}
        {!linked.length && q.data.pending.length ? (
          <View>
            <Head style={top === 'pending' ? styles.first : undefined}>확인 중</Head>
            {q.data.pending.map((r) => (
              <LinkRow key={r.id} r={r} onPress={() => setOpen(r)} />
            ))}
          </View>
        ) : null}
        {q.data.done.length ? (
          <View>
            <Head style={top === 'done' ? styles.first : undefined}>연동 이력</Head>
            {q.data.done.map((r) => (
              <LinkRow key={r.id} r={r} onPress={() => setOpen(r)} />
            ))}
          </View>
        ) : null}
        {!linked.length ? (
          <View style={styles.more}>
            <TextLink label="다른 지점 연동 요청하기 ›" onPress={() => openLinkRequest()} />
          </View>
        ) : null}
      </>
    );

  return (
    <AccountPage title="내 지점" bodyStyle={styles.body}>
      {body}
      <LinkSheet
        r={open}
        retryable={!linked.length}
        onClose={() => setOpen(null)}
        onRetry={(r) => {
          setOpen(null);
          openLinkRequest(r);
        }}
      />
    </AccountPage>
  );
}

/** 연동된 지점 한 줄: 지점 이름 + 연동된 날(요청 이력에 있으면) + 연동됨. 이력이 없으면 눌리지 않아요 */
function LinkedRow({ branch, r, onPress }: { branch: string; r: LinkRequestRow | undefined; onPress: (() => void) | undefined }) {
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              sfx('tap');
              onPress();
            }
          : undefined
      }
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${branch} 연동됨${onPress ? ' 연동 요청 내용' : ''}`}
      style={({ pressed }) => [styles.row, pressed && onPress && styles.pressed]}>
      <View style={styles.flex}>
        <PText style={styles.b} numberOfLines={1}>
          {branch}
        </PText>
        {r?.decidedAt ? (
          <PText style={styles.s} color={Colors.inkSub} numberOfLines={1}>
            {`${day(r.decidedAt)} 연동`}
          </PText>
        ) : null}
      </View>
      <Pill label={STATUS.APPROVED.label} variant={STATUS.APPROVED.variant} />
    </Pressable>
  );
}

function LinkRow({ r, onPress }: { r: LinkRequestRow; onPress: () => void }) {
  const st = STATUS[r.status];
  const past = r.status !== 'PENDING';
  return (
    <Pressable
      onPress={() => {
        sfx('tap');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${r.branchName} ${st.label} 연동 요청 내용`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.flex}>
        <PText style={styles.b} color={past ? Colors.inkSub : Colors.ink} numberOfLines={1}>
          {r.branchName}
        </PText>
        <PText style={styles.s} color={Colors.inkSub} numberOfLines={1}>
          {r.status === 'PENDING' || !r.decidedAt ? `${day(r.createdAt)} 요청` : `${day(r.createdAt)} 요청 · ${day(r.decidedAt)} ${r.status === 'APPROVED' ? '연동' : '반려'}`}
        </PText>
      </View>
      <Pill label={st.label} variant={st.variant} />
    </Pressable>
  );
}

/** retryable: 아직 연동된 지점이 없을 때만 반려된 요청을 [다시 요청하기] (연동된 회원은 결과만 봐요) */
function LinkSheet({ r, retryable, onClose, onRetry }: { r: LinkRequestRow | null; retryable: boolean; onClose: () => void; onRetry: (r: LinkRequestRow) => void }) {
  const retry = retryable && !!r?.canRetry;
  const rows: [string, string][] = r
    ? [
        ['지점', r.branchName],
        ['상태', STATUS[r.status].label],
        // 옛 앱으로 보낸 요청에는 이름 · 번호가 없어요
        ...(r.realName ? ([['이름', r.realName]] as [string, string][]) : []),
        ...(r.phone ? ([['휴대폰', r.phone]] as [string, string][]) : []),
        ['요청한 때', dayTime(r.createdAt)],
        ...(r.decidedAt ? ([[r.status === 'APPROVED' ? '연동된 때' : '반려된 때', dayTime(r.decidedAt)]] as [string, string][]) : []),
        ...(r.status === 'REJECTED' ? ([['지점이 남긴 말', r.rejectionReason || '남긴 말이 없어요']] as [string, string][]) : []),
      ]
    : [];
  const hint = !r
    ? ''
    : r.status === 'PENDING'
      ? '지점에서 등록된 이름 · 번호로 회원을 찾고 있어요. 연동되면 알려 드려요.'
      : r.status === 'APPROVED'
        ? '이 지점 회원으로 연동됐어요. 출석 · 스터디를 앱에서 볼 수 있어요.'
        : !retryable
          ? '이미 연동된 지점이 있어서 다시 요청하지 않아도 돼요.'
          : r.canRetry
            ? '지점에 등록한 이름 · 번호와 같게 수정해서 다시 요청해 보세요.'
            : '이 지점에는 이 뒤에 다시 보낸 요청이 있어요.';
  return (
    <Sheet
      open={!!r}
      onClose={onClose}
      title="연동 요청 내용"
      footer={retry && r ? <Button label="다시 요청하기" wide onPress={() => onRetry(r)} /> : <Button label="확인" wide onPress={onClose} />}>
      {r ? (
        <>
          <View style={styles.card}>
            {rows.map(([label, value], i) => (
              <View key={label} style={[styles.sRow, i < rows.length - 1 && styles.sRowLine]}>
                <PText style={styles.sLabel} color={Colors.inkSub}>
                  {label}
                </PText>
                <PText style={styles.sValue}>{value}</PText>
              </View>
            ))}
          </View>
          <PText style={styles.hint} color={Colors.inkSub}>
            {hint}
          </PText>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  body: { gap: 18 },
  // 맨 위 머리는 제목 줄 아래 16 (AccountPage 기본) 에 바로 — 머리 위 22 는 두 번째 칸부터 (2026-12-07)
  first: { marginTop: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, borderBottomWidth: 1.5, borderColor: Colors.line },
  b: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 22 },
  s: { marginTop: 3, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  more: { alignItems: 'center', paddingVertical: 4 },
  card: { borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, paddingHorizontal: 14 },
  sRow: { flexDirection: 'row', gap: 12, paddingVertical: 11 },
  sRowLine: { borderBottomWidth: 1.5, borderColor: Colors.line },
  sLabel: { width: 88, fontFamily: Font.body800, fontSize: 13, lineHeight: 20 },
  sValue: { flex: 1, fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  hint: { marginTop: 12, fontFamily: Font.body600, fontSize: 12.5, lineHeight: 19 },
});
