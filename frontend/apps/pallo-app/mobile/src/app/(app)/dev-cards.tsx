import { Redirect, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ChallengeSummary } from '@/api/challenges';
import { LoungeChallengeCard } from '@/components/challenge/lounge-cards';
import { CardArt } from '@/components/ui/card-art';
import { PText } from '@/components/ui/text';
import { CARD_COLORS, CARD_DESIGNS, LEGACY_DESIGN, type CardDesign } from '@/data/poster-colors';

/*
 * 개발용: 대표 카드 디자인 모아 보기 (시안 보드와 나란히 놓고 비교). 개발 빌드에서만 열려요 (__DEV__).
 * /dev-cards?p=0 · ?p=1 : 디자인 10가지씩 × 시안 색 3가지 + 긴 낱말 + 작은 카드 (44px)
 * /dev-cards?d=neon : 한 디자인을 12색 모두로 · /dev-cards?legacy=1 : 예전 key 가 어떤 디자인으로 그려지는지
 * /dev-cards?lounge=1 : 라운지 챌린지 카드 (프로필이 왼쪽 아래를 덮어요 · 마지막 줄은 예전 key 'circle')
 */

/** 시안 보드의 색 3가지 (예전 디자인은 크림 · 퍼플 · 코랄) */
const MOCK_COLORS: Partial<Record<CardDesign, string[]>> = {
  polaroid: ['팔로 옐로', '잉크', '스카이'],
  note: ['크림', '잉크', '코랄'],
  film: ['라벤더', '로즈 핑크', '민트'],
  rainbow: ['크림', '팔로 퍼플', '스카이'],
  hill: ['라벤더', '잉크', '코랄'],
  flag: ['크림', '로즈 핑크', '스카이'],
  ticket: ['스카이', '팔로 퍼플', '오렌지'],
  game: ['라벤더', '블루', '민트'],
  neon: ['팔로 옐로', '팔로 퍼플', '스카이'],
  cassette: ['라벤더', '로즈 핑크', '오렌지'],
  comic: ['팔로 옐로', '팔로 퍼플', '코랄'],
  counter: ['크림', '블루', '민트'],
  jersey: ['라벤더', '레드', '오렌지'],
  stamp: ['크림', '팔로 퍼플', '코랄'],
};
/** 라운지 카드 미리보기용 가짜 챌린지 (서버를 부르지 않아요) */
const fakeChallenge = (id: string, design: string, color: string, words: string[]): ChallengeSummary => ({
  id: `dev-${id}`,
  title: '하루 한 끼 잘 먹기',
  category: 'HEALTH',
  categoryLabel: '건강',
  tagline: null,
  imagePath: null,
  thumbnailPath: null,
  card: { color, words, design },
  tag: 'NEW',
  progress: 'ONGOING',
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  dDay: 27,
  participantCount: 12,
  todayVerifiedCount: 5,
  elapsedPercent: 15,
  verifyCycle: 'DAILY',
  viewerRole: 'NONE',
  verifiedToday: false,
  saved: false,
  hostName: 'Sunny',
});
const hexOf = (name: string) => CARD_COLORS.find((c) => c.name === name)?.hex ?? CARD_COLORS[0].hex;

function Cell({ design, color, words, w, h }: { design: string; color: string; words: string[]; w: number; h: number }) {
  return (
    <View style={[styles.card, { width: w, height: h }]}>
      <CardArt design={design} color={color} words={words} />
    </View>
  );
}

export default function DevCards() {
  const { p, d, legacy, lounge } = useLocalSearchParams<{ p?: string; d?: string; legacy?: string; lounge?: string }>();
  if (!__DEV__) return <Redirect href="/" />;
  if (lounge) {
    const rows: [string, string, string[]][] = [
      ['ticket', '스카이', ['EAT', 'WELL']],
      ['neon', '팔로 퍼플', ['RUN']],
      ['hill', '코랄', ['WAKE', 'UP']],
      ['cassette', '오렌지', ['잘 먹기']],
      ['circle', '크림', ['OLD', 'CIRCLE']],
    ];
    return (
      <ScrollView contentContainerStyle={styles.page}>
        {rows.map(([des, c, w]) => (
          <LoungeChallengeCard key={des} c={fakeChallenge(des, des, hexOf(c), w)} />
        ))}
      </ScrollView>
    );
  }
  if (legacy) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        {Object.entries(LEGACY_DESIGN).map(([from, to]) => (
          <View key={from} style={styles.row}>
            <PText style={styles.name}>{`${from} → ${to}`}</PText>
            <Cell design={from} color={hexOf('크림')} words={['EAT', 'WELL']} w={72} h={90} />
            <Cell design={to} color={hexOf('크림')} words={['EAT', 'WELL']} w={72} h={90} />
          </View>
        ))}
      </ScrollView>
    );
  }
  if (d) {
    return (
      <ScrollView contentContainerStyle={[styles.page, styles.wrap]}>
        {CARD_COLORS.map((c) => (
          <View key={c.hex} style={styles.col}>
            <Cell design={d} color={c.hex} words={['EAT', 'WELL']} w={84} h={105} />
            <PText style={styles.cap}>{c.name}</PText>
          </View>
        ))}
        {CARD_COLORS.slice(0, 4).map((c) => (
          <Cell key={`l${c.hex}`} design={d} color={c.hex} words={['WWWWWWWWW', '잘 먹기 챌린지']} w={84} h={105} />
        ))}
        {CARD_COLORS.slice(0, 4).map((c) => (
          <Cell key={`s${c.hex}`} design={d} color={c.hex} words={['RUN']} w={84} h={84} />
        ))}
      </ScrollView>
    );
  }
  const page = Number(p ?? 0);
  const list = CARD_DESIGNS.slice(page * 7, page * 7 + 7);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {list.map((x) => {
        const names = MOCK_COLORS[x.key] ?? ['크림', '팔로 퍼플', '코랄'];
        return (
          <View key={x.key} style={styles.block}>
            <PText style={styles.name}>{`${x.key} · ${x.name}`}</PText>
            <View style={styles.row}>
              {names.map((n) => (
                <Cell key={n} design={x.key} color={hexOf(n)} words={['EAT', 'WELL']} w={84} h={105} />
              ))}
              <Cell design={x.key} color={hexOf(names[1] ?? '잉크')} words={['WWWWWWWWW']} w={84} h={105} />
            </View>
            <View style={styles.row}>
              {names.map((n) => (
                <Cell key={n} design={x.key} color={hexOf(n)} words={['EAT', 'WELL']} w={44} h={55} />
              ))}
              <Cell design={x.key} color={hexOf(names[2] ?? '코랄')} words={['RUN']} w={64} h={64} />
              <Cell design={x.key} color={hexOf(names[0] ?? '크림')} words={['잘 먹기', 'WELL DONE']} w={84} h={64} />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 10, gap: 8, backgroundColor: '#F6EFDF' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  block: { gap: 4 },
  row: { flexDirection: 'row', gap: 6, alignItems: 'flex-end' },
  col: { gap: 2, alignItems: 'center' },
  name: { fontSize: 11, lineHeight: 14 },
  cap: { fontSize: 9, lineHeight: 12 },
  card: { borderRadius: 10, borderWidth: 2, borderColor: '#1E1A2B', overflow: 'hidden' },
});
