import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBranchToday } from '@/api/use-branch-today';
import { FitText } from '@/components/ui/fit-text';
import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { groupByStudy, type BranchTodayView } from '@/lib/branch-today-view';

import { fmtMin } from './attendance';

const BRANCH_TODAY = '/branch/today' as Href;
const RADIUS = 18;
const LINE = 2.5;
/** 안쪽 칸이 테두리 밑으로 1px 들어가게 (테두리 두께보다 1 작게) */
const INSET = LINE - 1;

/** 아래 한 줄: '출석 중 19:30 · 영어 3팀 · 일본어 2팀' */
function nextLine(v: BranchTodayView) {
  if (!v.next) return v.sessions ? '오늘 스터디가 모두 끝났어요' : null;
  // 스터디마다 '영어 3팀' (스터디 이름의 첫 말 = 언어)
  const teams = groupByStudy(v.next.rows)
    .map((g) => `${g.studyName.split(' ')[0]} ${g.rows.length}팀`)
    .join(' · ');
  return `${v.next.phase === 'open' ? '출석 중' : '다음 스터디'} ${fmtMin(v.next.start)} · ${teams}`;
}

/** 위 출석 카드(클래퍼보드)와 같은 줄무늬 — 얇게 (session-card ClapperArm 과 같은 방식: 기울인 막대) */
const STRIPE_H = 16 + LINE; // 위 테두리(LINE)가 줄무늬 위에 덮여요
const STRIPE = 12;
const BAR_W = STRIPE / Math.sin((55 * Math.PI) / 180);
export function Stripes() {
  const [w, setW] = useState(0);
  const n = w ? Math.ceil((w + STRIPE_H) / (BAR_W * 2)) + 2 : 0;
  return (
    <View style={styles.stripes} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={[styles.bar, { left: (i - 1) * BAR_W * 2 }]} />
      ))}
    </View>
  );
}

export type Cell = { label: string; value: string; tone?: 'pro' | 'staff' | 'member'; /** 숫자 옆 작은 글씨 (예정 6) */ sub?: string; /** 그 옆 빨간 작은 글씨 (불참 1) */ warn?: string; /** 이름 · 숫자 색을 tone 대신 이 색으로 (출석률 높음 · 중간 · 낮음) */ color?: string; /** 칸 바탕을 tone 대신 이 색으로 (출석률 100%) */ bg?: string };

/**
 * 지점 관리자 홈: 출석 카드 아래 '하남점 현황' (docs/pages/10-roles.md 4장 · 카드 시안 A 슬레이트).
 * 칸 넷 — 오늘 스터디 · 프로 출석 · 스텝 출석(대타 + 그냥 참석) · 멤버 출석. 모두 몇 명인지만. 자세한 건 모두 보기(/branch/today).
 */
export function BranchStatusCard() {
  const { view, isError, refetch } = useBranchToday();
  const name = view?.branchName ?? '지점';
  const empty = view && view.sessions === 0;
  const open = () => {
    if (isError) return refetch();
    if (empty) return;
    sfx('tap');
    router.push(BRANCH_TODAY);
  };
  const v = (n: number | undefined) => (n === undefined ? '–' : String(n));
  const cells: Cell[] = [
    { label: '오늘 스터디', value: v(view?.studies), sub: view ? `팀 ${view.sessions}` : undefined },
    { label: '프로 출석', value: v(view?.proByPro), tone: 'pro', sub: view ? `예정 ${view.proPlanned}` : undefined, warn: view && view.proAbsent > 0 ? `불참 ${view.proAbsent}` : undefined },
    { label: '스텝 출석', value: v(view?.staffCount), tone: 'staff' },
    { label: '멤버 출석', value: v(view?.members), tone: 'member' },
  ];
  const line = isError ? '현황을 못 불러왔어요 · 누르면 다시 받아요' : empty ? `오늘은 ${name} 스터디가 없어요` : view ? nextLine(view) : '현황을 받는 중이에요';
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${name} 현황${view ? ` · 프로 출석 ${view.proByPro}명 (예정 ${view.proPlanned}명 · 불참 ${view.proAbsent}명) · 스텝 출석 ${view.staffCount}명 · 멤버 출석 ${view.members}명` : ''}`}>
      {({ pressed }) => (
        <Raised radius={RADIUS} pressed={pressed}>
          <View style={styles.card}>
            <Stripes />
            <View style={styles.head}>
              <View style={styles.titleWrap}>
                <PText style={styles.title}>{name} 현황</PText>
                {/* 지점 관리자만 보는 카드라는 표시 (회원에게 보여 줄 때 헷갈리지 않게) */}
                <PText style={styles.only} numberOfLines={1}>
                  스텝에게만 보여요
                </PText>
              </View>
              {!empty && !isError ? <PText style={styles.more}>모두 보기 ›</PText> : null}
            </View>
            {!empty && !isError ? <StatCells cells={cells} /> : null}
            {line ? (
              <View style={styles.foot}>
                {view?.next?.phase === 'open' ? <View style={styles.live} /> : null}
                <PText style={styles.footT} numberOfLines={1}>
                  {line}
                </PText>
              </View>
            ) : null}
            <FrameLine radius={RADIUS} />
          </View>
        </Raised>
      )}
    </Pressable>
  );
}

/**
 * 카드 테두리를 내용 위에 덮어 그려요. 테두리를 바깥 View 에 두면 둥근 모서리 · 위 선에서
 * 안쪽 칸(줄무늬 · 검정 · 노랑 칸) 바탕과 선 사이에 얇은 틈이 비쳐 선이 끊겨 보여요.
 */
export function FrameLine({ radius }: { radius: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, { borderRadius: radius }]} />;
}

/** 칸 나눔 숫자 줄 (출석 카드 위 칸과 같은 잉크 선). 프로 = 보라, 스텝 = 잉크 바탕 노랑(앱 STAFF), 멤버 = 노랑 칸 */
export function StatCells({ cells, framed = false }: { cells: Cell[]; framed?: boolean }) {
  return (
    <View style={[styles.cells, framed && styles.cellsFramed]}>
      {cells.map((c, i) => (
        <View key={c.label} style={[styles.cell, i > 0 && styles.cellLine, c.tone === 'member' && styles.cellMember, c.tone === 'staff' && styles.cellStaff, c.bg ? { backgroundColor: c.bg } : null]}>
          <PText style={styles.cellL} color={c.color ?? (c.tone === 'pro' ? Colors.purple : c.tone === 'staff' ? Colors.yellow : Colors.inkSub)} numberOfLines={1}>
            {c.label}
          </PText>
          <FitText style={styles.cellV} color={c.color ?? (c.tone === 'pro' ? Colors.purple : c.tone === 'staff' ? Colors.yellow : Colors.ink)}>
            {c.value}
          </FitText>
          {/* 예정 · 불참은 숫자 아래 줄에 (숫자 옆에 두면 좁은 칸에서 '예…'처럼 잘려요) */}
          {c.sub || c.warn ? (
            <View style={styles.cellSubRow}>
              {c.sub ? (
                <PText style={styles.cellSub} numberOfLines={1}>
                  {c.sub}
                </PText>
              ) : null}
              {c.warn ? (
                <PText style={styles.cellWarn} numberOfLines={1}>
                  {c.warn}
                </PText>
              ) : null}
            </View>
          ) : null}
        </View>
      ))}
      {framed ? <FrameLine radius={14} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS, backgroundColor: Colors.cream, overflow: 'hidden', paddingHorizontal: INSET, paddingBottom: INSET },
  frame: { borderWidth: LINE, borderColor: Colors.ink },
  stripes: { height: STRIPE_H, overflow: 'hidden', borderBottomWidth: LINE, borderColor: Colors.ink, backgroundColor: Colors.cream },
  bar: { position: 'absolute', top: -4, height: STRIPE_H + 8, width: BAR_W, backgroundColor: Colors.ink, transform: [{ skewX: '-35deg' }] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8, backgroundColor: Colors.white, borderBottomWidth: LINE, borderColor: Colors.ink },
  titleWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1, minWidth: 0 },
  title: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  only: { flexShrink: 1, fontFamily: Font.body700, fontSize: 11, lineHeight: 16, color: Colors.inkSub },
  more: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  cells: { flexDirection: 'row', borderBottomWidth: LINE, borderColor: Colors.ink },
  // 테두리는 FrameLine 이 덮어 그려요. 칸이 선 밑으로 1px 들어가서 틈이 안 생겨요
  cellsFramed: { borderBottomWidth: 0, borderRadius: 14, overflow: 'hidden', backgroundColor: Colors.cream, padding: INSET },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: 9, paddingTop: 7, paddingBottom: 8 },
  cellLine: { borderLeftWidth: LINE, borderColor: Colors.ink },
  cellMember: { backgroundColor: Colors.yellow },
  cellStaff: { backgroundColor: Colors.ink },
  cellL: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16 },
  cellSubRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, marginTop: -2 },
  cellV: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  cellSub: { fontFamily: Font.body800, fontSize: 10, lineHeight: 14, color: Colors.inkSub },
  // 불참: 연한 빨강 (눈에 띄되 숫자보다 앞서지 않게)
  cellWarn: { fontFamily: Font.body800, fontSize: 10, lineHeight: 14, color: '#E07A7A' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: Colors.lavender },
  live: { width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.rosePink, borderWidth: 1.5, borderColor: Colors.ink },
  footT: { flex: 1, minWidth: 0, fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
});
