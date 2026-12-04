/**
 * 일본어 답 고치기 (상황 맵 AI 미션 대화 · 2026-12-03) — 영어의 철자 · 문법 고치기와 같은 자리예요.
 * 실제 앱은 서버 AI 교정이 맡고, 여기는 배우는 사람이 자주 틀리는 것만 규칙으로 고쳐요.
 * - 한자로 바꾸고 남은 읽기(なん何 → 何): 자판 변환 찌꺼기
 * - 자주 틀리는 철자(ございます · すみません · こんにちは …)
 * - 주제 조사 わ → は (私わ → 私は)
 * - 의문사 질문 끝에 か (何です → 何ですか？)
 * 문장부호만 고치지는 않아요 (영어도 마침표만은 안 고쳐요).
 */
import { autoRuby } from '@/data/ja/furigana';

const TYPO: [RegExp, string][] = [
  [/ありがとうござます/g, 'ありがとうございます'],
  [/ありがとございます/g, 'ありがとうございます'],
  [/おはよございます/g, 'おはようございます'],
  [/すみまえん|すいません/g, 'すみません'],
  [/おねがします/g, 'おねがいします'],
  [/お願します/g, 'お願いします'],
  [/こんにちわ/g, 'こんにちは'],
  [/こんばんわ/g, 'こんばんは'],
  [/くだしい|くだたい/g, 'ください'],
  [/でうす|てす(?=[。？！?!]?$)/g, 'です'],
  // い 를 빠뜨린 형용사 (すごよ → すごいよ · 2026-12-04)
  [/すご(?=よ|ね|です|[。！!]?$)/g, 'すごい'], // すごす(過ごす)는 그대로
];

/** 주제 조사로 쓴 わ (앞말이 이런 낱말일 때만) */
// わ 뒤가 낱말 끝(띄어쓰기 · 문장부호 · 한자 · 가타카나)일 때만 — これわかります · 名前わすれました 의 わ 는 동사 첫 글자예요
const TOPIC_WA = /(私|わたし|僕|ぼく|これ|それ|あれ|ここ|そこ|目的|名前|部屋|予約|今日|明日|趣味|仕事)わ(?=[\s、。！？!?\u3400-\u9fff\u30a0-\u30ff]|$)/g;

// 뒤에 も · でも · ぞ · か 가 붙으면 묻는 말이 아니에요 (どうぞ · いつも · 何でも · どこでも · いつか)
const QWORD = /(何|なに|なん|どこ|どちら|いつ|だれ|誰|どう|どれ|どの|いくら|なぜ|どうして|いくつ)(?!も|でも|ぞ|か)/;

/** 한자 앞에 그 한자의 읽기를 한 번 더 쓴 것 (なん何 → 何) */
function dropLeftoverReading(text: string) {
  const r = autoRuby(text);
  if (r === text) return text;
  // autoRuby: 漢字《よみ》 조각. 앞 글자가 바로 그 읽기면 지워요
  let out = '';
  let last = 0;
  const re = /([々㐀-鿿]+)《([^》]+)》/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(r))) {
    out += r.slice(last, m.index);
    const [, base, yomi] = m;
    // 읽기가 두 글자 이상일 때만 (手《て》 · 木《き》 처럼 한 글자 읽기는 앞말 끝 글자와 우연히 같아요: たべて手)
    if (yomi.length >= 2 && out.endsWith(yomi)) out = out.slice(0, out.length - yomi.length);
    out += base;
    last = m.index + m[0].length;
  }
  // autoRuby 가 숫자 · 가타카나 뒤에 끼우는 보이지 않는 칸(U+200B)은 빼요 — 맞는 문장이 '고침'으로 보였어요
  return (out + r.slice(last)).replace(/\u200b/g, '');
}

export function fixJa(text: string): string {
  let out = dropLeftoverReading(text.trim());
  for (const [re, to] of TYPO) out = out.replace(re, to);
  out = out.replace(TOPIC_WA, '$1は');
  // 의문사로 묻는데 です · ます 로 끝나면 か
  const end = out.match(/(です|ます)([。．.]?)$/);
  if (end && QWORD.test(out)) out = `${out.slice(0, out.length - end[0].length)}${end[1]}か？`;
  return out;
}

/**
 * 자연스럽게 말하기 (일본어): 가게 · 공항에서 더 공손한 말로. 바뀐 게 없으면 null.
 */
const JA_NAT: [RegExp, string][] = [
  [/^ありがとう[。！!]?$/, 'ありがとうございます。'],
  [/(.+?)(が|を)?(ほしい|欲しい)です([。！!]?)$/, '$1をお願いします。'],
  [/(.+?[^てで])(を)?(ちょうだい|くれ)([。！!]?)$/, '$1をください。'],
  [/(.+?)(は)?どこ[？?]?$/, '$1はどこですか？'],
  [/(.+?)(は)?いくら[？?]?$/, '$1はいくらですか？'],
];
export function jaNatural(text: string): string | null {
  const t = text.trim();
  for (const [re, to] of JA_NAT) {
    if (!re.test(t)) continue;
    const out = t.replace(re, to).replace(/^(.+?)はは/, '$1は');
    return out !== t ? out : null;
  }
  return null;
}

/** 일본어 글자 (가나 · 한자 · 々) 수 — 띄어쓰기 · 문장부호는 빼요 */
export const jaLen = (v: string) => (v.match(/[々぀-ヿ㐀-鿿]/g) ?? []).length;

/**
 * 일본어 대화에서 알아볼 수 없는 답 (영어 notEnglish 와 같은 자리 · 2026-12-04):
 * - 'ko': 한국어로 답했어요 (한글이 일본어 글자보다 많아요)
 * - 'junk': 웃음만(はは · ふふ · www · 笑) · 같은 글자 되풀이(あああ) · 일본어 글자가 하나도 없는 말(asdf · romaji)
 * 괜찮으면 null. 짧은 답(すごよ)은 여기서 거르지 않아요 — 길이는 채점 · 자연스럽게 말하기가 봐요.
 */
export function notJapanese(v: string): 'ko' | 'junk' | null {
  const t = v.replace(/《[^》]*》/g, '').replace(/[\s、。．.,，！？!?〜~ー…・「」『』()（）]+/g, '');
  if (!t) return 'junk';
  const ko = (t.match(/[ㄱ-ㅎㅏ-ㅣ가-힣]/g) ?? []).length;
  const ja = jaLen(t);
  if (ko && ko >= ja) return 'ko';
  if (!ja) return 'junk';
  // 웃음 · 감탄 소리만 (はは · ハハハ · へへ · ふふ · ひひ · ほほ · www · 笑 · 草)
  if (/^(?:[はハへヘふフひヒほホっッ]|[wｗＷ笑草])+$/.test(t)) return 'junk';
  // 같은 글자(조각)만 되풀이 (あああ · うんうんうん)
  if (/^(.{1,2}?)\1{2,}$/.test(t)) return 'junk';
  return null;
}
