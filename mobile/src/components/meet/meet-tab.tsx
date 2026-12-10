import { router } from '@/lib/router';
import { useRef, useState, type ReactNode } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import type { ClubSort } from '@/api/meet-lounge';
import { meetsOnDay, useClubLoungeList, useMeetLounge, useMeetLoungeParams, usePrefetchMeetLounge } from '@/api/use-meet-lounge';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { Pressable } from '@/components/ui/pressable';
import { guardMember } from '@/components/common/trial-guide';
import { branchList } from '@/components/lounge/branch-select';
import { ErrorState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD, EMPTY_BTN_GAP } from '@/constants/theme';
import { C, REGIONS, type Meet, type Region } from '@/data/meet';
import { ChipScroll } from '@/components/ui/chip-scroll';

import { ClubApplyCards } from './club-apply';
import { ClubList, ClubSkeleton } from './club-list';
import { DateStrip } from './date-strip';
import { Bolt, Icon } from './icons';
import { KoreaMap } from './korea-map';
import { MeetCard } from './meet-card';
import { LgButton, LgLink, SecHead } from './parts';

type Mode = 'all' | 'meet' | 'club';

const NO_MEETS: Meet[] = [];

/**
 * 라운지 '번개 · 동아리' 탭 본문 (docs/pages/04-lounge.md '번개 · 동아리'). 라운지 화면이 이 컴포넌트를 그대로 넣어요.
 * - branch: 라운지 위에서 고른 지점 ('전체' 또는 지점 이름)
 * - header: 라운지의 지점 선택 버튼 — 서브 칩 줄(전체 n · 번개 n · 동아리 n) 맨 앞에 넣어요
 * - region: 추천 탭 작은 지도에서 지역을 눌러 들어왔을 때 (없으면 전체)
 * 좌우 여백(16)은 이 컴포넌트가 가져요 — 라운지는 여백 없이 넣어 주세요.
 * 데이터는 서버 BFF(GET /meet-lounge · api/use-meet-lounge) — 지점 · 지역 거르기 · 정렬 · 숫자 · 지난 번개(2주 안)는 서버가 정해요.
 * 전체/번개/동아리 칩 · 날짜 고르기 · 지난 번개 펼치기는 받은 걸 나눠 보여 주기만 해요.
 * 담당: 번개 · 동아리 · 이벤트. props 는 바꾸지 않아요(늘리기만).
 * 프로토타입 lgBody case 'meet' · renderLounge 의 #lgSub 를 옮겼어요.
 */
export function MeetTab({ branch, header, region }: { branch: string; header?: ReactNode; region?: string }) {
  const [mode, setMode] = useState<Mode>('all');
  const [reg, setReg] = useState<Region | null>(toRegion(region));
  const [day, setDay] = useState<number | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [w, setW] = useState(0);
  const [cat, setCat] = useState<string | null>(null);
  const [sort, setSort] = useState<ClubSort>('REC');
  const [more, setMore] = useState(false);
  // 라운지 추천 탭 작은 지도에서 지역을 바꿔 들어오면 따라가요
  const [lastRegion, setLastRegion] = useState(region);
  if (region !== lastRegion) {
    setLastRegion(region);
    setReg(toRegion(region));
  }

  const { params, ready } = useMeetLoungeParams(branchList(branch), reg);
  const q = useMeetLounge(params, ready);
  const v = q.data;
  const clubList = useClubLoungeList(params, v?.clubs, cat, sort, more);
  // 동아리 분류 · 지역을 쉬는 틈에 미리 받아 둬요 (앞 지역 답을 보여 주는 중엔 하지 않아요)
  usePrefetchMeetLounge(params, q.isPlaceholderData ? undefined : v);

  const ms = mode === 'club' || !v ? NO_MEETS : v.upcoming;
  const past = mode === 'club' || !v ? NO_MEETS : v.past;
  const msD = meetsOnDay(ms, day);
  const openN = v?.openCount ?? 0;
  const nMeet = v?.counts.meet ?? 0;
  const nClub = v?.counts.club ?? 0;
  const pre = reg ? reg + ' ' : '';
  const cardW = Math.max(0, (w - 32) * 0.8);

  const mkMeet = () => guardMember(() => router.push('/meet/new'), '번개를 만들려면');
  const mkClub = () => guardMember(() => router.push('/club/new'), '동아리를 만들려면');
  const pickReg = (r: Region | null) => {
    setReg(r);
    setDay(null);
    setMore(false);
  };

  const chips: [Mode, string, number][] = [
    ['all', '전체', nMeet + nClub],
    ['meet', '번개', nMeet],
    ['club', '동아리', nClub],
  ];

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.subs} contentContainerStyle={styles.subsIn} accessibilityLabel="세부 카테고리">
        {header}
        {header ? <View style={styles.sep} /> : null}
        {chips.map(([k, l, n]) => {
          const on = mode === k;
          return (
            <Pressable
              key={k}
              onPress={() => {
                setMode(k);
                setDay(null);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.chip, on && styles.chipOn]}>
              {k === 'meet' ? <Bolt /> : null}
              <PText style={[styles.chipT, on && { color: C.pu }]}>{l}</PText>
              {/* 받기 전엔 숫자를 빼요 — '0' 이 떴다가 바뀌지 않게 */}
              {v ? <PText style={[styles.chipN, on && { color: C.pu }]}>{n}</PText> : null}
            </Pressable>
          );
        })}
      </ChipScroll>

      {!v ? (
        // 처음 받는 동안은 지도 크기 회색 칸 + 지도 아래 회색 칸 (지역을 바꿀 때와 같은 모양 · 빙글빙글 한 개 대신)
        <View style={styles.feed}>
          {q.isError ? (
            <ErrorState message="번개 · 동아리를 불러오지 못했어요" onRetry={() => void q.refetch()} />
          ) : (
            <>
              <SkeletonGroup testID="skeleton-meet-map">
                <Bone style={styles.skelMap} />
              </SkeletonGroup>
              <MeetSkeleton club={mode !== 'meet'} meet={mode !== 'club'} />
            </>
          )}
        </View>
      ) : (
        // 지점 · 지역을 바꾸면 새 답이 올 때까지 지금 지도 · 목록을 그대로 둬요 (빈 칸 · 빙글빙글 대신 · use-meet-lounge keepPreviousData)
        <View style={styles.feed}>
          <KoreaMap counts={v.map} mode={mode} region={reg} onRegion={pickReg} />

          {/* 지점 · 지역을 바꾸면 새 답이 올 때까지 지도는 그대로, 지도 아래(번개 · 동아리)는 회색 칸 — 앞 지역 카드를 보여 주지 않아요 (2026-12-07) */}
          {q.isPlaceholderData ? (
            <MeetSkeleton club={mode !== 'meet'} meet={mode !== 'club'} />
          ) : (
          <View style={styles.secs}>
          {mode === 'club' ? null : (
            <View>
              <SecHead
                style={styles.sec}
                title={
                  <>
                    <Bolt />
                    <PText style={styles.secT}>{pre}번개</PText>
                  </>
                }
                sub={`${openN}개${ms.length > 1 ? ' · 옆으로 넘겨 보세요' : ''}`}
                right={<LgButton label="번개 열기" icon={<Icon name="plus" size={15} strokeWidth={2.8} />} height={34} fontSize={12.5} paddingH={12} shadow={2} onPress={mkMeet} />}
              />
              {/* 날짜 줄이 없을 때 지난 카드 줄 위 4 — 빈 글('다가오는 번개가 없어요') 위에는 두지 않아요 (구획 머리 아래 EMPTY_PAD 40 그대로 · 44 였어요) */}
              {ms.length ? <DateStrip meets={ms} day={day} onDay={setDay} region={reg} /> : showPast && past.length > 0 ? <View style={{ height: 4 }} /> : null}
              {msD.length ? (
                // 지난 번개는 같은 카드 줄 끝에 이어 붙여요 — 점선 카드를 누른 그 자리에서 바로 보이게
                <CardRow meets={msD} past={day == null ? past : []} open={showPast} onOpen={() => setShowPast(true)} onClose={() => setShowPast(false)} width={cardW} />
              ) : ms.length ? (
                <View style={styles.empty}>
                  <PText style={styles.emptyT}>이날은 번개가 없어요.</PText>
                  <LgLink label="이날 번개 열기 ›" onPress={mkMeet} />
                </View>
              ) : showPast && past.length > 0 ? (
                <CardRow meets={[]} past={past} open onClose={() => setShowPast(false)} width={cardW} />
              ) : (
                <View style={styles.empty}>
                  <PText style={styles.emptyT}>{`${pre}다가오는 번개가 없어요.\n첫 번개를 열어 보세요!`}</PText>
                  {past.length > 0 ? <LgLink label={`지난 번개 ${past.length}개 보기 ›`} onPress={() => setShowPast(true)} /> : null}
                </View>
              )}
            </View>
          )}

          {mode === 'meet' ? null : (
            <View style={styles.clubs}>
              <SecHead
                style={[styles.sec, { marginBottom: -8 }]}
                title={
                  <>
                    <Icon name="flag" size={17} color={C.pu} strokeWidth={2.6} />
                    <PText style={styles.secT}>{pre}동아리</PText>
                  </>
                }
                sub={`${v.clubs.total}개`}
                right={<LgButton label="동아리 만들기" variant={mode === 'club' ? 'y' : 'wh'} icon={<Icon name="plus" size={15} strokeWidth={2.8} />} height={34} fontSize={12.5} paddingH={12} shadow={2} onPress={mkClub} />}
              />
              <ClubApplyCards />
              {v.clubs.total ? (
                <ClubList
                  clubs={clubList.clubs}
                  categories={v.clubs.categories}
                  total={clubList.total}
                  cat={cat}
                  sort={sort}
                  more={more}
                  hasNext={clubList.hasNext}
                  loading={clubList.isPending}
                  error={clubList.isError}
                  onCat={(k) => {
                    setCat(k);
                    setMore(false);
                  }}
                  onSort={(k) => {
                    setSort(k);
                    setMore(false);
                  }}
                  onMore={setMore}
                  onLoadMore={clubList.loadMore}
                  onRetry={clubList.refetch}
                />
              ) : (
                <PText style={[styles.emptyT, styles.empty]}>{`${pre}동아리가 아직 없어요.\n첫 동아리를 만들어 보세요!`}</PText>
              )}
            </View>
          )}
          </View>
          )}
        </View>
      )}
    </View>
  );
}

/** 지역을 바꾸는 동안 지도 아래 회색 칸 — 번개 카드 한 장 · 동아리 줄 세 개 (실제 크기) */
function MeetSkeleton({ meet, club }: { meet: boolean; club: boolean }) {
  return (
    <SkeletonGroup testID="skeleton-meet" style={styles.skel}>
      {meet ? (
        <>
          <Bone style={styles.skelHead} />
          <Bone style={styles.skelMeet} />
        </>
      ) : null}
      {club ? (
        <>
          <Bone style={styles.skelHead} />
          <ClubSkeleton />
        </>
      ) : null}
    </SkeletonGroup>
  );
}

const toRegion = (r?: string) => (REGIONS.some(([n]) => n === r) ? (r as Region) : null);

const GAP = 12;
const LABEL_W = 56;

/**
 * 옆으로 넘기는 카드 줄 (한 장씩 딱딱 멈춤).
 * past 가 있으면 맨 끝에 '지난 번개 n개 보기' 점선 카드 → 누르면 그 자리에 지난 번개 카드가 이어 붙고, 첫 지난 번개 쪽으로 넘겨 줘요.
 */
function CardRow({ meets, past = [], open = false, onOpen, onClose, width }: { meets: Meet[]; past?: Meet[]; open?: boolean; onOpen?: () => void; onClose?: () => void; width: number }) {
  const ref = useRef<ScrollViewInstance>(null);
  // 펼친 뒤 카드 줄 길이가 바뀌면 (onContentSizeChange) 지난 번개 쪽으로 넘겨요
  const jump = useRef(false);
  if (!width) return null;
  const step = width + GAP;
  const showPast = open && past.length > 0;
  const base = meets.length * step;
  // 카드 · '지난 번개' 표시 · 지난 카드마다 멈출 자리 (폭이 서로 달라서 snapToInterval 대신)
  const offsets = meets.map((_, i) => i * step);
  if (showPast) {
    offsets.push(base);
    past.forEach((_, j) => offsets.push(base + LABEL_W + GAP + j * step));
  }
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToOffsets={offsets}
      decelerationRate="fast"
      style={styles.hs}
      contentContainerStyle={styles.hsIn}
      accessibilityRole="list"
      onContentSizeChange={() => {
        if (!jump.current) return;
        jump.current = false;
        ref.current?.scrollTo({ x: base, animated: true });
      }}>
      {meets.map((m) => (
        <MeetCard key={m.id} m={m} width={width} />
      ))}
      {showPast ? (
        <>
          <View style={styles.pastLabel} accessibilityRole="header">
            <Icon name="clock" size={18} color={Colors.inkSub} />
            <PText style={styles.pastLabelT}>{'지난\n번개'}</PText>
            <PText style={styles.pastLabelN}>{past.length}개</PText>
          </View>
          {past.map((m) => (
            <View key={m.id} style={styles.dim} accessibilityRole="none">
              <MeetCard m={m} width={width} />
            </View>
          ))}
          {onClose ? <EndCard title="지난 번개" sub="접기 ‹" expanded onPress={onClose} /> : null}
        </>
      ) : past.length > 0 && onOpen ? (
        <EndCard
          title="지난 번개"
          sub={`${past.length}개 보기 ›`}
          expanded={false}
          onPress={() => {
            jump.current = true;
            onOpen();
          }}
        />
      ) : null}
    </ScrollView>
  );
}

/** 카드 줄 맨 끝 점선 카드 → 지난 번개 펼치기 · 접기 */
function EndCard({ title, sub, expanded, onPress }: { title: string; sub: string; expanded: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={expanded ? '지난 번개 접기' : `${title} ${sub.replace(' ›', '')}`}
      accessibilityState={{ expanded }}
      style={({ pressed }) => [styles.more, pressed && { transform: [{ scale: 0.97 }] }]}>
      <Icon name="clock" size={22} />
      <PText style={styles.moreB}>{title}</PText>
      <PText style={styles.moreS}>{sub}</PText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  skel: { gap: 22, paddingTop: 22 },
  // 지도 카드(korea-map) 크기 — 폭 대 높이가 거의 0.87 · 그림자 자리(오른쪽 · 아래 4)도 같게
  skelMap: { aspectRatio: 0.87, borderRadius: 20, marginRight: 4, marginBottom: 4 },
  skelHead: { width: '40%', height: 18 },
  skelMeet: { height: 296, borderRadius: 16 },
  subs: { flexGrow: 0 },
  subsIn: { gap: 6, paddingTop: 12, paddingBottom: 4, paddingHorizontal: 16, alignItems: 'center' },
  sep: { width: 1.5, height: 22, marginVertical: 4, marginHorizontal: 2, backgroundColor: '#DCD4C4' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: '#CFC6B4', paddingHorizontal: 12 },
  chipOn: { backgroundColor: Colors.lavender, borderColor: C.pu },
  chipT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17, color: Colors.inkSub },
  chipN: { fontFamily: Font.display, fontSize: 11, lineHeight: 14, color: Colors.inkSub },
  feed: { paddingTop: 12, paddingHorizontal: 16, gap: 22 },
  // 구획 머리(번개 · 동아리)도 피드 칸 사이 22 만 — 따로 위 4 를 더하지 않아요 (전엔 26 · 간격 점검 2026-12-07)
  sec: {},
  secT: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  clubs: { gap: 22 },
  // 번개 구획 ↔ 동아리 구획도 피드 칸 사이 22 — 회색 칸(MeetSkeleton) 때문에 둘을 한 칸으로 묶으면서 사이가 0 이 돼,
  // 번개 카드 줄(아래 -10)이 '동아리 만들기' 줄에 겹쳤어요 (사용자 보고 2026-12-08)
  secs: { gap: 22 },
  // 카드 그림자 자리(아래 14) 때문에 다음 구획(동아리)이 멀어지지 않게 -10 — 라운지 챌린지 줄과 같게 (전엔 32 · 간격 점검 2026-12-07)
  hs: { marginHorizontal: -16, marginTop: 8, marginBottom: -10, flexGrow: 0 },
  hsIn: { gap: 12, paddingTop: 6, paddingBottom: 14, paddingHorizontal: 16 },
  // 지난 카드는 흐리게 (grayscale 필터는 iOS 에서 안 먹어서 투명도만)
  dim: { opacity: 0.85 },
  pastLabel: { width: LABEL_W, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 4 },
  pastLabelT: { textAlign: 'center', fontFamily: Font.body900, fontSize: 12.5, lineHeight: 17, color: Colors.inkSub },
  pastLabelN: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  more: { width: 104, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.ink, borderRadius: 20, paddingHorizontal: 8 },
  moreB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  moreS: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  // 빈 상태: 위아래 EMPTY_PAD · 글 ↔ 링크 EMPTY_BTN_GAP (앱 전체 같아요 · constants/theme)
  empty: { alignItems: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10, gap: EMPTY_BTN_GAP },
  emptyT: { textAlign: 'center', fontFamily: Font.body700, fontSize: 14, lineHeight: 22, color: Colors.inkSub },
});
