import { router, type Href } from 'expo-router';
import { useState } from 'react';

import { buildWhere, type CelebrateResult } from '@/components/lesson/celebrate';
import { stopSay } from '@/components/lesson/voice';
import { lessonBase } from '@/components/library/open-step';
import { nextStepAfter, STAGE_KO, type AnyStepDef } from '@/data/lessons';
import { JA_LEVELS } from '@/data/ja/levels';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { awardPoints, rewardMark, sparksSince } from '@/state/ledger';
import { DAILY_GOAL, getBest, getTodayDone, isDone, markDone, setBest, stepKey } from '@/state/progress';
import { lessonQuestTitle, shareQuest } from '@/state/quest-share';

export type StepScore = { right: number; total: number; timed?: number; fast?: number };

/** 영어 · 일본어 교재 전부 (레벨 코드가 겹치지 않아요) */
const ALL_LEVELS = [...STUDY_LEVELS, ...JA_LEVELS];

/** 같은 레벨 교재의 다음 '열린' 과 화면 주소 (/unit/레벨-과) — 콘텐츠가 든 과(data)만 · 없으면 null (→ 라이브러리) */
export function nextUnitHref(lv: number, unit: number) {
  const L = ALL_LEVELS.find((x) => x.lv === lv);
  // 아직 콘텐츠가 없는 과('준비 중' 화면)로 보내지 않아요 (Lv.0 2과를 끝내면 3과 빈 화면으로 가던 문제 · 2026-12-02)
  const nx = L?.lessons.find((l) => l.no > unit && !!l.data);
  return nx ? `/unit/${lv}-${nx.no}` : null;
}

/** 이 과가 그 레벨 교재에서 몇 번째 과인지 (1부터 · 과 번호 101 처럼 띄엄띄엄이어도 목록 순서로) · 과 수 — 회차 완료 장면 진도 */
export function unitCourse(lv: number, unit: number): { courseNo: number; courseTotal: number } | undefined {
  const lessons = ALL_LEVELS.find((x) => x.lv === lv)?.lessons ?? [];
  const at = lessons.findIndex((l) => l.no === unit);
  return at >= 0 ? { courseNo: at + 1, courseTotal: lessons.length } : undefined;
}

/**
 * 이 단계를 끝내면 구역(예습 · 본학습 · 복습)이 다 끝나나요? — 같은 구역의 다른 단계를 이미 다 끝냈으면 true.
 * 버튼 규칙: 단계 마지막 문제의 버튼은 구역이 끝나면 [완료하기], 아니면 [다음] (레벨 0~4 같아요).
 */
export function zoneEndOf(lv: number, unit: number, step: { id: string; stage: string }, defs: readonly { id: string; stage: string }[]) {
  return defs.filter((s) => s.stage === step.stage && s.id !== step.id).every((s) => isDone(stepKey(lv, unit, s.id)));
}

/**
 * 단계를 끝냈을 때 (프로토타입 finishStep): 완료 기록 → 포인트(처음 끝낼 때만 +5 / +10 / +15, 더 빨리 풀면 그 차이만큼 보너스)
 * → 이번 주 포인트 · 오늘 목표 → 축하 화면. defs = 그 레벨의 단계 목록 (Lv.1 · 2 STEP_DEFS · Lv.0 STEP0_DEFS).
 * [이어서 하기]는 다음 단계, 집 아이콘은 라이브러리로.
 */
export function useStepFinish<S extends AnyStepDef>(lv: number, unit: number, step: S, defs: readonly S[]) {
  const [cel, setCel] = useState<null | { result: CelebrateResult; next: S | null }>(null);
  const base = lessonBase(lv);

  const finish = (score: StepScore | null) => {
    stopSay();
    const key = stepKey(lv, unit, step.id);
    const mark = rewardMark();
    const first = markDone(key);
    // 시간 안에 맞힌 비율만큼 보너스 · 지난번보다 빨리 풀면 그 차이만큼 더
    const speed = score?.timed ? Math.round(step.xp * 0.5 * ((score.fast ?? 0) / score.timed)) : 0;
    const bestK = `${key}:best`;
    const gain = Math.max(0, speed - (getBest(bestK) ?? 0));
    if (gain) setBest(bestK, speed);
    if (first) awardPoints(`step:${key}`, 'step', step.xp);
    // 처음 끝낸 단계면 팔로워에게 '퀘스트 성공' (회원 · 설정 켜짐 · 한 번만 — state/quest-share)
    if (first) shareQuest({ key, title: lessonQuestTitle(lv, unit, step.stage), href: `${base}/${step.id}?lv=${lv}&unit=${unit}` });
    if (gain) awardPoints(`speed:${key}:${speed}`, 'speed', gain);
    const points = (first ? step.xp : 0) + gain;

    const done = (id: string) => isDone(stepKey(lv, unit, id));
    const next = nextStepAfter(step, done, defs);
    const stage = defs.filter((s) => s.stage === step.stage);
    // 구역 · 과 완료 장면: 처음 다 끝냈을 때, 또는 다시 하더라도 그 구역(과)의 마지막 단계를 끝냈을 때 (다시 해도 장면을 볼 수 있게)
    const stageDone = stage.every((s) => done(s.id)) && (first || stage[stage.length - 1]?.id === step.id);
    const unitDone = defs.every((s) => done(s.id)) && (first || defs[defs.length - 1]?.id === step.id);
    // 회차(과) 완료 축하는 복습 단계로 끝냈을 때만 — 예습 · 본학습으로 마지막을 채우면 그 구역 완료 축하 (사용자 결정 2026-12-01)
    const sessionDone = unitDone && step.stage === 'post';
    setCel({
      next,
      result: {
        correct: score?.right ?? 0,
        total: score?.total ?? 0,
        points,
        goalDone: Math.min(getTodayDone(), DAILY_GOAL),
        goalTotal: DAILY_GOAL,
        sparks: sparksSince(mark),
        timed: score?.timed,
        fast: score?.fast,
        title: sessionDone ? `${unit}과 완료!` : stageDone ? `${STAGE_KO[step.stage]} 완료!` : `${step.t} 완료!`,
        color: ALL_LEVELS.find((L) => L.lv === lv)?.c,
        lv,
        sub: !sessionDone && stageDone && next ? `다음은 ${STAGE_KO[next.stage]} · ${next.t}` : undefined,
        big: stageDone || unitDone,
        unitComplete: sessionDone,
        tier: sessionDone ? 'session' : stageDone || unitDone ? 'zone' : 'step',
        zone: step.stage,
        nextPoints: next?.xp,
        where: buildWhere(defs, done, step.id, step.t),
        // 구역 완료 장면도 그 과 자리에서
        ...(unitDone || stageDone ? unitCourse(lv, unit) : undefined),
      },
    });
  };

  const goHome = () => {
    setCel(null);
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/library');
  };
  const goNext = cel?.next
    ? () => {
        const id = cel.next?.id;
        setCel(null);
        if (id) router.replace({ pathname: `${base}/[step]` as '/lesson/[step]', params: { step: id, lv: String(lv), unit: String(unit) } });
      }
    : undefined;

  // 과를 다 끝냈으면 [다음 과 보기] → 다음 과 화면 (없으면 라이브러리)
  const goNextUnit = cel && !cel.next
    ? () => {
        setCel(null);
        const href = nextUnitHref(lv, unit);
        if (href) router.replace(href as Href);
        else goHome();
      }
    : undefined;

  return { finish, cel, goHome, goNext, goNextUnit };
}

/** 학습 화면 닫기: 앞 화면이 있으면 그리로, 주소로 바로 들어왔으면 홈으로 */
export const leaveLesson = () => {
  stopSay();
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};
