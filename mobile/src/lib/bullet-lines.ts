/*
 * 줄마다 앞에 점(•)이 붙는 입력 칸 (챌린지 소개 '한 줄에 하나씩').
 * 치는 동안 글을 바꾸면 한글 · 일본어 조합이 깨져요 — 첫 자모에 '• ' 를 붙이면 'ㅇ' 이 따로 확정돼 '• ㅇ아침' 이 됐어요 (2026-12-07 점검).
 * 그래서 점은 치기 전에 미리 넣어요: 빈 칸을 누를 때 · 줄 끝에서 Enter 를 칠 때. 붙여 넣은 줄 · 가운데 줄 바꿈은 칸을 떠날 때 · 올릴 때 정리해요.
 */
const BULLET = '• ';
const MARK = /^\s*[•·\-*]\s*/;

/** 한 줄씩 점 붙이기 (이미 '• ' 로 시작하면 그대로 · '-', '*', '·' 은 점으로 바꿔요 · 빈 줄은 그대로) */
export const bulletize = (t: string) =>
  t
    .split('\n')
    .map((l) => (!l.trim() || l.startsWith(BULLET) ? l : `${BULLET}${l.replace(MARK, '')}`))
    .join('\n');

/** 칸을 누를 때: 비어 있으면 첫 줄 점을 미리 */
export const bulletFocus = (v: string) => (v ? v : BULLET);

/** 칠 때: 글은 그대로 (조합을 안 깨게) — 줄 끝에서 Enter 를 친 순간만 다음 줄 점을 미리 */
export const bulletTyped = (prev: string, t: string) => (t.length === prev.length + 1 && t.endsWith('\n') && t.startsWith(prev) ? `${t}${BULLET}` : t);

/** 칸을 떠날 때 · 올릴 때: 점만 있는 줄은 빼고, 점 없는 줄(붙여 넣은 줄)은 점을 붙여요 */
export const bulletClean = (v: string) =>
  bulletize(
    v
      .split('\n')
      .filter((l) => l.replace(MARK, '').trim())
      .join('\n'),
  );
