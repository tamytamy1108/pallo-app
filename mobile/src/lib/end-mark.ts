/** 끝 문장부호: 마지막 문장이 질문으로 시작하면 ?, 아니면 . (질문에 마침표 붙이던 것 · 2026-12-02) */
export const endMark = (v: string) => {
  const last = v.trim().split(/(?<=[.!?])\s+/).pop() ?? '';
  return /^(is|are|am|was|were|do|does|did|can|could|will|would|should|shall|may|might|have|has|had|what|why|how|when|where|who|which|whose|isn['’]t|aren['’]t|don['’]t|doesn['’]t|didn['’]t|can['’]t|won['’]t|wouldn['’]t|shouldn['’]t)\b/i.test(last) ? '?' : '.';
};
