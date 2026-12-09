/**
 * AI 교정 (api-inventory #28 · POST /ai/feedback). 가짜 서버(useMock)일 땐 규칙 교정으로 대신해요.
 * 실제 서버가 ai_feedback_unavailable(503) · 하루 50번 초과(429) 등으로 실패해도 규칙 교정으로 이어 가요 — 화면은 늘 결과를 받아요.
 * 지금 쓰는 곳: My Story 문단 (kind fix) — 키워드를 템플릿에 끼워 넣은 문단을 자연스러운 문장으로.
 *   Lv.3 복습 Before / After (kind better) — 내 답을 보고 다듬은 더 좋은 예시 답.
 */
import { endMark } from '@/lib/end-mark';
import { fixStoryParagraph } from '@/lib/story-fix';
import { notEnglish } from '@/lib/words';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

/**
 * text: 내 말 그대로 — AI 가 낱말 하나가 아니라 문장 전체 흐름을 보고 고쳐요 (2026-12-09).
 * question: 이 글이 답한 질문 (서버가 시제 · 주어 · 가리키는 말을 맞추는 맥락으로 써요 · 2026-12-09).
 * fallback: AI 를 못 쓸 때(가짜 서버 · 실패 · 하루 한도) 규칙 교정을 시작할 글 — 화면이 이미 규칙으로 고친 판. 서버로는 안 보내요
 */
export type AiFixRequest = { kind: 'fix'; text: string; question?: string; fallback?: string; lessonId?: string; stepId?: string; lang?: string };
/**
 * byAi: AI 가 문장 전체를 읽고 낸 결과인지 — true 면 바뀐 게 없을 때도 그 판단이 맞아요 (화면은 낱말 규칙 교정을 덮어써요).
 * false 면 규칙 교정(가짜 서버 · AI 실패)이라 화면의 규칙 교정과 함께 써요
 */
export type AiFixResult = { kind: 'fix'; fixed: string; why: string[]; byAi: boolean };

const local = (text: string): AiFixResult => ({ kind: 'fix', ...fixStoryParagraph(text), byAi: false });

export async function aiFix(req: AiFixRequest): Promise<AiFixResult> {
  const { fallback, ...body } = req;
  const rule = () => local(fallback ?? req.text);
  if (apiConfig.useMock) return mock('aiFeedback', rule);
  try {
    const r = await http.post<{ kind: 'fix'; fixed?: string; why?: string[] }>('/ai/feedback', body);
    return { kind: 'fix', fixed: r.fixed ?? req.text, why: r.why ?? [], byAi: true };
  } catch {
    return rule();
  }
}

/* ───────── 더 좋은 답 (kind better) — 내 답을 보고 다듬은 예시 답 ───────── */

/** keywords: [표현, 뜻, 예문?] · model: 답을 쓸 수 없을 때(영어가 아님 · 너무 짧음) 대신 보여 줄 본보기 */
export type AiBetterRequest = { kind: 'better'; text: string; question: string; keywords: [string, string, string?, string?][]; model?: string; stepId?: string; lang?: string };
export type AiBetterResult = { kind: 'better'; better: string; why: string[] };

const KO = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;
const kwUsed = (text: string, w: string) => text.toLowerCase().replace(/[’]/g, "'").includes(w.toLowerCase().replace(/[’]/g, "'"));

/** 규칙으로 만든 '더 좋은 답': 문법 다듬기 → 키워드가 없으면 키워드 예문을 이어 붙여요 → 답이 너무 짧거나 영어가 아니면 키워드 예문으로 본보기 */
export function localBetter(req: Omit<AiBetterRequest, 'kind'>): AiBetterResult {
  const raw = req.text.trim();
  // 일본어: 아래 규칙은 영어용이라 그대로 돌려줘요 (본보기가 있으면 본보기) — 화면이 일본어 규칙 · 모범 답으로 자연스럽게 말하기를 채워요 (2026-12-07)
  if (req.lang === 'ja') return { kind: 'better', better: req.model ?? raw, why: [] };
  const kw = req.keywords[0];
  const englishWords = raw.split(/\s+/).filter((w) => /[a-z]/i.test(w) && !KO.test(w)).length;
  // 장난 글자 · 웃음(asdf qwer zxcv · hahaha)도 본보기로 — 예전엔 세 낱말이면 그대로 '고친 문장'이 됐어요 (2026-12-04)
  if (!raw || KO.test(raw) || englishWords < 3 || notEnglish(raw)) {
    const sample = req.model ?? kw?.[2] ?? raw;
    return {
      kind: 'better',
      better: sample,
      why: [kw && !req.model ? `영어 문장으로 답해 봐요 · 키워드 '${kw[0]}'로 이렇게 말할 수 있어요` : '영어 문장으로 답해 봐요 · 이렇게 말할 수 있어요'],
    };
  }
  const { fixed, why } = fixStoryParagraph(raw);
  let better = /[.!?]$/.test(fixed) ? fixed : `${fixed}${endMark(fixed)}`;
  const out = [...why];
  if (kw && !req.keywords.some(([w]) => kwUsed(better, w))) {
    if (kw[2]) {
      const ex = /^I\b/.test(kw[2]) ? kw[2] : kw[2].charAt(0).toLowerCase() + kw[2].slice(1);
      better = `${better} For example, ${ex}`;
      out.push(`키워드 '${kw[0]}'(${kw[1]})를 넣어 예시를 더했어요`);
    } else out.push(`다음엔 '${kw[0]}'(${kw[1]})를 넣어 말해 봐요`);
  }
  if (!out.length) out.push('잘 썼어요! 문장을 조금 더 자연스럽게 다듬었어요');
  return { kind: 'better', better, why: out };
}

export async function aiBetter(req: AiBetterRequest): Promise<AiBetterResult> {
  if (apiConfig.useMock) return mock('aiFeedback', () => localBetter(req));
  try {
    const r = await http.post<{ kind: 'better'; better?: string; fixed?: string; why?: string[] }>('/ai/feedback', req);
    const better = r.better ?? r.fixed;
    return better ? { kind: 'better', better, why: r.why ?? [] } : localBetter(req);
  } catch {
    return localBetter(req);
  }
}
