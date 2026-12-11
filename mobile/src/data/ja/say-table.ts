/**
 * 일본어 교재 문장 → 교재 읽기(よみ) 표 — 읽어 주기가 한자 대신 교재에 적힌 읽기 그대로 보내요 (2026-12-11 '무조건 읽기 성공').
 * 교재 데이터는 [일본어, 읽기, 뜻] 처럼 문장 옆에 읽기가 있어요. 화면은 Lv.2 에서 처음 나온 한자에만 읽기를 달아서
 * 뒤 문장의 한자는 읽기 없이 소리로 갔어요 — 이 표가 문장 전체 읽기를 줘요.
 * 키 · 값은 띄어쓰기를 뺀 글 (lib/tts voiceTextOf 의 forVoice 와 같게).
 */
import { allJaLessons } from './levels';
import { JA_CHAT_LV1 } from './chat-lv1';
import { JA_CHAT_LV2 } from './chat-lv2';

const KANJI = /[㐀-鿿々〆ヶ]/;
const READING = /^[ぁ-ゖァ-ヺー・\s、。，．！？!?「」『』（）()〜~…0-9０-９]+$/;
const squeeze = (s: string) => s.replace(/\s+/g, '');
const hira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 읽기가 이 글의 읽기가 맞는지: 글의 가나(한자 아닌 글자)가 읽기 안에 차례로 다 있어요 */
export function readingFits(text: string, yomi: string) {
  if (!KANJI.test(text) || !READING.test(yomi) || !yomi.trim()) return false;
  const kana = [...hira(squeeze(text))].filter((c) => !KANJI.test(c) && !/[0-9０-９]/.test(c));
  let k = 0;
  for (const c of hira(squeeze(yomi))) if (c === kana[k]) k++;
  return k === kana.length && squeeze(yomi).length >= kana.length;
}

let table: Map<string, string> | null = null;
/** 교재 문장의 어절(띄어쓰기 낱말) → 그 어절 읽기 — 문제 조각 · 낱말 카드가 써요 */
let words: Map<string, string> | null = null;

function build() {
  const m = new Map<string, string>();
  const w2 = new Map<string, string>();
  const put = (text: unknown, yomi: unknown) => {
    if (typeof text !== 'string' || typeof yomi !== 'string' || !readingFits(text, yomi)) return;
    const k = squeeze(text);
    if (!m.has(k)) m.set(k, squeeze(yomi));
    // 어절 수가 같으면 어절끼리도 (data/ja/furigana ruby 와 같은 짝)
    const t = text.trim().split(/\s+/);
    const y = yomi.trim().split(/\s+/);
    if (t.length > 1 && t.length === y.length) t.forEach((w, i) => readingFits(w, y[i]) && !w2.has(w) && w2.set(w, y[i]));
  };
  const walk = (o: unknown, depth = 0) => {
    if (depth > 10 || o == null || typeof o !== 'object') return;
    if (Array.isArray(o)) {
      // [글, 읽기, …] · 대화 [인물, 글, 읽기, 뜻] · 활동 [문제, 정답, 설명, 문제 읽기, 정답 읽기]
      o.forEach((v, i) => {
        if (typeof v !== 'string') return walk(v, depth + 1);
        put(v, o[i + 1]);
        if (i <= 1 && o.length >= 4) put(v, o[i + 3]);
      });
      return;
    }
    for (const v of Object.values(o as object)) walk(v, depth + 1);
  };
  walk(allJaLessons());
  walk(JA_CHAT_LV1);
  walk(JA_CHAT_LV2);
  words = w2;
  return m;
}

/** 띄어쓰기를 뺀 문장의 교재 읽기 (없으면 undefined) */
export function lessonReadingOf(plain: string) {
  table ??= build();
  return table.get(plain);
}

const EDGE = /^[「『（(]+|[、。，．！？!?」』）)…]+$/g;

/** 낱말 · 조각의 교재 읽기: 그대로 → 앞뒤 문장부호를 떼고 (문장부호는 다시 붙여요) · 띄어 쓴 조각은 어절마다 */
export function wordReadingOf(text: string) {
  table ??= build();
  const one = (w: string) => {
    if (!KANJI.test(w)) return w;
    const hit = words!.get(w) ?? table!.get(w);
    if (hit) return hit;
    const core = w.replace(EDGE, '');
    const r = core && (words!.get(core) ?? table!.get(core));
    return r ? w.replace(core, r) : undefined;
  };
  const parts = text.trim().split(/\s+/).map(one);
  return parts.every((r): r is string => r != null) ? parts.join('') : undefined;
}
