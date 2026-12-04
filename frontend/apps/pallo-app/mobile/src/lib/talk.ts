import type { FixPart } from '@/lib/words';

/**
 * 대화 화면(components/lesson/talk-view TalkScreen) 한 줄 — 대본 대화(TalkView)와 AI 대화(api/use-ai-talk)가 같이 써요.
 * - 상대(who 1): 말 · 한국어 뜻
 * - 나(who 0): 대답. retry = 이 답 때문에 같은 질문을 다시 물었어요 (끝 화면 · 패턴 칩에서 빠져요). k = 대본 질문 번호
 * - 반응(react): 내 말 아래 피드백 상자 — good 이면 칭찬, tip 이면 고칠 점
 */
export type TalkMsg =
  | { who: 1; en: string; ko?: string }
  | { who: 0; en: string; k?: number; retry?: boolean }
  | { react: true; g: 'good' | 'tip'; en?: string; why: string };

/** 끝 화면 타임라인 한 줄 — 그때 질문 · 내 대답을 고친 조각들 */
/** up: 대화 끝 '자연스럽게 말하기' (대본 대화만 · 없으면 안 보여요) */
export type TalkTimelineItem = { q: string; parts: FixPart[]; up?: { text: string; ko: string } | null };

/** 넘어간 내 대답들 (다시 묻게 한 답 빼고) */
export const talkAnswers = (log: TalkMsg[]) => log.filter((m): m is Extract<TalkMsg, { who: 0 }> => 'who' in m && m.who === 0 && !m.retry);

/**
 * 내 대답과 고친 문장을 낱말 단위로 비교해 고친 조각(FixPart)으로 — 바뀐 곳은 { t: 원래, fix: 고친 말 }, 낱말 사이는 공백 한 칸.
 * 붙어 있는 바뀐 낱말은 한 조각으로 묶고, 지우기만 한 곳은 바로 뒤(끝이면 앞) 낱말까지 묶어 보여 줘요
 * ('I very like' → 'I [very like → like]'). 조각을 이어 붙이면(fixedText) 고친 문장이에요.
 */
const JA_CHAR = /[\u3040-\u30ff\u3400-\u9fff]/;

export function diffWords(answer: string, corrected: string): FixPart[] {
  if (answer.trim() === corrected.trim()) return [{ t: answer.trim() }];
  // 일본어는 띄어쓰기가 없어서 글자 단위로 비교해요 (2026-12-03)
  const ja = JA_CHAR.test(answer) && JA_CHAR.test(corrected);
  // 일본어: 띄어쓰기는 고친 곳으로 안 쳐요 (빼고 비교)
  const cut = (x: string) => (ja ? Array.from(x.replace(/\s+/g, '')) : x.trim().split(/\s+/).filter(Boolean));
  const sep = ja ? '' : ' ';
  const a = cut(answer);
  const b = cut(corrected);
  // 가장 긴 공통 부분(LCS) 표
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);

  // 같은 낱말은 { same }, 바뀐 곳은 붙어 있는 것끼리 { del, ins } 하나로
  type Seg = { same: string } | { del: string[]; ins: string[] };
  const segs: Seg[] = [];
  const change = () => {
    const last = segs[segs.length - 1];
    if (last && 'del' in last) return last;
    const c = { del: [] as string[], ins: [] as string[] };
    segs.push(c);
    return c;
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      segs.push({ same: a[i] });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && dp[i + 1][j] >= dp[i][j + 1])) change().del.push(a[i++]);
    else change().ins.push(b[j++]);
  }

  // 지우기만 한 곳: 뒤(없으면 앞) 같은 낱말과 묶어요
  for (let k = 0; k < segs.length; k++) {
    const sg = segs[k];
    if (!('del' in sg) || sg.ins.length) continue;
    const next = segs[k + 1];
    const prev = segs[k - 1];
    if (next && 'same' in next) {
      sg.del.push(next.same);
      sg.ins.push(next.same);
      segs.splice(k + 1, 1);
    } else if (prev && 'same' in prev) {
      sg.del.unshift(prev.same);
      sg.ins.unshift(prev.same);
      segs.splice(k - 1, 1);
      k--;
    }
  }

  const parts: FixPart[] = [];
  segs.forEach((sg, k) => {
    if (k && sep) parts.push({ t: sep });
    if ('same' in sg) parts.push({ t: sg.same });
    else if (sg.ins.length) parts.push({ t: sg.del.join(sep), fix: sg.ins.join(sep) });
    else parts.push({ t: sg.del.join(sep) });
  });
  if (!ja) return parts;
  // 일본어: 바뀌지 않은 글자는 한 조각으로 이어요
  const merged: FixPart[] = [];
  for (const p of parts) {
    const last = merged[merged.length - 1];
    if (last && last.fix == null && p.fix == null) last.t += p.t;
    else merged.push({ ...p });
  }
  return merged;
}
