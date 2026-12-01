/**
 * 말하기 · 쓰기 탭 고른 것 기억하기 (사용자 요청 2026-12-01):
 * 한 번 '쓰기'를 누르면 다음 문제 · 다음 단계에서도 쓰기로 열려요. 앱을 껐다 켜면 다시 말하기부터 (기기에 저장하지 않아요).
 * '말하기가 어려워요'(noSpeak)를 켜 두면 늘 쓰기예요.
 */
export type AnswerPick = 'voice' | 'write';

let picked: AnswerPick | null = null;

/** 처음 열 때 탭: noSpeak 면 쓰기, 아니면 마지막으로 고른 탭 (없으면 말하기) */
export const startMode = (noSpeak: boolean): AnswerPick => (noSpeak ? 'write' : (picked ?? 'voice'));

/** 탭을 누를 때 불러요 (말하기 · 쓰기만 기억 · 단어 카드는 기억하지 않아요) */
export function rememberMode(m: string) {
  if (m === 'voice' || m === 'say') picked = 'voice';
  else if (m === 'write') picked = 'write';
}
