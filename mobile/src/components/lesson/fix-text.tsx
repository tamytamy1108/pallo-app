import type { StyleProp, TextStyle } from 'react-native';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { diffWords } from '@/lib/talk';

/**
 * 고친 이유 줄에서 '어떻게 고쳤나'(cuz → because · dont → don't)만 남겨요 — '줄임말 · 맞춤법 · 대문자 · 문장부호' 같은 갈래 이름은 빼요 (2026-12-02).
 * ' · ' 로 이어진 한 줄이나 줄 목록 모두 받아요.
 */
export const editsOnly = (why?: string | string[]) =>
  (Array.isArray(why) ? why : (why ?? '').split(' · '))
    .flatMap((w) => w.split(' · '))
    .map((w) => w.trim())
    .filter((w) => w.includes('→'));

/** 문법 · 맞춤법을 고친 낱말 색 (모든 레벨 같은 초록 · '잘했어요'와 같은 색) */
export const FIX_GREEN = '#1F7A33';
/** 고친 낱말 뒤 연한 초록 형광펜 (진한 글씨 사이에서 바로 보이게 · 2026-12-02) */
export const FIX_GREEN_BG = '#DDF2DF';
/** 자연스럽게 바꾼 낱말: 보라 글씨 + 연보라 형광펜 (초록 = 틀린 곳 고침과 나눠요) */
export const NAT_PURPLE = '#493087';
export const NAT_BG = '#EAE3FA';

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
export function FixText({ text, from, grammar, style, tone = 'green' }: { text: string; from?: string; grammar?: string; style?: StyleProp<TextStyle>; /** green = 틀린 곳 고침 · lavender = 자연스럽게 바꾼 곳 */ tone?: 'green' | 'lavender' }) {
  if (!from || from.trim() === text.trim()) return <PText style={style}>{text}</PText>;
  // 바른 문장에서 고친 낱말 (자연스럽게 말하기에서 이것만 초록)
  const fixedWords = grammar ? new Set(diffWords(from, grammar).flatMap((p) => (p.fix ? p.fix.split(/\s+/) : []))) : null;
  const parts = diffWords(from, text);
  const mark = tone === 'lavender' ? { color: NAT_PURPLE, backgroundColor: NAT_BG, fontFamily: Font.body900 } : { color: FIX_GREEN, backgroundColor: FIX_GREEN_BG, fontFamily: Font.body900 };
  return (
    <PText style={style}>
      {parts.map((p, i) => {
        if (p.fix == null) return p.t;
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
export function WrongText({ text, fixed, style }: { text: string; fixed?: string; style?: StyleProp<TextStyle> }) {
  if (!fixed || fixed.trim() === text.trim()) return <PText style={style}>{text}</PText>;
  const parts = diffWords(text, fixed);
  return (
    <PText style={style}>
      {parts.map((p, i) =>
        p.fix == null ? (
          p.t
        ) : (
          <PText key={i} style={[style, { color: WRONG_PINK, textDecorationLine: 'underline', textDecorationColor: WRONG_PINK, textDecorationStyle: 'solid' }]}>
            {p.t}
          </PText>
        ),
      )}
    </PText>
  );
}
