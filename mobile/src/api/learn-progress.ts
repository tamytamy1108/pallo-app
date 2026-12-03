/**
 * 내 학습 진도 API — 백엔드 `MobileLearnProgressV2Controller` (`/app/api/v2/me/progress…`). 실서버만 불러요
 * (가짜 서버는 기기 가게 state/progress 가 곧 서버예요 — api/use-learn-progress-sync 가 잇지 않아요).
 * 교재 과는 (교재 id, 세트 번호) = 스터디 맵 과(칩) 하나, 단계는 앱 단계 id. 상황 장면은 장면 id('travel-1') + 단계 id.
 * 앱 진도 키('레벨:과:단계' · '맵:번호:단계' · 'scene:장면 id')로 바꾸는 일은 use-learn-progress-sync 가 해요.
 */
import { http } from './client';

type Opts = { signal?: AbortSignal };

/** 교재 과 = 교재의 퀴즈 세트 하나 (백엔드 LessonRefV2Response) */
export type LessonRef = { textbookId: string; language: string; level: number; textbookTitle: string; setNumber: number };
/** 백엔드 TodayGoalV2Response — date 는 서버(KST) 날짜 */
export type ServerTodayGoal = { date: string; done: number; goal: number; streak: number };
type StepRow = { stepId: string; doneAt: string | null; doneDate: string | null; pos: number | null; total: number | null };
export type TextbookStepRow = StepRow & { lesson: LessonRef };
export type SceneStepRow = StepRow & { sceneId: string };
/** 백엔드 LearnProgressV2Response */
export type LearnProgress = {
  steps: TextbookStepRow[];
  sceneSteps: SceneStepRow[];
  sceneStamps: string[];
  chests: LessonRef[];
  last: { lesson: LessonRef; stepId: string; at: string } | null;
  today: ServerTodayGoal;
};
export type StepCompleteResult = { first: boolean; today: ServerTodayGoal };
export type SkipTestCompleteResult = { completedSteps: string[]; today: ServerTodayGoal };
/** 서버에 보낼 교재 과 자리 */
export type LessonAt = { textbookId: string; setNumber: number };

const lessonPath = (at: LessonAt) => `/me/progress/textbooks/${encodeURIComponent(at.textbookId)}/sets/${at.setNumber}`;
const scenePath = (sceneId: string) => `/me/progress/scenes/${encodeURIComponent(sceneId)}`;

export const fetchLearnProgress = ({ signal }: Opts = {}) => http.get<LearnProgress>('/me/progress', { signal });

export const completeTextbookStep = (at: LessonAt, stepId: string) =>
  http.post<StepCompleteResult>(`${lessonPath(at)}/steps/${encodeURIComponent(stepId)}/complete`);

export const saveTextbookPosition = (at: LessonAt, stepId: string, pos: number | null, total?: number) =>
  http.put<void>(`${lessonPath(at)}/steps/${encodeURIComponent(stepId)}/position`, { pos, total: pos == null ? null : (total ?? null) });

export const openLessonChest = (at: LessonAt) => http.post<{ alreadyOpened: boolean }>(`${lessonPath(at)}/chest`);

export const saveLastStep = (at: LessonAt, stepId: string) => http.put<void>('/me/progress/last', { ...at, stepId });

export const completeSkipTest = (at: LessonAt, stage: 'pre' | 'main' | 'post', stepIds: string[]) =>
  http.post<SkipTestCompleteResult>('/me/progress/skip-test', { ...at, stage, stepIds });

export const completeSceneStep = (sceneId: string, stepId: string) =>
  http.post<StepCompleteResult>(`${scenePath(sceneId)}/steps/${encodeURIComponent(stepId)}/complete`);

export const saveScenePosition = (sceneId: string, stepId: string, pos: number | null, total?: number) =>
  http.put<void>(`${scenePath(sceneId)}/steps/${encodeURIComponent(stepId)}/position`, { pos, total: pos == null ? null : (total ?? null) });

export const stampScene = (sceneId: string) => http.put<void>(`${scenePath(sceneId)}/stamp`);
