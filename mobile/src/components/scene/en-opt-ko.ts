/**
 * 영어 상황 퀴즈 보기마다 한국어 뜻 (일본어는 조각 뜻 GlossLine 이라 여기 안 써요).
 * 답한 뒤에만 모든 보기 아래 회색 줄에 — 고르기 전에 보이면 답을 알려 줘요 (사용자 요청 2026-12-04).
 * 뜻 순서: 이 장면 퀴즈 정답 뜻(row[3]) → 왕기초 낱말 뜻(q0) → 보기 뜻 표(EN_OPT_KO)
 */
import { EN_OPT_KO } from '@/data/scenes/en-opt-ko';
import type { SceneContent } from '@/data/situation-content';

export function enOptKo(c: SceneContent, o: string): string | undefined {
  const row = c.quiz.find((q) => q[2] === o);
  if (row) return row[3];
  for (const r of c.q0) if (r[0] === 'w' && r[3] === o) return r[1];
  return EN_OPT_KO[o];
}

/** 보기마다 뜻 (뜻이 있는 것만) */
export function enOptKoMap(c: SceneContent, opts: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const o of opts) {
    const ko = enOptKo(c, o);
    if (ko) out[o] = ko;
  }
  return out;
}

/**
 * 영어 장면 퀴즈에 어느 레벨에서든 나올 수 있는 보기 (빈칸 · 왕기초 문법 빈칸 낱말 빼고):
 * 정답 · 다른 문제 정답 · 그럴듯한 오답(near) · 왕기초 낱말과 오답 낱말
 */
export function enQuizOptions(c: SceneContent): string[] {
  const all = new Set<string>();
  for (const [, , a, , , near] of c.quiz) {
    all.add(a);
    for (const n of near) if (n) all.add(n);
  }
  for (const r of c.q0) {
    if (r[0] !== 'w') continue;
    all.add(r[3]);
    for (const w of r[4]) if (w) all.add(w);
  }
  return [...all];
}
