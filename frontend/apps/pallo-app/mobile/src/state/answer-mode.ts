/**
 * 단어 카드 · 말하기 · 쓰기 탭 고른 것 기억하기 (사용자 요청 2026-12-01):
 * 한 번 고르면 다음 문제 · 다음 단계에서도 그 탭으로 열려요. 앱을 껐다 켜면 다시 말하기부터 (기기에 저장하지 않아요).
 * '말하기가 어려워요' 15분 스위치 대신이에요 — 말하기가 어려우면 단어 카드(또는 쓰기)를 한 번 고르면 계속 그걸로 해요.
 * 단어 카드 탭이 없는 화면(말하기 · 쓰기만)은 단어 카드를 골라 뒀으면 쓰기로 열려요 (말하지 않게).
 */
export type AnswerPick = 'voice' | 'write';
type Picked = AnswerPick | 'card';

let picked: Picked | null = null;

/** 말하기 · 쓰기만 있는 화면의 처음 탭: noSpeak 면 쓰기, 아니면 마지막으로 고른 탭 (단어 카드면 쓰기 · 없으면 말하기) */
export const startMode = (noSpeak: boolean): AnswerPick => (noSpeak || picked === 'card' ? 'write' : (picked ?? 'voice'));

/** 단어 카드 탭도 있는 화면의 처음 탭: 마지막으로 고른 탭 그대로 (없으면 말하기) */
export const startModeWithCard = (): Picked => picked ?? 'voice';

/** 탭을 누를 때 불러요 */
export function rememberMode(m: string) {
  if (m === 'voice' || m === 'say') picked = 'voice';
  else if (m === 'write') picked = 'write';
  else if (m === 'card') picked = 'card';
}
