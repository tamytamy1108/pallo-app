/**
 * 일본어 읽어 주기에 보낼 글 = 화면에 보이는 읽기 그대로 (요미가나 · 초급 히라가나).
 *
 * 화면은 한자에 읽기를 달아 보여 주는데(상황 맵은 사전 autoRuby · 레슨은 데이터의 《읽기》), 기기 음성(iOS Kyoko · 안드로이드 구글)에는
 * 한자를 그대로 보내서 기기가 읽기를 스스로 골랐어요. 낱말 하나만 읽을 때 특히 자주 달라요 —
 * Word Bank '空いて' 가 화면엔 あいて 인데 すいて · そらいて 로, '暇' 를 か 로 (퀘스트 02 자리 찾기 · 테스트 앱 2026-12-10).
 *
 * - 읽기가 달린 한자는 낱말 · 문장 모두 가나로 보내요 — 기기가 한자 읽기를 고르지 않게 (사용자 요청 '무조건 읽기 성공' 2026-12-11).
 *   예전엔 문장의 두 글자 이상 낱말은 억양을 살리려고 한자로 뒀는데, 日本 → にっぽん 처럼 기기가 다르게 읽을 수 있었어요.
 * - 데이터 읽기가 일부만 달린 글(Lv.2 처음 나온 한자만 · 상황 맵 고급)은 남은 한자에 상황 맵 사전 읽기를 더 달아요.
 * 읽기가 로마자(초급 《mi》)인 표시는 소리에 안 써요.
 */
import { autoRuby } from './furigana';

/** 한자(앞 가타카나 · 숫자 포함) + 《읽기》 — furigana RUBY_UNIT 과 같은 모양 */
const UNIT = /((?:[ァ-ヿ]+)?[㐀-鿿々〆ヶ0-9０-９][^\s​《》]*?)《([^》]+)》/g;
const KANJI = /[㐀-鿿々〆ヶ]/;
const KANA_READING = /^[ぁ-ゖァ-ヺー]+$/;
const KATA_HEAD = /^[ァ-ヿ]+/;

const KANJI_CH = /[㐀-鿿々〆ヶ0-9０-９]/;
const hira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** 읽기가 덮는 부분의 시작: 거기서부터 한자가 아닌 글자(앞 가타카나 · 사이 가나)가 읽기에 차례로 다 들어 있어야 해요 */
function coveredFrom(base: string, read: string) {
  const r = hira(read);
  for (let i = 0; i < base.length; i++) {
    const head = base.slice(i).match(KATA_HEAD)?.[0] ?? '';
    if (!KANJI_CH.test(base[i]) && !head) continue;
    const kana = [...hira(base.slice(i + head.length))].filter((c) => !KANJI_CH.test(c));
    let k = 0;
    for (const c of r) if (c === kana[k]) k++;
    if (k === kana.length) return head ? i + head.length : i;
  }
  return 0;
}

/** 이 글을 기기 음성이 화면과 같은 읽기로 읽도록 바꾼 글 (일본어 한자가 없으면 그대로) */
export function voiceReading(text: string) {
  if (!KANJI.test(text)) return text;
  // 데이터에 읽기가 달린 글은 그 읽기 · 없거나 일부만 있으면 남은 한자에 상황 맵 사전 읽기
  const toKana = (t: string) =>
    t.replace(UNIT, (all, base: string, read: string) => {
      if (!KANA_READING.test(read)) return base;
      // 앞의 읽기 없는 글까지 한 덩어리로 잡힐 수 있어요 ('浴びると、目《め》' → 目 만) — 읽기가 덮는 끝부분만 바꿔요
      const at = coveredFrom(base, read);
      return base.slice(0, at) + read;
    });
  let out = toKana(text.includes('《') ? text : autoRuby(text));
  if (KANJI.test(out.replace(/《[^》]*》/g, ''))) out = toKana(autoRuby(out.replace(/《[^》]*》/g, '')));
  return out.replace(/《[^》]*》/g, '').replace(/​/g, '');
}
