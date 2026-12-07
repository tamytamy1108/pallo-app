import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { StyleSheet, View } from 'react-native';

import { PlainPoster, smallCardWords } from '@/components/challenge/cover';
import { CardArt } from '@/components/ui/card-art';
import { PText } from '@/components/ui/text';
import { CARD_DESIGNS } from '@/data/poster-colors';

/**
 * 대표 카드 극한 점검 (2026-12-07): 디자인 전부 × 앱에서 실제로 그리는 크기 × 카드 만들기가 허락하는 가장 어려운 문구.
 * 글자가 카드 밖으로 나가거나 잘리면 안 돼요 — scripts/qa 시나리오 card-stress-* 가 글자 칸이 카드 안에 있는지 재요.
 * 챌린지 카드: 줄마다 9자 · 영문 대문자 · 숫자 (new-challenge cleanPw). 동아리 · 번개 · 이벤트 카드: 줄마다 12자 · 한글 · 일본어도 돼요.
 */

/** 앱에서 카드를 그리는 크기 [이름, 폭, 높이] */
const SIZES: Record<string, [string, number, number][]> = {
  small: [
    ['순위 · 찜 · 마이 42', 42, 42],
    ['챌린지 상세 58', 58, 58],
    ['동아리 썸네일 60', 60, 60],
    ['카드 만들기 디자인 고르기 56×70', 56, 70],
  ],
  card: [
    ['챌린지 카드 96×116', 96, 116],
    ['번개 카드 274×150', 274, 150],
    ['카드 만들기 미리보기 96×96', 96, 96],
    ['카드 만들기 미리보기 108×135', 108, 135],
  ],
  poster: [
    ['이벤트 배너 358×188', 358, 188],
    ['이벤트 줄 358×270', 358, 270],
    ['상세 포스터 300×375', 300, 375],
  ],
};

/** 문구 (카드 만들기 한도 안에서 가장 넓은 것들) */
const CHALLENGE_WORDS = [['WWWWWWWWW', 'MMMMMMMMM'], ['MY', 'CHALLENGE'], ['30 DAYS', '1000 WORDS'], ['W'.repeat(9)], ['¡VAMOS!', 'AÑO ÉXITO'], ['ÉXITO ÁÑO', 'ÑÑÑÑÑÑÑÑÑ']];
const GENERAL_WORDS = [
  ['가나다라마바사아자차카타', '하하하하하하하하하하하하'],
  ['こんにちはせかいこんにちは'.slice(0, 12), 'ありがとうございます'],
  ['WWWWWWWWWWWW', 'MMMMMMMMMMMM'],
  ['ENGLISH 영어 클럽', '日本語 CAFE 모임'],
  ['¡VAMOS AÑO!', 'MAÑANA ÉXITO'],
  ['我们一起学习', '说中文吧'],
  ['북클럽'],
];

function Grid({ sizes, words }: { sizes: [string, number, number][]; words: string[][] }) {
  return (
    <View style={styles.page}>
      {sizes.map(([label, w, h]) => (
        <View key={label} style={styles.group}>
          <PText style={styles.label}>{label}</PText>
          <View style={styles.row}>
            {CARD_DESIGNS.map(({ key }) =>
              words.map((ws, wi) => (
                <View key={`${key}-${wi}`} testID={`stress-${key}-${w}x${h}-${wi}`} style={[styles.box, { width: w, height: h }]}>
                  <CardArt design={key} color="#E7DDF7" words={ws} />
                </View>
              )),
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

/** 무늬 없는 포스터 (디자인을 모르는 카드 · 사진도 카드도 없는 챌린지 = 이름을 대문자 두 줄로): 순위 · 찜 · 마이 42 · 상세 58 · 카드 96 */
const PLAIN_WORDS = [...CHALLENGE_WORDS.map((w) => w.join('\n')), '매일 영어\n일기 쓰기', 'TAKE THE\nSTAGE EVERY DAY', 'SPEAK ENGLISH\nWITH CONFIDENCE', '가나다라마바사아자차카타\n하하하하하하하하하하하하', 'ありがとう\nございます'];
function PlainGrid() {
  return (
    <View style={styles.page}>
      {[42, 58, 96].map((size) => (
        <View key={size} style={styles.group}>
          <PText style={styles.label}>{`무늬 없는 포스터 ${size}`}</PText>
          <View style={styles.row}>
            {PLAIN_WORDS.map((w, wi) => (
              <View key={wi} testID={`stress-plain-${size}-${wi}`} style={[styles.box, { width: size, height: size }]}>
                <PlainPoster bg="#E7DDF7" words={w} size={size} style={StyleSheet.absoluteFill} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const meta = { title: 'Ui/CardArtStress', component: Grid, args: { sizes: SIZES.small, words: CHALLENGE_WORDS } } satisfies Meta<typeof Grid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ChallengeSmall: Story = { args: { sizes: SIZES.small, words: CHALLENGE_WORDS } };
export const ChallengeCard: Story = { args: { sizes: [SIZES.card[0], SIZES.card[2]], words: CHALLENGE_WORDS } };
export const GeneralSmall: Story = { args: { sizes: SIZES.small, words: GENERAL_WORDS } };
export const GeneralCard: Story = { args: { sizes: SIZES.card, words: GENERAL_WORDS } };
export const GeneralPoster: Story = { args: { sizes: SIZES.poster, words: GENERAL_WORDS } };
export const Plain: Story = { render: () => <PlainGrid /> };

/** 한글 한 줄 한도 전후 (2026-12-07 폭 기준): 12자 → 8자 — 동아리 썸네일 60 · 번개 카드 274×150 */
function KoLimitGrid() {
  const rows: [string, string[]][] = [
    ['전 · 한글 12자', ['가나다라마바사아자차카타', '하하하하하하하하하하하하']],
    ['후 · 한글 8자까지', ['가나다라마바사아', '하하하하하하하하']],
  ];
  return (
    <View style={styles.page}>
      {rows.map(([label, ws]) => (
        <View key={label} style={styles.group}>
          <PText style={styles.label}>{label}</PText>
          <View style={styles.row}>
            {(['stripe', 'bubble', 'polaroid', 'ticket'] as const).map((key) => (
              <View key={key} style={[styles.box, { width: 60, height: 60 }]}>
                <CardArt design={key} color="#E7DDF7" words={ws} />
              </View>
            ))}
            <View style={[styles.box, { width: 274, height: 150 }]}>
              <CardArt design="big" color="#E7DDF7" words={ws} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
export const KoLimit: Story = { render: () => <KoLimitGrid /> };

/** 작은 칸(60 이하)은 만든 카드 첫 줄만 전후 (2026-12-07 · 동아리 썸네일과 같게): 순위 · 찜 · 마이 42 · 상세 58 · 동아리 60 */
function SmallFirstLineGrid() {
  const words = [['WALK', '30 MIN'], ['¡VAMOS!', 'AÑO ÉXITO'], ['MY', 'CHALLENGE'], ['영어', '스터디']];
  const designs = ['stripe', 'neon', 'polaroid', 'bubble'] as const;
  return (
    <View style={styles.page}>
      {(['전 · 두 줄', '후 · 첫 줄만'] as const).map((label, after) => (
        <View key={label} style={styles.group}>
          <PText style={styles.label}>{label}</PText>
          {[42, 58].map((size) => (
            <View key={size} style={styles.row}>
              {designs.map((key, i) => (
                <View key={key} testID={`stress-first-${after}-${size}-${key}`} style={[styles.box, { width: size, height: size }]}>
                  <CardArt design={key} color="#E7DDF7" words={after ? smallCardWords(words[i], size) : words[i]} />
                </View>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
export const SmallFirstLine: Story = { render: () => <SmallFirstLineGrid /> };

const styles = StyleSheet.create({
  page: { padding: 12, gap: 18 },
  group: { gap: 8 },
  label: { fontSize: 13, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  box: { position: 'relative', overflow: 'hidden', borderRadius: 10, borderWidth: 2, borderColor: '#1E1A2B' },
});
