/**
 * 일본어 AI 대화 단계 — 영어 AI 프리토킹 화면(TalkView)에 넘길 대화 설정. 실제 앱은 AI, 지금은 대본이에요.
 * - Lv.1 · 2 話してみよう (jtalk): 교재 질문 → 꼬리 질문 (chat-lv1 · chat-lv2) · 요미가나 · 오늘 패턴 칩
 * - Lv.3 AI 대화 (jchat): 프리토크를 꼬리 질문으로 이어 가요
 * - Lv.4 3R 反論に答える (jr3): AI 가 반론 → 말 틀로 답해요
 */
import type { TalkConfig, TalkPattern } from '@/components/lesson/talk-view';

import { JA_CHAT_LV1 } from './chat-lv1';
import { JA_CHAT_LV2 } from './chat-lv2';
import { ruby } from './furigana';
import { JA_CHAT_LV3_19, JA_CHAT_LV4_19 } from './lv34';
import { jaTalkPatterns } from './tasks';
import type { JaChat, JaLessonContent } from './types';

const toConfig = (c: JaChat, furi: boolean): TalkConfig => ({
  who: c.who,
  lines: c.lines.map(([ja, yomi, ko]) => [furi ? ruby(ja, yomi) : ja, ko]),
  replies: c.replies,
  turns: c.replies.length,
});

/** 이 단계가 AI 대화면 대화 설정 (아니면 null → 보통 문제 진행기) */
export function jaTalkOf(D: JaLessonContent, stepId: string): { C: TalkConfig; patterns: TalkPattern[] } | null {
  if (D.kind === 'pattern' && stepId === 'jtalk') {
    const chat = D.lv === 11 ? JA_CHAT_LV1[D.unit] : D.lv === 12 ? JA_CHAT_LV2[D.unit] : undefined;
    return chat ? { C: toConfig(chat, true), patterns: jaTalkPatterns(D) } : null;
  }
  if (D.kind === 'free' && stepId === 'jchat' && D.unit === 19) return { C: toConfig(JA_CHAT_LV3_19, false), patterns: [] };
  if (D.kind === 'debate' && stepId === 'jr3' && D.unit === 19) return { C: toConfig(JA_CHAT_LV4_19, false), patterns: [] };
  return null;
}
