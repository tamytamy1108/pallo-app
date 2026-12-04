/**
 * '자연스럽게 말하기' 한 칸 — 내가 쓰거나 말한 자유 답 아래 라일락 칸 (모든 대화 · 말하기 화면이 같은 규칙 · 2026-12-04 한 곳으로 모았어요).
 * 전에는 레슨 대화(talk-view levelUp)에만 있고, 상황 맵 AI 미션 대화는 장면 표현 규칙(SCENE_NAT)에 걸릴 때만 나와서
 * 장난 글자 · 웃음 · 한국어 답에 아무 교정이 없었어요. 일본어 대화는 끝 화면에 아예 없었어요.
 *
 * - 알아볼 수 없는 답(한국어 · 자판 두드리기 · 웃음) · 너무 짧은 답(영어 2낱말 이하 · 일본어 4글자 미만)
 *   → 이 질문의 교재 모범 답으로 '이렇게 말해 봐요'
 * - 고칠 데가 있으면 → 바른 문장을 더 자연스럽게 (화면 규칙 natural 먼저 · 그다음 공통 규칙 naturalOf / jaNatural)
 * - 짧은 답(영어 6낱말 이하 · 일본어 8글자 미만) → 더 긴 모범 답으로 '조금 더 길게'
 * 충분히 좋은 답이면 null. 실제 앱은 AI 가 같은 자리를 채워요.
 *
 * said = 내가 한 말 그대로 · fixed = 바른 문장(고칠 게 없으면 said) · models = 이 질문의 교재 모범 답들
 */
import { naturalOf, words } from '@/components/lesson34/text';
import { jaLen, jaNatural } from '@/lib/ja-fix';
import { unreadable } from '@/lib/words';

export type LevelUp = { text: string; ko: string };

export const LEVEL_UP_KO = {
  model: '질문에 맞게 한 문장으로 이렇게 말해 봐요',
  longer: '조금 더 길게 · 이유나 예를 붙여 말해 봐요',
  natural: '더 자연스럽게 말해 봐요',
  politeJa: '더 공손하고 자연스럽게 말해 봐요',
} as const;

/** 문장 끝 부호 · 따옴표 · 대소문자는 같다고 봐요 */
const plain = (x: string) =>
  x
    .replace(/[’‘]/g, "'")
    .replace(/[\s。．.!?！？]+$/g, '')
    .trim()
    .toLowerCase();

export function levelUp(said: string, fixed: string, models: string[], opts: { ja?: boolean; natural?: (s: string) => string | null } = {}): LevelUp | null {
  const { ja = false, natural } = opts;
  const model = models.find((m) => m && plain(m) !== plain(fixed)) ?? null;
  const size = (x: string) => (ja ? jaLen(x) : words(x));
  // 모범 답 보여 주기 — '더 길게'는 모범 답이 내 답보다 길 때만
  const asModel = (ko: string, longer = false) => (model && (!longer || size(model) > size(fixed)) ? { text: model, ko } : null);
  if (unreadable(said, ja) || (ja ? jaLen(fixed) < 4 : words(fixed) <= 2)) return asModel(LEVEL_UP_KO.model);
  const own = natural?.(fixed) ?? null;
  if (own && plain(own) !== plain(fixed)) return { text: own, ko: ja ? LEVEL_UP_KO.politeJa : LEVEL_UP_KO.natural };
  if (ja) {
    const nat = jaNatural(fixed);
    if (nat && plain(nat) !== plain(fixed)) return { text: nat, ko: LEVEL_UP_KO.politeJa };
    return jaLen(fixed) < 8 ? asModel(LEVEL_UP_KO.longer, true) : null;
  }
  const nat = naturalOf(fixed);
  if (nat) return { text: nat.text, ko: nat.ko };
  return words(fixed) <= 6 ? asModel(LEVEL_UP_KO.longer, true) : null;
}
