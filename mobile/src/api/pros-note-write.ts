/**
 * PRO'S NOTE 아직 안 보낸 내 노트 (리더) — 노트 목록 위 '쓰는 중' 칸.
 *
 *   GET /me/pros-notes/drafts   아직 안 보낸 내 노트 (오늘 쓰는 중 + 수업이 끝났는데 못 보낸 것)
 *
 * 노트 쓰기 자체는 한 화면(/me/notes/write · api/pro-note-write)이 해요.
 * 백엔드: MobileProsNoteWriteV2Controller.
 */
import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';
import type { ProsNoteSummary } from './pros-notes';

/** 아직 안 보낸 내 노트 한 줄 (노트 목록 위 '쓰는 중' 칸) */
export type ProsNoteDraftRow = {
  id: string;
  sessionId: string;
  course: ProsNoteSummary['course'];
  questionCount: number;
  answeredCount: number;
  closed: boolean;
};

/** GET /me/pros-notes/drafts — 아직 안 보낸 내 노트 (수업 최근 순). 가짜 서버는 빈 목록 */
export function fetchProsNoteDrafts({ signal }: { signal?: AbortSignal } = {}): Promise<ProsNoteDraftRow[]> {
  if (apiConfig.useMock) return mock('prosNoteDrafts', () => []);
  return http.get('/me/pros-notes/drafts', { signal });
}
