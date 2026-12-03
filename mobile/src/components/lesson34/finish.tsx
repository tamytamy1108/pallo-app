import { router, type Href } from 'expo-router';
import { useState } from 'react';

import { buildWhere, Celebrate, type CelebrateResult } from '@/components/lesson/celebrate';
import { finishHome, finishNextUnit, fromQuery, unitCourse, useLessonFrom } from '@/components/lesson/use-step-finish';
import { leaveToLibrary } from '@/components/library/library-state';
import { unitChipAt } from '@/data/library';
import { STAGE_KO } from '@/data/lessons';
import { showToast } from '@/components/ui/toast';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { findStep34, type Stage, type Step34 } from '@/data/lessons34';
import { sfx } from '@/lib/feedback';
import { awardPoints, deviceRewards, rewardMark, sparksSince } from '@/state/ledger';
import { clearPos, DAILY_GOAL, getTodayDone, isDone, markDone, stepKey } from '@/state/progress';
import { setNoListen, useLearnPrefs } from '@/state/learn-prefs';

import { dropRun } from './store';
import { lessonQuestTitle, shareQuest } from '@/state/quest-share';
import { stopSpeaking } from '@/lib/tts';

/** resume: 앞 화면 팝업에서 이미 '이어서 하기'를 골랐으면 'resume' (다시 묻지 않아요) */
/** phrases: 이 회차의 좋은 표현 (모범 답 노랑 형광펜 · data/lessons34 goodPhrases34) */
export type StepCtx = { lv: 3 | 4; unit: number; step: Step34 & { stage: Stage }; source: string; resume?: 'resume' | 'restart'; phrases?: string[] };

export const lesson34Href = (lv: number, unit: number, id: string) => `/lesson34/${id}?lv=${lv}&unit=${unit}` as const;

/** 레슨 닫기: 앞 화면이 있으면 그리로, 주소로 바로 들어왔으면 라이브러리로 */
export const leave34 = () => leaveToLibrary({ sitMode: false });

/** 소리 끄기 (위 줄 스피커 하나 · 15분) */
export function useSoundToggle() {
  const { noListen } = useLearnPrefs();
  const toggle = () => {
    stopSpeaking();
    setNoListen(!noListen);
    sfx('toggle');
    showToast(!noListen ? '15분 동안 소리를 꺼요' : '소리를 다시 켰어요');
  };
  return { soundOff: noListen, toggleSound: toggle };
}

/**
 * 단계 끝내기 (프로토타입 finishStep): 처음 끝낼 때만 포인트 · 오늘 목표 → 완료(축하) 화면.
 * [이어서 하기]는 같은 회차의 다음 안 한 단계, 집 아이콘은 레슨을 연 곳으로 (홈 맵 → 홈 · 그 밖 → 라이브러리).
 */
export function useStepFinish(ctx: StepCtx) {
  const [res, setRes] = useState<CelebrateResult | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const from = useLessonFrom();
  const finish = (score?: { right: number; total: number } | null) => {
    const key = stepKey(ctx.lv, ctx.unit, ctx.step.id);
    const mark = rewardMark();
    const first = markDone(key);
    clearPos(key);
    dropRun(key);
    if (first) awardPoints(`step:${key}`, 'step', ctx.step.xp);
    // 처음 끝낸 단계면 팔로워에게 '퀘스트 성공' (state/quest-share)
    if (first) shareQuest({ key, title: lessonQuestTitle(ctx.lv, ctx.unit, ctx.step.stage), href: lesson34Href(ctx.lv, ctx.unit, ctx.step.id) });
    const found = findStep34(ctx.lv, ctx.step.id);
    const all = found?.all ?? [];
    const left = all.filter((s) => !isDone(stepKey(ctx.lv, ctx.unit, s.id)));
    // [이어서 하기]: 바로 다음 안 한 단계 (앞에 건너뛴 단계로 되돌아가지 않아요) — 뒤에 남은 게 없을 때만 앞에서
    const at = all.findIndex((s) => s.id === ctx.step.id);
    const nx = all.slice(at + 1).find((s) => !isDone(stepKey(ctx.lv, ctx.unit, s.id))) ?? left[0];
    setNext(nx ? nx.id : null);
    // 완료 등급: 회차를 다 끝냈으면 회차 완료, 이 구역(예습 · 본학습 · 복습)을 다 끝냈으면 구역 완료 (처음 끝낼 때만)
    // 구역 · 회차 완료 장면: 처음 다 끝냈을 때, 또는 다시 하더라도 그 구역(회차)의 마지막 단계를 끝냈을 때 (다시 해도 장면을 볼 수 있게)
    const zone = all.filter((s) => s.stage === ctx.step.stage);
    const unitDone0 = left.length === 0 && (first || all[all.length - 1]?.id === ctx.step.id);
    // 회차 완료 축하는 복습 단계로 끝냈을 때만 — 예습 · 본학습으로 마지막을 채우면 그 구역 완료 축하 (사용자 결정 2026-12-01)
    const unitDone = unitDone0 && ctx.step.stage === 'post';
    const stageDone = zone.every((s) => isDone(stepKey(ctx.lv, ctx.unit, s.id))) && (first || zone[zone.length - 1]?.id === ctx.step.id);
    setRes({
      correct: score?.right ?? 0,
      total: score?.total ?? 0,
      points: first && deviceRewards() ? ctx.step.xp : 0,
      goalDone: Math.min(getTodayDone(), DAILY_GOAL),
      goalTotal: DAILY_GOAL,
      sparks: sparksSince(mark),
      unitComplete: unitDone,
      tier: unitDone ? 'session' : stageDone || unitDone0 ? 'zone' : 'step',
      zone: ctx.step.stage,
      title: unitDone ? `${unitChipAt(ctx.lv, ctx.unit)} 완료!` : stageDone ? `${STAGE_KO[ctx.step.stage]} 완료!` : `${ctx.step.t} 완료!`,
      color: STUDY_LEVELS.find((L) => L.lv === ctx.lv)?.c,
      lv: ctx.lv,
      sub: !unitDone && stageDone && nx ? `다음은 ${STAGE_KO[nx.stage]} · ${nx.t}` : undefined,
      nextPoints: deviceRewards() ? nx?.xp : undefined,
      where: buildWhere(all, (id) => isDone(stepKey(ctx.lv, ctx.unit, id)), ctx.step.id, ctx.step.t),
      // 구역 완료 장면도 그 과 자리에서
      ...(unitDone || stageDone ? unitCourse(ctx.lv, ctx.unit) : undefined),
    });
  };
  const celebrate = res ? (
    <Celebrate
      visible
      result={res}
      onHome={() => finishHome(from)}
      onNext={next ? () => router.replace(`${lesson34Href(ctx.lv, ctx.unit, next)}${fromQuery(from)}` as Href) : undefined}
      onNextUnit={next ? undefined : () => finishNextUnit(from, ctx.lv, ctx.unit)}
    />
  ) : null;
  return { finish, celebrate, finished: res != null };
}
