/**
 * 이벤트 탭 훅 — 서버 이벤트(GET /events · /events/{id})를 이벤트 한 줄(EventItem) 모양으로.
 * 목록은 예시 이벤트(data/events)와 섞어 보여요 — 지점 · 본사 이벤트를 여는 API 가 생기면 예시는 빼요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { fromServer } from '@/components/event/event-model';

import { uploadEventPhoto } from './event-proposals';
import { createEvent, type EventCreateBody } from './events';
import { eventQuery, eventsQuery, queryKeys } from './queries';

/** 열린 이벤트 (오늘 이후) */
export function useServerEvents() {
  return useQuery({ ...eventsQuery(), select: (rows) => rows.map(fromServer) });
}

/** 이벤트 하나 — 예시 이벤트 id(e1 …)면 부르지 않아요 */
export function useServerEvent(id: string, enabled: boolean) {
  return useQuery({ ...eventQuery(id), enabled, select: fromServer });
}

export type OpenEventInput = {
  body: Omit<EventCreateBody, 'photoPaths'>;
  /** 고른 사진(기기 uri) — 화면 순서대로 올려요 (0번이 대표) */
  photoUris: string[];
  /** 가짜 서버가 남길 지점 · 분류 이름 */
  branchName: string;
  categoryLabel: string;
};

/** 지점 관리자가 이벤트 바로 열기 — 사진을 한 장씩 올린 뒤(순서 유지) POST /events, 열리면 이벤트 목록을 다시 받아요 */
export function useOpenEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, photoUris, branchName, categoryLabel }: OpenEventInput) => {
      const photoPaths: string[] = [];
      for (const uri of photoUris) photoPaths.push(await uploadEventPhoto(uri));
      return createEvent({ ...body, photoPaths }, { branchName, categoryLabel });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.events }),
  });
}
