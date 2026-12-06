import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { autoRuby, rubyFor, type RubyMode } from '@/data/ja/furigana';

/** kana: 이미 요미가나가 달린 글도 히라가나 + 로마자로 바꿔요 (일본어 레슨 초급 · 읽기 데이터가 미리 붙어 와요) */
/**
 * allRead(text, before): text 를 before 다음에 그리면 한자마다 요미가나가 다 달리는지 (힌트에서 '읽기'가 겹치는지 볼 때 · 실제로 그리지는 않아요).
 * all · kana 는 늘 true, none 은 false, first 는 이미 나온 낱말을 세어 봐요.
 */
type Annotate = ((text: string) => string) & { kana?: boolean; allRead?: (text: string, before?: string[]) => boolean };
const JaRubyContext = createContext<Annotate | null>(null);

/**
 * 이 안의 일본어 글(PText)에 난이도대로 요미가나를 달아요 — 상황 맵 장면처럼 읽기 데이터가 없는 곳.
 * kana 히라가나만 + 로마자 · all 한자마다 · first 이 화면에서 처음 나온 한자 낱말만 · none 안 달아요.
 * first 는 그린 순서대로 세요. 한 번 정한 글은 다시 그려도 같은 모양이에요 (답한 뒤 다시 보여도 바뀌지 않게).
 */
/** 화면 하나의 요미가나 달기 — 이미 나온 낱말(seen)과 정한 모양(done)을 기억해요 */
function makeAnnotate(mode: RubyMode): Annotate {
  const seen = new Set<string>();
  const done = new Map<string, string>();
  const fn: Annotate = (text) => {
    const hit = done.get(text);
    if (hit != null) return hit;
    // 이미 로마자가 달린 글(초급 힌트 등)은 그대로 — 두 번 바꾸면 깨져요
    if (/《[a-z]/i.test(text)) return text;
    const out = rubyFor(autoRuby(text), mode, seen);
    done.set(text, out);
    return out;
  };
  fn.kana = mode === 'kana';
  fn.allRead = (text, before = []) => {
    if (mode !== 'first') return mode !== 'none';
    const copy = new Set(seen);
    for (const b of before) if (!done.has(b)) rubyFor(autoRuby(b), mode, copy);
    const full = autoRuby(text);
    const out = done.get(text) ?? rubyFor(full, mode, copy);
    return (out.match(/《/g) ?? []).length >= (full.match(/《/g) ?? []).length;
  };
  return fn;
}

export function JaRubyProvider({ mode, children }: { mode: RubyMode; children: ReactNode }) {
  const annotate = useMemo(() => makeAnnotate(mode), [mode]);
  return <JaRubyContext.Provider value={annotate}>{children}</JaRubyContext.Provider>;
}

/** PText 가 써요: 요미가나 달기 (상자 밖이면 null) */
export const useJaRuby = () => useContext(JaRubyContext);

/** 이 안에서는 요미가나를 달지 않아요 — 낱말마다 형광펜을 칠하는 줄(자연스럽게 말하기)처럼 읽기가 끼면 줄이 깨지는 곳 */
export function NoJaRuby({ children }: { children: ReactNode }) {
  return <JaRubyContext.Provider value={null}>{children}</JaRubyContext.Provider>;
}
