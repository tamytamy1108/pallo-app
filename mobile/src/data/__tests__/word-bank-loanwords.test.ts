/**
 * Word Bank 짝 맞추기에 '소리 그대로 옮긴 뜻' 짝이 다시 들어오지 않게 지켜요 (사용자 요청 2026-12-04
 * 'kilos 킬로 너무 정답이 티나, 다른걸로 바꿔. banana 바나나 이런건 피해').
 * 영어: 낱말과 한국어 뜻의 자음 뼈대를 비교해요 (kilos · 킬로 → kr · kr). 소리로 못 잡는 줄임말 · 바뀐 말은 LOAN 목록으로.
 * 일본어: 가타카나 낱말과 한국어 뜻을 같은 방법으로 비교해요 (コーヒー · 커피 → kp · kp).
 * 섞인 말(도서관 카드 · 入国カード)은 뜻에 다른 말이 있어서 그대로 둬요 — 뜻 전체가 외래어일 때만 걸려요.
 */
import { levelWords, SCENE_CONTENT } from '../situation-content';

const dedup = (s: string) => s.replace(/(.)\1+/g, '$1');
const lcs = (a: string, b: string) => {
  const d = Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    let p = 0;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = x === b[j - 1] ? p + 1 : Math.max(d[j], d[j - 1]);
      p = t;
    }
  }
  return d[b.length];
};
const close = (keys: string[], k: string) => k.length >= 2 && keys.some((e) => e.length >= 2 && lcs(e, k) / Math.max(e.length, k.length) >= 0.8);
/** 낱말이 줄인 말 (ビル · 빌딩, スマホ · 스마트폰): 첫소리가 같고 낱말 뼈대가 뜻 뼈대에 다 들어 있어요 */
const clipped = (keys: string[], k: string) => keys.some((e) => e.length >= 2 && e.length <= k.length && e[0] === k[0] && lcs(e, k) === e.length);

// 한글 → 자음 뼈대 (ㄱ/ㅋ → k · ㄷ/ㅌ → t · ㅂ/ㅍ → p · ㅈ/ㅊ → j · ㄹ → r · 받침 ㅇ → N)
const CHO = ['k', 'k', 'n', 't', 't', 'r', 'm', 'p', 'p', 's', 's', '', 'j', 'j', 'j', 'k', 't', 'p', 'h'];
const JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'r', 'k', 'm', 'p', 's', 't', 'p', 'r', 'm', 'p', 'p', 't', 't', 'N', 'j', 'j', 'k', 't', 'p', 'h'];
const koKey = (s: string) => {
  let o = '';
  for (const ch of s) {
    const c = (ch.codePointAt(0) ?? 0) - 0xac00;
    if (c < 0 || c > 11171) continue;
    o += CHO[Math.floor(c / 588)] + JONG[c % 28];
  }
  return dedup(o);
};

// 영어 → 자음 뼈대 (f/v/b → p · g → k · d → t · l → r · z → j). 그대로 · 모음 앞이 아닌 r 뺀 것 · 끝 s 뺀 것 (card → 카드, kilos → 킬로)
const enBase = (w: string) =>
  w.toLowerCase().replace(/[^a-z]/g, '').replace(/ph/g, 'p').replace(/th/g, 's').replace(/sh/g, 's').replace(/ch/g, 'j').replace(/ck/g, 'k')
    .replace(/ng/g, 'N').replace(/qu/g, 'k').replace(/x/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/g(?=[eiy])/g, 'j').replace(/e$/, '');
const enCons = (s: string) => dedup(s.replace(/[aeiouyw]/g, '').replace(/g/g, 'k').replace(/d/g, 't').replace(/[bfv]/g, 'p').replace(/z/g, 'j').replace(/l/g, 'r'));
const enKeys = (w: string) => {
  const b = enBase(w);
  return [...new Set([b, b.replace(/(?<=[^s])s$/, '')].flatMap((x) => [enCons(x), enCons(x.replace(/r(?![aeiouy])/g, ''))]))];
};

/** 소리 비교로 못 잡는 외래어 낱말 (줄여 쓴 말 · 소리가 많이 바뀐 말) */
const LOAN = new Set(['포크', '셔츠', '마이크', '프런트', '스위트룸', '와인', '케이블', '트레이', '니트로', '마키아토', '크루아상', '라테', '카페', '메뉴', '쿠폰', '팁', '사인', '사이즈', '키', '룸', '세일', '컵', '컴퓨터', '하이킹', '히터', '어댑터', '헤드셋', '오리진', '싱글', '미디엄', '레어', '글루텐', '프리', '하우스', '레드', '블렌드', '스플래시', '스틱']);
const ENDING = /(하다|해요|했어요|이에요|예요|을|를|은|는|이|가|의|로|에)$/;

/** 한국어 뜻이 낱말을 소리대로 옮긴 외래어뿐이면 true (뜻에 다른 말이 섞이면 false) */
const loanMeaning = (keys: string[], ko: string, same: (keys: string[], k: string) => boolean, loan = new Set<string>()) => {
  const toks = ko.split(/[\s·,/()~]+/).filter(Boolean).map((t) => t.replace(ENDING, ''));
  if (!toks.length || toks.some((t) => !/[가-힣]/.test(t))) return false;
  if (same(keys, koKey(toks.join('')))) return true;
  return toks.every((t) => loan.has(t) || same(keys, koKey(t)));
};
const enLoan = (word: string, ko: string) => loanMeaning(word.split(/[\s-]+/).flatMap(enKeys).concat(enKeys(word)), ko, close, LOAN);

// 가타카나 → 자음 뼈대 (ハ행 · フ 는 ㅍ/ㅎ 둘 다로 옮겨져서 p · h 두 가지로)
const KANA: [RegExp, string][] = [[/[カキクケコガギグゲゴ]/g, 'k'], [/[サスセソシ]/g, 's'], [/[ザズゼゾジヂヅチツ]/g, 'j'], [/[タテトダデド]/g, 't'], [/[ナニヌネノ]/g, 'n'], [/[ハヒフヘホ]/g, 'h'], [/[バビブベボパピプペポヴ]/g, 'p'], [/[マミムメモ]/g, 'm'], [/[ラリルレロ]/g, 'r'], [/ン/g, 'n']];
const jaKeys = (w: string) => {
  let s = w.replace(/ング/g, 'N');
  for (const [re, k] of KANA) s = s.replace(re, k);
  s = dedup(s.replace(/[^a-zN]/g, ''));
  return [...new Set([s, s.replace(/h/g, 'p')])];
};
/** 낱말이 가타카나뿐이고 뜻도 같은 소리의 외래어 (コーヒー · 커피, ホテル · 호텔) */
// 자음 하나뿐인 짧은 말(メモ · 메모, ケーキ · 케이크)은 뼈대가 똑같을 때 같은 소리로 봐요
const jaLoan = (word: string, ko: string) => /^[ァ-ヴー・]+$/.test(word) && loanMeaning(jaKeys(word), ko, (keys, k) => close(keys, k) || clipped(keys, k) || (k.length === 1 && keys.includes(k)));

/** 정말 바꿀 말이 없을 때만 'id:낱말' 로 넣어요 (지금은 없어요) */
const ALLOW = new Set<string>([]);

const rows = Object.entries(SCENE_CONTENT).flatMap(([id, c]) =>
  [1, 2, 3].flatMap((lv) => levelWords(c, lv).bank.map((b) => ({ id, lv, word: b[1], ko: b[4] ?? b[3] }))),
);

describe('Word Bank 짝: 뜻이 낱말 소리 그대로면 안 돼요', () => {
  test('판별기: 외래어 짝은 잡고 우리말 · 한자어 짝은 통과', () => {
    for (const [w, k] of [['kilos', '킬로'], ['counter', '카운터'], ['banana', '바나나'], ['hotel', '호텔'], ['ticket', '티켓'], ['taxi', '택시'], ['fork', '포크'], ['upgrade', '업그레이드'], ['medium-rare', '미디엄 레어']]) expect([w, enLoan(w, k)]).toEqual([w, true]);
    for (const [w, k] of [['scale', '저울'], ['diagonally', '대각선'], ['escort', '모시고 가다'], ['milk', '우유'], ['library card', '도서관 카드'], ['password', '비밀번호']]) expect([w, enLoan(w, k)]).toEqual([w, false]);
    for (const [w, k] of [['コーヒー', '커피'], ['ホテル', '호텔'], ['ペン', '펜'], ['メール', '메일'], ['タクシー', '택시'], ['ビル', '빌딩'], ['スマホ', '스마트폰'], ['テレビ', '텔레비전'], ['メモ', '메모'], ['ケーキ', '케이크'], ['トッピング', '토핑']]) expect([w, jaLoan(w, k)]).toEqual([w, true]);
    for (const [w, k] of [['スカート', '치마'], ['トイレ', '화장실'], ['レシート', '영수증'], ['入国カード', '입국 카드'], ['パソコン', '컴퓨터'], ['スマホ', '휴대폰']]) expect([w, jaLoan(w, k)]).toEqual([w, false]);
  });

  test('영어 · 일본어 상황 맵 Word Bank 에 소리 그대로 옮긴 뜻이 없어요', () => {
    const bad = rows.filter((r) => !ALLOW.has(`${r.id}:${r.word}`) && (r.id.startsWith('ja-') ? jaLoan(r.word, r.ko) : enLoan(r.word, r.ko)));
    expect(bad.map((r) => `${r.id} Lv${r.lv} ${r.word} = ${r.ko}`)).toEqual([]);
  });
});
