import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { autoRuby, rubyFor, type RubyMode } from '@/data/ja/furigana';

type Annotate = (text: string) => string;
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
  return (text) => {
    const hit = done.get(text);
    if (hit != null) return hit;
    const out = rubyFor(autoRuby(text), mode, seen);
    done.set(text, out);
    return out;
  };
}

export function JaRubyProvider({ mode, children }: { mode: RubyMode; children: ReactNode }) {
  const annotate = useMemo(() => makeAnnotate(mode), [mode]);
  return <JaRubyContext.Provider value={annotate}>{children}</JaRubyContext.Provider>;
}

/** PText 가 써요: 요미가나 달기 (상자 밖이면 null) */
export const useJaRuby = () => useContext(JaRubyContext);
