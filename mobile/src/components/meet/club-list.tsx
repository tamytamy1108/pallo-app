import { Image } from 'expo-image';
import { router } from '@/lib/router';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { PText, tightLines } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import type { ClubCategoryCount, ClubSort } from '@/api/meet-lounge';
import { usePrefetchClubDetail } from '@/api/use-meet-lounge';
import { C, type Club } from '@/data/meet';
import { ChipScroll } from '@/components/ui/chip-scroll';
import { CardArt } from '@/components/ui/card-art';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { FitText } from '@/components/ui/fit-text';
import { resolveDesign, type CardDesign } from '@/data/poster-colors';

import { Icon, type IconName } from './icons';
import { useMeetStore } from './meet-store';
import { catIcon, clubCat, clubDesc, clubX } from './model';
import { isDarkBg, posterSlides } from './poster';
import { RoleTag } from '@/components/common/role-tag';

/** 썸네일 안 글자 칸 폭: 64 − 테두리 2×2 − 왼쪽 여백 7 − 오른쪽 숨 쉴 틈 5 */
const THUMB_TEXT_W = 48;

/** 동아리 목록 썸네일 (64 · 포스터 첫 줄만 · 사진이면 사진) — 카드 만들기 미리보기도 이걸 써요 */
export function ClubThumb({ words, bg, uri, design }: { words: string[]; bg: string; uri?: string; /** 만든 카드면 그 디자인 */ design?: CardDesign }) {
  const w0 = words[0] ?? '';
  const fs = w0.length <= 4 ? 13 : w0.length <= 6 ? 10.5 : 8.5;
  if (design && !uri)
    return (
      <View style={styles.th}>
        <CardArt design={design} color={bg} words={[w0]} />
      </View>
    );
  return (
    <View style={[styles.th, { backgroundColor: bg }]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={120} /> : null}
      {/* 긴 단어도 칸 안에서 줄여 다 보이게 (오른쪽 테두리에 잘리지 않게) — 웹은 adjustsFontSizeToFit 이 안 돼서 'HAEUNDA…' 로 잘렸어요 → FitText 로 재서 줄여요 (2026-12-07) */}
      {uri ? null : (
        <View style={styles.thText}>
          <FitText min={0.4} style={{ fontFamily: Font.display, ...tightLines(fs, 1) }} color={isDarkBg(bg) ? C.y : C.ink}>
            {w0}
          </FitText>
        </View>
      )}
    </View>
  );
}

/** 동아리 한 줄 (프로토타입 lgClubRow · .lg-cr): 포스터 썸네일 · 이름 · 한 줄 소개 · 카테고리 · 지점 · 멤버 수 · 최근 대화 */
/** onOpen: 시트 안 등에서 열 때 (안 주면 바로 상세로) */
/** role: 내가 맡은 역할 (마이 › 내 모임의 운영 중인 동아리) — 이름 옆에 HOST */
export function ClubRow({ c, first, onOpen, role }: { c: Club; first?: boolean; onOpen?: () => void; role?: 'host' }) {
  const inC = useMeetStore((s) => s.club[c.id] === 'in');
  const { words, bg, uri, made, design } = posterSlides(c.id, true, c.posters, c.card)[0];
  const x = clubX(c);
  const cat = clubCat(c);
  const prefetch = usePrefetchClubDetail();
  return (
    <Pressable onPress={onOpen ?? (() => router.push(`/club/${c.id}`))} onPressIn={() => prefetch(c.id)} accessibilityRole="button" accessibilityLabel={`${c.name} 자세히 보기`} style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && { opacity: 0.7 }]}>
      <ClubThumb words={words} bg={bg} uri={uri} design={made ? resolveDesign(design) : undefined} />
      <View style={styles.tx}>
        <View style={styles.tRow}>
          <PText numberOfLines={1} style={styles.t}>
            {c.name}
          </PText>
          {role ? <RoleTag kind={role} /> : x.fresh ? <PText style={styles.nw}>NEW</PText> : null}
        </View>
        <PText numberOfLines={1} style={styles.d}>
          {clubDesc(c)}
        </PText>
        <PText numberOfLines={1} style={styles.m}>
          {cat ? cat[1] + ' · ' : ''}
          {c.br ? c.br + ' · ' : ''}
          {c.reg ? c.reg + ' · ' : ''}멤버 {c.viewer ? c.n : c.n + (inC ? 1 : 0)}
          {c.max > 0 ? '' : ' · 인원 무관'}
          <PText style={styles.em}>{'  ' + x.act}</PText>
        </PText>
      </View>
    </Pressable>
  );
}

const SORTS: [ClubSort, string][] = [
  ['REC', '추천'],
  ['BIG', '멤버 많은 순'],
  ['NEW', '새로 생긴'],
];

type ListProps = {
  /** 보여 줄 동아리 (더보기 전엔 앞 5개 — 나누기는 훅이 해요) */
  clubs: Club[];
  /** 카테고리 아이콘 줄 (서버 CLUB_CATEGORY · 지점 · 지역을 적용한 개수, 0 이면 흐리게) */
  categories: ClubCategoryCount[];
  /** 고른 카테고리 · 정렬에 맞는 동아리 수 (더보기 숫자) */
  total: number;
  cat: string | null;
  sort: ClubSort;
  more: boolean;
  /** 더보기 뒤 다음 쪽이 더 있어요 */
  hasNext?: boolean;
  loading?: boolean;
  error?: boolean;
  onCat: (code: string | null) => void;
  onSort: (s: ClubSort) => void;
  onMore: (open: boolean) => void;
  onLoadMore?: () => void;
  onRetry?: () => void;
};

/** 동아리 줄 회색 자리 (썸네일 64 + 글 세 줄 · 실제 줄과 같은 높이) — 번개 · 동아리 지역을 바꿀 때도 써요 */
export function ClubSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <SkeletonGroup testID="skeleton-clubs">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.skelRow}>
          <Bone style={styles.skelThumb} />
          <View style={styles.skelText}>
            <Bone style={styles.skelLineL} />
            <Bone style={styles.skelLineM} />
            <Bone style={styles.skelLineS} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

/**
 * 동아리 목록 (프로토타입 lgClubList): 카테고리 아이콘 줄 + 정렬 + 한 줄 목록, 5개 넘으면 더보기.
 * 거르기 · 정렬 · 쪽 나누기는 서버가 해요 (GET /clubs/lounge · api/use-meet-lounge useClubLoungeList) — 여기선 받은 대로 그려요.
 */
export function ClubList({ clubs, categories, total, cat, sort, more, hasNext, loading, error, onCat, onSort, onMore, onLoadMore, onRetry }: ListProps) {
  const all = categories.reduce((n, k) => n + k.count, 0);
  const cats: [string | null, string, IconName, number][] = [[null, '전체', 'grid', all], ...categories.map((k): [string, string, IconName, number] => [k.code, k.label, catIcon(k.code), k.count])];
  return (
    <>
      <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.cicons} contentContainerStyle={styles.ciconsIn} accessibilityRole="tablist" accessibilityLabel="동아리 카테고리">
        {cats.map(([k, l, ic, n]) => {
          const on = cat === k;
          return (
            <Pressable key={k ?? 'all'} onPress={() => onCat(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.cib, !n && { opacity: 0.45 }]}>
              <View>
                {on ? <View style={styles.ciShadow} /> : null}
                <View style={[styles.ci, on && styles.ciOn]}>
                  <Icon name={ic} size={24} />
                </View>
              </View>
              <PText style={[styles.ciT, on && { fontFamily: Font.body900 }]}>{l}</PText>
            </Pressable>
          );
        })}
      </ChipScroll>
      <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.csort} contentContainerStyle={styles.csortIn}>
        {SORTS.map(([k, l]) => {
          const on = sort === k;
          return (
            <Pressable key={k} onPress={() => onSort(k)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.sb, on && styles.sbOn]}>
              <PText style={[styles.sbT, on && styles.sbTOn]}>{l}</PText>
            </Pressable>
          );
        })}
      </ChipScroll>
      {loading ? (
        // 처음 받는 분류 · 정렬은 회색 줄 (미리 받아 둔 분류는 바로 떠요 · usePrefetchMeetLounge)
        <ClubSkeleton />
      ) : error ? (
        <Pressable onPress={onRetry} accessibilityRole="button" style={styles.cmore}>
          <PText style={styles.cmoreT}>동아리를 불러오지 못했어요 · 다시 시도</PText>
        </Pressable>
      ) : clubs.length ? (
        <>
          <View>
            {clubs.map((c, i) => (
              <ClubRow key={c.id} c={c} first={i === 0} />
            ))}
          </View>
          {!more && total > 5 ? (
            <Pressable onPress={() => onMore(true)} accessibilityRole="button" style={styles.cmore}>
              <PText style={styles.cmoreT}>{`더보기 · ${total - 5}개 ›`}</PText>
            </Pressable>
          ) : more && hasNext ? (
            <Pressable onPress={onLoadMore} accessibilityRole="button" style={styles.cmore}>
              <PText style={styles.cmoreT}>{`더보기 · ${Math.max(0, total - clubs.length)}개 ›`}</PText>
            </Pressable>
          ) : more ? (
            <Pressable onPress={() => onMore(false)} accessibilityRole="button" style={styles.cmore}>
              <PText style={styles.cmoreT}>접기</PText>
            </Pressable>
          ) : null}
        </>
      ) : (
        <PText style={styles.empty}>{'이 카테고리 동아리가 아직 없어요.\n첫 동아리를 만들어 보세요!'}</PText>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  skelThumb: { width: 64, height: 64, borderRadius: 16 },
  skelText: { flex: 1, gap: 8 },
  skelLineL: { width: '60%', height: 15 },
  skelLineM: { width: '85%', height: 12 },
  skelLineS: { width: '45%', height: 11 },
  thText: { width: THUMB_TEXT_W },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1.5, borderColor: Colors.line },
  th: { width: 64, height: 64, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, justifyContent: 'flex-end', paddingLeft: 7, paddingBottom: 7, overflow: 'hidden' },
  tx: { flex: 1, minWidth: 0, gap: 3 },
  tRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  t: { flexShrink: 1, fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  nw: { fontFamily: Font.body900, fontSize: 10.5, lineHeight: 14, letterSpacing: 0.3, color: C.pk },
  d: { fontFamily: Font.body600, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  m: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  em: { fontFamily: Font.body900, fontSize: 12, color: C.pk },
  cicons: { marginHorizontal: -16, marginTop: 2, flexGrow: 0 },
  ciconsIn: { gap: 4, paddingTop: 4, paddingBottom: 2, paddingHorizontal: 12 },
  cib: { width: 68, alignItems: 'center', gap: 6 },
  ci: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  ciOn: { backgroundColor: Colors.yellow },
  ciShadow: { position: 'absolute', top: 2, left: 2, width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.ink },
  ciT: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16 },
  csort: { marginHorizontal: -16, flexGrow: 0 },
  csortIn: { gap: 6, paddingVertical: 2, paddingHorizontal: 16 },
  sb: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.white, justifyContent: 'center' },
  sbOn: { borderWidth: 2, borderColor: Colors.ink },
  sbT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17, color: Colors.inkSub },
  sbTOn: { fontFamily: Font.body900, color: Colors.ink },
  cmore: { height: 44, marginTop: 2, borderTopWidth: 1, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  cmoreT: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19, color: Colors.inkSub },
  empty: { textAlign: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10, fontFamily: Font.body700, fontSize: 14, lineHeight: 22, color: Colors.inkSub },
});
