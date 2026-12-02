/** 숫자를 읽었을 때 받침이 있는 것: 영 · 일 · 삼 · 육 · 칠 · 팔 */
const DIGIT_BATCHIM = new Set(['0', '1', '3', '6', '7', '8']);

/**
 * 앞 말에 맞는 조사 ('2과' + 을/를 → '를' · '퀘스트 3' + 은/는 → '은').
 * 마지막 글자가 한글이면 받침으로, 숫자면 읽는 소리로 골라요. 그 밖(영어 등)은 받침 없음으로 봐요.
 */
export function josa(word: string, withBatchim: string, without: string) {
  const last = word.trim().slice(-1);
  if (!last) return without;
  if (DIGIT_BATCHIM.has(last)) return withBatchim;
  const code = last.charCodeAt(0) - 0xac00;
  if (code >= 0 && code <= 11171) return code % 28 ? withBatchim : without;
  return without;
}
