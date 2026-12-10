import { Children, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type TextProps, type TextStyle, type ViewStyle } from 'react-native';

import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

import { useJaRuby } from './ja-ruby';

/**
 * 큰 포스터 글자처럼 줄 간격을 글자 크기보다 촘촘히(ratio < 1.25) 줄 때 쓰는 글자 크기 · 줄 높이.
 * iOS 는 첫 줄 글자 윗부분이 줄 높이를 넘으면 잘라요 (Unbounded 는 글자 높이가 1.24em, Anton 은 1.5em).
 * 그래서 위에 여백(paddingTop)을 두고 같은 만큼 올려서(marginTop) 자리는 그대로, 윗부분은 안 잘리게 해요.
 */
export const tightLines = (size: number, ratio: number): TextStyle => {
  const pad = size * 0.3;
  return { fontSize: size, lineHeight: size * ratio, paddingTop: pad, marginTop: -pad };
};

/** DESIGN.md 의 글자 단계 (typography). */
const VARIANTS = {
  poster: { fontFamily: Font.display, ...tightLines(36, 0.95), letterSpacing: -1.2 },
  display: { fontFamily: Font.display, fontSize: 30, lineHeight: 30 * 1.14, letterSpacing: -1 },
  headline: { fontFamily: Font.display, fontSize: 26, lineHeight: 26 * 1.15, letterSpacing: -0.6 },
  title: { fontFamily: Font.display, fontSize: 21, lineHeight: 21 * 1.25, letterSpacing: -0.5 },
  body: { fontFamily: Font.body600, fontSize: 14, lineHeight: 14 * 1.6 },
  bodyStrong: { fontFamily: Font.body800, fontSize: 14, lineHeight: 14 * 1.6 },
  label: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 12.5 * 1.4 },
  small: { fontFamily: Font.body600, fontSize: 12, lineHeight: 12 * 1.5 },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof VARIANTS;

// 프로토타입 --f-display: 'Unbounded', 'Noto Sans KR' — 한글은 같은 굵기의 Noto 로 그려요
const HANGUL_FONT: Record<string, string> = { [Font.display]: Font.body800, [Font.displaySemi]: Font.body600 };
const HANGUL_RUN = /([ㄱ-ㆎ가-힣]+)/;

/**
 * 제목 글꼴(Unbounded)에는 한글이 없어요. 웹 프로토타입처럼 영문 · 숫자는 Unbounded,
 * 한글 부분만 같은 굵기의 Noto Sans KR 로 나눠 그려요. ("1과 Cafe Complaint" → 1 · Cafe Complaint 는 Unbounded)
 */
function mixKorean(children: ReactNode, hangulFont: string, letterSpacing: number) {
  return Children.map(children, (c) => {
    if (typeof c !== 'string' || !HANGUL_RUN.test(c)) return c;
    return c.split(HANGUL_RUN).map((part, i) =>
      i % 2 === 1 ? (
        <Text key={i} style={{ fontFamily: hangulFont, letterSpacing: letterSpacing / 2 }}>
          {part}
        </Text>
      ) : (
        part
      ),
    );
  });
}

/*
 * 일본어: 앱 글꼴(Noto Sans KR)에는 가나가 없어서 가나만 기기 기본 글꼴로 얇게 나와요.
 * 가나 · 한자 덩어리는 같은 계열 Noto Sans JP 로 — 굵기는 그 자리 글꼴에 맞춰 700 · 800 둘만.
 */
const JA_RUN = /([\u3000-\u303f\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]+)/;
const HAS_KANA_KANJI = /[\u3040-\u30ff\u3400-\u9fff]/;
/** 웹: 한글 낱말 단위 줄바꿈(keep-all)이 띄어쓰기 없는 일본어까지 한 덩어리로 묶어서 화면 밖으로 나가요 — 일본어는 글자 사이에서 꺾어요 */
const WEB_JA_WRAP = Platform.OS === 'web' ? ({ wordBreak: 'normal', lineBreak: 'strict' } as unknown as TextStyle) : undefined;
const JA_FONT_HEAVY = new Set<string>([Font.display, Font.body800, Font.body900]);
const jaFontOf = (family?: string) => (family && JA_FONT_HEAVY.has(family) ? Font.ja800 : Font.ja700);

function mixJapanese(children: ReactNode, jaFont: string) {
  return Children.map(children, (raw) => {
    // 여러 조각이 섞인 글에선 요미가나를 얹을 수 없어서 표시만 빼요
    const c = typeof raw === 'string' ? stripRuby(raw) : raw;
    if (typeof c !== 'string' || !HAS_KANA_KANJI.test(c)) return c;
    return c.split(JA_RUN).map((part, i) =>
      i % 2 === 1 && HAS_KANA_KANJI.test(part) ? (
        <Text key={i} style={[{ fontFamily: jaFont }, WEB_JA_WRAP]}>
          {part}
        </Text>
      ) : (
        part
      ),
    );
  });
}

/*
 * 요미가나: 글 안의 '漢字《かんじ》' 는 한자 위에 작은 읽기를 얹어 그려요 (data/ja/furigana 가 붙여요).
 * 낱말(띄어쓰기) 단위로 줄바꿈 · 글자 스타일은 그대로, 자리(여백 · 정렬)는 바깥 상자로.
 */
// 읽기를 얹는 자리는 한자(또는 숫자)부터: お願《ねが》い 의 히라가나 お 는 위에 안 덮여요 (가타카나가 섞인 낱말은 통째로)
// 초급은 가나(히라가나 · 가타카나) 위에 로마자도 ('み《mi》' · 'ホ《ho》' · data/ja/furigana kanaRuby)
const RUBY = /((?:[ァ-ヿ]+)?[㐀-鿿々〆ヶ0-9０-９][^\s\u200b《》]*?|[ぁ-ゟァ-ヿー]+?)《([^》]+)》/g;
const LATIN = /^[a-z]+$/;
// 글자 그림자도 글자 쪽으로 — 리스닝 룸 '가리기'(글자 투명 + 그림자 흐림)가 요미가나 글에서도 똑같이 흐려지게
const TEXT_KEYS = new Set(['color', 'fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'letterSpacing', 'lineHeight', 'textDecorationLine', 'textDecorationColor', 'textDecorationStyle', 'textTransform', 'textShadowColor', 'textShadowOffset', 'textShadowRadius']);

// 일본어 줄바꿈 금칙: 줄 맨 앞에 못 오는 글자(。、ー〜… · 작은 가나 · 닫는 괄호 · 반복 부호)는 앞 글자에, 줄 끝에 못 오는 여는 괄호는 뒤 글자에 붙여요
const JA_NO_START = /^[、。，．,.！？!?）)」』】〕〉》”’〟ー～〜…‥・：；:;ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ々ゝゞヽヾ]/;
const JA_NO_END = /[（(「『【〔〈“‘［｛〝]$/;
// 한 조각 = 글자 하나 + 뒤에 붙는 표시(탁점 · 이모지 모양 · 피부색) · 이모지 잇기(ZWJ)로 이어진 묶음.
// u 플래그라 이모지 · 드문 한자(𠮟)를 반으로 자르지 않아요 (반으로 자르면 깨진 네모로 나와요 · 검토 2026-12-08)
// 국기(🇯🇵 두 글자) · 키캡(1️⃣) · 태그 국기(🏴󠁧󠁢󠁥󠁮󠁧󠁿)도 한 조각 — 영문 · 숫자 덩어리 뒤에 키캡 표시가 오면 덩어리로 안 묶어요
const JA_MARK = '[\\u0300-\\u036f\\u20e3\\u3099\\u309a\\ufe0e\\ufe0f\\u{1F3FB}-\\u{1F3FF}\\u{E0020}-\\u{E007F}]*';
const JA_PIECE = new RegExp(`[\\u{1F1E6}-\\u{1F1FF}]{2}|[A-Za-z0-9０-９'’-]+(?![\\ufe0f\\u20e3])|[\\s\\S]${JA_MARK}(?:\\u200d[\\s\\S]${JA_MARK})*`, 'gu');
/** 띄어쓰기 없는 일본어 낱말 조각을 꺾을 수 있는 자리로 나눠요 — 영문 · 숫자 덩어리는 그대로 */
const jaPieces = (t: string) => t.match(JA_PIECE) ?? [];

function RubyText({ text, flat, noWrap = false }: { text: string; flat: TextStyle; /** 한 줄로만 (단어 카드처럼 글에 맞춰 크기가 정해지는 상자) */ noWrap?: boolean }) {
  const textStyle: TextStyle = {};
  const boxStyle: ViewStyle = {};
  for (const [k, v] of Object.entries(flat)) (TEXT_KEYS.has(k) ? (textStyle as Record<string, unknown>) : (boxStyle as Record<string, unknown>))[k] = v;
  const size = textStyle.fontSize ?? 14;
  const rubySize = Math.max(8, Math.round(size * 0.5));
  const align = flat.textAlign === 'center' ? 'center' : flat.textAlign === 'right' ? 'flex-end' : 'flex-start';
  const base = { ...textStyle, fontFamily: jaFontOf(textStyle.fontFamily) };
  const plain = (t: string, key: string) =>
    t ? (
      <Text key={key} style={base}>
        {mixJapanese(t, base.fontFamily)}
      </Text>
    ) : null;
  const lines = text.split('\n');
  return (
    <View style={[boxStyle, { textAlign: undefined } as ViewStyle]} accessible accessibilityLabel={text.replace(/《[^》]*》/g, '')}>
      {lines.map((line, li) => (
        <View key={li} style={{ flexDirection: 'row', flexWrap: noWrap ? 'nowrap' : 'wrap', alignItems: 'flex-end', justifyContent: align, columnGap: size * 0.3 }}>
          {line.split(/\s+/).filter(Boolean).map((tok, ti) => {
            // 띄어쓰기 없는 일본어(내가 쓴 답 등)는 한 낱말이 줄보다 길 수 있어요 — 글자 사이에서 꺾이게 조각(units)으로 나눠
            // 낱말 상자가 줄 폭까지 줄어들며 안에서 줄바꿈해요 (전엔 한 줄로 말풍선 · 화면 밖으로 나갔어요 · 2026-12-08)
            const ja = HAS_KANA_KANJI.test(tok);
            const units: { nodes: ReactNode[]; tail: string }[] = [];
            const add = (node: ReactNode, head: string, tail: string) => {
              const prev = units[units.length - 1];
              if (prev && ja && (JA_NO_START.test(head) || JA_NO_END.test(prev.tail))) {
                prev.nodes.push(node);
                prev.tail = tail;
              } else units.push({ nodes: [node], tail });
            };
            const addPlain = (t: string, key: string) => {
              if (!t) return;
              if (!ja) return add(plain(t, key), t, t);
              jaPieces(t).forEach((c, ci) => add(plain(c, `${key}-${ci}`), c, c));
            };
            let last = 0;
            for (const m of tok.matchAll(RUBY)) {
              addPlain(tok.slice(last, m.index), `p${last}`);
              add(
                <View key={`r${m.index}`} style={{ alignItems: 'center' }}>
                  <Text style={LATIN.test(m[2]) ? { ...base, fontFamily: Font.body700, fontSize: rubySize, lineHeight: rubySize * 1.3, letterSpacing: 0, opacity: 0.55 } : { ...base, fontFamily: Font.ja700, fontSize: rubySize, lineHeight: rubySize * 1.25, letterSpacing: 0 }}>{m[2]}</Text>
                  {plain(m[1], `b${m.index}`)}
                </View>,
                m[1],
                m[1],
              );
              last = (m.index ?? 0) + m[0].length;
            }
            addPlain(tok.slice(last), `p${last}`);
            return (
              <View key={ti} style={ja && !noWrap ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: align, flexShrink: 1, minWidth: 0 } : { flexDirection: 'row', alignItems: 'flex-end' }}>
                {units.map((u, ui) =>
                  u.nodes.length === 1 ? (
                    u.nodes[0]
                  ) : (
                    <View key={`g${ui}`} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
                      {u.nodes}
                    </View>
                  ),
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** 요미가나 표시(《》)를 뺀 글 — 읽어 주기 · 채점 · 화면 낭독용 */
export const stripRuby = (s: string) => s.replace(/《[^》]*》/g, '');

type Props = TextProps & {
  variant?: TextVariant;
  color?: string;
  /**
   * 요미가나 일본어를 한 줄로만 그려요 — 글 길이로 크기가 정해지는 상자(단어 카드)용.
   * 꺾이는 줄(flexWrap)은 폰(Yoga)에서 글 폭이 아니라 남은 폭 전체로 재져서, 카드가 글자 수와 상관없이 늘어나거나 글자가 세로로 쌓였어요 (테스트 앱 2026-12-10 미션 익히기).
   */
  noWrap?: boolean;
};

// 웹: 프로토타입처럼 한글을 낱말 단위로 줄바꿈 (word-break: keep-all). RN 스타일 타입에는 없는 웹 전용 값이라 따로 둬요.
const WEB_KEEP_ALL = Platform.OS === 'web' ? ({ wordBreak: 'keep-all', overflowWrap: 'break-word' } as unknown as TextStyle) : undefined;

/**
 * 줄 수를 정한 글(numberOfLines)은 웹에서 글자 상자 밖을 숨겨요(말줄임) → j · g · y 꼬리가 아래에서 잘려요.
 * 아래에 여백을 두고 같은 만큼 당겨서(자리는 그대로) 꼬리가 보이게 해요. Unbounded 는 꼬리가 더 길어요.
 */
const descentRoom = (flat: TextStyle): TextStyle => {
  const size = flat.fontSize ?? 14;
  const pad = Math.round(size * (flat.fontFamily === Font.display ? 0.26 : 0.16));
  return { paddingBottom: pad, marginBottom: -pad + (flat.marginBottom as number | undefined ?? 0) };
};

/** PALLO 글자. variant 로 크기 · 글꼴을 골라요. */
export function PText({ variant = 'body', color = Colors.ink, style, children, noWrap = false, ...rest }: Props) {
  const flat: TextStyle = StyleSheet.flatten([VARIANTS[variant] as TextStyle, WEB_KEEP_ALL, { color }, style]) ?? {};
  // 글꼴이 Unbounded 면 (variant 든 style 이든) 한글만 Noto 로 나눠요. 안 그러면 한글이 기기 기본 글꼴로 나와요
  const hangulFont = flat.fontFamily ? HANGUL_FONT[flat.fontFamily] : undefined;
  const only = Children.toArray(children);
  // 상황 맵 장면 안(JaRubyProvider)이면 일본어 글에 난이도대로 요미가나를 달아요
  const annotate = useJaRuby();
  const one = only.length === 1 && typeof only[0] === 'string' ? (annotate && (annotate.kana || !only[0].includes('《')) ? annotate(only[0]) : only[0]) : null;
  if (one?.includes('《')) return <RubyText text={one} flat={flat} noWrap={noWrap} />;
  const body = hangulFont ? mixKorean(children, hangulFont, flat.letterSpacing ?? 0) : children;
  // 일본어 글꼴을 따로 고른 자리(닉네임 Dela Gothic · 你好)는 그대로
  const keepFont = flat.fontFamily === Font.nameJa || flat.fontFamily === Font.zhHello;
  return (
    // hangul-word: 한글을 낱말 단위로 줄바꿈 (iOS). 웹은 WEB_KEEP_ALL, 안드로이드는 기본 동작을 따라요.
    <Text lineBreakStrategyIOS="hangul-word" {...rest} style={rest.numberOfLines ? [flat, descentRoom(flat)] : flat}>
      {keepFont ? body : mixJapanese(body, jaFontOf(flat.fontFamily))}
    </Text>
  );
}
