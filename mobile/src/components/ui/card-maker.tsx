import { memo, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/meet/icons';
import { PText, tightLines } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { JA_READING_END } from '@/lib/money-input';
import { useSettled } from '@/lib/use-settled';
import { cardLineUnits, trimCardLine } from '@/lib/script-fonts';
import { CARD_COLORS, CARD_DESIGNS, cardDark, fitWordSize, newCard, resolveDesign, type CardDesign, type MadeCard } from '@/data/poster-colors';

import { CardArt } from './card-art';

/** 일본어(가나 · 한자)가 들어 있는 줄 */
const JA_ANY = /[ぁ-ゖァ-ヺ一-鿿]/;
/** 미리보기 칸 테두리 두께 */
const PV_BORDER = 2;
/** 디자인 고르기 칸 글자는 치기를 멈추고 이만큼 뒤에 바뀌어요 (ms) */
const DESIGN_TEXT_DELAY = 300;

/**
 * 디자인 고르기 칸 20개 (카드 만들기). 한 글자 칠 때마다 20장을 다시 그려 한 글자에 약 80ms 가 더 들었어요 (폰 속도 · 2026-12-09 측정).
 * 그래서 글자(wordsKey)는 치기를 멈춘 뒤에 받고(useSettled), 고른 디자인 · 색이 그대로면 다시 그리지 않아요 (memo · onPick 은 늘 같은 함수).
 * 큰 미리보기는 치는 대로 바로 바뀌어요.
 */
const DesignStrip = memo(function DesignStrip({ selected, color, wordsKey, onPick }: { selected: CardDesign; color: string; wordsKey: string; onPick: (d: CardDesign) => void }) {
  const words = wordsKey.split('\n');
  return (
    <ScrollView testID="card-maker-designs" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.designs}>
      {CARD_DESIGNS.map((d) => {
        const sel = d.key === selected;
        return (
          <Pressable key={d.key} onPress={() => onPick(d.key)} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`카드 디자인 ${d.name}`} style={styles.des}>
            <View testID={`card-maker-des-${d.key}`} style={[styles.desCard, sel && styles.desOn]}>
              <CardArt design={d.key} color={color} words={words} />
            </View>
            <PText numberOfLines={1} style={[styles.desT, sel && styles.desTOn]}>{d.name}</PText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

/**
 * 고친 자리: 앞 글(prev)이 새 글(next)의 앞쪽에 그대로 남은 글자 수(head) · 뒤쪽에 그대로 남은 글자 수(tail).
 * tail > 0 이면 고친 자리 뒤에 앞 글이 남아 있어요 = 가운데를 고쳤어요 (넣기 · 골라 바꾸기 모두).
 */
const editSpan = (prev: string, next: string) => {
  const a = [...prev];
  const b = [...next];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return { head, tail, append: next.startsWith(prev) };
};

/*
 * '카드 만들기' 칸: 카드 색 고르기 · 큰 글자 두 줄 · 미리보기.
 * 포스터 사진이 없으면 카드는 꼭 만들어요 (스위치 없이 늘 펼쳐져 있어요 · 안 만지면 기본 색 + 기본 글자).
 * 사진이 있으면 카드는 선택 (스위치) — 켜면 카드가 대표(메인)가 되고, 사진은 그 뒤에 보여요.
 * 올릴 때는 data/poster-colors 의 usedCard(card, 사진 있음) 로 같은 규칙을 써요.
 * 번개 · 동아리는 미리보기에 기본 포스터 모양을 그려 넣어요 (renderPreview).
 */

/** 단색 카드 + 큰 글자 (디자인을 주면 그 디자인으로 그려요 — 이벤트 제안 썸네일 · 기본 미리보기). width 를 주면 긴 글자를 칸에 맞게 줄여요 */
export function ColorCard({ color, words, size: max, width, center = false, style, design }: { color: string; words: string[]; size: number; width?: number; center?: boolean; style?: StyleProp<ViewStyle>; design?: CardDesign }) {
  const size = width ? fitWordSize(words, width, max) : max;
  if (design)
    return (
      <View style={[styles.card, style]}>
        <CardArt design={design} color={color} words={words} />
      </View>
    );
  return (
    <View style={[styles.card, { backgroundColor: color }, center ? styles.center : styles.corner, style]}>
      <PText style={[styles.words, { ...tightLines(size, 1.02), color: cardDark(color) ? Colors.yellow : Colors.ink, textAlign: center ? 'center' : 'left' }]}>{words.join('\n')}</PText>
    </View>
  );
}

type Props = {
  value: MadeCard | null;
  onChange: (v: MadeCard | null) => void;
  /** 포스터 사진을 넣었나요 — 없으면 카드가 꼭 필요해요 */
  hasPhoto: boolean;
  /** 문구 예시 (두 줄 · 칸 안 흐린 글자) — 문구는 필수라 예시가 그대로 올라가지는 않아요 */
  example: string[];
  /** 네모 카드 (챌린지) */
  square?: boolean;
  /** 미리보기 그리기 (번개 · 동아리: 기본 포스터 모양) — 없으면 단색 카드 */
  renderPreview?: (card: MadeCard, words: string[], w: number, h: number) => ReactNode;
  /** 글자 다듬기 (예: 챌린지는 영문을 대문자로 · 이모지 빼기) — done: 칸을 떠날 때 (치는 중 일본어 읽기까지 다듬어요) */
  clean?: (t: string, done?: boolean) => string;
  /** 한 줄 한도 (칸 수: 한글 · 일본어 · 중국어 1.5칸 · 그 밖 1칸) — 입력 칸 글자 수 한도도 같은 값 */
  maxLength?: number;
  /** 목록에서 보이는 모양 미리보기 (번개 목록 카드 · 동아리 썸네일) — width: 칸 안쪽 폭 */
  listPreview?: { label: string; render: (card: MadeCard, words: string[], width: number) => ReactNode };
  /** 처음 색 (챌린지는 카테고리 색) */
  defaultColor?: string;
  /** 사진이 있을 때 카드를 켜면 보이는 안내 */
  onNote?: string;
  /** 작은 칸(동아리 썸네일 · 챌린지 순위 · 찜 등)에는 카드 첫 줄만 보여요 — 문구 칸 아래에 알려요 */
  firstLineOnly?: boolean;
};

export function CardMaker({ value, onChange, hasPhoto, listPreview, defaultColor, example, square = false, renderPreview, clean = (t) => t, maxLength = 12, onNote = '카드가 대표가 되고, 올린 사진은 그 뒤에 보여요.', firstLineOnly = false }: Props) {
  const required = !hasPhoto;
  // 한 줄 최대 글자 수 (문구 칸 바로 아래 · 폭 기준 한도를 글자 수로): 한글은 1.5칸이라 12칸이면 한글 8자 · 영문 12자.
  // 한글을 못 쓰는 칸(clean 이 한글을 빼는 칸)은 그냥 'n자' (사용자 요청 2026-12-08: 최대 글자 수를 입력 칸 쪽에)
  // 2026-12-09 사용자: '한 줄' 빼고 바로 '최대 …'
  const limitNote = clean('가') ? `최대 영문 ${maxLength}자 · 한글 ${Math.floor(maxLength / 1.5)}자` : `최대 ${maxLength}자`;
  // 사진이 없으면 손대지 않아도 카드가 있어요 (기본 색 · 기본 글자)
  const given = value ?? (required ? newCard(defaultColor) : null);
  // 서버가 문구를 비워(null) 보내도 화면이 멈추지 않게 빈 배열로 (2026-12-07 점검)
  const card = given && !Array.isArray(given.words) ? { ...given, words: [] } : given;
  const toggle = () => {
    sfx('tap');
    haptic('select');
    onChange(value ? null : newCard(defaultColor));
  };
  // 한 줄 한도는 폭으로 (한글 · 일본어 · 중국어 1.5칸 · 그 밖 1칸 — maxLength 12 면 한글 8자 · 영문 12자, lib/script-fonts cardLineUnits).
  // 한도를 넘으면: 줄 끝까지 닿은 고침(끝에 붙이기 · 붙여넣기 · 받아쓰기 · 전체 골라 바꾸기)은 한도까지 잘라 받고,
  // 가운데 고침(넣기 · 골라 바꾸기 — 뒤에 앞 글이 남아요)은 안 받아요 (끝을 자르면 고친 글 대신 마지막 글자가 사라졌어요).
  // 폭이 같거나 줄어드는 건 늘 받아요 — 한도 전에 만든 긴 카드도 지우고 글자를 바꿀 수 있게 (긴 카드는 전체 바꾸기만 잘라 받아요)
  const setWord = (i: number, t: string) => {
    if (!card) return;
    const prev = card.words[i] ?? '';
    let next = clean(t);
    // 일본어를 끝에 이어 치는 중(로마자 → 가나 읽기)이면 잠깐 한도를 넘어도 받아요 — 읽기(あさごはん)가 변환한 한자(朝ご飯)보다 넓어서,
    // 자르면 'ありがとうあさご' 처럼 변환을 못 했어요 (2026-12-07 점검). 칸을 떠날 때 한도까지 맞춰요 (fitWord)
    // 줄 끝을 고치는 중(뒤에 앞 글이 안 남음)이고, 끝의 가나 · 로마자 읽기를 뺀 앞부분은 한도 안일 때
    const run = next.match(JA_READING_END);
    const base = run ? next.slice(0, run.index) : next;
    const span = editSpan(prev, next);
    const reading = !!run && JA_ANY.test(next) && (span.append || span.tail === 0) && cardLineUnits(base) <= maxLength;
    if (cardLineUnits(next) > maxLength && !reading) {
      const { head, tail, append } = editSpan(prev, next);
      // 가운데 고침 = 고친 자리 앞뒤로 앞 글이 남아 있어요 (맨 앞에 넣기는 앞 글이 통째로 뒤에 남아요).
      // 앞이 안 남고 끝 한두 글자만 같으면(좋아요 → …모여요) 우연이라 전체 바꾸기로 봐요 (세 번째 리뷰 2026-12-07)
      const middle = !append && tail > 0 && (head > 0 || tail === [...prev].length);
      // 전체 바꾸기는 새 글이라 늘 한도까지
      if (head === 0 && !middle) next = trimCardLine(next, maxLength);
      else if (cardLineUnits(next) > cardLineUnits(prev)) {
        if (cardLineUnits(prev) > maxLength || middle) return;
        next = trimCardLine(next, maxLength);
      }
    }
    if (next === prev) return;
    // 늘 두 칸 이상으로 — 서버가 한 줄 카드(['WALK'])를 돌려주면 둘째 줄에 칠 수 없었어요 (동아리 수정 · 이벤트 제안)
    const words = Array.from({ length: Math.max(2, card.words.length) }, (_, k) => card.words[k] ?? '');
    words[i] = next;
    onChange({ ...card, words });
  };
  // 칸을 떠날 때: 치는 중이라 남겨 둔 일본어 읽기까지 다듬고(clean done — 챌린지는 남은 로마자를 대문자로),
  // 일본어 변환 중에 잠깐 넘긴 줄을 한도까지 (변환이 끝났으면 대개 이미 맞아요)
  const fitWord = (i: number) => {
    if (!card) return;
    const w = card.words[i] ?? '';
    let next = clean(w, true);
    if (cardLineUnits(next) > maxLength && JA_ANY.test(next)) next = trimCardLine(next, maxLength);
    if (next === w) return;
    const words = Array.from({ length: Math.max(2, card.words.length) }, (_, k) => card.words[k] ?? '');
    words[i] = next;
    onChange({ ...card, words });
  };
  const pickDesign = (design: CardDesign) => {
    if (!card || resolveDesign(card.design) === design) return;
    sfx('pick');
    haptic('select');
    onChange({ ...card, design });
  };
  // 디자인 칸에 넘길 고르기 함수는 늘 같은 것 (DesignStrip memo) — 부르면 지금 카드로 골라요
  const pickDesignRef = useRef(pickDesign);
  useLayoutEffect(() => {
    pickDesignRef.current = pickDesign;
  });
  const onPickDesign = useCallback((d: CardDesign) => pickDesignRef.current(d), []);
  const pick = (color: string) => {
    if (!card || card.color === color) return;
    sfx('pick');
    haptic('select');
    onChange({ ...card, color });
  };
  const [inW, setInW] = useState(0);
  const pw = square ? 96 : 108;
  const ph = square ? 96 : 135;
  // 아직 안 적었으면 예시 글자 — 그대로 올라가요 (data/poster-colors fillWords)
  const typed = card ? card.words.map((w) => (w ?? '').trim()).filter(Boolean) : [];
  const words = typed.length ? typed : example;
  const designWordsKey = useSettled(words.join('\n'), DESIGN_TEXT_DELAY);
  return (
    <View style={styles.maker} onLayout={(e) => setInW(e.nativeEvent.layout.width - 28)}>
      {required ? (
        <View style={styles.tHead}>
          <PText style={styles.tB}>대표 카드 만들기</PText>
          <PText style={styles.tS}>포스터 사진이 없으면 이 카드가 대표로 보여요.</PText>
        </View>
      ) : (
        <Pressable onPress={toggle} accessibilityRole="switch" accessibilityState={{ checked: !!value }} accessibilityLabel="카드도 만들기" style={styles.tRow}>
          <View style={styles.tTx}>
            <PText style={styles.tB}>카드도 만들기 · 선택</PText>
            <PText style={styles.tS}>{value ? onNote : '사진이 있어서 카드는 선택이에요. 켜면 카드가 대표가 돼요.'}</PText>
          </View>
          <View style={[styles.sw, !!value && styles.swOn]}>
            <View style={[styles.knob, !!value && styles.knobOn]} />
          </View>
        </Pressable>
      )}
      {card ? (
        <>
          <View style={styles.row}>
            <View testID="card-maker-pv" style={[styles.pv, { width: pw, height: ph, borderRadius: square ? 16 : 14 }]}>
              {/* 테두리 안쪽 크기로 그려요 — 바깥 크기(108)로 그리면 오른쪽 · 아래 4px 가 테두리 밑으로 잘려 긴 문구가 오른쪽 끝에 닿아 보였어요 (2026-12-08) */}
              {renderPreview ? renderPreview(card, words, pw - PV_BORDER * 2, ph - PV_BORDER * 2) : <CardArt design={resolveDesign(card.design)} color={card.color} words={words} />}
            </View>
            <View style={[styles.ins, { minHeight: ph }]}>
              {[0, 1].map((i) => (
                <TextInput
                  key={i}
                  value={card.words[i] ?? ''}
                  onChangeText={(t) => setWord(i, t)}
                  onBlur={() => fitWord(i)}
                  // 한도는 setWord(폭 기준 · 일본어 읽기 받기)가 재요 — 폰 기기 maxLength 는 일본어 읽기를 잘라서 웹에만 (ui/ime-text-input 과 같은 이유)
                  maxLength={Platform.OS === 'web' ? maxLength : undefined}
                  autoCorrect={false}
                  placeholder={i ? `${example[i] ?? ''} (선택)` : `${example[i] ?? ''} *`}
                  placeholderTextColor="#9B94A6"
                  accessibilityLabel={`카드 문구 ${i ? '둘째' : '첫'} 줄`}
                  style={styles.in}
                />
              ))}
              <View style={styles.limit}>
                <PText style={styles.limitT}>{limitNote}</PText>
                {firstLineOnly ? <PText style={styles.limitT}>작은 칸에는 첫 줄만 보여요</PText> : null}
              </View>
            </View>
          </View>
          <PText style={styles.sub}>디자인</PText>
          <DesignStrip selected={resolveDesign(card.design)} color={card.color} wordsKey={designWordsKey} onPick={onPickDesign} />
          <PText style={styles.sub}>색</PText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colors}>
            {CARD_COLORS.map((c) => {
              const sel = c.hex === card.color;
              return (
                <Pressable key={c.hex} onPress={() => pick(c.hex)} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`카드 색 ${c.name}`} hitSlop={4} style={[styles.dot, { backgroundColor: c.hex }, sel && styles.dotOn]}>
                  {sel ? <Icon name="check" size={16} strokeWidth={3} color={c.dark ? '#fff' : Colors.ink} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <PText style={styles.hint}>안 적으면 미리보기 글자 그대로 올라가요 · 첫 줄만 적어도 돼요.</PText>
          {listPreview && inW > 0 ? (
            <View style={styles.list}>
              <PText style={styles.listL}>{listPreview.label}</PText>
              {listPreview.render(card, words, inW)}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  corner: { justifyContent: 'flex-end', paddingHorizontal: '9%', paddingBottom: '8%' },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  words: { fontFamily: Font.display, letterSpacing: -0.6 },
  maker: { gap: 10, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: '#fff', padding: 12 },
  tRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tTx: { flex: 1, gap: 1 },
  tHead: { gap: 1 },
  tB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  tS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  sw: { width: 46, height: 28, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#EEE8DA', padding: 2 },
  swOn: { backgroundColor: Colors.yellow },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', borderWidth: 2, borderColor: Colors.ink },
  knobOn: { transform: [{ translateX: 18 }] },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  pv: { overflow: 'hidden', borderWidth: PV_BORDER, borderColor: Colors.ink },
  // 문구 칸 두 개를 미리보기 카드 높이 안에서 가운데로 (카드와 위아래가 맞게)
  ins: { flex: 1, gap: 8, justifyContent: 'center' },
  // 한 줄 최대 글자 수 (· 작은 칸 첫 줄) — 문구 칸 바로 아래
  limit: { marginTop: -2, gap: 1 },
  limitT: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  // Android: 기본 위아래 여백 · 글꼴 여백 때문에 40 칸 안에서 글자가 위로 잘려 보여서 0 으로 · 가운데 정렬 (TextField 와 같게)
  in: { height: 40, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center', borderWidth: 2, borderColor: Colors.ink, borderRadius: 12, paddingHorizontal: 10, fontFamily: Font.body800, fontSize: 14, color: Colors.ink, backgroundColor: Colors.cream },
  list: { gap: 6, paddingTop: 10, borderTopWidth: 1.5, borderColor: Colors.line },
  listL: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  hint: { marginTop: -2, fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  colors: { gap: 8, paddingVertical: 2, paddingRight: 4 },
  sub: { marginBottom: -4, fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  designs: { gap: 4, paddingVertical: 3, paddingRight: 4 },
  // 이름이 긴 디자인(카세트테이프 · 팔로 카운터)도 옆 칸과 안 겹치게 칸 폭을 정해요
  des: { width: 64, alignItems: 'center', gap: 4 },
  desCard: { width: 56, height: 70, borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(30,26,43,0.35)', overflow: 'hidden' },
  desOn: { borderWidth: 3, borderColor: Colors.ink },
  desT: { fontFamily: Font.body700, fontSize: 10.5, lineHeight: 14, color: Colors.inkSub },
  desTOn: { fontFamily: Font.body900, color: Colors.ink },
  dot: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: 'rgba(30,26,43,0.25)', alignItems: 'center', justifyContent: 'center' },
  dotOn: { borderWidth: 2.5, borderColor: Colors.ink },
});
