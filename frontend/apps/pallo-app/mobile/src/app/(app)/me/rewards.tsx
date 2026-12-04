import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AccountPage } from '@/components/account/parts';
import { AvatarStage } from '@/components/character/avatar';
import { LgIcon } from '@/components/my/icons';
import { SecHead } from '@/components/my/my-blocks';
import { wearReward } from '@/components/my/reward-sheet';
import { Appear } from '@/components/ui/appear';
import { Pill } from '@/components/ui/pill';
import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { EmptyState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, Radius } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { useMyAvatar } from '@/state/avatar';
import { useRewardStatus, type RewardStatus } from '@/state/reward-status';

/** 카드 왼쪽 그림 폭 (무대 300:220) */
const THUMB_W = 88;

/**
 * 내 보상 (마이 › 내 활동 '내 보상' · 보상 알림).
 * 진행 중(기간 안 · 아직 못 받음) → 받은 보상(받은 날 · 꾸미기에서 입어 보기) → 지난 보상(기간 끝 · 못 받음).
 * 카드마다 내 팔로로가 보상 아이템을 입은 모습 · 조건 · 상태 · 진행 막대 · 남은 만큼 한 줄.
 * 값은 state/reward-status (진행 수는 아직 샘플 — 서버 GET /me/rewards 가 생기면 그 값).
 */
export default function RewardsScreen() {
  const { open, got, ended, total } = useRewardStatus();

  return (
    <AccountPage title="내 보상" bodyStyle={styles.body}>
      <PText style={styles.intro}>조건을 채우면 아이템이 자동으로 들어와요.</PText>
      {total === 0 ? (
        <EmptyState title="지금 받을 수 있는 보상이 없어요" />
      ) : (
        <>
          <Section title="진행 중" list={open} empty="지금 진행 중인 보상이 없어요" />
          <Section title="받은 보상" list={got} empty="아직 받은 보상이 없어요" />
          {/* 지난 보상은 있을 때만 (처음 쓰는 사람에게 빈 칸이 하나 더 보이지 않게) */}
          {ended.length > 0 ? <Section title="지난 보상" list={ended} empty="" /> : null}
        </>
      )}
    </AccountPage>
  );
}

function Section({ title, list, empty }: { title: string; list: RewardStatus[]; empty: string }) {
  return (
    <View style={styles.sec}>
      <SecHead title={list.length ? `${title} ${list.length}` : title} />
      {list.length === 0 ? (
        <EmptyState title={empty} compact />
      ) : (
        <Appear kind="rise">
          <View style={styles.list}>
            {list.map((s) => (
              <RewardCard key={s.rule.id} s={s} />
            ))}
          </View>
        </Appear>
      )}
    </View>
  );
}

/** 보상 카드 한 장 */
function RewardCard({ s }: { s: RewardStatus }) {
  const av = useMyAvatar();
  const r = s.rule;
  // 말풍선 없이 보상 아이템만 입힌 모습
  const look = { ...wearReward(av, r.items), say: '' };
  // 기간(12.1 ~ 12.31)은 좁은 화면에서도 한 줄로 (사이 띄어쓰기에서 안 끊기게)
  const cond = r.window ? `${r.rule} · ${r.window.replace(/ /g, '\u00A0')}` : r.rule;
  const count = `${s.cur}/${s.need}${r.unit}`;
  const summary = [r.name, PHASE_LABEL[s.phase], cond, s.bar ? count : '', s.gotLabel ?? s.note, s.timeLeft ?? ''].filter(Boolean).join(' · ');
  const ended = s.phase === 'ended';

  return (
    <Raised radius={Radius.cardSm}>
      <View style={[styles.card, ended && styles.cardEnded]}>
        <View style={styles.top} accessible accessibilityLabel={summary}>
          <View style={ended && styles.thumbEnded}>
            <AvatarStage av={look} width={THUMB_W} border style={styles.thumb} />
          </View>
          <View style={styles.info}>
            <PhasePill phase={s.phase} />
            <PText style={styles.name}>{r.name}</PText>
            <PText style={styles.cond}>{cond}</PText>
          </View>
        </View>

        {s.bar && s.phase !== 'got' ? (
          <View style={styles.prog}>
            <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.fill, ended && styles.fillEnded, { width: `${Math.max(s.ratio * 100, s.cur ? 6 : 0)}%` }]} />
            </View>
            <PText style={styles.count}>{count}</PText>
          </View>
        ) : null}

        {s.phase === 'got' ? (
          <View style={styles.foot}>
            <PText style={styles.when}>{s.gotLabel}</PText>
            <Pressable
              onPress={() => {
                sfx('tap');
                router.push(`/me/customize?try=${r.id}` as Href);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${r.name} 꾸미기에서 입어 보기`}
              hitSlop={10}
              style={({ pressed }) => [styles.tryBtn, pressed && styles.pressed]}>
              <PText style={styles.tryT}>꾸미기에서 입어 보기 ›</PText>
            </Pressable>
          </View>
        ) : (
          <View style={styles.foot}>
            <PText style={[styles.note, ended && styles.noteEnded]}>{s.note}</PText>
            {s.timeLeft ? <PText style={styles.left}>{s.timeLeft}</PText> : null}
          </View>
        )}
      </View>
    </Raised>
  );
}

const PHASE_LABEL = { got: '받음', open: '진행 중', ended: '기간 끝남' } as const;

/** 상태 알약: 받음(초록 체크) · 진행 중(노랑) · 기간 끝남(흐린 바탕) */
function PhasePill({ phase }: { phase: RewardStatus['phase'] }) {
  if (phase === 'got') {
    return (
      <View style={styles.gotPill}>
        <LgIcon name="check" size={13} stroke={Colors.rateHigh} sw={3} />
        <PText style={styles.gotPillT}>받음</PText>
      </View>
    );
  }
  return <Pill label={PHASE_LABEL[phase]} variant={phase === 'open' ? 'yellow' : 'soft'} />;
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  intro: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20, color: Colors.inkSub, marginHorizontal: 2 },
  sec: { gap: 10 },
  list: { gap: 12 },
  pressed: { opacity: 0.6 },
  card: { gap: 12, padding: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: Radius.cardSm, backgroundColor: Colors.white },
  cardEnded: { backgroundColor: Colors.cream },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { borderRadius: 14 },
  thumbEnded: { opacity: 0.55 },
  info: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  cond: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  gotPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 3, height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1.5, borderColor: Colors.rateHigh, backgroundColor: Colors.white },
  gotPillT: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16, color: Colors.rateHigh },
  prog: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.cream, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.yellow },
  fillEnded: { backgroundColor: Colors.line },
  count: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10, rowGap: 4 },
  note: { flexShrink: 1, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  noteEnded: { color: Colors.inkSub },
  left: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  when: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  tryBtn: { paddingVertical: 4 },
  tryT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
});
