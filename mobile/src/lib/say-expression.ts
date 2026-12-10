import { speak, speechLanguageOf, stopIfSaying, stopSpeaking, voiceFor } from './tts';

/**
 * 표현 카드의 듣기 버튼이 읽을 글 — 예문이 있으면 예문 전체, 없으면 표현만.
 * 같은 표현이면 어느 카드(라운지 추천 · 챌린지 탭 · 내 표현함)에서 눌러도 똑같이 읽어요.
 */
export const expressionSpeech = (x: { q?: string; hl?: string }) => (x.q || x.hl || '').trim();

/**
 * 영어 한 줄 읽기. 읽던 게 있으면 먼저 멈춰요 (멈추지 않으면 앞 문장 뒤에 줄을 서요).
 * iOS 는 멈추자마자 새로 읽으면 앞부분이 잘려 표현만 들릴 때가 있어요 — 멈춤 · 잠깐 쉬기는 lib/tts 가 해요 (읽는 중일 때만).
 * 둥근 따옴표(’)는 곧은 따옴표로 바꿔요 (기기마다 읽는 법이 달라서 · lib/tts).
 */
export function sayExpression(text: string, { language: asked, rate = 0.95 }: { language?: string; rate?: number } = {}) {
  const t = text.trim();
  if (!t) {
    stopSpeaking();
    return;
  }
  // 같은 표현을 읽는 중에 다시 누르면 멈춰요 (듣기 단추 = 재생 · 멈춤 · 레슨과 같아요)
  if (stopIfSaying(t)) return;
  // 언어는 글자로 (내 표현함은 언어를 안 넘겨서 일본어 표현도 en-US 로 읽었어요 · 2026-12-08)
  const language = speechLanguageOf(t, asked);
  speak(t, { language, rate, voice: baseVoiceOf(language) });
}

/**
 * 인물 없는 문장의 기본 읽기 목소리 (components/lesson/voice baseVoice 와 같아요 — 같은 '@base' 자리를 써서 같은 목소리):
 * 일본어는 기기 기본(남자 Otoya 일 수 있어요) 대신 늘 여자 목소리 Kyoko, 영어는 Samantha — 레슨 · 상황 맵에서 들은 목소리 그대로 (전엔 기기 기본 영어 목소리 · 2026-12-09)
 */
const baseVoiceOf = (language: string) =>
  language.startsWith('ja') ? voiceFor('@base', language, 'f', { name: 'Kyoko', lang: 'ja-JP' }) : language.startsWith('en') ? voiceFor('@base', language, undefined, { name: 'Samantha', lang: 'en-US' }) : undefined;
