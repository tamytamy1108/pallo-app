/**
 * 낱말별 뜻(B-2)이 있어야 하는 일본어 글 모두 — 답한 뒤 한국어 뜻을 보여 주는 곳마다 (사용자 규칙 '우리 통일' 2026-12-04).
 * - 상황 퀴즈: 문장 보기 (정답 · 그럴듯한 오답) · 빈칸 낱말 보기 (정답 · 오답)
 * - 상황 롤플레이 보기 · AI 대화 놓친 미션: 도착 · 미션 · 돌발 문장 (초급 · 중급 · 고급)
 * - 롤플레이 · AI 미션 대화 직원 말: 도착 · 미션 · 돌발 · 마무리 · 장면 질문(more) (2026-12-05)
 * - 상황 퀴즈 직원 말 (2026-12-06)
 * 테스트(ja-gloss.test)와 scripts/gen-ja-gloss.mjs 가 같이 써요 — 새 콘텐츠가 뜻 없이 들어오면 테스트가 실패해요.
 */
import type { SceneContent } from '../situation-content';

/** 상황 맵 난이도 (초급 · 중급 · 고급) = Moment.lv 칸 */
export const GLOSS_TIERS = [1, 2, 3] as const;

export type JaGlossNeeds = { sentences: string[]; words: string[] };

export function jaGlossNeeds(all: Record<string, SceneContent>): JaGlossNeeds {
  const sentences = new Set<string>();
  const words = new Set<string>();
  for (const [id, c] of Object.entries(all)) {
    if (!id.startsWith('ja-')) continue;
    for (const m of [c.flow.arrive, ...c.flow.mis, c.flow.twist]) for (const L of GLOSS_TIERS) if (m.lv[L]) sentences.add(m.lv[L]);
    for (const line of [c.flow.arrive?.staff, ...c.flow.mis.map((m) => m.staff), c.flow.twist?.staff, c.flow.end, ...c.more]) if (line?.[0]) sentences.add(line[0]);
    for (const q of c.quiz) {
      // 상황 퀴즈 직원 말 — 대답한 뒤 뜻 조각 (2026-12-06)
      if (q[1]) sentences.add(q[1]);
      sentences.add(q[2]);
      for (const x of q[5]) if (x) sentences.add(x);
      if (q[4]) words.add(q[4]);
      for (const x of q[7]) if (x) words.add(x);
    }
  }
  return { sentences: [...sentences], words: [...words].filter((w) => !sentences.has(w)) };
}
