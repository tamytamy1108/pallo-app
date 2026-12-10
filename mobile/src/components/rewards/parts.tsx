/**
 * 내 리워드 화면 조각 (app/(app)/me/rewards.tsx) — 고른 시안 'A · 지갑' (2026-12-04).
 * 맨 위 세 칸(스파크 · 이번 주 · 보상) → 보상 카드 가로 줄(아이템 그림이 크게) → 스파크 모으기 목록 → 이번 주 포인트 카드.
 * 값은 state/rewards-overview 훅이 만들고, 여기는 그리기만 해요. 모르는 숫자는 지어내지 않고 비워 둬요.
 */
import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AvatarChar, ItemLayers, layersBounds, StageArt, type AvRect } from '@/components/character/avatar';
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
import { useAvArt, useStageArt } from '@/state/av-catalog';
import { useMyAvatar } from '@/state/avatar';
import { RewardBackdrop } from './backdrop';
import { SparkLogSheet } from './spark-log-sheet';
import { Medal, type MedalGlyphName } from './medal';
import { topRatio, type PointOverview, type PointWay, type RewardSticker, type RewardTab, type SparkOverview, type SparkWay } from '@/state/rewards-overview';

const go = (href: string) => () => {
  sfx('tap');
  router.push(href as Href);
};

/** 카드 테두리 (시안 2.2 → 폰에서 2) */
const LINE = 2;

/* ───────── 맨 위 세 칸 ───────── */

/** 라벨 앞 작은 메달 (배지와 같은 입체 동그라미 · 320 폭에서도 라벨 줄에 들어가는 크기) */
const TILE_MEDAL = 24;
/** 구역 제목(보상 · 스파크 모으기 · 이번 주 포인트) 앞 배지 — 위 세 칸과 같은 배지 그림 (사용자 요청 2026-12-04) */
const HEAD_MEDAL = 24;

type SummaryProps = { sparks: number | null; points: number; rank: number | null; got: number; total: number; onPick: (t: RewardTab) => void };

export function SummaryRow({ sparks, points, rank, got, total, onPick }: SummaryProps) {
  const sparkV = sparks == null ? '–' : sparks.toLocaleString();
  return (
    <View style={styles.tiles}>
      <Tile tab="sparks" onPick={onPick} label={`스파크 ${sparkV} · 상점에서 써요`} style={styles.tile1} icon={<Medal bg={Colors.pastelCoral} glyph="flame" size={TILE_MEDAL} />} title="스파크">
        <FitText style={styles.tileV}>{sparkV}</FitText>
        <FitText style={styles.tileS}>상점에서 써요</FitText>
      </Tile>
      <Tile tab="points" onPick={onPick} label={`포인트 ${points.toLocaleString()}${rank != null ? ` · 이번 주 ${rank}위` : ''}`} style={styles.tile2} icon={<Medal bg={Colors.sky} glyph="p" size={TILE_MEDAL} />} title="포인트">
        <Num value={points.toLocaleString()} unit="P" />
        <FitText style={styles.tileS}>{rank != null ? `이번 주 ${rank}위` : '이번 주'}</FitText>
      </Tile>
      <Tile tab="rewards" onPick={onPick} label={`보상 ${total}개 중 ${got}개 받음`} style={styles.tile3} icon={<Medal bg={Colors.rosePink} glyph="gift" size={TILE_MEDAL} />} title="보상">
        <Num value={String(got)} unit={`/${total}`} faint />
        {/* 받은 수에 따라 신나는 한마디 (사용자 요청 2026-12-04 · '받음'은 밋밋해요) */}
        <FitText style={styles.tileS}>{got >= total && total > 0 ? '다 모았어요!' : got > 0 ? '획득!' : '모아 봐요!'}</FitText>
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
            {/* 좁은 폰(320)에서 메달 옆 라벨이 안 들어가면 말줄임 대신 글자를 조금 줄여요 */}
            <View style={styles.lbFit}>
              <FitText style={styles.lb} min={0.8}>
                {title}
              </FitText>
            </View>
          </View>
          {children}
        </View>
      )}
    </Pressable>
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
/** 그림 칸 잉크 테 (그림 · 바탕은 테 안쪽에 맞춰 그려요) */
const ART_LINE = 1.5;

/**
 * 보상: 제목 옆에 받은 수('0/3') · 가로로 넘기는 카드 줄 (보상이 늘면 옆으로 넘겨요 · 기간 끝난 건 맨 뒤에 흐리게).
 * 카드를 누르면 자세히 보기 창 (onOpen · 화면이 rewards/detail-sheet 를 띄워요). '모두 보기' 펼치기는 같은 카드만 다시 늘어놔서 뺐어요 (2026-12-04)
 */
export function RewardPart({ stickers, got, total, onOpen }: { stickers: RewardSticker[]; got: number; total: number; onOpen: (id: string) => void }) {
  return (
    <View style={styles.part}>
      <PartHead title="보상" icon={<Medal bg={Colors.rosePink} glyph="gift" size={HEAD_MEDAL} />} count={`${got}/${total}`} />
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
          <View style={styles.art} onLayout={(e) => setArtW(e.nativeEvent.layout.width - ART_LINE * 2)}>
            {artW > 0 ? (
              <>
                <RewardBackdrop items={r.items} width={artW} height={ART_H - ART_LINE * 2} dim={!lit && !ended} />
                <RewardArt items={r.items} lit={lit || ended} width={artW} height={ART_H - ART_LINE * 2} />
              </>
            ) : null}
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

/**
 * 보상 아이템을 크게: 아이템이 여럿(세트)이면 내 팔로로가 그 아이템만 입은 모습, 하나면 아이템만(왕관 · 메달).
 * 언제나 실제 색 그림 — lit=false(시작 전 · 기간 끝남)면 같은 그림을 조금 흐리게 (회색 실루엣은 안 써요 · 2026-12-04).
 * 그림 칸 안쪽 여백(≥ 8)을 두고 가운데에 맞춰서 테두리에 안 잘려요.
 */
export function RewardArt({ items, lit, width, height }: { items: string[]; lit: boolean; width: number; height: number }) {
  const my = useMyAvatar();
  const art = useAvArt();
  const stageArt = useStageArt();
  // 서버 그림 레이어가 있는 아이템만 그려요 (배경 · 효과 · 카탈로그에 없는 코드는 빼요)
  const boxRect = (id: string): AvRect | null => layersBounds(art[id]);
  const boxItems = items.filter((id) => !id.startsWith('bg:') && boxRect(id));
  const bg = items.find((id) => id.startsWith('bg:'))?.slice(3);
  const set = boxItems.length > 1;
  const look = useMemo<Avatar>(() => {
    const blank: Avatar = { body: my.body, flip: false, bg: 'cream', hc: my.hc || DEFAULT_HAIR_COLOR, say: '', eq: { hair: null, eye: null, mitt: null, shoe: null, hat: null, face: null, wear: null, hand: null, acc: null, fx: null } };
    return { ...wearReward(blank, items.filter((id) => !id.startsWith('bg:'))), bg: 'cream' };
  }, [my.body, my.hc, items]);

  if (boxItems.length === 0) {
    // 아이템 그림이 아직 없어도(가짜 서버 · 꾸미기 목록 받기 전 · 받기 실패) 입는 보상이면 내 팔로로가 칸 가운데에 보여요 — 빈 칸 대신 (캐릭터는 무조건 보여요 · 2026-12-07)
    if (items.some((id) => !id.startsWith('bg:'))) {
      const k = Math.min((width * 0.86) / CW, (height * 0.84) / CH);
      return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {bg && stageArt['bg:' + bg] ? (
            <View style={[StyleSheet.absoluteFill, !lit && styles.sil]}>
              <StageArt bgId={bg} width={width} height={height} />
            </View>
          ) : null}
          <AvatarChar av={look} width={CW * k} blink={false} style={[{ position: 'absolute', left: (width - CW * k) / 2, top: (height - CH * k) / 2 }, !lit && styles.sil]} />
        </View>
      );
    }
    // 배경 보상(프로 무대) · 그림 없는 아이템: 배경 그림을 칸에 · 없으면 선물 아이콘
    if (bg && stageArt['bg:' + bg])
      return (
        <View style={[StyleSheet.absoluteFill, !lit && styles.sil]} pointerEvents="none">
          <StageArt bgId={bg} width={width} height={height} />
        </View>
      );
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
      {boxItems.map((id) => (
        <ItemLayers key={id} layers={art[id]} w={w} h={h} hc={my.hc || DEFAULT_HAIR_COLOR} />
      ))}
    </View>
  );
}

/* ───────── 스파크 모으기 ───────── */

export function SparkPart({ s }: { s: SparkOverview }) {
  // 줄을 누르면 그 방법으로 받은 기록 창 (사용자 요청 2026-12-05) — 창 아래 버튼으로 모으러 가요
  const [log, setLog] = useState<SparkWay | null>(null);
  return (
    <View style={styles.part}>
      <SparkLogSheet way={log} onClose={() => setLog(null)} />
      <PartHead title="스파크 모으기" icon={<Medal bg={Colors.pastelCoral} glyph="flame" size={HEAD_MEDAL} />} more="상점 ›" href="/me/customize" />
      <View style={styles.list}>
        {s.ways.map((w, i) => (
          <SparkRow key={w.key} w={w} first={i === 0} onPress={() => setLog(w)} />
        ))}
      </View>
    </View>
  );
}

/** 스파크 모으는 방법 한 줄 — 누르면 받은 기록 창 (창 아래 버튼 = 모으러 가는 곳 · state/rewards-overview WAY_HREF) */
export function SparkRow({ w, first = false, onPress }: { w: SparkWay; first?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        sfx('tap');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${w.label} 스파크 ${w.amount} · ${w.status} · 받은 기록 보기`}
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

/** 줄마다 메달 색 · 아이콘 (배지 칸과 같은 노랑 · 분홍 · 하늘 · 민트 · 금) */
const WAY_MEDAL: Record<SparkWay['key'], { bg: string; glyph: MedalGlyphName }> = {
  goal: { bg: Colors.yellow, glyph: 'target' },
  streak: { bg: Colors.pastelCoral, glyph: 'flame' },
  attend: { bg: Colors.sky, glyph: 'cal' },
  meet: { bg: Colors.mint, glyph: 'users' },
  post: { bg: Colors.pastelPink, glyph: 'chat' },
  rank: { bg: Colors.gold, glyph: 'trophy' },
};

/**
 * 줄 왼쪽 메달 (배지 모두 보기와 같은 입체 동그라미):
 * 받았으면 진한 색 + 체크 도장 · 셀 수 있으면 둘레 진행 고리 + 가운데 '3/7' · 아니면 연한 색 + 아이콘
 */
function WayIcon({ w }: { w: SparkWay }) {
  const m = WAY_MEDAL[w.key];
  if (w.faded) return <Medal bg={m.bg} glyph={m.glyph} size={WAY_MEDAL_SIZE} check />;
  if (w.progress) return <Medal bg={m.bg} label={`${w.progress.cur}/${w.progress.need}`} size={WAY_MEDAL_SIZE} progress={w.progress} soft />;
  return <Medal bg={m.bg} glyph={m.glyph} size={WAY_MEDAL_SIZE} soft />;
}

const WAY_MEDAL_SIZE = 40;



/* ───────── 이번 주 포인트 ───────── */

/**
 * 이번 주 포인트 카드 (2026-12-04 · 보라 카드): 노랑 큰 숫자 · 흰 '지금 8위' · 오른쪽 순위 메달(배지와 같은 입체 동그라미 + 리본)
 * → 나 ↔ TOP 3 진행 막대(끝에 작은 깃발 · 내 자리 동그라미) → 모으는 방법 알약 버튼.
 * 글자 대비: 연보라 바탕 위 잉크 · 보라 글자 (7:1 이상) · 막대는 흰 바탕에 노랑 채움.
 */
export function PointPart({ p }: { p: PointOverview }) {
  const ratio = topRatio(p);
  const inTop = p.rank != null && p.rank <= 3;
  return (
    <View style={styles.part}>
      <PartHead title="이번 주 포인트" icon={<Medal bg={Colors.sky} glyph="p" size={HEAD_MEDAL} />} more="랭킹 보기 ›" href="/me/ranking" />
      <View style={[styles.pt, styles.drop]} accessible accessibilityLabel={`이번 주 ${p.points}포인트 · ${p.status}`}>
        <View style={styles.ptTop}>
          <View style={styles.ptL}>
            <View style={styles.numRow}>
              <View style={styles.numFit}>
                <FitText style={styles.ptBig}>{p.points.toLocaleString()}</FitText>
              </View>
              <PText style={styles.ptUnit}>P</PText>
            </View>
            {/* 순위 · TOP 3 까지 남은 포인트를 한 줄로 (사용자 요청 2026-12-04 · 더 심플하게) */}
            <PText style={styles.ptRank}>
              {p.rank != null ? (
                <>
                  {'지금 '}
                  <PText style={styles.ptRankN}>{p.rank}</PText>
                  {'위'}
                  {p.toTop != null ? (
                    <>
                      {' · TOP 3까지 '}
                      <PText style={styles.ptRankN}>{`${p.toTop.toLocaleString()}P`}</PText>
                    </>
                  ) : inTop ? (
                    ' · TOP 3 안이에요'
                  ) : null}
                </>
              ) : (
                '이번 주 아직 순위가 없어요'
              )}
            </PText>
          </View>
        </View>
        {ratio != null ? <TopTrack ratio={ratio} /> : null}
        <View style={styles.earn}>
          {p.ways.map((w) => (
            <EarnChip key={w.key} w={w} />
          ))}
        </View>
      </View>
    </View>
  );
}

/** 나 ↔ TOP 3 막대 — 노랑 채움 끝에 내 자리 동그라미 · 오른쪽 끝(TOP 3 선)에 작은 깃발 (장식 · 읽는 값은 아래 글자) */
function TopTrack({ ratio }: { ratio: number }) {
  const pct = `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%` as const;
  return (
    <View style={styles.tt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.flagRow}>
        <PText style={styles.flagT}>TOP 3</PText>
        {/* TOP 3 글자 · 깃발을 크게 (사용자 요청 2026-12-04 · 작아서 눈에 안 띄었어요) */}
        <Svg width={27} height={36} viewBox="0 0 16 22">
          <Path d="M3 2v20" stroke={Colors.ink} strokeWidth={2} strokeLinecap="round" />
          <Path d="M3 2.5h11l-3 4 3 4H3z" fill={Colors.yellow} stroke={Colors.ink} strokeWidth={1.3} strokeLinejoin="round" />
        </Svg>
      </View>
      <View style={styles.ttBar}>
        <View style={[styles.ttFill, { width: pct }]} />
      </View>
      <View style={styles.knobLane} pointerEvents="none">
        <View style={[styles.knob, { left: pct }]} />
      </View>
    </View>
  );
}

/** 포인트 모으는 방법 칩 — 누르면 모으러 가는 곳으로 (단계 · 빠른 답 = 라이브러리 · 출석 = 홈) */
/** 포인트 모으는 방법 칩 배지 — 스파크 줄과 같은 입체 배지 · 출석은 '세션 출석' 줄과 같은 하늘색 달력 (사용자 요청 2026-12-04 · 같은 일은 같은 아이콘) */
const EARN_MEDAL: Record<PointWay['key'], { bg: string; glyph: MedalGlyphName }> = {
  step: { bg: Colors.yellow, glyph: 'book' },
  attend: WAY_MEDAL.attend,
  speed: { bg: Colors.pastelCoral, glyph: 'bolt' },
};

function EarnChip({ w }: { w: PointWay }) {
  return (
    <Pressable
      onPress={go(w.href)}
      accessibilityRole="button"
      accessibilityLabel={`${w.label} ${w.week != null ? `이번 주 ${w.week.toLocaleString()}포인트` : w.value} · 하러 가기`}
      hitSlop={4}
      style={({ pressed }) => [styles.chip, styles.chipGlass, pressed && styles.chipOn]}>
      <Medal bg={EARN_MEDAL[w.key].bg} glyph={EARN_MEDAL[w.key].glyph} size={26} soft />
      {/* 이번 주 이 방법으로 모은 포인트 (GET /me/points) — 아직 모르면 이름만 */}
      <View style={styles.chipTx}>
        <PText style={styles.chipT} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {w.label}
        </PText>
        {w.week != null ? (
          <PText style={styles.chipV} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {`${w.week.toLocaleString()}P`}
          </PText>
        ) : null}
      </View>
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
  lbRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -3 },
  lbFit: { flex: 1, minWidth: 0 },
  lb: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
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
  art: { height: ART_H, borderRadius: 16, borderWidth: ART_LINE, borderColor: Colors.ink, overflow: 'hidden' },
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
  rowTx: { flex: 1, minWidth: 0 },
  rowT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  rowTDone: { color: Colors.inkSub, opacity: 0.75 },
  rowD: { marginTop: 1, fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  amt: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  amtDone: { opacity: 0.45 },
  amtT: { fontFamily: Font.display, fontSize: 14, lineHeight: 19, letterSpacing: -0.3 },

  // 이번 주 포인트 카드
  // 위 '포인트' 칸과 같은 연보라 (사용자 요청 2026-12-04) — 글자는 잉크 · 강조는 보라, 막대 채움 · 아이콘은 노랑 그대로
  pt: { padding: 16, paddingBottom: 17, borderWidth: LINE, borderColor: Colors.ink, borderRadius: 20, backgroundColor: Colors.lavender, gap: 12 },
  ptTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  ptL: { flexShrink: 1, minWidth: 0 },
  ptBig: { fontFamily: Font.display, fontSize: 36, lineHeight: 44, letterSpacing: -0.7, color: Colors.ink },
  ptUnit: { fontFamily: Font.display, fontSize: 18, lineHeight: 24, color: Colors.ink },
  ptRank: { marginTop: 2, fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  ptRankN: { fontFamily: Font.display, fontSize: 13, lineHeight: 19, color: Colors.purple },
  tt: { gap: 2 },
  flagRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 4, marginRight: 2, marginBottom: -6 },
  flagT: { marginBottom: 14, fontFamily: Font.display, fontSize: 15, lineHeight: 19, color: Colors.purple },
  ttBar: { height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.white, overflow: 'hidden' },
  ttFill: { height: '100%', borderRadius: 6, backgroundColor: Colors.yellow },
  knobLane: { position: 'absolute', left: 9, right: 9, bottom: -2, height: 18 },
  knob: { position: 'absolute', top: 0, width: 18, height: 18, marginLeft: -9, borderRadius: 9, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  // 모으는 방법: 알약 대신 작은 타일 셋 (노랑 동그라미 아이콘 + 이름 · 사용자 요청 2026-12-04) — 위와 얇은 선으로 나눠요
  earn: { flexDirection: 'row', gap: 6, marginTop: 0, paddingTop: 10, borderTopWidth: 1, borderColor: 'rgba(30,26,43,0.12)' },
  // 높이를 낮게: 아이콘 · 이름을 옆으로 나란히 (사용자 요청 2026-12-04 · 타일 높낮이 더 좁게)
  chip: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 7, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.ink },
  // 반투명 유리 — 연보라 칸이 비쳐요 (사용자 요청 2026-12-05 · 글라시)
  chipGlass: Platform.OS === 'web' ? ({ backgroundColor: 'rgba(255,255,255,0.5)', backdropFilter: 'blur(12px) saturate(1.3)', WebkitBackdropFilter: 'blur(12px) saturate(1.3)' } as ViewStyle) : { backgroundColor: 'rgba(255,255,255,0.55)' },
  chipOn: { opacity: 0.7 },
  chipTx: { flexShrink: 1, minWidth: 0 },
  chipT: { flexShrink: 0, fontFamily: Font.body800, fontSize: 12, lineHeight: 16, color: Colors.ink },
  chipV: { fontFamily: Font.body900, fontSize: 11, lineHeight: 14, color: Colors.ink, opacity: 0.6 },
});
