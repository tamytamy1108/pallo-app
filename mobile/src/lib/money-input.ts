/**
 * 쉼표가 들어간 금액 칸(15,000) 입력 → 숫자만.
 * 쉼표 하나만 지운 경우(숫자는 그대로)는 그 쉼표 바로 앞 숫자를 지워요 — 그대로 두면 숫자가 같아서 아무것도 안 지워졌어요 (2026-12-07 점검).
 * shown: 칸에 보이던 글 (쉼표 포함) · typed: 새로 들어온 글
 */
export const moneyDigits = (shown: string, typed: string) => {
  const digits = typed.replace(/\D/g, '');
  if (typed.length === shown.length - 1 && digits === shown.replace(/\D/g, '')) {
    // 지운 자리 찾기
    let at = 0;
    while (at < typed.length && typed[at] === shown[at]) at++;
    if (shown[at] === ',') {
      const before = shown.slice(0, at).replace(/\D/g, '');
      const after = shown.slice(at + 1).replace(/\D/g, '');
      return before.slice(0, -1) + after;
    }
  }
  return digits;
};

/**
 * 글자 수 한도 칸: 넘치면 앞 글 그대로 (끝을 자르면 가운데 넣은 글자 대신 마지막 글자가 사라졌어요).
 * 끝에 붙인 글(붙여넣기)만 한도까지 잘라 받아요. 글자 수는 이모지도 한 글자로 세요.
 */
export const limitChars = (prev: string, next: string, max: number) => {
  const n = [...next];
  if (n.length <= max) return next;
  // 일본어를 끝에 이어 치는 중(가나 · 로마자 읽기)은 잠깐 넘어도 받아요 — 읽기(あさごはん)가 변환한 글(朝ご飯)보다 길어서
  // 자르면 '…あさご' 로 변환을 못 했어요 (2026-12-07 점검). 칸을 떠날 때 clipChars 로 맞춰요
  const run = next.match(JA_READING_END);
  const base = run ? next.slice(0, run.index) : next;
  if (run && KANA.test(run[0]) && [...base].length <= max && prev.startsWith(base)) return next;
  if (next.startsWith(prev) && [...prev].length <= max) return n.slice(0, max).join('');
  return prev;
};

/**
 * 줄 끝의 가나 · 장음 · 로마자 (일본어 자판 읽기일 수 있어요 — 가나가 하나는 있어야 해요).
 * 로마자는 반각(아이폰: あさごはn)과 전각(안드로이드 Gboard: あさごはんｄ) 둘 다 — 전각을 빼먹어 'です' 가 'えう' 로 쳐졌어요 (2026-12-08 안드로이드 에뮬레이터).
 */
export const JA_READING_END = /[ぁ-ゖァ-ヺーa-zA-Z'ａ-ｚＡ-Ｚ＇]+$/;
/** 가나 한 글자 (히라가나 · 가타카나) */
export const KANA = /[ぁ-ゖァ-ヺ]/;

/** 칸을 떠날 때: 한도까지 (이모지도 한 글자) */
export const clipChars = (v: string, max: number) => ([...v].length > max ? [...v].slice(0, max).join('') : v);
