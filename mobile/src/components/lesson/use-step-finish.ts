import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';

import { buildWhere, type CelebrateResult } from '@/components/lesson/celebrate';
import { stopSay } from '@/components/lesson/voice';
import { lessonBase } from '@/components/library/open-step';
import { nextStepAfter, STAGE_KO, type AnyStepDef } from '@/data/lessons';
import { JA_LEVELS } from '@/data/ja/levels';
import { stepTitleAt, unitChipAt } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { awardPoints, deviceRewards, rewardMark, sparksSince } from '@/state/ledger';
import { DAILY_GOAL, getBest, getTodayDone, isDone, markDone, setBest, stepKey } from '@/state/progress';
import { focusHomeUnit } from '@/state/home-map-focus';
import { lessonQuestTitle, shareQuest } from '@/state/quest-share';

export type StepScore = { right: number; total: number; timed?: number; fast?: number };

/** 영어 · 일본어 교재 전부 (레벨 코드가 겹치지 않아요) */
const ALL_LEVELS = [...STUDY_LEVELS, ...JA_LEVELS];

/**
 * 같은 레벨 교재의 다음 '열린' 과 번호 — 콘텐츠가 든 과(data)만 · 없으면 undefined.
 * 아직 콘텐츠가 없는 과('준비 중' 화면)로 보내지 않아요 (Lv.0 2과를 끝내면 3과 빈 화면으로 가던 문제 · 2026-12-02)
 */
const nextUnitNo = (lv: number, unit: number) => ALL_LEVELS.find((x) => x.lv === lv)?.lessons.find((l) => l.no > unit && !!l.data)?.no;

/** 같은 레벨 교재의 다음 '열린' 과 화면 주소 (/unit/레벨-과) — 없으면 null (→ 연 곳으로) */
export function nextUnitHref(lv: number, unit: number) {
  const no = nextUnitNo(lv, unit);
  return no != null ? `/unit/${lv}-${no}` : null;
}

/** 레슨을 연 곳: 홈 스터디 맵에서 열었으면 'home' (레슨 주소 ?from=home), 아니면 라이브러리 */
export type LessonFrom = 'home' | 'library';
export const useLessonFrom = (): LessonFrom => (useLocalSearchParams<{ from?: string }>().from === 'home' ? 'home' : 'library');
/** 다음 단계 주소에도 연 곳을 이어 붙여요 ('&from=home') */
export const fromQuery = (from: LessonFrom) => (from === 'home' ? '&from=home' : '');

/** 완료 화면 집 아이콘: 레슨을 연 곳으로 (홈 맵에서 열었으면 홈, 아니면 라이브러리) */
export function finishHome(from: LessonFrom) {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(from === 'home' ? '/home' : '/library');
}

/** [다음 과 보기]: 홈 맵에서 열었으면 홈으로 돌아가 맵이 다음 과로 넘어가요 · 아니면 다음 과 화면 (마지막 과면 연 곳으로) */
export function finishNextUnit(from: LessonFrom, lv: number, unit: number) {
  const no = nextUnitNo(lv, unit);
  if (no == null) return finishHome(from);
  if (from === 'home') {
    finishHome('home');
    // 레슨 화면이 내려간 뒤에 (잠긴 과면 잠김 안내가 홈 위에 떠요)
    setTimeout(() => focusHomeUnit({ lv, unit: no }), 300);
    return;
  }
  router.replace(`/unit/${lv}-${no}` as Href);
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
 * [이어서 하기]는 다음 단계, 집 아이콘은 레슨을 연 곳으로 (홈 맵 → 홈 · 그 밖 → 라이브러리).
 */
export function useStepFinish<S extends AnyStepDef>(lv: number, unit: number, step: S, defs: readonly S[]) {
  const [cel, setCel] = useState<null | { result: CelebrateResult; next: S | null }>(null);
  const base = lessonBase(lv);
  const from = useLessonFrom();
  /** 단계 이름 — 홈 맵 · 과 화면과 같은 규칙 ('Word Bank 퀴즈' · 교재 활동 이름) */
  const nameOf = (s: { id: string; t: string }) => stepTitleAt(lv, unit, s);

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
    const points = deviceRewards() ? (first ? step.xp : 0) + gain : 0;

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
        title: sessionDone ? `${unitChipAt(lv, unit)} 완료!` : stageDone ? `${STAGE_KO[step.stage]} 완료!` : `${step.t} 완료!`, // 축하 제목은 단계 이름으로 — 활동 이름(순간동사와 계속동사의 차이)은 길어서 두 줄로 넘쳤어요 (사용자 결정 2026-12-03)
        color: ALL_LEVELS.find((L) => L.lv === lv)?.c,
        lv,
        sub: !sessionDone && stageDone && next ? `다음은 ${STAGE_KO[next.stage]} · ${nameOf(next)}` : undefined,
        big: stageDone || unitDone,
        unitComplete: sessionDone,
        tier: sessionDone ? 'session' : stageDone || unitDone ? 'zone' : 'step',
        zone: step.stage,
        nextPoints: deviceRewards() ? next?.xp : undefined,
        where: buildWhere(defs, done, step.id, nameOf(step)),
        // 구역 완료 장면도 그 과 자리에서
        ...(unitDone || stageDone ? unitCourse(lv, unit) : undefined),
      },
    });
  };

  const goHome = () => {
    setCel(null);
    finishHome(from);
  };
  const goNext = cel?.next
    ? () => {
        const id = cel.next?.id;
        setCel(null);
        if (id) router.replace({ pathname: `${base}/[step]` as '/lesson/[step]', params: { step: id, lv: String(lv), unit: String(unit), ...(from === 'home' ? { from } : null) } });
      }
    : undefined;

  // 과를 다 끝냈으면 [다음 과 보기] → 홈 맵에서 열었으면 홈 맵의 다음 과, 아니면 다음 과 화면
  const goNextUnit = cel && !cel.next
    ? () => {
        setCel(null);
        finishNextUnit(from, lv, unit);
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
