import { useLocalSearchParams } from 'expo-router';
import { type ReactElement, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiErrorMessage } from '@/api/errors';
import { useMyReports, type MyReportRow } from '@/api/use-my-reports';
import { useMySanctions, type MySanctionRow } from '@/api/use-my-sanctions';
import { AccountPage, UnderTabs } from '@/components/account/parts';
import { SkeletonRows } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';

type Tab = 'mine' | 'warn';

/** 두 목록이 같이 쓰는 쪽 단위 목록 상태 (use-my-reports · use-my-sanctions 가 같은 모양을 돌려줘요) */
type PagedList<T> = {
  rows: T[];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  hasNext: boolean;
  isFetchingNext: boolean;
  loadMore: () => void;
  refetch: () => void;
};

/**
 * 설정 › 신고 내역 (프로토타입 reportsHTML): 내가 한 신고(대상 · 사유 · 날짜 · 접수 / 처리 완료 / 반려 · 처리 결과) · 받은 경고.
 * 내가 한 신고는 GET /me/reports, 받은 경고는 GET /me/sanctions (둘 다 쪽 단위). ?tab=warn 이면 받은 경고부터
 * — 경고 알림(SANCTION)을 누르면 여기로 와요.
 */
export default function ReportsScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'warn' ? 'warn' : 'mine');
  const mine = useMyReports();
  const warn = useMySanctions();
  return (
    <AccountPage title="신고 내역" plain>
      <UnderTabs
        tabs={[
          ['mine', mine.isPending ? '내가 한 신고' : `내가 한 신고 ${mine.total}`],
          ['warn', warn.isPending ? '받은 경고' : `받은 경고 ${warn.total}`],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'mine' ? (
        <PagedRows
          q={mine}
          empty={'아직 한 신고가 없어요.\n신고한 사람은 상대에게 알려지지 않아요.'}
          footer="신고한 사람은 상대에게 알려지지 않아요."
          render={(r) => <ReportRow r={r} />}
        />
      ) : (
        <PagedRows
          q={warn}
          empty={'받은 경고가 없어요.\n경고를 받으면 여기서 이유를 볼 수 있어요.'}
          footer="경고는 매니저가 신고 내용을 확인한 뒤에 보내요."
          render={(s) => <SanctionRow s={s} />}
        />
      )}
    </AccountPage>
  );
}

function PagedRows<T extends { id: string }>({
  q,
  empty,
  footer,
  render,
}: {
  q: PagedList<T>;
  empty: string;
  footer: string;
  render: (item: T) => ReactElement;
}) {
  const insets = useSafeAreaInsets();
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState message={apiErrorMessage(q.error)} onRetry={q.refetch} />;
  if (q.rows.length === 0)
    return (
      <View style={styles.side}>
        <EmptyState title={empty} />
      </View>
    );
  return (
    <FlatList
      data={q.rows}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => render(item)}
      onEndReached={() => {
        if (q.hasNext && !q.isFetchingNext) q.loadMore();
      }}
      onEndReachedThreshold={0.5}
      contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + ScrollEnd }]}
      ListFooterComponent={
        q.isFetchingNext ? <SkeletonRows rows={2} style={styles.more} /> : <PText style={styles.note}>{footer}</PText>
      }
    />
  );
}

function ReportRow({ r }: { r: MyReportRow }) {
  const after = r.result ? ` · ${r.result}` : r.pending ? ' · 매니저가 24시간 안에 확인해요' : '';
  return (
    <View style={styles.row}>
      <PText style={styles.tg}>{`${r.kind} · ${r.date}`}</PText>
      <PText style={styles.b}>{`${r.name} · ${r.reason}`}</PText>
      <PText style={styles.s}>
        <PText style={[styles.s, r.pending && styles.rf, r.rejected && styles.rj]}>{r.status}</PText>
        {after}
      </PText>
    </View>
  );
}

function SanctionRow({ s }: { s: MySanctionRow }) {
  return (
    <View style={styles.row}>
      <PText style={[styles.tg, styles.warnTg]}>{`${s.kind} · ${s.date}${s.until ? ` · ${s.until}` : ''}`}</PText>
      <PText style={styles.b}>{s.reason ? `${s.title} · ${s.reason}` : s.title}</PText>
      <PText style={styles.s}>{s.memo}</PText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 3, paddingVertical: 16, borderBottomWidth: 1.5, borderColor: Colors.line },
  tg: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  warnTg: { color: Colors.rosePink },
  b: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 22 },
  s: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  body: { paddingHorizontal: 16, paddingTop: 4 },
  // 빈 화면은 불러오는 중 · 오류처럼 탭 줄 아래 EMPTY_PAD 그대로 (목록용 위 4 를 더해 44 였어요)
  side: { paddingHorizontal: 16 },
  rf: { color: Colors.rosePink },
  rj: { color: Colors.ink },
  note: { marginTop: 14, fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  more: { marginTop: 14 },
});
