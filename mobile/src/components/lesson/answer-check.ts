/**
 * 질문에 답하기(answer-task) 말하기 · 쓰기 답 검사 — 다른 자유 답 화면과 같은 규칙 (2026-12-04):
 * - 알아볼 수 없는 답(한국어 · 자판 두드리기 · 웃음)은 한 번 다시 묻기 (일본어 과정은 notJapanese — 예전엔 일본어면 아무 검사도 안 했어요)
 * - 받은 답 아래 '바른 문장': 맞춤법(질문 · 예시 답 낱말로) · 자주 틀리는 문법 · 대문자 · 마침표 — 예전엔 대문자 · 마침표만 고쳐서
 *   'I wnat a windw seat' 가 '바른 문장 · I wnat a windw seat.' 로 나왔어요. 일본어는 fixJa.
 */
import { aiFix, hasKnownWord, words } from '@/components/lesson34/text';
import { fixJa, jaLen, notJapanese } from '@/lib/ja-fix';
import { levelUp } from '@/components/lesson/level-up';
import { samePlain } from '@/lib/ai-coach';
import { fixedText, fixSentence, notEnglish, unreadable } from '@/lib/words';

/** 말하기 · 쓰기 답이 문장이 아니면 안내 한 줄 (괜찮으면 null) */
export function answerProblem(v: string, ja = false): string | null {
  if (ja) {
    const bad = notJapanese(v);
    if (bad === 'ko') return '일본어로 답해 볼까요?';
    if (bad) return '일본어 문장으로 답해요';
    return jaLen(v) < 2 ? '한 문장으로 답해요' : null;
  }
  const ne = notEnglish(v);
  if (ne === 'ko') return '영어로 답해 볼까요?';
  if (ne === 'junk' || !hasKnownWord(v)) return '영어 문장으로 답해요';
  if (words(v) < 2) return '한 문장으로 답해요';
  return null;
}

/** 받은 답을 바르게 고친 문장 (고칠 게 없으면 그대로). known = 질문 · 예시 답 (맞춤법 고칠 때 아는 낱말) */
export function tidyAnswer(v: string, known: string[], ja = false): string {
  const t = v.trim();
  if (!t) return t;
  if (ja) return notJapanese(t) ? t : fixJa(t);
  if (notEnglish(t)) return t;
  return aiFix(fixedText(fixSentence(t, known)), []).text;
}

/**
 * 자유 답 하나의 피드백 (30초 말하기 챌린지 · 2026-12-04): 레슨 대화 끝 화면과 같은 세 칸.
 * - bad: 알아볼 수 없는 답 ('ko' · 'junk') — 고칠 문장이 아니라 '알아볼 수 없는 말이에요'
 * - fixed: 바른 문장 (맞춤법 · 자주 틀리는 문법 — 대본 대화 fixSentence · 일본어 fixJa) · 고칠 게 없으면 null
 *   (대소문자 · 끝 문장부호 · 일본어 띄어쓰기만 다르면 고칠 게 없어요 — 마침표만 붙인 바른 문장은 안 보여 줘요 · 2026-12-07)
 * - nat: 자연스럽게 말하기 (lesson/level-up)
 */
export function answerNote(said: string, models: string[], known: string[], ja = false) {
  const t = said.trim();
  const bad = unreadable(t, ja);
  const fx = bad ? t : ja ? fixJa(t) : fixedText(fixSentence(t, known));
  const fixed = samePlain(fx, t) ? null : fx;
  return { bad, fixed, nat: levelUp(t, fixed ?? t, models, { ja }) };
}
