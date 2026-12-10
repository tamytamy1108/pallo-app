/**
 * 일본어 읽어 주기에 보낼 글 = 화면에 보이는 읽기 그대로 (요미가나 · 초급 히라가나).
 *
 * 화면은 한자에 읽기를 달아 보여 주는데(상황 맵은 사전 autoRuby · 레슨은 데이터의 《읽기》), 기기 음성(iOS Kyoko · 안드로이드 구글)에는
 * 한자를 그대로 보내서 기기가 읽기를 스스로 골랐어요. 낱말 하나만 읽을 때 특히 자주 달라요 —
 * Word Bank '空いて' 가 화면엔 あいて 인데 すいて · そらいて 로, '暇' 를 か 로 (퀘스트 02 자리 찾기 · 테스트 앱 2026-12-10).
 *
 * - 낱말 카드(문장부호 없는 세 어절 · 10자까지): 읽기가 달린 한자를 모두 가나로 보내요.
 * - 문장: 한 글자 한자(方 · 中 · 時 · 何 · 空 …)만 가나로 — 읽기가 여러 개라 기기가 문맥을 잘못 읽는 자리예요.
 *   두 글자 이상 낱말(席 → 満席 · 予約)은 그대로 두어 기기 억양을 살려요.
 * 읽기가 로마자(초급 《mi》)인 표시는 소리에 안 써요.
 */
import { autoRuby } from './furigana';

/** 한자(앞 가타카나 · 숫자 포함) + 《읽기》 — furigana RUBY_UNIT 과 같은 모양 */
const UNIT = /((?:[ァ-ヿ]+)?[㐀-鿿々〆ヶ0-9０-９][^\s​《》]*?)《([^》]+)》/g;
const KANJI = /[㐀-鿿々〆ヶ]/;
const KANA_READING = /^[ぁ-ゖァ-ヺー]+$/;
const KATA_HEAD = /^[ァ-ヿ]+/;
/** 낱말 카드로 볼 최대 글자 수 (띄어쓰기 빼고) */
const WORD_MAX = 10;

/** 이 글을 기기 음성이 화면과 같은 읽기로 읽도록 바꾼 글 (일본어 한자가 없으면 그대로) */
export function voiceReading(text: string) {
  if (!KANJI.test(text)) return text;
  // 데이터에 읽기가 이미 달린 글은 그 읽기 · 없으면 상황 맵 사전으로
  const marked = /《[ぁ-ゖァ-ヺー]/.test(text) ? text : autoRuby(text);
  // 낱말 카드: 문장부호 없이 세 어절까지 ('もう 一度' 도 낱말 카드예요)
  const bare = text.replace(/《[^》]*》/g, '').trim();
  // 띄어쓰지 않은 문장('窓側の席をお願いします')은 한 어절이라 길이로도 봐요 — 낱말 카드는 짧아요 (띄어쓰기 빼고 10자까지)
  const word = !/[。？！?!、]/.test(bare) && bare.split(/\s+/).length <= 3 && bare.replace(/\s+/g, '').length <= WORD_MAX;
  return marked
    .replace(UNIT, (all, base: string, read: string) => {
      if (!KANA_READING.test(read)) return base;
      const head = base.match(KATA_HEAD)?.[0] ?? '';
      const kanji = base.slice(head.length);
      return word || [...kanji].length === 1 ? head + read : base;
    })
    .replace(/《[^》]*》/g, '')
    .replace(/​/g, '');
}
