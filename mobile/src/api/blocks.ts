/**
 * 멤버 차단 — 백엔드 MobileMemberBlockV2Controller · MobileMyBlockV2Controller.
 *   PUT · DELETE /members/{code}/block     차단 · 해제 (둘 다 멱등, 204 · 자기 자신 400 · 없는 code 404). 차단 본문 { reason } 은 선택
 *   GET /me/blocks?cursor=&limit=          내가 차단한 멤버 한 쪽 (최근 차단이 앞) + total
 * 차단하면 서로(내가 막은 사람 · 나를 막은 사람)의 글 · 댓글 · 챌린지 인증 · 동아리 게시판 · 채팅 · 팔로우 추천을 서버가 빼서 줘요.
 * 상대에게는 알려지지 않아요.
 *
 * 가짜 서버는 기기 안 목록으로 같은 모양을 만들어요 — code 자리에 이름 (팔로우 가짜 서버와 같아요).
 */
import { createStore } from '@/lib/store';

import { http, type Page } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 차단한 멤버 한 줄 (백엔드 BlockedMemberV2Response) */
export type BlockedMember = {
  code: string;
  displayName: string;
  /** 서버 합성 아바타 얼굴 이미지 주소 — 없으면 null 이라 이름으로 지은 얼굴 */
  avatarPath: string | null;
};

/** 차단 목록 한 쪽 (백엔드 BlockPageV2Response) */
export type BlockPage = Page<BlockedMember> & { total: number };

/** 가짜 서버의 차단 목록 (예전 기기 저장 키 'blocks' 는 이름만 담겨 있어서 새 키로) */
const mockBlocks = createStore<BlockedMember[]>([], { persist: { key: 'blocks-v2' } });

/** 내가 차단한 멤버 한 쪽 */
export function fetchBlocks({ cursor, limit }: { cursor?: string | null; limit?: number }, { signal }: Opts = {}): Promise<BlockPage> {
  if (apiConfig.useMock) return mock('blocks', () => ({ items: mockBlocks.get(), nextCursor: null, total: mockBlocks.get().length }));
  return http.get('/me/blocks', { query: { cursor: cursor ?? undefined, limit }, signal });
}

/** 차단(on=true · 이유는 선택) · 해제(on=false) — 멱등 */
export function setBlocked(member: { code: string; name: string }, on: boolean, reason?: string | null): Promise<void> {
  if (apiConfig.useMock) {
    return mock('block', () => {
      mockBlocks.set((s) => {
        const rest = s.filter((m) => m.code !== member.code);
        return on ? [{ code: member.code, displayName: member.name, avatarPath: null }, ...rest] : rest;
      });
    });
  }
  const path = `/members/${encodeURIComponent(member.code)}/block`;
  return on ? http.put<void>(path, { reason: reason ?? null }) : http.delete<void>(path);
}

/** 가짜 서버: 차단한 멤버 code — 가짜 커뮤니티 피드도 실서버처럼 그 사람 글을 빼요 (api/use-community) */
export const mockBlockedCodes = () => mockBlocks.get().map((m) => m.code);

/** 가짜 서버에 차단을 미리 넣어 두기 (스토리북 · 테스트 준비용) — 이름이 code 자리에 들어가요 */
export function seedMockBlock(name: string) {
  mockBlocks.set((s) => (s.some((m) => m.code === name) ? s : [...s, { code: name, displayName: name, avatarPath: null }]));
}
