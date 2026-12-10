/**
 * 학습 진도 동기화 (실서버만) — 기기 가게 state/progress · state/today-goal · state/chest 를 서버(api/learn-progress)와 이어요.
 * - GET /me/progress 를 받을 때마다 가게를 서버 값으로 갈아 끼워요 (끝낸 단계 · 멈춘 곳 · 마지막 단계 · 날짜별 오늘 목표 · 연 상자)
 * - 레슨 · 장면 화면이 부르는 markDone · savePos · setLastStep · markChestOpened · 건너뛰기 테스트 통과를 서버로 보내요
 *
 * 진도 키 ↔ 서버 자리 (2026-12-03 사용자 결정: 교재 단계는 실제 교재 · 퀴즈 세트로, 상황 맵은 앱 자산 id 로):
 * - 교재 '레벨:과:단계' ↔ (교재 id, 세트 번호, 단계 id). 과 → 세트는 스터디 맵(GET /study-map)과 같은 규칙 —
 *   레벨 0 ~ 2 는 과 번호 = 세트 번호, 3 · 4 는 교재 제목으로 앱 과를 찾아요 (api/use-study-map lessonFor). 영어만.
 *   스터디 맵에 없는 과 · 일본어 교재(레벨 10~)는 서버에 이을 수 없어 기기에만 남겨요
 * - 장면 단계 '맵 id:장면 번호:단계' ↔ (장면 id '맵 id-번호', 단계 id) · 장면 도장 'scene:장면 id' ↔ 장면 id
 *
 * 끝내기가 실패하면 가게가 되돌리고 여기서 경고 토스트로 알려요. 끝낸 뒤 서버 오늘 개수가 기기와 다르면 진도를 다시 받아요.
 * 기기에 쌓인 옛 기록은 서버로 올리지 않아요 — 기기 기록은 계정 구분이 없어 다른 계정 기록이 올라갈 수 있어요.
 * 로그인 · 가입을 마친 뒤 루트 레이아웃(LearnProgressSync)이 불러요. 가짜 서버는 잇지 않아요 (기기 기록 = 가짜 서버).
 */
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { showWarnToast } from '@/components/ui/toast';
import { isJaLevel } from '@/data/ja/levels';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { STAGES } from '@/data/mock';
import { chestKey, connectChestRemote, replaceChests } from '@/state/chest';
import { connectProgressRemote, getTodayDone, replaceProgress, sceneKey, stepKey, type LastStep, type ProgressTarget, type ServerProgress } from '@/state/progress';

import { apiConfig } from './config';
import { apiErrorMessage } from './errors';
import {
  completeSceneStep,
  completeSkipTest,
  completeTextbookStep,
  openLessonChest,
  saveLastStep,
  saveScenePosition,
  saveTextbookPosition,
  stampScene,
  type LearnProgress,
  type LessonAt,
  type LessonRef,
  type ServerTodayGoal,
} from './learn-progress';
import { learnProgressQuery, queryKeys, studyMapQuery } from './queries';
import { announceServerReward } from './server-rewards';
import { FIXED_BOOK_MAX_LEVEL, STUDY_MAP_LANGUAGE } from './study-map';
import { lessonFor } from './use-study-map';

/** 끝내기가 서버에 들어간 뒤 진도를 다시 받기까지 (잇달아 끝내면 한 번만) */
export const REFRESH_AFTER_SAVE_MS = 1500;

/** 서버 진도를 두는 가장 높은 레벨 (스터디 맵 레벨 0~4) */
const MAX_SYNC_LEVEL = 4;

/**
 * 기기에서 마지막으로 끝내기 · 도장 · 건너뛰기를 보낸 때 · 지금 서버로 가는 중인 개수 (앱 전체에 하나).
 * 받아 둔 진도가 이보다 옛날 것이거나 보내는 중이면 그 값으로 기기 진도를 갈아 끼우지 않아요 — 방금 끝낸 점이 잠깐 사라졌다 돌아오거나,
 * 다른 단계를 보내는 사이 받은 값이 그 단계를 지웠어요 (리뷰 2026-12-10). 보내기가 끝나면 다시 받아 맞춰요.
 */
let lastLocalSaveAt = 0;
let savesInFlight = 0;
/** 테스트에서만 */
export const resetProgressSyncForTest = () => {
  lastLocalSaveAt = 0;
  savesInFlight = 0;
};

/** 서버 교재 과 → 앱 레벨 · 과 번호. 이을 앱 과가 없으면 null */
export function appLessonOf(ref: LessonRef): { lv: number; unit: number } | null {
  if (ref.language !== STUDY_MAP_LANGUAGE || ref.level < 0 || ref.level > MAX_SYNC_LEVEL) return null;
  if (ref.level <= FIXED_BOOK_MAX_LEVEL) return { lv: ref.level, unit: ref.setNumber };
  const ls = lessonFor(
    STUDY_LEVELS.find((x) => x.lv === ref.level),
    { textbookTitle: ref.textbookTitle },
  );
  return ls ? { lv: ref.level, unit: ls.no } : null;
}

/** 앱 레벨 · 과 → 서버 교재 과 (스터디 맵 응답에서 찾아요). 서버에 없는 과 · 일본어면 null */
export async function lessonAtOf(queryClient: QueryClient, lv: number, unit: number): Promise<LessonAt | null> {
  if (isJaLevel(lv) || lv < 0 || lv > MAX_SYNC_LEVEL) return null;
  const map = await queryClient.fetchQuery(studyMapQuery(lv));
  const L = STUDY_LEVELS.find((x) => x.lv === lv);
  const u = map.units.find((x) => (lv <= FIXED_BOOK_MAX_LEVEL ? x.setNumber === unit : lessonFor(L, x)?.no === unit));
  return u ? { textbookId: u.textbookId, setNumber: u.setNumber } : null;
}

/** 장면 id 'ja-travel-2' → 장면 단계 키 'ja-travel:2:mis' (data/situation sceneStepKey 와 같은 모양) */
const sceneStepKeyOf = (sceneId: string, step: string) => {
  const cut = sceneId.lastIndexOf('-');
  return `${sceneId.slice(0, cut)}:${sceneId.slice(cut + 1)}:${step}`;
};
const ms = (iso: string) => new Date(iso).getTime();

/** GET /me/progress → 가게 모양 (앱 키) */
export function toServerProgress(p: LearnProgress): ServerProgress {
  const out: ServerProgress = { done: {}, doneDate: {}, pos: {}, posOf: {}, last: null };
  const put = (key: string, r: { doneAt: string | null; doneDate: string | null; pos: number | null; total: number | null }) => {
    if (r.doneAt) out.done[key] = ms(r.doneAt);
    if (r.doneDate) out.doneDate[key] = r.doneDate;
    if (r.pos != null) out.pos[key] = r.pos;
    if (r.pos != null && r.total != null) out.posOf[key] = r.total;
  };
  p.steps.forEach((r) => {
    const at = appLessonOf(r.lesson);
    if (at) put(stepKey(at.lv, at.unit, r.stepId), r);
  });
  p.sceneSteps.forEach((r) => put(sceneStepKeyOf(r.sceneId, r.stepId), r));
  // 도장 찍은 때는 서버에 따로 없어서 그 장면 단계를 마지막으로 끝낸 때로 (연속 학습 날짜가 기기 기록과 같게)
  p.sceneStamps.forEach((id) => {
    const times = p.sceneSteps.filter((r) => r.sceneId === id && r.doneAt).map((r) => ms(r.doneAt as string));
    out.done[sceneKey(id)] = times.length ? Math.max(...times) : 0;
  });
  if (p.last) {
    const at = appLessonOf(p.last.lesson);
    if (at) out.last = { lv: at.lv, unit: at.unit, step: p.last.stepId, at: ms(p.last.at) } satisfies LastStep;
  }
  return out;
}

export const chestKeysOf = (p: LearnProgress) =>
  p.chests.flatMap((ref) => {
    const at = appLessonOf(ref);
    return at ? [chestKey(at.lv, at.unit)] : [];
  });

export function useSyncLearnProgress() {
  const queryClient = useQueryClient();
  const enabled = !apiConfig.useMock;
  // 로그인 상태(api/session)가 /me 와 같이 미리 받아 둬서, 여기서는 보통 받아 둔 값을 바로 써요
  const { data, dataUpdatedAt } = useQuery({ ...learnProgressQuery(), enabled });

  useEffect(() => {
    if (!enabled || !data) return;
    // 옛 값이거나 보내는 중이면 갈아 끼우지 않아요 (보내기가 끝나면 다시 받아요)
    if (savesInFlight > 0 || dataUpdatedAt < lastLocalSaveAt) return;
    replaceProgress(toServerProgress(data));
    replaceChests(chestKeysOf(data));
  }, [enabled, data, dataUpdatedAt]);

  useEffect(() => {
    if (!enabled) return;
    const failed = (e: unknown) => showWarnToast(`학습 기록을 저장하지 못했어요 · ${apiErrorMessage(e)}`);
    // 서버 오늘 개수가 기기와 다르면(다른 기기에서 공부 · 자정) 다시 받아 맞춰요
    // 서버가 준 포인트 · 스파크(단계 포인트 · 오늘 목표 · 연속 학습)는 토스트로 알리고 잔액 · 랭킹을 다시 받아요
    const settle = (res: { today: ServerTodayGoal; points: number; sparks: number }) => {
      if (res.today.done !== getTodayDone()) void queryClient.invalidateQueries({ queryKey: queryKeys.learnProgress });
      announceServerReward(res);
    };
    // 끝내기 · 도장 · 건너뛰기가 서버에 들어가면 받아 둔 진도(GET /me/progress 캐시)를 낡은 걸로 표시해요 — 안 그러면 이 칸이 다시 붙을 때
    // (로그인 상태가 잠깐 바뀌거나 루트가 다시 그려질 때) 예전 캐시로 가게를 갈아 끼워 방금 끝낸 단계 점이 사라졌어요 (테스트 앱 2026-12-10).
    // 여러 단계를 잇달아 끝내도 한 번만 다시 받게 잠깐 모아요
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = undefined;
      void queryClient.invalidateQueries({ queryKey: queryKeys.learnProgress });
    };
    const saved = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refresh, REFRESH_AFTER_SAVE_MS);
    };
    const at = (lv: number, unit: number) => lessonAtOf(queryClient, lv, unit);
    const complete = async (t: ProgressTarget) => {
      lastLocalSaveAt = Date.now();
      savesInFlight += 1;
      try {
        return await send(t);
      } finally {
        savesInFlight -= 1;
        // 실패해도 다시 받아요 — 기기 값을 되돌린 뒤 서버 값과 맞추고, 막혀 있던 갈아 끼우기를 풀어요
        lastLocalSaveAt = Date.now();
        saved();
      }
    };
    const send = async (t: ProgressTarget) => {
      if (t.kind === 'stamp') {
        await stampScene(t.sceneId);
        return true;
      }
      if (t.kind === 'scene') {
        settle(await completeSceneStep(t.sceneId, t.step));
        return true;
      }
      const where = await at(t.lv, t.unit);
      if (!where) return false;
      settle(await completeTextbookStep(where, t.step));
      return true;
    };
    const offProgress = connectProgressRemote({
      complete,
      position: async (t, pos, total) => {
        if (t.kind === 'scene') {
          await saveScenePosition(t.sceneId, t.step, pos, total);
          return true;
        }
        const where = await at(t.lv, t.unit);
        if (!where) return false;
        await saveTextbookPosition(where, t.step, pos, total);
        return true;
      },
      last: async (lv, unit, step) => {
        const where = await at(lv, unit);
        if (!where) return false;
        await saveLastStep(where, step);
        return true;
      },
      skip: async (lv, unit, stage, steps) => {
        const where = await at(lv, unit);
        if (!where) return false;
        settle(await completeSkipTest(where, STAGES[stage]?.key ?? 'post', steps));
        saved();
        return true;
      },
      failed,
    });
    const offChest = connectChestRemote({
      open: async (lv, unit) => {
        const where = await at(lv, unit);
        if (!where) return false;
        await openLessonChest(where);
        return true;
      },
      failed,
    });
    return () => {
      // 기다리던 다시 받기는 바로 — 캐시를 낡은 걸로 표시해 두면 다시 붙을 때 예전 값 대신 새로 받아요
      if (refreshTimer) refresh();
      offProgress();
      offChest();
    };
  }, [enabled, queryClient]);
}

/** 루트 레이아웃에 두는 빈 칸 — 화면 없이 학습 진도만 맞춰요 */
export function LearnProgressSync() {
  useSyncLearnProgress();
  return null;
}
