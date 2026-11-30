/**
 * 일본어 AI 대화 단계 — 영어 AI 프리토킹 화면(TalkView)에 넘길 대화 설정. 실제 앱은 AI, 지금은 대본이에요.
 * - Lv.1 · 2 話してみよう (jtalk): 교재 질문 → 꼬리 질문 (chat-lv1 · chat-lv2) · 요미가나 · 오늘 패턴 칩
 * - Lv.3 AI 대화 (jchat): 프리토크를 꼬리 질문으로 이어 가요
 * - Lv.4 3R 反論に答える (jr3): 내가 고른 입장(私の立場)에 AI 가 반대편에서 반론 → 말 틀로 답해요
 */
import type { TalkConfig, TalkPattern } from '@/components/lesson/talk-view';

import { JA_CHAT_LV1 } from './chat-lv1';
import { JA_CHAT_LV2 } from './chat-lv2';
import { rubyFor, ruby, type RubyMode } from './furigana';
import { JA_CHAT_LV3_19, JA_CHAT_LV4_19_BY_SIDE } from './lv34';
import { jaTalkPatterns } from './tasks';
import type { JaChat, JaLessonContent } from './types';

/** 요미가나: all 한자마다 (Lv.1) · first 대화에서 처음 나온 한자만 (Lv.2) · none (Lv.3 · 4) — 교재 · 상황 맵 난이도와 같은 규칙 */
const toConfig = (c: JaChat, mode: RubyMode): TalkConfig => {
  const seen = new Set<string>();
  return {
    who: c.who,
    lines: c.lines.map(([ja, yomi, ko]) => [rubyFor(ruby(ja, yomi), mode, seen), ko]),
    replies: c.replies,
    turns: c.replies.length,
  };
};

/** 이 단계가 AI 대화면 대화 설정 (아니면 null → 보통 문제 진행기) */
export function jaTalkOf(D: JaLessonContent, stepId: string, side: 'A' | 'B' = 'A'): { C: TalkConfig; patterns: TalkPattern[] } | null {
  if (D.kind === 'pattern' && stepId === 'jtalk') {
    const chat = D.lv === 11 ? JA_CHAT_LV1[D.unit] : D.lv === 12 ? JA_CHAT_LV2[D.unit] : undefined;
    return chat ? { C: toConfig(chat, D.lv === 12 ? 'first' : 'all'), patterns: jaTalkPatterns(D) } : null;
  }
  if (D.kind === 'free' && stepId === 'jchat' && D.unit === 19) return { C: toConfig(JA_CHAT_LV3_19, 'none'), patterns: [] };
  if (D.kind === 'debate' && stepId === 'jr3' && D.unit === 19) return { C: toConfig(JA_CHAT_LV4_19_BY_SIDE[side], 'none'), patterns: [] };
  return null;
}
