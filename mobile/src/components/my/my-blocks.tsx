import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ROLE_LABEL, RoleTag, type RoleKind } from '@/components/common/role-tag';
import { Pressable } from '@/components/ui/pressable';
import { MemberFace } from '@/components/character/avatar';
import { Raised } from '@/components/ui/raised';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, Radius } from '@/constants/theme';
import { isGrandBadge } from '@/data/badge-rules';
import { BADGE_PATH, type Badge, type BadgeIcon, type RankRow } from '@/data/my';

import { Lift } from './lift';

/** 숫자 칸 · 배지 아이콘 (프로토타입 myIc: 굵기 2.2 선) */
/** 번개 단골 양옆 불꽃 (24 상자) */
const BOLT_SPARKS = 'M2.5 6.5l2.2 1.1M2 17.5l2.4-1.2M21.6 3.6l-2 1.6M22 18.5l-2.2-1.2';

export function BadgeIc({ ic, size = 22, color = Colors.ink }: { ic: BadgeIcon; size?: number; color?: string }) {
  // 번개 단골: 보라로 꽉 채운 큰 번개 + 불꽃 — 받았을 때만 보라 속 (못 받았으면 선만)
  const filled = ic === 'boltPower' && color === Colors.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={BADGE_PATH[ic]} fill={filled ? Colors.purple : 'none'} />
      {ic === 'boltPower' ? <Path d={BOLT_SPARKS} /> : null}
    </Svg>
  );
}

/** 섹션 제목 줄 (프로토타입 .sec-title.my-h: 제목 + 오른쪽 '전체 보기 ›') */
/** badge: 제목 바로 옆에 붙는 작은 표시 (내 스터디 '연동됨') */
export function SecHead({ title, more, onMore, badge }: { title: string; more?: string; onMore?: () => void; badge?: ReactNode }) {
  return (
    <View style={styles.secHead}>
      <View style={styles.secTitleRow}>
        <PText style={styles.secTitle} accessibilityRole="header">
          {title}
        </PText>
        {badge}
      </View>
      {more && (
        <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={`${title} ${more}`} hitSlop={10}>
          <PText style={styles.secMore}>{more}</PText>
        </Pressable>
      )}
    </View>
  );
}

/** 숫자 4칸 (프로토타입 .my-stats .tile: 흰 칸 · 잉크 2px · 작은 그림자) */
/**
 * 숫자 칸 배지 (2026-12-02) — 동그라미 없이 불꽃 · 왕관 · 사람 · 하트 모양 그대로 색을 꽉 채우고
 * 잉크 테 + 흰 반짝임을 두른 스티커 배지. 한 줄에 같이 나오는 칸끼리는 색이 겹치지 않아요
 * (회원: 불꽃 · 왕관 · 사람 · 하트 / 프로 · 스텝: 불꽃 · 번개 · 사람 · 하트). 32 상자.
 */
const STAT_BADGE_SIZE = 30;
const SHINE = { stroke: Colors.white, strokeWidth: 1.8, fill: 'none' } as const;
const INK = { stroke: Colors.ink, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

function StatBadge({ ic }: { ic: BadgeIcon }) {
  const body = (() => {
    switch (ic) {
      case 'flame':
        return (
          <>
            <Path {...INK} fill={Colors.pastelCoral} d="M16 2.5c1.6 4.6 8.8 7.6 8.8 16a8.8 8.8 0 0 1-17.6 0c0-4.2 2.3-6.5 4-7.9.3 2.7 1.6 4.2 3.2 4.2C14.4 10.3 13.7 6.6 16 2.5z" />
            <Path {...INK} strokeWidth={1.6} fill={Colors.yellow} d="M16 17.2c1.3 2 3.8 3 3.8 6a3.8 3.8 0 0 1-7.6 0c0-1.7 1-2.7 1.9-3.3.2 1 .8 1.7 1.5 1.7-.4-1.7-.2-3 .4-4.4z" />
            <Path {...SHINE} d="M10.6 19.2c0-1.8.8-3.2 1.7-4" />
          </>
        );
      case 'crown':
        return (
          <>
            <Path {...INK} fill={Colors.yellow} d="M4.5 11.5 11 16.5l5-9 5 9 6.5-5-2.6 14.5H7.1z" />
            <Path {...INK} strokeWidth={1.6} d="M7.6 21.8h16.8" />
            <Circle {...INK} strokeWidth={1.6} cx={4.5} cy={10.5} r={2.2} fill={Colors.pastelPink} />
            <Circle {...INK} strokeWidth={1.6} cx={16} cy={6} r={2.4} fill={Colors.pastelPink} />
            <Circle {...INK} strokeWidth={1.6} cx={27.5} cy={10.5} r={2.2} fill={Colors.pastelPink} />
            <Path {...SHINE} d="M9.6 19.6l.6-1.6" />
          </>
        );
      case 'bolt':
        return (
          <>
            <Path {...INK} fill={Colors.yellow} d="M18.5 2.5 5.5 18h9l-1.8 11.5L26.5 13.5h-9z" />
            <Path {...SHINE} d="M15.4 7.4 11 12.8" />
          </>
        );
      case 'users':
        // 참여중 = 말풍선 둘 (같이 이야기하는 모임) — 뒤 민트 · 앞 보라
        return (
          <>
            <Path {...INK} fill="#CDEBD0" d="M12 4h13a4.5 4.5 0 0 1 4.5 4.5v6a4.5 4.5 0 0 1-4.5 4.5h-1v3.5L20 19h-8a4.5 4.5 0 0 1-4.5-4.5v-6A4.5 4.5 0 0 1 12 4z" />
            <Path {...INK} fill="#B9A5EC" d="M6.5 12h11a4 4 0 0 1 4 4v5.5a4 4 0 0 1-4 4h-6.5l-4.2 3.5v-3.5h-.3a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z" />
            <Circle cx={8.6} cy={18.8} r={1.3} fill={Colors.ink} />
            <Circle cx={12.2} cy={18.8} r={1.3} fill={Colors.ink} />
            <Circle cx={15.8} cy={18.8} r={1.3} fill={Colors.ink} />
            <Path {...SHINE} d="M5 16.2c.2-1 .8-1.6 1.7-1.8" />
            <Path {...SHINE} d="M11.2 8c.3-1 .9-1.5 1.8-1.7" />
          </>
        );
      case 'heart':
        return (
          <>
            <Path {...INK} fill={Colors.pastelPink} d="M16 27.5s-10.4-6.2-12.7-12.9C1.8 9.4 5 5 9.5 5c2.8 0 5 1.7 6.5 3.9C17.5 6.7 19.7 5 22.5 5 27 5 30.2 9.4 28.7 14.6 26.4 21.3 16 27.5 16 27.5z" />
            <Path {...SHINE} d="M7 11c.5-1.6 1.7-2.5 3.1-2.6" />
          </>
        );
      default:
        return null;
    }
  })();
  if (!body) return <BadgeIc ic={ic} size={STAT_BADGE_SIZE - 6} color={Colors.purple} />;
  return (
    <Svg width={STAT_BADGE_SIZE} height={STAT_BADGE_SIZE} viewBox="0 0 32 32">
      {body}
    </Svg>
  );
}

/** tag: 아이콘 자리에 역할 글자 (참여중 칸 = 운영 중인 동아리가 있으면 HOST) */
export function MyStats({ items }: { items: { ic: BadgeIcon; v: string; l: string; onPress: () => void; tag?: RoleKind | null }[] }) {
  return (
    <View style={styles.stats}>
      {items.map((x) => (
        <Pressable key={x.l} onPress={x.onPress} accessibilityRole="button" accessibilityLabel={`${x.l} ${x.v}${x.tag ? ` · ${ROLE_LABEL[x.tag]}` : ''}`} style={styles.statWrap}>
          {({ pressed }) => (
            <Lift radius={16} pressed={pressed}>
              <View style={styles.stat}>
                {/* 역할 글자는 배지와 같은 높이(30)에 — 칸 높이가 다른 칸과 같아요 */}
                {x.tag ? (
                  <View style={styles.statTag}>
                    <RoleTag kind={x.tag} flush />
                  </View>
                ) : (
                  <StatBadge ic={x.ic} />
                )}
                <PText style={styles.statV}>{x.v}</PText>
                <PText style={styles.statL} numberOfLines={1}>
                  {x.l}
                </PText>
              </View>
            </Lift>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const POD_H = [44, 32, 24];
const POD_BG = [Colors.yellow, Colors.rosePink, Colors.sky];

/**
 * 랭킹 요약 카드 (프로토타입 .my-rank: 시상대 2 · 1 · 3 + 내 순위 줄 + 한 줄).
 * podium = 1~3위 (3명보다 적으면 빈 자리), myRank = 내 순위 (이번 주 포인트가 없으면 null → '–').
 */
export function RankSummary({ podium, myRank, myPoints, branch, onPress }: { podium: RankRow[]; myRank: number | null; myPoints: number; branch: string; onPress: () => void }) {
  const rankText = myRank ? `${myRank}위` : '–';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={myRank ? `랭킹 · 내 순위 ${myRank}위` : '랭킹 · 아직 이번 주 순위가 없어요'}>
      <Raised radius={Radius.card}>
        <View style={styles.rankCard}>
          <View style={styles.pods}>
            {[1, 0, 2].map((i) => {
              const p = podium[i];
              if (!p) return <View key={i} style={styles.pd} />;
              return (
                <View key={i} style={styles.pd}>
                  <MemberFace name={p.n} uri={p.uri} size={40} bg={p.c} />
                  <PText style={styles.pdName} numberOfLines={1}>
                    {p.n}
                  </PText>
                  <View style={[styles.pdBlock, { height: POD_H[i], backgroundColor: POD_BG[i] }]}>
                    <PText style={styles.pdNo}>{i + 1}</PText>
                  </View>
                </View>
              );
            })}
          </View>
          <View style={styles.meRow}>
            <PText style={styles.meT}>내 순위</PText>
            <PText style={styles.meB}>{rankText}</PText>
            <PText style={styles.meT}>
              {myPoints.toLocaleString()}P{branch ? ` · ${branch}` : ''}
            </PText>
          </View>
          <PText style={styles.hint}>퀘스트를 하면 포인트가 쌓여요 · 지점 대항전도 여기서</PText>
        </View>
      </Raised>
    </Pressable>
  );
}

const BADGE_BG = [Colors.yellow, Colors.rosePink, Colors.sky, '#CDEBD0'];
/** 배지 동그라미 바탕색 — 칸 순서대로 노랑 · 분홍 · 하늘 · 민트 (상세 시트도 같은 색) */
export const badgeBg = (i: number) => BADGE_BG[((i % 4) + 4) % 4];

/**
 * 트로피 배지 (높은 단계 배지 · 120 상자) — 다른 배지와 같은 입체 동그라미(색 고리 · 밝은 안쪽 원 · 흰 반짝임)에
 * 차분한 금색 고리(가운데 밝은 금테 한 줄)와 트로피(컵에 작은 흰 별)만 달라요.
 * 운영 그림 원본: docs/frontend/badge-art/speak-1000.svg (같은 모양)
 */
const GOLD = '#EDC04F';
/** 금 고리 가운데를 도는 밝은 금테 */
const GOLD_LINE = '#FFF1C4';
const TROPHY_CUP = 'M46 36h28v11c0 10.5-6.3 17-14 17s-14-6.5-14-17z';
const TROPHY_HANDLES = 'M46 40h-5.5c0 8 3 12 7.5 13M74 40h5.5c0 8-3 12-7.5 13';
const TROPHY_STEM = 'M60 64v7';
/** 컵에 새긴 작은 별 */
const TROPHY_STAR = 'M60 41.5 61.47 45.03 65.23 45.3 62.36 47.75 63.23 51.42 60 49.45 56.77 51.42 57.64 47.75 54.77 45.3 58.53 45.03z';
/** 트로피만 살짝 크게 — 다른 배지 아이콘과 비슷한 크기로 보이게 (가운데 60, 58 기준 1.14배) */
const TROPHY_BOX = '7.5 5.5 105 105';
const TROPHY_BASE = 'M49 71h22a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H49a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z';

/** 높은 단계 배지 그림 — 동그라미와 같은 정사각 상자라 칸 크기 · 이름 줄이 그대로예요. 못 받았으면 회색 */
function GrandTrophy({ on, size }: { on: boolean; size: number }) {
  // 트로피 선은 마이크 · 아이콘과 같은 굵기 (2.2pt 이상)
  const w = Math.max(4, (2.2 * 120) / size);
  const ink = on ? Colors.ink : '#A39C8E';
  const fill = on ? '#FFD95C' : 'none';
  const trophy = (
    <>
      <Path d={TROPHY_HANDLES} fill="none" stroke={ink} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={TROPHY_CUP} fill={fill} stroke={ink} strokeWidth={w} strokeLinejoin="round" />
      <Path d={TROPHY_STEM} stroke={ink} strokeWidth={w} strokeLinecap="round" />
      <Path d={TROPHY_BASE} fill={fill} stroke={ink} strokeWidth={w} strokeLinejoin="round" />
      {on ? <Path d={TROPHY_STAR} fill={Colors.white} /> : null}
    </>
  );
  if (!on) {
    return (
      <View style={[styles.bdIc, styles.bdOff, { width: size, height: size, borderRadius: size / 2 }]}>
        <Svg width={size} height={size} viewBox={TROPHY_BOX} style={StyleSheet.absoluteFill}>
          {trophy}
        </Svg>
      </View>
    );
  }
  // 금테는 바깥 잉크 선과 안쪽 원 선 사이 가운데에 (어느 크기에서나 두 선에 닿지 않게)
  const line = (2 * 120) / size;
  const ringR = (60 - line + 45 + line * 0.3) / 2;
  return (
    <View style={[styles.bdRaised, { width: size, height: size }]}>
      <RaisedCircle bg={GOLD} size={size} />
      <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Circle cx={60} cy={60} r={ringR} fill="none" stroke={GOLD_LINE} strokeWidth={1.8} />
      </Svg>
      <Svg width={size} height={size} viewBox={TROPHY_BOX} style={StyleSheet.absoluteFill}>
        {trophy}
      </Svg>
    </View>
  );
}

/** 색을 흰색 쪽으로 섞어 밝게 (0~1) — 입체 배지의 안쪽 원 */
export function lighten(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const bl = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

/**
 * 입체 동그라미 (받은 아이콘 배지 · 120 상자): 바깥 색 고리 → 얇은 잉크 선 → 밝은 안쪽 원 → 왼쪽 위 흰 반짝임 (은빛 방패와 같은 결).
 * 내 리워드 작은 메달(components/rewards/medal)도 같이 써요 — 작은 크기는 lineW(잉크 선 pt)를 가늘게 · inner 로 안쪽 원 밝기를.
 */
export function RaisedCircle({ bg, size, lineW = 2, inner = 0.55 }: { bg: string; size: number; lineW?: number; inner?: number }) {
  const line = (lineW * 120) / size;
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
      <Circle cx={60} cy={60} r={60 - line / 2} fill={bg} stroke={Colors.ink} strokeWidth={line} />
      <Circle cx={60} cy={60} r={45} fill={lighten(bg, inner)} stroke={Colors.ink} strokeWidth={line * 0.6} />
      <Path d="M27.4 44.8A36 36 0 0 1 47.7 26.2" fill="none" stroke={Colors.white} strokeWidth={Math.max(6, (lineW * 1.5 * 120) / size)} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * 배지 동그라미 하나 (칸 · 상세 시트 같이 써요).
 * 받은 아이콘 배지는 입체 동그라미, 못 받은 건 납작한 회색이에요.
 * 높은 단계 배지(말하기 1000 등 · data/badge-rules isGrandBadge)는 같은 입체 동그라미에 금색 고리 · 트로피로 그려요.
 * 서버 그림(imageUrl)이 있으면 그림이 배지 전체예요 — 콘솔 미리보기처럼 둘레에 동그라미를 따로 그리지 않아요(못 받았으면 흐리게).
 * 입체 동그라미 · 트로피는 그림이 없을 때만 (운영 그림 원본: docs/frontend/badge-art).
 */
export function BadgeArt({ b, bg, size = 52, iconSize = 22 }: { b: Badge; bg: string; size?: number; iconSize?: number }) {
  if (b.imageUrl) {
    return <Image source={b.imageUrl} cachePolicy="memory-disk" style={[{ width: size, height: size }, !b.on && styles.bdImgOff]} contentFit="contain" accessible={false} />;
  }
  if (isGrandBadge(b.cond)) return <GrandTrophy on={b.on} size={size} />;
  if (b.on) {
    return (
      <View style={[styles.bdRaised, { width: size, height: size }]}>
        <RaisedCircle bg={bg} size={size} />
        {/* 아이콘도 겹친 칸으로 — 원(겹친 칸) 위에 그려지게 */}
        <View style={styles.bdRaisedIc}>
          <BadgeIc ic={b.ic} size={iconSize} color={Colors.ink} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.bdIc, styles.bdOff, { width: size, height: size, borderRadius: size / 2 }]}>
      <BadgeIc ic={b.ic} size={iconSize} color="#A39C8E" />
    </View>
  );
}

/**
 * 배지 칸 (프로토타입 .my-badges: 4칸 · 동그라미 색은 차례로 노랑 · 분홍 · 하늘 · 민트 · 못 받은 건 흐리게).
 * 서버 배지는 그림(256×256 투명 PNG)이 배지 전체예요. 그림이 없는 예시 배지는 아이콘 + 입체 동그라미로 그려요.
 * onPress 를 주면 칸을 눌러 배지 상세(받는 방법 · 진행)를 열어요. colorIndex 는 칸 색을 목록 전체 순서로 맞출 때 (거르기 뒤에도 같은 색).
 */
export function BadgeGrid({
  list,
  desc = false,
  iconSize = 22,
  onPress,
  colorIndex,
}: {
  list: Badge[];
  desc?: boolean;
  iconSize?: number;
  onPress?: (b: Badge, i: number) => void;
  colorIndex?: (b: Badge, i: number) => number;
}) {
  return (
    <View style={[styles.badges, desc && styles.badgesAll]}>
      {list.map((b, i) => {
        const ci = colorIndex ? colorIndex(b, i) : i;
        const label = `${b.name}${b.on ? '' : ' · 아직 못 받았어요'}`;
        const body = (
          <>
            <BadgeArt b={b} bg={badgeBg(ci)} iconSize={iconSize} />
            <PText style={[styles.bdName, !b.on && styles.bdNameOff]}>{b.name}</PText>
            {desc && <PText style={styles.bdDesc}>{b.desc}</PText>}
          </>
        );
        return onPress ? (
          <Pressable key={b.code} onPress={() => onPress(b, ci)} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="받는 방법을 열어요" style={({ pressed }) => [styles.bd, pressed && styles.bdPressed]}>
            {body}
          </Pressable>
        ) : (
          <View key={b.code} style={styles.bd} accessible accessibilityLabel={label}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

/** 목록 카드 (프로토타입 .card.my-list: 줄마다 위 선 · 연보라 아이콘 칸 · 오른쪽 개수 ›) */
export function MyList({ rows }: { rows: { label: string; icon?: ReactNode; value?: string; onPress: () => void }[] }) {
  return (
    <Raised radius={Radius.card}>
      <View style={styles.list}>
        {rows.map((r, i) => (
          <Pressable key={r.label} onPress={r.onPress} accessibilityRole="button" accessibilityLabel={r.value ? `${r.label} ${r.value}` : r.label} style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && styles.rowPressed]}>
            {r.icon && <View style={styles.rowIc}>{r.icon}</View>}
            <PText style={styles.rowLabel}>{r.label}</PText>
            <View style={styles.sp} />
            {!!r.value && <PText style={styles.rowVal}>{r.value}</PText>}
            <PText style={styles.chev}>›</PText>
          </Pressable>
        ))}
      </View>
    </Raised>
  );
}

const styles = StyleSheet.create({
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginHorizontal: 2 },
  secTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secTitle: { fontFamily: Font.display, fontSize: 17, lineHeight: 24 },
  secMore: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.inkSub, paddingVertical: 6, paddingHorizontal: 2 },
  stats: { flexDirection: 'row', gap: 8, marginRight: 2 },
  statWrap: { flex: 1, minWidth: 0 },
  stat: { alignItems: 'center', gap: 2, paddingTop: 9, paddingBottom: 8, paddingHorizontal: 2, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white },
  statTag: { height: STAT_BADGE_SIZE, justifyContent: 'center' },
  statV: { fontFamily: Font.display, fontSize: 16, lineHeight: 22 },
  statL: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16, color: Colors.inkSub },
  rankCard: { padding: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: Radius.card, backgroundColor: Colors.white },
  pods: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 10 },
  pd: { width: 70, alignItems: 'center', gap: 3 },
  pdName: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, maxWidth: '100%' },
  pdBlock: { width: '100%', alignItems: 'center', borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: 10, borderTopRightRadius: 10, justifyContent: 'center' },
  pdNo: { fontFamily: Font.display, fontSize: 16, lineHeight: 20 },
  meRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1.5, borderColor: Colors.line },
  meT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  meB: { fontFamily: Font.display, fontSize: 20, lineHeight: 26 },
  hint: { marginTop: 6, fontFamily: Font.body700, fontSize: 12, lineHeight: 18, color: Colors.inkSub },
  badges: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  badgesAll: { rowGap: 14 },
  bd: { width: '25%', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  bdIc: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  bdOff: { backgroundColor: '#EDE7DA', borderColor: '#C9C1B1' },
  bdRaised: { alignItems: 'center', justifyContent: 'center' },
  bdRaisedIc: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  bdPressed: { opacity: 0.6 },
  bdImgOff: { opacity: 0.35 },
  bdName: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, textAlign: 'center' },
  bdNameOff: { color: '#A39C8E' },
  bdDesc: { fontFamily: Font.body700, fontSize: 10.5, lineHeight: 14, color: Colors.inkSub, textAlign: 'center' },
  list: { paddingVertical: 4, paddingHorizontal: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: Radius.card, backgroundColor: Colors.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 },
  rowLine: { borderTopWidth: 1.5, borderColor: Colors.line },
  rowPressed: { opacity: 0.6 },
  rowIc: { width: 30, height: 30, borderRadius: 10, backgroundColor: Colors.lavender, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 21 },
  sp: { flex: 1 },
  rowVal: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  chev: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 21 },
});
