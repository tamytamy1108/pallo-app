/**
 * 내 리워드 화면 조각 (app/(app)/me/rewards.tsx). 값은 state/rewards-overview 훅이 만들고, 여기는 그리기만 해요.
 * 모양은 임시예요 — 고른 시안이 오면 이 파일의 조각만 바꾸면 돼요 (화면 · 훅은 그대로).
 */
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AvatarStage } from '@/components/character/avatar';
import { LgIcon, SparkIcon } from '@/components/my/icons';
import { wearReward } from '@/components/my/reward-sheet';
import { Pill } from '@/components/ui/pill';
import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { EmptyState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, Radius } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { useMyAvatar } from '@/state/avatar';
import type { RewardStatus } from '@/state/reward-status';
import type { PointOverview, RewardTab, SparkOverview, SparkWay } from '@/state/rewards-overview';

const go = (href: string) => () => {
  sfx('tap');
  router.push(href as Href);
};

/* ───────── 맨 위 요약 세 칸 ───────── */

export function SummaryRow({ sparks, points, openCount, onPick }: { sparks: number | null; points: number; openCount: number; onPick: (t: RewardTab) => void }) {
  const cells: { tab: RewardTab; icon: ReactNode; value: string; label: string }[] = [
    { tab: 'sparks', icon: <SparkIcon size={16} />, value: sparks == null ? '–' : sparks.toLocaleString(), label: '스파크' },
    { tab: 'points', icon: <PText style={styles.pIc}>P</PText>, value: points.toLocaleString(), label: '이번 주 포인트' },
    { tab: 'rewards', icon: <LgIcon name="gift" size={16} />, value: `${openCount}개`, label: '진행 중 보상' },
  ];
  return (
    <View style={styles.sumRow}>
      {cells.map((c) => (
        <Pressable key={c.tab} onPress={() => onPick(c.tab)} accessibilityRole="button" accessibilityLabel={`${c.label} ${c.value} · 보러 가기`} style={styles.sumWrap}>
          {({ pressed }) => (
            <Raised radius={16} pressed={pressed}>
              <View style={styles.sum}>
                <View style={styles.sumTop}>
                  {c.icon}
                  <PText style={styles.sumV}>{c.value}</PText>
                </View>
                <PText style={styles.sumL}>{c.label}</PText>
              </View>
            </Raised>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** 칸 제목 + 오른쪽 링크 */
export function PartHead({ title, more, href }: { title: string; more?: string; href?: string }) {
  return (
    <View style={styles.head}>
      <PText style={styles.headT} accessibilityRole="header">
        {title}
      </PText>
      {more && href ? (
        <Pressable onPress={go(href)} accessibilityRole="button" accessibilityLabel={more.replace(' ›', '')} hitSlop={10}>
          <PText style={styles.more}>{more}</PText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 진행 막대 (장식 · 읽는 값은 옆 글자) */
function Bar({ ratio, off = false }: { ratio: number; off?: boolean }) {
  return (
    <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.fill, off && styles.fillOff, { width: `${Math.round(Math.min(1, ratio) * 100)}%` }]} />
    </View>
  );
}

/* ───────── 스파크 ───────── */

export function SparkPart({ s }: { s: SparkOverview }) {
  return (
    <View style={styles.part}>
      <PartHead title="스파크" more="꾸미기에서 쓰기 ›" href="/me/customize" />
      <View style={styles.box}>
        <View style={styles.bigRow}>
          <SparkIcon size={20} />
          <PText style={styles.big}>{s.balance == null ? '–' : s.balance.toLocaleString()}</PText>
          <PText style={styles.bigSub}>{`이번 주 +${s.weekEarned.toLocaleString()}`}</PText>
        </View>
        {s.ways.map((w) => (
          <SparkRow key={w.key} w={w} />
        ))}
      </View>
    </View>
  );
}

export function SparkRow({ w }: { w: SparkWay }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${w.label} 스파크 ${w.amount} · ${w.status}`}>
      <View style={styles.rowTop}>
        <PText style={styles.rowL}>{w.label}</PText>
        <PText style={styles.rowAmt}>{`+${w.amount}`}</PText>
      </View>
      {w.progress ? (
        <View style={styles.progRow}>
          <Bar ratio={w.progress.cur / w.progress.need} />
          <PText style={styles.count}>{`${w.progress.cur}/${w.progress.need}`}</PText>
        </View>
      ) : null}
      <View style={styles.rowStatus}>
        {w.done ? <LgIcon name="check" size={13} stroke={Colors.rateHigh} sw={3} /> : null}
        <PText style={[styles.status, w.done && styles.statusDone]}>{w.status}</PText>
      </View>
    </View>
  );
}

/* ───────── 포인트 ───────── */

export function PointSummary({ p }: { p: PointOverview }) {
  return (
    <View style={styles.part}>
      <PartHead title="포인트" more="랭킹 보기 ›" href="/me/ranking" />
      <View style={styles.box}>
        <View style={styles.bigRow} accessible accessibilityLabel={`이번 주 ${p.points}포인트 · ${p.status}`}>
          <PText style={styles.big}>{`${p.points.toLocaleString()}P`}</PText>
          <PText style={styles.bigSub}>이번 주</PText>
        </View>
        <PText style={styles.status}>{p.status}</PText>
        {p.ways.map((w) => (
          <View key={w.label} style={[styles.rowTop, styles.wayRow]}>
            <PText style={styles.rowL}>{w.label}</PText>
            <PText style={styles.rowAmt}>{w.value}</PText>
          </View>
        ))}
        <PText style={styles.note}>{p.resetNote}</PText>
      </View>
    </View>
  );
}

/* ───────── 보상 ───────── */

export function RewardSection({ title, list, empty }: { title: string; list: RewardStatus[]; empty: string }) {
  return (
    <View style={styles.sub}>
      <PText style={styles.subT}>{list.length ? `${title} ${list.length}` : title}</PText>
      {list.length === 0 ? (
        <EmptyState title={empty} compact />
      ) : (
        list.map((s) => <RewardCard key={s.rule.id} s={s} />)
      )}
    </View>
  );
}

const PHASE_LABEL = { got: '받음', open: '진행 중', ended: '기간 끝남' } as const;

export function RewardCard({ s }: { s: RewardStatus }) {
  const av = useMyAvatar();
  const r = s.rule;
  const look = { ...wearReward(av, r.items), say: '' };
  // 기간(12.1 ~ 12.31)은 좁은 화면에서도 한 줄로
  const cond = r.window ? `${r.rule} · ${r.window.replace(/ /g, ' ')}` : r.rule;
  const count = `${s.cur}/${s.need}${r.unit}`;
  const ended = s.phase === 'ended';
  const summary = [r.name, PHASE_LABEL[s.phase], cond, s.bar ? count : '', s.gotLabel ?? s.note, s.timeLeft ?? ''].filter(Boolean).join(' · ');
  return (
    <View style={[styles.box, ended && styles.boxOff]}>
      <View style={styles.cardTop} accessible accessibilityLabel={summary}>
        <AvatarStage av={look} width={80} border style={[styles.thumb, ended && styles.off]} />
        <View style={styles.cardInfo}>
          {s.phase === 'got' ? (
            <View style={styles.gotPill}>
              <LgIcon name="check" size={13} stroke={Colors.rateHigh} sw={3} />
              <PText style={styles.gotPillT}>받음</PText>
            </View>
          ) : (
            <Pill label={PHASE_LABEL[s.phase]} variant={ended ? 'soft' : 'yellow'} />
          )}
          <PText style={styles.name}>{r.name}</PText>
          <PText style={styles.cond}>{cond}</PText>
        </View>
      </View>
      {s.bar && s.phase !== 'got' ? (
        <View style={styles.progRow}>
          <Bar ratio={s.ratio} off={ended} />
          <PText style={styles.count}>{count}</PText>
        </View>
      ) : null}
      {s.phase === 'got' ? (
        <View style={styles.foot}>
          <PText style={styles.note}>{s.gotLabel}</PText>
          <Pressable onPress={go(`/me/customize?try=${r.id}`)} accessibilityRole="button" accessibilityLabel={`${r.name} 꾸미기에서 입어 보기`} hitSlop={10}>
            <PText style={styles.more}>꾸미기에서 입어 보기 ›</PText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.foot}>
          <PText style={[styles.status, ended && styles.note]}>{s.note}</PText>
          {s.timeLeft ? <PText style={styles.note}>{s.timeLeft}</PText> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sumRow: { flexDirection: 'row', gap: 8, marginRight: 4 },
  sumWrap: { flex: 1, minWidth: 0 },
  sum: { alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white },
  sumTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sumV: { fontFamily: Font.display, fontSize: 16, lineHeight: 22 },
  sumL: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16, color: Colors.inkSub, textAlign: 'center' },
  pIc: { fontFamily: Font.display, fontSize: 13, lineHeight: 18, color: Colors.purple },
  part: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginHorizontal: 2 },
  headT: { fontFamily: Font.display, fontSize: 17, lineHeight: 24 },
  more: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  box: { gap: 10, padding: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: Radius.cardSm, backgroundColor: Colors.white },
  boxOff: { backgroundColor: Colors.cream },
  bigRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  big: { fontFamily: Font.display, fontSize: 24, lineHeight: 30 },
  bigSub: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  row: { gap: 6, paddingTop: 10, borderTopWidth: 1.5, borderColor: Colors.line },
  wayRow: { paddingTop: 10, borderTopWidth: 1.5, borderColor: Colors.line },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  rowL: { flexShrink: 1, fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  rowAmt: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.purple },
  rowStatus: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  status: { flexShrink: 1, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  statusDone: { color: Colors.rateHigh },
  note: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  track: { flex: 1, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.cream, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.yellow },
  fillOff: { backgroundColor: Colors.line },
  sub: { gap: 10 },
  subT: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20, color: Colors.inkSub, marginHorizontal: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { borderRadius: 14 },
  off: { opacity: 0.55 },
  cardInfo: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  cond: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  gotPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 3, height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1.5, borderColor: Colors.rateHigh, backgroundColor: Colors.white },
  gotPillT: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16, color: Colors.rateHigh },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10, rowGap: 4 },
});
