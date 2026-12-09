import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { SparkIcon } from '@/components/lesson/icons';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { diffWords } from '@/lib/talk';
import { isJaText } from '@/lib/study-lang';
import { NoJaRuby, useJaRuby } from '@/components/ui/ja-ruby';
import { autoRuby, kanaRuby, noRuby } from '@/data/ja/furigana';

/** 초급: 한자를 히라가나로 (읽기 표시 없이) */
const toKana = (s: string) => noRuby(kanaRuby(autoRuby(s)));

/**
 * 고친 이유 줄에서 '어떻게 고쳤나'(cuz → because · dont → don't)만 남겨요 — '줄임말 · 맞춤법 · 대문자 · 문장부호' 같은 갈래 이름은 빼요 (2026-12-02).
 * ' · ' 로 이어진 한 줄이나 줄 목록 모두 받아요.
 */
export const editsOnly = (why?: string | string[]) =>
  (Array.isArray(why) ? why : (why ?? '').split(' · '))
    .flatMap((w) => w.split(' · '))
    .map((w) => w.trim())
    .filter((w) => w.includes('→'));

/*
 * 피드백 색 (시안 5-C · 2026-12-02): 고친 곳 = 리프 그린 · 자연스럽게 바꾼 곳 = 라일락.
 * 이름은 잉크 테두리 스티커 알약 (바른 문장 = 리프 그린 · 자연스럽게 말하기 = 라일락) — 알약 색과 형광펜 색이 짝이에요.
 */
// 리프 그린 · 조금 더 연하게 (2026-12-02)
export const FIX_GREEN = '#2E8A42';
export const FIX_GREEN_BG = '#E5F6E4';
export const NAT_INK = '#5A2D8C';
export const NAT_BG = '#EEDDFB';
const CHIP_BG = { mine: Colors.white, fix: '#AEE2AF', nat: '#D9BDF6' } as const;

/** 곧은 · 굽은 따옴표 차이(' ’ " “ ”)는 고친 것으로 안 쳐요 */
export const normQ = (t: string) => t.replace(/[’‘]/g, "'").replace(/[“”]/g, '"');

/** 피드백 칸 이름 알약 (앱 버튼처럼 잉크 테두리 + 그림자) — fix = 바른 문장 · nat = ✦ 자연스럽게 말하기 (label 로 이름만 바꿀 수 있어요: '이렇게 답해 봐요') */
/** 이름 알약: 내 답변(흰) → 바른 문장(연두) → 자연스럽게 말하기(라일락) — 같은 스티커 모양 (2026-12-02) */
export function FeedbackChip({ kind, label }: { kind: 'mine' | 'fix' | 'nat'; label?: string }) {
  return (
    <View style={[chip.box, { backgroundColor: CHIP_BG[kind] }]}>
      {kind === 'nat' ? <SparkIcon size={12} color={Colors.ink} /> : null}
      <PText style={chip.t}>{label ?? (kind === 'mine' ? '내 답변' : kind === 'fix' ? '바른 문장' : '자연스럽게 말하기')}</PText>
    </View>
  );
}

/** 피드백 칸 (베이지 바탕 + 베이지 테두리 · 대화 중 칸 · 결과 화면 칸과 같은 모양) */
const box = StyleSheet.create({
  card: { gap: 4, paddingTop: 10, paddingBottom: 12, paddingHorizontal: 13, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  s: { fontFamily: Font.body900, fontSize: 15, lineHeight: 22, color: Colors.ink },
  e: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: '#6E6585' },
});

/** 바른 문장 칸: 민트 알약 + 고친 낱말 민트 형광펜 + 고친 자리 한 줄 (cuz → because) */
export function FixBox({ said, fixed, edits, right }: { said: string; fixed: string; edits?: string[]; right?: ReactNode }) {
  return (
    <View style={box.card}>
      <View style={box.head}>
        <FeedbackChip kind="fix" />
        {right ? <View style={box.right}>{right}</View> : null}
      </View>
      <FixText text={fixed} from={said} style={box.s} />
      {edits?.length ? <PText style={box.e}>{edits.join(' · ')}</PText> : null}
    </View>
  );
}

/** 대화 마무리 '자연스럽게 말하기' 칸 (전 '이렇게 답해 봐요' · 2026-12-02): 라일락 알약 + 바른 문장보다 나아진 곳만 라일락 형광펜 + 아래 한 줄(무엇이 나아졌나) */
export function TryAnswer({ text, from, note, right }: { text: string; from?: string; note?: string; right?: ReactNode }) {
  return (
    <View style={box.card}>
      <View style={box.head}>
        <FeedbackChip kind="nat" />
        {right ? <View style={box.right}>{right}</View> : null}
      </View>
      <FixText text={text} from={from} tone="lilac" style={box.s} />
      {note ? <PText style={box.e}>{note}</PText> : null}
    </View>
  );
}

/** '어떻게 고쳤나' 줄에서 문장부호로 보는 글자 — 거르기와 보여 주기가 같은 묶음을 써요 (2026-12-09) */
const EDIT_PUNCT = '.,!?;:"…。、！？「」';
const EDGE_PUNCT = new RegExp(`^[${EDIT_PUNCT}]+|[${EDIT_PUNCT}]+$`, 'g');
const ALL_PUNCT = new RegExp(`[${EDIT_PUNCT}]`, 'g');
/** 낱말 앞뒤 문장부호는 빼고 (seet? → seat? 가 아니라 seet → seat · 2026-12-09) */
const bare = (t: string) => normQ(t).trim().replace(EDGE_PUNCT, '');
/** 대문자 · 문장부호를 빼고 비교할 글 */
const editKey = (t: string) => normQ(t).trim().toLowerCase().replace(ALL_PUNCT, '');
/** 고친 조각(FixPart)에서 '어떻게 고쳤나' 줄 (cuz → because) — 대문자 · 문장부호만 바뀐 건 빼요 (Really… → Really? · 。→ ？ 도) */
export const editsOfParts = (parts: { t: string; fix?: string }[]) =>
  parts
    .filter((p) => p.fix != null && bare(p.t) && bare(p.fix) && editKey(p.t) !== editKey(p.fix))
    .map((p) => `${bare(p.t)} → ${bare(p.fix ?? '')}`);
const chip = StyleSheet.create({
  box: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.ink, boxShadow: `1.5px 1.5px 0 ${Colors.ink}`, marginBottom: 3 },
  t: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.ink },
});

/** 줄여 말하기 (it's = it is) — 이것만 바뀌었으면 '자연스럽게 말하기'를 안 보여 줘요 */
const CONTRACTIONS: Record<string, string> = {
  "it's": 'it is', "i'm": 'i am', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'can not', "won't": 'will not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "that's": 'that is', "there's": 'there is', "what's": 'what is',
  "he's": 'he is', "she's": 'she is', "you're": 'you are', "we're": 'we are', "they're": 'they are', "i've": 'i have', "i'll": 'i will',
  "you'll": 'you will', "we'll": 'we will', "i'd": 'i would', "let's": 'let us',
};
const expand = (t: string) =>
  t
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/cannot/g, 'can not')
    .split(/\s+/)
    .map((w) => {
      const core = w.replace(/[.,!?]+$/, '');
      return (CONTRACTIONS[core] ?? core) + w.slice(core.length);
    })
    .join(' ')
    .replace(/[.,!?]/g, '')
    .trim();
/** 두 문장이 줄여 말하기만 다르면 true */
export const onlyContractions = (a: string, b: string) => expand(a) === expand(b);

/**
 * 고친 문장을 그리되, 내 말(from)에서 **문법 · 맞춤법으로 고친 낱말**만 초록으로 (2026-12-02).
 * grammar 를 주면(자연스럽게 말하기): text 에서 바뀐 낱말 중 grammar(바른 문장)에서도 고친 낱말만 초록, 나머지(자연스럽게 바꾼 곳)는 그대로.
 * from 이 없으면 글자만 그려요.
 */
export function FixText({ text, from, grammar, style, tone = 'green' }: { text: string; from?: string; grammar?: string; style?: StyleProp<TextStyle>; /** green = 틀린 곳 고침 · lilac = 자연스럽게 바꾼 곳 */ tone?: 'green' | 'lilac' }) {
  const ruby = useJaRuby();
  if (!from || normQ(from).trim() === normQ(text).trim()) return <PText style={style}>{text}</PText>;
  // 일본어: 낱말마다 읽기를 따로 달면 칠한 낱말이 아래 줄로 떨어지고 형광펜이 읽기까지 덮었어요 →
  // 이 줄은 읽기 없이 그리고, 초급(로마자 단계)이면 한자를 히라가나로 바꿔서 보여요 (점검 2026-12-05)
  if (ruby && isJaText(text)) return <NoJaRuby>{fixBody(ruby.kana ? toKana(text) : text, ruby.kana ? toKana(from) : from, grammar, style, tone)}</NoJaRuby>;
  return fixBody(text, from, grammar, style, tone);
}

function fixBody(text: string, from: string, grammar: string | undefined, style: StyleProp<TextStyle>, tone: 'green' | 'lilac') {
  from = normQ(from);
  text = normQ(text);
  // 바른 문장에서 고친 낱말 (자연스럽게 말하기에서 이것만 초록)
  const fixedWords = grammar ? new Set(diffWords(from, grammar).flatMap((p) => (p.fix ? p.fix.split(/\s+/) : []))) : null;
  const parts = diffWords(from, text);
  const mark = tone === 'lilac' ? { color: NAT_INK, backgroundColor: NAT_BG, fontFamily: Font.body900 } : { color: FIX_GREEN, backgroundColor: FIX_GREEN_BG, fontFamily: Font.body900 };
  return (
    <PText style={style}>
      {parts.map((p, i) => {
        if (p.fix == null) return p.t;
        // 마침표 · 쉼표만 붙은 낱말(that → that.)은 칠하지 않아요
        if (punctOnly(p.t, p.fix)) return p.fix;
        if (!fixedWords) return <PText key={i} style={[style, mark]}>{p.fix}</PText>;
        // 낱말마다: 바른 문장에서도 고친 낱말이면 초록
        return p.fix.split(/(\s+)/).map((w, k) =>
          fixedWords.has(w) ? (
            <PText key={`${i}-${k}`} style={[style, { color: FIX_GREEN, backgroundColor: FIX_GREEN_BG, fontFamily: Font.body900 }]}>
              {w}
            </PText>
          ) : (
            w
          ),
        );
      })}
    </PText>
  );
}

/** 내 말풍선(검은 칸)에서 틀린 낱말: 분홍 글씨 + 분홍 밑줄 (고친 곳 = 초록 · 틀린 곳 = 분홍 · 2026-12-02) */
export const WRONG_PINK = '#FF8FB4';

/**
 * 내가 한 말을 그리되, 바른 문장(fixed)과 비교해 **틀린 낱말**에 분홍 밑줄을 그어요.
 * fixed 가 없거나 같으면 글자만 그려요.
 */
/** 밝은 칸(베이지 '내 답')에서 쓰는 진한 분홍 */
export const WRONG_PINK_DARK = '#C2335F';
/** 틀린 낱말 형광펜 바탕 — 바른 문장 초록 형광펜(FIX_GREEN_BG)과 짝 (밑줄 대신 · 사용자 결정 2026-12-02) */
export const WRONG_PINK_BG = '#FDE0E9';

/** 문장부호만 다른 고침인지 (tongue → tongue.) — 이런 낱말엔 틀림 밑줄을 긋지 않아요 (대소문자는 틀림으로 봐요) */
export const punctOnly = (t: string, fix: string) => {
  const k = (x: string) => normQ(x).replace(/[.,!?;:"]/g, '').trim();
  return k(t) === k(fix);
};

export function WrongText({ text, fixed, style }: { text: string; fixed?: string; style?: StyleProp<TextStyle>; /** 예전 밝은 바탕 표시 — 지금은 늘 같은 형광펜이라 안 써요 */ light?: boolean }) {
  if (!fixed || fixed.trim() === text.trim()) return <PText style={style}>{text}</PText>;
  const parts = diffWords(text, fixed);
  return (
    <PText style={style}>
      {parts.map((p, i) =>
        p.fix == null || punctOnly(p.t, p.fix) ? (
          p.t
        ) : (
          // 틀린 낱말: 빨간 글 + 분홍 형광펜 (바른 문장의 초록 형광펜과 같은 모양 · 어두운 말풍선 위에서도 읽히게 늘 진한 빨강)
          <PText key={i} style={[style, { color: WRONG_PINK_DARK, backgroundColor: WRONG_PINK_BG, fontFamily: Font.body900 }]}>
            {p.t}
          </PText>
        ),
      )}
    </PText>
  );
}
