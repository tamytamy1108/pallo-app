/**
 * 상황 퀴즈에서 보기를 누를 때 읽을 말: 맞혔거나 처음 틀렸으면 누른 보기, 두 번째로 틀렸거나 [정답 보기](틀린 보기로 끝내기)면 정답.
 * 노란 정답 칸이 보이는데 틀린 보기 소리가 나던 것 (테스트 앱 2026-12-10).
 */
export const spokenChoice = (pressed: string, answer: string, missedBefore: boolean) => (pressed === answer || !missedBefore ? pressed : answer);
