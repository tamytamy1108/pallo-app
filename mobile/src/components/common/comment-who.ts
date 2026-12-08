import { getMe } from '@/state/me';

import type { Comment } from './comments-sheet';

/**
 * 댓글 얼굴을 누르면 열 프로필 — 내 댓글은 마이(내 이름), 남의 댓글은 회원 code (없으면 이름 · 가짜 서버).
 * 실서버 프로필(GET /members/{code}/profile)은 code 로만 찾아요 — 닉네임으로 열면 못 불러와요 (점검 2026-12-09)
 */
export const whoOf = (x: Comment, mine: boolean) => (mine ? getMe().name : (x.authorCode ?? x.author));
