import { useState } from 'react';

import { aiBetter, aiFix } from '@/api/ai';

/**
 * AI 코너 공통 규칙 (사용자 요청 2026-12-07 · 영어 · 일본어 모두):
 * 내 답 → '바른 문장'(AI 교정 kind fix — 맞춤법 · 문법 · 어순 · 낱말만, 내 말은 그대로) → 그 바른 문장에서 '자연스럽게 말하기'(AI kind better).
 * 같은 자연스럽게 말하기는 한 화면(대화)에서 두 번 보여 주지 않고, 바른 문장 · 내가 쓴 말과 같으면 빼요.
 * 서버가 안 되거나 가짜 서버면 api/ai 가 규칙 교정으로 대신해요 — 그래도 자연스럽게 말하기가 없으면 화면이 모범 답(pickNatural)으로 채워요.
 */

const JA = /[ぁ-んァ-ヶ一-龯]/;

/**
 * 같은 문장인지 볼 때: 대소문자 · 끝 문장부호 · 공백을 빼요. 일본어는 낱말 사이 띄어쓰기 · 구두점도 빼요 (데이터는 띄어 쓰고 사람 · AI 는 붙여 써요).
 * 따옴표 모양(‘ ’ “ ” ")은 모두 같게 — 서버가 큰따옴표를 작은따옴표로 바꿔 보내서 맞게 쓴 글이 '고친 문장'으로 뜨지 않게 (2026-12-09)
 */
export function plainOf(x: string): string {
  const n = String(x || '')
    .replace(/[’‘“”"]/g, "'")
    .toLowerCase()
    .replace(/[.!?。．？！、,\s]+$/, '')
    .trim();
  return JA.test(n) ? n.replace(/[\s　]+/g, '').replace(/[。．、]/g, '') : n;
}

export const samePlain = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && plainOf(a) === plainOf(b);

/** 한 화면(대화)에서 이미 보여 준 자연스럽게 말하기 */
export type Shown = Set<string>;
export function useShown(): Shown {
  return useState<Shown>(() => new Set())[0];
}

/** 후보 중 아직 안 보여 준 · 빼야 할 문장(내 답 · 바른 문장)과 다른 첫 문장 — 고르면 보여 준 것으로 적어 둬요 */
export function pickNatural(candidates: readonly (string | null | undefined)[], shown: Shown, exclude: readonly (string | null | undefined)[] = []): string | null {
  for (const c of candidates) {
    const t = c?.trim();
    if (!t || shown.has(plainOf(t)) || exclude.some((x) => samePlain(x, t))) continue;
    shown.add(plainOf(t));
    return t;
  }
  return null;
}

export type CoachInput = {
  text: string;
  ja?: boolean;
  /** 답한 질문 (자연스럽게 말하기가 질문에 맞게 · 바른 문장은 서버가 시제 · 주어 · 가리키는 말을 맞추는 맥락으로 써요 · 2026-12-09) */
  question?: string;
  /** AI 를 못 쓸 때 규칙 교정을 시작할 글 (화면이 이미 규칙으로 고친 판 · 서버로는 안 보내요) — 없으면 text */
  fallback?: string;
  /** 답을 쓸 수 없을 때(너무 짧음 · 다른 언어) 대신 보여 줄 본보기 */
  model?: string;
  keywords?: [string, string, string?, string?][];
  stepId?: string;
};

export type CoachResult = {
  /**
   * AI 가 문장 전체를 읽고 바른 문장을 정했는지 — true 면 fixed 가 null 이어도 '고칠 게 없음'이 답이에요.
   * 화면은 낱말 하나씩 보는 규칙 교정으로 되돌리지 않아요 (2026-12-09 사용자: 낱말 하나가 아니라 문장 전체 흐름을 봐요)
   */
  byAi: boolean;
  /** 바른 문장 — 고칠 게 없으면 null */
  fixed: string | null;
  /** 바른 문장 고친 이유 */
  why: string[];
  /** 자연스럽게 말하기 — 이미 보여 줬거나 바른 문장 · 내 답과 같으면 null */
  better: string | null;
};

/**
 * 바른 문장 → 자연스럽게 말하기를 AI 로 (두 번 불러요: fix → better). 실패해도 늘 결과를 돌려줘요 (api/ai 의 규칙 교정).
 * shown 을 주면 자연스럽게 말하기가 이미 보여 준 문장이면 빼고, 고른 문장은 적어 둬요.
 */
export async function coach(input: CoachInput, shown?: Shown): Promise<CoachResult> {
  const text = input.text.trim();
  const lang = input.ja ? { lang: 'ja' } : {};
  let fixed: string | null = null;
  let why: string[] = [];
  let byAi = false;
  try {
    // 내 말 그대로 + 질문을 보내요 (서버가 시제 · 주어 · 가리키는 말을 맞추는 맥락으로 써요 · 2026-12-09) · AI 를 못 쓰면 fallback(규칙 교정한 판)에서 규칙 교정을 이어 가요
    const f = await aiFix({ kind: 'fix', text, question: input.question, fallback: input.fallback, stepId: input.stepId, ...lang });
    byAi = f.byAi === true;
    const t = f.fixed?.trim();
    if (t && !samePlain(t, text)) {
      fixed = t;
      why = f.why ?? [];
    }
  } catch {
    // 규칙 교정으로 이어 가요 (api/ai 가 이미 잡아요)
  }
  const from = fixed ?? text;
  let better: string | null = null;
  try {
    const b = await aiBetter({ kind: 'better', text: from, question: input.question ?? '', keywords: input.keywords ?? [], model: input.model, stepId: input.stepId, ...lang });
    const t = b.better?.trim();
    if (t && !samePlain(t, from) && !samePlain(t, text) && !(shown?.has(plainOf(t)) ?? false)) better = t;
  } catch {
    // 자연스럽게 말하기는 화면이 모범 답으로 채워요
  }
  if (better) shown?.add(plainOf(better));
  return { byAi, fixed, why, better };
}
