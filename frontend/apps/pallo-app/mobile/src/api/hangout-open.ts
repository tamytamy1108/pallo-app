/**
 * 번개 열기 (백엔드 /app/api/v2 — MobileHangoutOpenV2Controller) + 포스터 사진 업로드(`/uploads/images/hangout-photo`).
 * - `GET /hangouts/creatable-branches` — 열 수 있는 지점 (내 활성 멤버십 지점만)
 * - `POST /uploads/images/hangout-photo` — 포스터 한 장 (multipart file) → { path }. 보내기 전에 한 장씩 올려 path 만 넘겨요
 * - `POST /hangouts` — 번개 열기 (201, 만든 번개 v2 상세). 지역은 장소 주소에서 서버가 뽑아요 (앱이 보내지 않아요).
 *   끝 시간 · 상세 주소 · 포스터 · 카드도 같이 저장돼요. 정원 무관은 -1. 활성 멤버십이 없는 지점 · 개설 권한 없음은 403.
 *
 * 가짜 서버는 지금처럼 기기 상태(meet-store addMyMeet)에 남겨요.
 * 화면 컴포넌트는 불러오지 않아요 (jest 가 깨지지 않게).
 */
import { Platform } from 'react-native';

import { addMyMeet } from '@/components/meet/meet-store';
import type { Meet } from '@/data/meet';

import { http } from './client';
import type { HangoutCardValue } from './hangout-fields';
import type { HangoutDetail } from './meet-lounge';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 열 수 있는 지점 — 백엔드 MobileBranchResponse */
export type CreatableBranch = { code: string; name: string };

/** 백엔드 MobileHangoutV2CreateRequest */
export type HangoutOpenBody = {
  branchCode: string;
  title: string;
  description?: string | null;
  /** 'YYYY-MM-DD' */
  meetDate: string;
  /** 'HH:mm' */
  meetTime: string;
  /** 'HH:mm' · 자정까지면 '00:00' */
  meetEndTime: string | null;
  placeName: string;
  placeAddress: string;
  /** 직접 적은 상세 주소 (호스트 · 확정 참여자에게만 보여요) */
  placeDetail: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** 호스트 포함 정원 2~20 · -1 = 무관 */
  maxCapacity: number;
  /** 올린 포스터 path (0번 대표, 최대 10장) */
  photoPaths: string[];
  card: HangoutCardValue | null;
};

/** 열고 나서 화면이 쓰는 것 — 만든 번개 id · 서버가 뽑은 지역 코드(못 뽑으면 null) */
export type OpenedHangout = { id: string; region: string | null; detail: HangoutDetail | null };

/** GET /hangouts/creatable-branches */
export function fetchCreatableBranches({ signal }: Opts = {}): Promise<CreatableBranch[]> {
  return http.get('/hangouts/creatable-branches', { signal });
}

/**
 * POST /uploads/images/hangout-photo — 고른 사진(기기 uri) 한 장을 올리고 서버 path 를 돌려줘요.
 * 폰은 { uri, name, type } 를 그대로 FormData 에 넣고, 웹은 uri(blob:) 를 Blob 으로 읽어 넣어요.
 */
export async function uploadHangoutPhoto(uri: string): Promise<string> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, `hangout.${blob.type === 'image/png' ? 'png' : 'jpg'}`);
  } else {
    const png = uri.toLowerCase().endsWith('.png');
    // RN FormData 는 파일을 { uri, name, type } 로 받아요 (DOM 타입에는 없는 모양이라 넓혀 넣어요)
    form.append('file', { uri, name: png ? 'hangout.png' : 'hangout.jpg', type: png ? 'image/png' : 'image/jpeg' } as unknown as Blob);
  }
  const res = await http.post<{ path: string }>('/uploads/images/hangout-photo', form);
  return res.path;
}

/** POST /hangouts — 번개 열기 */
export async function openHangout(body: HangoutOpenBody): Promise<OpenedHangout> {
  const d = await http.post<HangoutDetail>('/hangouts', body);
  return { id: d.id, region: d.region, detail: d };
}

/** 가짜 서버: 기기에 내가 연 번개로 남겨요 (지도 · 번개 줄은 meet-store 로 다시 그려요) */
export function openHangoutMock(draft: Meet, regionCode: string | null): Promise<OpenedHangout> {
  return mock('hangoutOpen', () => {
    addMyMeet(draft);
    return { id: draft.id, region: regionCode, detail: null };
  });
}
