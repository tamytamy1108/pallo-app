/**
 * 내 리워드 화면 조각 (app/(app)/me/rewards.tsx) — 고른 시안 'A · 지갑' (2026-12-04).
 * 맨 위 세 칸(스파크 · 이번 주 · 보상) → 보상 카드 가로 줄(아이템 그림이 크게) → 스파크 모으기 목록 → 이번 주 포인트 카드.
 * 값은 state/rewards-overview 훅이 만들고, 여기는 그리기만 해요. 모르는 숫자는 지어내지 않고 비워 둬요.
 */
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { AV_ART, AV_BG_ART, AV_GEO, type AvRect } from '@/components/character/av-assets';
import { AvatarChar } from '@/components/character/avatar';
import { LgIcon, SparkIcon } from '@/components/my/icons';
import { wearReward } from '@/components/my/reward-sheet';
import { Pressable } from '@/components/ui/pressable';
import { EmptyState } from '@/components/ui/state-view';
import { FitText } from '@/components/ui/fit-text';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { DEFAULT_HAIR_COLOR, type Avatar } from '@/data/my';
import { sfx } from '@/lib/feedback';
import { useMyAvatar } from '@/state/avatar';
import { topRatio, type PointOverview, type PointWay, type RewardSticker, type RewardTab, type SparkOverview, type SparkWay } from '@/state/rewards-overview';

const go = (href: string) => () => {
  sfx('tap');
  router.push(href as Href);
};

/** 카드 테두리 (시안 2.2 → 폰에서 2) */
const LINE = 2;

/* ───────── 맨 위 세 칸 ───────── */

type SummaryProps = { sparks: number | null; points: number; rank: number | null; got: number; total: number; onPick: (t: RewardTab) => void };

export function SummaryRow({ sparks, points, rank, got, total, onPick }: SummaryProps) {
  const sparkV = sparks == null ? '–' : sparks.toLocaleString();
  return (
    <View style={styles.tiles}>
      <Tile tab="sparks" onPick={onPick} label={`스파크 ${sparkV} · 상점에서 써요`} style={styles.tile1} icon={<SparkIcon size={14} />} title="스파크">
        <FitText style={styles.tileV}>{sparkV}</FitText>
        <FitText style={styles.tileS}>상점에서 써요</FitText>
      </Tile>
      <Tile tab="points" onPick={onPick} label={`이번 주 ${points.toLocaleString()}포인트${rank != null ? ` · 지금 ${rank}위` : ''}`} style={styles.tile2} icon={<PBadge />} title="이번 주">
        <Num value={points.toLocaleString()} unit="P" />
        <FitText style={styles.tileS}>{rank != null ? `지금 ${rank}위` : ' '}</FitText>
      </Tile>
      <Tile tab="rewards" onPick={onPick} label={`보상 ${total}개 중 ${got}개 받음`} style={styles.tile3} icon={<LgIcon name="gift" size={14} sw={2} fill={Colors.yellow} />} title="보상">
        <Num value={String(got)} unit={`/${total}`} faint />
        <FitText style={styles.tileS}>받음</FitText>
      </Tile>
    </View>
  );
}

/** 맨 위 칸 하나 — 세 칸 모두 같은 모양(폭 · 높이 · 아래 두꺼운 잉크 선 · 라벨 앞 작은 그림), 바탕색만 달라요 */
function Tile({ tab, onPick, label, style, icon, title, children }: { tab: RewardTab; onPick: (t: RewardTab) => void; label: string; style: StyleProp<ViewStyle>; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Pressable onPress={() => onPick(tab)} accessibilityRole="button" accessibilityLabel={`${label} · 보러 가기`} style={styles.tileWrap}>
      {({ pressed }) => (
        <View style={[styles.tile, style, styles.drop, pressed && styles.pressed]}>
          <View style={styles.lbRow}>
            {icon}
            <PText style={styles.lb} numberOfLines={1}>
              {title}
            </PText>
          </View>
          {children}
        </View>
      )}
    </Pressable>
  );
}

/** 포인트 작은 표시 (스파크 불꽃과 같은 크기 · 잉크 선 동그라미 안 P) */
function PBadge() {
  return (
    <View style={styles.pBadge}>
      <PText style={styles.pBadgeT}>P</PText>
    </View>
  );
}

/** 큰 숫자 + 작은 단위 ('320' 'P') — 칸보다 길면 숫자를 줄여요 */
function Num({ value, unit, faint = false }: { value: string; unit: string; faint?: boolean }) {
  return (
    <View style={styles.numRow}>
      <View style={styles.numFit}>
        <FitText style={styles.tileV}>{value}</FitText>
      </View>
      <PText style={[styles.unit, faint && styles.unitFaint]}>{unit}</PText>
    </View>
  );
}

/* ───────── 칸 제목 ───────── */

/** 칸 제목(왼쪽 아이콘 선택) + 오른쪽 링크 (주소로 가거나 onMore) */
export function PartHead({ title, icon, count, more, href, onMore }: { title: string; icon?: ReactNode; count?: string; more?: string; href?: string; onMore?: () => void }) {
  const press = onMore ?? (href ? go(href) : undefined);
  return (
    <View style={styles.head}>
      <View style={styles.headL}>
        {icon}
        <PText style={styles.headT} accessibilityRole="header">
          {title}
        </PText>
        {count ? <PText style={styles.headN}>{count}</PText> : null}
      </View>
      {more && press ? (
        <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={more.replace(' ›', '')} hitSlop={10}>
          <PText style={styles.more}>{more}</PText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 가는 진행 막대 (장식 · 읽는 값은 옆 글자) */
function Bar({ ratio, color, thick = false }: { ratio: number; color: string; thick?: boolean }) {
  return (
    <View style={[styles.track, thick && styles.trackThick]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.fill, thick && styles.fillThick, { width: `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

/* ───────── 보상 카드 줄 ───────── */

const STICKER_W = 150;
const ART_H = 120;

/**
 * 보상: 제목 옆에 받은 수('0/3') · 가로로 넘기는 카드 줄 (보상이 늘면 옆으로 넘겨요 · 기간 끝난 건 맨 뒤에 흐리게).
 * 카드를 누르면 자세히 보기 창 (onOpen · 화면이 rewards/detail-sheet 를 띄워요). '모두 보기' 펼치기는 같은 카드만 다시 늘어놔서 뺐어요 (2026-12-04)
 */
export function RewardPart({ stickers, got, total, onOpen }: { stickers: RewardSticker[]; got: number; total: number; onOpen: (id: string) => void }) {
  return (
    <View style={styles.part}>
      <PartHead title="보상" count={`${got}/${total}`} />
      {stickers.length === 0 ? (
        <EmptyState title="지금 받을 수 있는 보상이 없어요" compact />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.stkScroll} contentContainerStyle={styles.stkRow}>
          {stickers.map((k) => (
            <StickerCard key={k.s.rule.id} k={k} onOpen={onOpen} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const TONE = { rose: Colors.rosePink, purple: Colors.purple, mute: Colors.inkSub } as const;

function StickerCard({ k, onOpen }: { k: RewardSticker; onOpen: (id: string) => void }) {
  const { s, lit, bar, line } = k;
  const r = s.rule;
  const got = s.phase === 'got';
  const ended = s.phase === 'ended';
  const [artW, setArtW] = useState(0);
  const summary = [r.name, r.rule, got ? '받음' : ended ? '' : '진행 중', bar?.label, line?.text].filter(Boolean).join(' · ');
  const artBg = got ? Colors.yellow : lit ? Colors.blush : Colors.cream;
  return (
    <View style={[styles.stkOuter, styles.stkCell]}>
      {got ? <View style={styles.stkShadow} pointerEvents="none" /> : null}
      <View style={[styles.stk, ended && styles.ended]}>
        <Pressable
          onPress={() => {
            sfx('tap');
            onOpen(r.id);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${summary} · 자세히 보기`}
          style={({ pressed }) => pressed && styles.pressed}>
          <View style={[styles.art, { backgroundColor: artBg }]} onLayout={(e) => setArtW(e.nativeEvent.layout.width)}>
            {artW > 0 ? <RewardArt items={r.items} lit={lit || ended} width={artW} height={ART_H} /> : null}
          </View>
          <PText style={styles.nm} numberOfLines={2}>
            {r.name}
          </PText>
          <PText style={styles.cd}>{got && line ? line.text : r.rule}</PText>
          {bar ? (
            <View style={styles.pr}>
              <Bar ratio={bar.ratio} color={bar.tone === 'purple' ? Colors.purple : Colors.ink} />
              <PText style={styles.prN}>{bar.label}</PText>
            </View>
          ) : null}
          {line && !got ? <PText style={[styles.line, { color: TONE[line.tone] }]}>{line.text}</PText> : null}
        </Pressable>
        {got ? (
          <Pressable onPress={go(`/me/customize?try=${r.id}`)} accessibilityRole="button" accessibilityLabel={`${r.name} 꾸미기에서 입어 보기`} hitSlop={8} style={styles.wearBtn}>
            <PText style={styles.wearT}>입어 보기 ›</PText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* ───────── 보상 아이템 그림 ───────── */

/** 캐릭터 원본 좌표 (520 × 332) */
const CW = 520;
const CH = 332;

const boxRect = (id: string): AvRect | null => {
  const g = AV_GEO[id];
  return g && g.k === 'box' ? g.r : null;
};

/**
 * 보상 아이템을 크게: 아이템이 여럿(세트)이면 내 팔로로가 그 아이템만 입은 모습, 하나면 아이템만(왕관 · 메달).
 * 언제나 실제 색 그림 — lit=false(시작 전 · 기간 끝남)면 같은 그림을 조금 흐리게 (회색 실루엣은 안 써요 · 2026-12-04).
 * 그림 칸 안쪽 여백(≥ 8)을 두고 가운데에 맞춰서 테두리에 안 잘려요.
 */
export function RewardArt({ items, lit, width, height }: { items: string[]; lit: boolean; width: number; height: number }) {
  const my = useMyAvatar();
  const boxItems = items.filter((id) => AV_ART[id] && boxRect(id));
  const bg = items.find((id) => id.startsWith('bg:'))?.slice(3);
  const set = boxItems.length > 1;
  const look = useMemo<Avatar>(() => {
    const blank: Avatar = { body: my.body, flip: false, bg: 'cream', hc: my.hc || DEFAULT_HAIR_COLOR, say: '', eq: { hair: null, eye: null, mitt: null, shoe: null, hat: null, face: null, wear: null, hand: null, acc: null, fx: null } };
    return { ...wearReward(blank, items.filter((id) => !id.startsWith('bg:'))), bg: 'cream' };
  }, [my.body, my.hc, items]);

  if (boxItems.length === 0) {
    // 배경 보상(프로 무대) · 그림 없는 아이템: 배경 그림을 칸에 · 없으면 선물 아이콘
    if (bg && AV_BG_ART[bg]) return <Image source={AV_BG_ART[bg]} style={[StyleSheet.absoluteFill, !lit && styles.sil]} contentFit="cover" />;
    return (
      <View style={styles.center}>
        <LgIcon name="gift" size={44} stroke={lit ? Colors.ink : Colors.inkSub} />
      </View>
    );
  }

  // 그릴 것 전체를 감싸는 상자 (캐릭터 좌표) — 세트는 몸 포함, 하나면 아이템만
  const rects = boxItems.map((id) => boxRect(id) as AvRect).map((r) => [r[0] * CW, r[1] * CH, (r[0] + r[2]) * CW, (r[1] + r[3]) * CH]);
  if (set) rects.push([0, 0, CW, CH]);
  const x0 = Math.min(...rects.map((r) => r[0]));
  const y0 = Math.min(...rects.map((r) => r[1]));
  const x1 = Math.max(...rects.map((r) => r[2]));
  const y1 = Math.max(...rects.map((r) => r[3]));
  const fitW = width * (set ? 0.86 : 0.72);
  const fitH = height * (set ? 0.84 : 0.66);
  const k = Math.min(fitW / (x1 - x0), fitH / (y1 - y0));
  const left = (width - (x1 - x0) * k) / 2 - x0 * k;
  const top = (height - (y1 - y0) * k) / 2 - y0 * k;
  const w = CW * k;
  const h = CH * k;

  if (set) return <AvatarChar av={look} width={w} blink={false} style={[{ position: 'absolute', left, top }, !lit && styles.sil]} />;
  return (
    <View style={[{ position: 'absolute', left, top, width: w, height: h }, !lit && styles.sil]} pointerEvents="none">
      {boxItems.map((id) => {
        const r = boxRect(id) as AvRect;
        return <Image key={id} source={AV_ART[id]} style={{ position: 'absolute', left: r[0] * w, top: r[1] * h, width: r[2] * w, height: r[3] * h }} contentFit="fill" />;
      })}
    </View>
  );
}

/* ───────── 스파크 모으기 ───────── */

export function SparkPart({ s }: { s: SparkOverview }) {
  return (
    <View style={styles.part}>
      <PartHead title="스파크 모으기" icon={<SparkIcon size={18} />} more="상점 ›" href="/me/customize" />
      <View style={styles.list}>
        {s.ways.map((w, i) => (
          <SparkRow key={w.key} w={w} first={i === 0} />
        ))}
      </View>
    </View>
  );
}

/** 스파크 모으는 방법 한 줄 — 누르면 모으러 가는 곳으로 (다 받은 줄도 같은 곳 · state/rewards-overview WAY_HREF) */
export function SparkRow({ w, first = false }: { w: SparkWay; first?: boolean }) {
  return (
    <Pressable
      onPress={go(w.href)}
      accessibilityRole="button"
      accessibilityLabel={`${w.label} 스파크 ${w.amount} · ${w.status} · 하러 가기`}
      style={({ pressed }) => [styles.row, !first && styles.rowLine, w.faded && styles.rowDone, pressed && styles.rowOn]}>
      <WayIcon w={w} />
      <View style={styles.rowTx}>
        <PText style={[styles.rowT, w.faded && styles.rowTDone]}>{w.label}</PText>
        <PText style={styles.rowD}>{w.short}</PText>
      </View>
      <View style={[styles.amt, w.faded && styles.amtDone]}>
        <PText style={styles.amtT}>{`+${w.amount}`}</PText>
        {w.faded ? null : <SparkIcon size={13} />}
      </View>
      <PText style={styles.chev}>›</PText>
    </Pressable>
  );
}

/** 줄 왼쪽 동그라미: 받았으면 노랑 체크 · 셀 수 있으면 진행 고리(5/7) · 아니면 그림 */
function WayIcon({ w }: { w: SparkWay }) {
  if (w.faded) {
    return (
      <View style={[styles.ic, styles.icOk]}>
        <LgIcon name="check" size={18} sw={3.2} />
      </View>
    );
  }
  if (w.progress) return <Ring cur={w.progress.cur} need={w.progress.need} />;
  return (
    <View style={styles.ic}>
      <WayGlyph k={w.key} />
    </View>
  );
}

function Ring({ cur, need, size = 40, stroke = 5 }: { cur: number; need: number; size?: number; stroke?: number }) {
  const c = size / 2;
  const r = (size - stroke) / 2 - 1;
  const len = 2 * Math.PI * r;
  const p = need > 0 ? Math.min(1, cur / need) : 0;
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} fill={Colors.white} stroke={Colors.track} strokeWidth={stroke} />
        {p > 0 ? <Circle cx={c} cy={c} r={r} fill="none" stroke={Colors.yellow} strokeWidth={stroke} strokeDasharray={`${len * p} ${len}`} strokeLinecap="round" transform={`rotate(-90 ${c} ${c})`} /> : null}
        <Circle cx={c} cy={c} r={r + stroke / 2} fill="none" stroke={Colors.ink} strokeWidth={1.6} />
        <Circle cx={c} cy={c} r={r - stroke / 2} fill="none" stroke={Colors.ink} strokeWidth={1.6} />
      </Svg>
      <PText style={styles.ringT}>{`${cur}/${need}`}</PText>
    </View>
  );
}

/** 작은 색 그림 (시안 아이콘 · 잉크 선) */
function Glyph({ size = 22, children }: { size?: number; children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
      {children}
    </Svg>
  );
}

const CalGlyph = ({ size }: { size?: number }) => (
  <Glyph size={size}>
    <Rect x={4} y={5.5} width={16} height={14.5} rx={2.5} fill={Colors.white} />
    <Path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    <Path d="M9 14.5l2 2 4-4" strokeWidth={2.2} />
  </Glyph>
);

function WayGlyph({ k }: { k: SparkWay['key'] }) {
  switch (k) {
    case 'meet':
      return (
        <Glyph>
          <Circle cx={8.5} cy={8.5} r={3.2} fill={Colors.sky} />
          <Circle cx={16} cy={9.5} r={2.7} fill={Colors.lavender} />
          <Path d="M3 19c.5-3.8 2.7-5.6 5.5-5.6s5 1.8 5.5 5.6z" fill={Colors.sky} />
          <Path d="M13.6 14.2c.8-.5 1.6-.8 2.4-.8 2.5 0 4.2 1.6 4.6 5.6h-6.2" fill={Colors.lavender} />
        </Glyph>
      );
    case 'attend':
      return <CalGlyph />;
    case 'rank':
      return (
        <Glyph>
          <Path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" fill={Colors.yellow} />
          <Path d="M7.5 6H4.5c0 3 1.3 4.3 3.4 4.6M16.5 6h3c0 3-1.3 4.3-3.4 4.6M12 13.5v3" />
          <Rect x={8.5} y={16.5} width={7} height={3.5} rx={1} fill={Colors.purple} />
        </Glyph>
      );
    case 'post':
      return (
        <Glyph>
          <Path d="M4 6.5h16v9.5H11l-4.5 3.5V16H4z" fill={Colors.lavender} />
          <Circle cx={9} cy={11.2} r={1} fill={Colors.ink} stroke="none" />
          <Circle cx={12} cy={11.2} r={1} fill={Colors.ink} stroke="none" />
          <Circle cx={15} cy={11.2} r={1} fill={Colors.ink} stroke="none" />
        </Glyph>
      );
    default:
      return <LgIcon name="check" size={18} />;
  }
}

/* ───────── 이번 주 포인트 ───────── */

export function PointPart({ p }: { p: PointOverview }) {
  const ratio = topRatio(p);
  const inTop = p.rank != null && p.rank <= 3;
  return (
    <View style={styles.part}>
      <PartHead title="이번 주 포인트" icon={<PText style={styles.headP}>P</PText>} more="랭킹 보기 ›" href="/me/ranking" />
      <View style={styles.pt} accessible accessibilityLabel={`이번 주 ${p.points}포인트 · ${p.status}`}>
        <View style={styles.ptTop}>
          <View style={styles.ptL}>
            <View style={styles.numRow}>
              <View style={styles.numFit}>
                <FitText style={styles.ptBig}>{p.points.toLocaleString()}</FitText>
              </View>
              <PText style={styles.ptUnit}>P</PText>
            </View>
            {p.rank != null ? (
              <PText style={styles.ptRank}>
                {'지금 '}
                <PText style={styles.ptRankN}>{p.rank}</PText>
                {'위'}
              </PText>
            ) : (
              <PText style={styles.ptRank}>이번 주 아직 순위가 없어요</PText>
            )}
          </View>
          {p.toTop != null ? (
            <View style={styles.ptR}>
              <PText style={styles.ptRL}>TOP 3까지</PText>
              <PText style={styles.ptRN}>{`${p.toTop.toLocaleString()}P`}</PText>
            </View>
          ) : inTop ? (
            <View style={styles.ptR}>
              <PText style={styles.ptRL}>TOP 3 안이에요</PText>
            </View>
          ) : null}
        </View>
        {ratio != null ? <Bar ratio={ratio} color={Colors.purple} thick /> : null}
        <View style={styles.earn}>
          {p.ways.map((w) => (
            <EarnChip key={w.key} w={w} />
          ))}
        </View>
      </View>
    </View>
  );
}

/** 포인트 모으는 방법 칩 — 누르면 모으러 가는 곳으로 (단계 · 빠른 답 = 라이브러리 · 출석 = 홈) */
function EarnChip({ w }: { w: PointWay }) {
  return (
    <Pressable onPress={go(w.href)} accessibilityRole="button" accessibilityLabel={`${w.label} ${w.value} · 하러 가기`} hitSlop={4} style={({ pressed }) => [styles.chip, pressed && styles.rowOn]}>
      {w.key === 'step' ? (
        <Glyph size={16}>
          <Path d="M5 19V9l7-5 7 5v10z" fill={Colors.skyMist} />
          <Path d="M10 19v-5h4v5" />
        </Glyph>
      ) : w.key === 'attend' ? (
        <CalGlyph size={16} />
      ) : (
        <Glyph size={16}>
          <Path d="M13.5 3L6 13.5h5L10 21l8-11h-5.2z" fill={Colors.yellow} />
        </Glyph>
      )}
      <PText style={styles.chipT}>{w.label}</PText>
      <PText style={styles.chipGo}>›</PText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 맨 위 세 칸 (1.25 : 1 : 1)
  tiles: { flexDirection: 'row', gap: 8, paddingBottom: 3 },
  tileWrap: { flex: 1, minWidth: 0 },
  tile: { height: 108, justifyContent: 'space-between', paddingTop: 12, paddingBottom: 11, paddingHorizontal: 12, borderWidth: LINE, borderColor: Colors.ink, borderRadius: 20, overflow: 'hidden' },
  tile1: { backgroundColor: Colors.yellow },
  tile2: { backgroundColor: Colors.lavender },
  tile3: { backgroundColor: Colors.white },
  // 아래로만 3 내려앉은 그림자 (시안 0 3px 0)
  drop: { borderBottomWidth: LINE + 3 },
  pressed: { opacity: 0.85 },
  lbRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lb: { flexShrink: 1, fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  pBadge: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.6, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  pBadgeT: { fontFamily: Font.display, fontSize: 8, lineHeight: 10 },
  tileV: { fontFamily: Font.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  tileS: { fontFamily: Font.body700, fontSize: 11, lineHeight: 15, opacity: 0.75 },
  numRow: { flexDirection: 'row', alignItems: 'baseline' },
  numFit: { flexShrink: 1, minWidth: 0 },
  unit: { fontFamily: Font.display, fontSize: 15, lineHeight: 20 },
  unitFaint: { opacity: 0.4 },

  part: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginHorizontal: 2 },
  headL: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  headT: { fontFamily: Font.body900, fontSize: 18, lineHeight: 25 },
  headN: { fontFamily: Font.display, fontSize: 15, lineHeight: 21, color: Colors.inkSub },
  headP: { fontFamily: Font.display, fontSize: 17, lineHeight: 24 },
  more: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.purple },

  track: { flexGrow: 1, flexShrink: 1, height: 8, borderRadius: 4, backgroundColor: Colors.track, overflow: 'hidden' },
  trackThick: { flexGrow: 0, height: 14, borderRadius: 7, borderWidth: 1.8, borderColor: Colors.ink },
  fill: { height: '100%', borderRadius: 4 },
  fillThick: { borderRadius: 5 },

  // 보상 카드 (화면 양옆 여백까지 넘겨요)
  stkScroll: { marginHorizontal: -16 },
  stkRow: { gap: 10, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4 },
  stkCell: { width: STICKER_W },
  stkOuter: { paddingBottom: 3 },
  stkShadow: { position: 'absolute', left: 0, right: 0, top: 3, bottom: 0, borderRadius: 22, backgroundColor: Colors.ink },
  stk: { flex: 1, padding: 12, paddingBottom: 13, borderWidth: LINE, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white },
  ended: { opacity: 0.6 },
  art: { height: ART_H, borderRadius: 16, overflow: 'hidden' },
  sil: { opacity: 0.55 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  nm: { marginTop: 10, fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  cd: { marginTop: 2, fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  pr: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  prN: { fontFamily: Font.display, fontSize: 12, lineHeight: 16, letterSpacing: -0.3 },
  line: { marginTop: 6, fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  wearBtn: { alignSelf: 'flex-start', marginTop: 10, height: 28, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 14, backgroundColor: Colors.ink },
  wearT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16, color: Colors.white },

  // 스파크 모으기 목록
  list: { borderWidth: LINE, borderColor: Colors.ink, borderRadius: 20, backgroundColor: Colors.white, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 12, paddingHorizontal: 14 },
  rowLine: { borderTopWidth: 1.5, borderColor: Colors.line },
  rowDone: { backgroundColor: Colors.cream },
  rowOn: { opacity: 0.7 },
  chev: { marginLeft: -4, fontFamily: Font.body800, fontSize: 18, lineHeight: 22, color: Colors.inkSub },
  ic: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1.8, borderColor: Colors.ink, backgroundColor: Colors.cream },
  icOk: { backgroundColor: Colors.yellow },
  ring: { alignItems: 'center', justifyContent: 'center' },
  ringT: { fontFamily: Font.display, fontSize: 9, lineHeight: 12 },
  rowTx: { flex: 1, minWidth: 0 },
  rowT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  rowTDone: { color: Colors.inkSub, opacity: 0.75 },
  rowD: { marginTop: 1, fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  amt: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  amtDone: { opacity: 0.45 },
  amtT: { fontFamily: Font.display, fontSize: 14, lineHeight: 19, letterSpacing: -0.3 },

  // 이번 주 포인트 카드
  pt: { padding: 16, borderWidth: LINE, borderColor: Colors.ink, borderRadius: 20, backgroundColor: Colors.white, gap: 14 },
  ptTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
  ptL: { flexShrink: 1, minWidth: 0 },
  ptBig: { fontFamily: Font.display, fontSize: 34, lineHeight: 42, letterSpacing: -0.7 },
  ptUnit: { fontFamily: Font.display, fontSize: 18, lineHeight: 24 },
  ptRank: { marginTop: 2, fontFamily: Font.body800, fontSize: 13, lineHeight: 19 },
  ptRankN: { fontFamily: Font.display, fontSize: 13, lineHeight: 19 },
  ptR: { alignItems: 'flex-end' },
  ptRL: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.purple },
  ptRN: { fontFamily: Font.display, fontSize: 18, lineHeight: 24, color: Colors.purple },
  earn: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: Colors.cream },
  chipT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  chipGo: { marginLeft: -1, fontFamily: Font.body800, fontSize: 13, lineHeight: 17, color: Colors.inkSub },
});
