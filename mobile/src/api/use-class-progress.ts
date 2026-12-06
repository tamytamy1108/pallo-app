/**
 * 내 반 진도 훅 — 서버 GET /me/week-lessons 를 앱 레벨 코드(영어 0 ~ 4 · 일본어 10 ~ 14, data/ja/levels JA_LV)로 찾게 해 줘요.
 * 계산은 서버가 다 해요: 이번 주 과 · 주차 · 날짜별 과 · 휴무. 여기서는 언어 코드 → 레벨 코드로 고르기만 해요.
 * - 대표 줄 = 서버가 준 첫 줄 (최근 가입 멤버십 지점). 같은 언어가 여러 지점에 있으면 앞 줄 것을 써요
 * - 멤버십이 없거나 · 프리토킹(Lv.3 · 4) · 지점이 진도를 안 정했으면 그 레벨 진도는 null (화면은 빈 안내)
 */
import { useQuery } from '@tanstack/react-query';

import { JA_LV } from '@/data/ja/levels';

import type { ClassProgress, ClassProgressBranch, ClassProgressLevel } from './class-progress';
import { classProgressQuery } from './queries';

/** 학습 언어 마스터데이터 코드 → 앱 레벨 코드의 시작 (Lv.0) */
const LANG_BASE: Record<string, number> = { ENGLISH: 0, JAPANESE: JA_LV['0'] };

export type ClassProgressView = {
  /** 내 교재 레벨 코드 (대표 줄의 내 레벨) — 반 진도가 없으면 null */
  myLv: number | null;
  /** 앱 레벨 코드의 반 진도 — 없으면 null */
  levelOf: (lv: number) => ClassProgressLevel | null;
  /** 앱 레벨 코드의 이번 주 과 (A과 · B과) — 없으면 빈 목록 */
  weekOf: (lv: number) => number[];
};

const codeOf = (b: ClassProgressBranch) => LANG_BASE[b.languageCode];

export function toClassProgressView(p: ClassProgress): ClassProgressView {
  const byLv = new Map<number, ClassProgressLevel>();
  for (const b of p.branches) {
    const base = codeOf(b);
    if (base == null) continue;
    for (const l of b.levels) if (!byLv.has(base + l.level)) byLv.set(base + l.level, l);
  }
  const first = p.branches.find((b) => codeOf(b) != null);
  return {
    myLv: first ? codeOf(first) + first.myLevel : null,
    levelOf: (lv) => byLv.get(lv) ?? null,
    weekOf: (lv) => byLv.get(lv)?.weekLessons ?? [],
  };
}

const EMPTY = toClassProgressView({ branches: [] });

export function useClassProgress() {
  const q = useQuery({ ...classProgressQuery(), select: toClassProgressView });
  return { view: q.data ?? EMPTY, isPending: q.isPending, isError: q.isError, refetch: q.refetch };
}
