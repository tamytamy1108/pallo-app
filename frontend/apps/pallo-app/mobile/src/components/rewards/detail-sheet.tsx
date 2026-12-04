/**
 * 보상 자세히 보기 창 (내 리워드 › 보상 카드를 누르면 · app/(app)/me/rewards.tsx).
 * 큰 그림(내 팔로로가 보상 아이템을 입은 모습 · 시작 전 · 기간 끝남은 회색 실루엣) → 이름 · 상태 한 줄 → 조건(기간)
 * → 진행(칸 · 순위 막대) → 들어오는 아이템 → [닫기] [입어 보기 · 출석하러 가기 · 포인트 쌓으러 가기].
 * 값은 state/rewards-overview rewardDetail 이 만들고, 여기는 그리기만 해요.
 */
import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AV_ART, AV_GEO } from '@/components/character/av-assets';
import { AvatarStage, ItemArt, STAGE_RATIO, StageArt } from '@/components/character/avatar';
import { Button } from '@/components/ui/button';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { avItem } from '@/state/av-catalog';
import { useMyAvatar } from '@/state/avatar';
import { type RewardDetail, type RewardSticker } from '@/state/rewards-overview';

import { wearReward } from '@/components/my/reward-sheet';

import { RewardBackdrop, sceneOf } from './backdrop';
import { RewardArt } from './parts';

const STATUS_COLOR = { ink: Colors.ink, purple: Colors.purple, mute: Colors.inkSub } as const;
/** 큰 그림 최대 폭 (받은 창 reward-sheet 와 같아요) */
const ART_MAX = 260;
const THUMB = 52;

/** 보상 자세히 보기 창 — sticker 가 있으면 열려요 (닫히는 동안엔 마지막 카드를 그대로 그려요) */
export function RewardDetailSheet({ sticker, onClose }: { sticker: RewardSticker | null; onClose: () => void }) {
  const [last, setLast] = useState<RewardSticker | null>(sticker);
  // 카드 값은 그릴 때마다 새로 만들어져서 보상 id 로만 바꿔 둬요 (열려 있는 동안은 늘 새 값 sticker 를 그려요)
  if (sticker && sticker.s.rule.id !== last?.s.rule.id) setLast(sticker);
  const k = sticker ?? last;
  const { width } = useWindowDimensions();
  if (!k) return null;
  const r = k.s.rule;
  const d = k.detail;
  const artW = Math.min(ART_MAX, width - 80);

  const goTo = (href: string) => {
    sfx('tap');
    runAfterSheetClose(() => router.push(href as Href));
    onClose();
  };

  return (
    <Sheet
      open={!!sticker}
      onClose={onClose}
      label={`${r.name} 자세히`}
      footer={
        d.action ? (
          // '포인트 쌓으러 가기'처럼 긴 버튼이 한 줄로 들어가게 하러 가기 쪽을 더 넓게 (닫기 1 : 하러 가기 1.7)
          <View style={styles.footRow}>
            <View style={styles.footClose}>
              <Button label="닫기" variant="secondary" wide onPress={onClose} />
            </View>
            <View style={styles.footGo}>
              <Button label={d.action.label} wide onPress={() => goTo(d.action?.href ?? '/me/rewards')} />
            </View>
          </View>
        ) : (
          <Button label="닫기" variant="secondary" wide onPress={onClose} />
        )
      }>
      <BigArt items={r.items} lit={k.lit} width={artW} />
      <View style={styles.head}>
        <PText style={styles.name} accessibilityRole="header">
          {r.name}
        </PText>
        <PText style={[styles.status, { color: STATUS_COLOR[d.status.tone] }]}>{d.status.text}</PText>
      </View>

      <View style={styles.card}>
        <PText style={styles.cond}>{d.condition}</PText>
        {d.progress ? <Progress p={d.progress} /> : null}
      </View>

      <ItemChips items={d.items} />
    </Sheet>
  );
}

/**
 * 큰 그림 (언제나 실제 색 그림): 세트(아이템 여럿)는 무대 위 내 팔로로가 입은 모습(산타 = 눈 오는 밤 무대), 하나(왕관 · 메달)는 아이템만 가운데에
 * 보상 카드와 같은 장면 바탕(rewards/backdrop: 왕관 = 금빛 햇살 · 메달 = 하늘색 색종이).
 * lit=false(시작 전 · 기간 끝남)면 조금 흐리게.
 */
function BigArt({ items, lit, width }: { items: string[]; lit: boolean; width: number }) {
  const av = useMyAvatar();
  const look = useMemo(() => wearReward(av, items), [av, items]);
  const height = width * STAGE_RATIO;
  const set = items.filter((k) => !k.startsWith('bg:')).length > 1;
  if (set) return <AvatarStage av={look} width={width} border style={[styles.center, !lit && styles.dim]} />;
  return (
    <View style={[styles.solo, { width, height }]}>
      <RewardBackdrop kind={sceneOf(items)} width={width - 4} height={height - 4} dim={!lit} />
      <RewardArt items={items} lit={lit} width={width - 4} height={height - 4} />
    </View>
  );
}

function Progress({ p }: { p: NonNullable<RewardDetail['progress']> }) {
  if (p.kind === 'rank') {
    return (
      <View style={styles.prog}>
        {p.ratio != null ? (
          <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.fill, { width: `${Math.round(Math.max(0, Math.min(1, p.ratio)) * 100)}%` }]} />
          </View>
        ) : null}
        <PText style={[styles.progLine, styles.purple]}>{p.line}</PText>
      </View>
    );
  }
  const done = p.boxes.filter((b) => b.done).length;
  return (
    <View style={styles.prog}>
      <View style={styles.boxes} accessible accessibilityLabel={`${p.boxes.length}${p.unit} 중 ${done}${p.unit} 채웠어요`}>
        {p.boxes.map((b) => (
          <View key={b.n} style={[styles.box, b.done && styles.boxDone, b.next && styles.boxNext]}>
            <PText style={[styles.boxT, !b.done && styles.boxTOff]}>{b.n}</PText>
          </View>
        ))}
      </View>
      {p.line ? <PText style={[styles.progLine, styles.rose]}>{p.line}</PText> : null}
    </View>
  );
}

/** 따로 그릴 수 있는 아이템 그림이 있는지 (왕관 · 메달 · 모자처럼 상자 자리 그림) */
const soloArt = (key: string) => !!AV_ART[key] && AV_GEO[key]?.k === 'box';

/** 들어오는 아이템: 작은 그림(아이템만 · 옷처럼 몸에 칠하는 건 캐릭터에 입힌 모습) + 이름 */
function ItemChips({ items }: { items: RewardDetail['items'] }) {
  const av = useMyAvatar();
  return (
    <View style={styles.itemsWrap}>
      <PText style={styles.itemsT}>{`들어오는 아이템 ${items.length}개`}</PText>
      <View style={styles.items}>
        {items.map((it) => {
          const item = it.bg ? undefined : avItem(it.key);
          return (
            <View key={it.key} style={styles.item} accessible accessibilityLabel={it.bg ? `${it.name} 배경` : it.name}>
              <View style={styles.thumb}>
                {it.bg ? (
                  <StageArt bgId={it.key.slice(3)} width={THUMB} height={THUMB} />
                ) : soloArt(it.key) ? (
                  <RewardArt items={[it.key]} lit width={THUMB - 3} height={THUMB - 3} />
                ) : item ? (
                  <ItemArt it={item} width={THUMB} height={THUMB} hc={av.hc} />
                ) : null}
              </View>
              <PText style={styles.itemN} numberOfLines={2}>
                {it.name}
              </PText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footRow: { flexDirection: 'row', gap: 10 },
  footClose: { flex: 1 },
  footGo: { flex: 1.7 },
  center: { alignSelf: 'center' },
  dim: { opacity: 0.55 },
  solo: { alignSelf: 'center', borderWidth: 2, borderColor: Colors.ink, borderRadius: 20, backgroundColor: Colors.cream, overflow: 'hidden' },
  head: { alignItems: 'center', gap: 2 },
  name: { textAlign: 'center', fontFamily: Font.body900, fontSize: 21, lineHeight: 28, letterSpacing: -0.5 },
  status: { textAlign: 'center', fontFamily: Font.body800, fontSize: 13, lineHeight: 19 },

  card: { padding: 14, gap: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white },
  cond: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  prog: { gap: 8 },
  boxes: { flexDirection: 'row', gap: 5 },
  box: { flex: 1, minWidth: 0, height: 30, borderRadius: 8, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.cream, alignItems: 'center', justifyContent: 'center' },
  boxDone: { borderColor: Colors.ink, backgroundColor: Colors.yellow },
  boxNext: { borderWidth: 2, borderColor: Colors.ink, borderStyle: 'dashed', backgroundColor: Colors.white },
  boxT: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  boxTOff: { color: Colors.inkSub },
  track: { height: 10, borderRadius: 5, backgroundColor: Colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5, backgroundColor: Colors.purple },
  progLine: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  rose: { color: Colors.rosePink },
  purple: { color: Colors.purple },

  itemsWrap: { gap: 8 },
  itemsT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  items: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { width: THUMB + 8, alignItems: 'center', gap: 4 },
  thumb: { width: THUMB, height: THUMB, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.cream, overflow: 'hidden' },
  itemN: { textAlign: 'center', fontFamily: Font.body700, fontSize: 11, lineHeight: 15 },
});
