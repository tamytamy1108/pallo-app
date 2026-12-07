/**
 * 홈 라운지 미리보기 (api/home fetchLoungeHighlights · GET /lounge/highlights) — 서버 카드를 슬라이드 카드 모양(data/home LoungeHighlight)으로 바꿔요.
 * 무엇을 몇 장 · 어떤 순서로 보여 줄지는 서버가 정해요 (커뮤니티 인기 글 2 · 인기 챌린지 1 · 모집 중 번개 2, 번갈아). 앱은 받은 순서 그대로.
 */
import { useQuery } from '@tanstack/react-query';

import { Colors } from '@/constants/theme';
import type { LoungeHighlight, Poster } from '@/data/home';
import { agoLabel } from '@/lib/when';

import type { LoungeChannel, LoungeHighlightItem } from './home';
import { loungeHighlightsQuery } from './queries';

const CHANNEL: Record<LoungeChannel, { label: string; color: string; href: (id: string) => string }> = {
  COMMUNITY: { label: '커뮤니티', color: Colors.rosePink, href: (id) => `/post/${encodeURIComponent(id)}` },
  CHALLENGE: { label: '챌린지', color: Colors.yellow, href: (id) => `/challenge/${encodeURIComponent(id)}` },
  HANGOUT: { label: '번개', color: Colors.sky, href: (id) => `/meet/${encodeURIComponent(id)}` },
};

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** 'YYYY-MM-DD' · 'HH:mm(:ss)' → 날짜 칸 (요일은 날짜만으로 — 기기 시간대와 상관없이) */
function meetParts(date: string, time: string | null) {
  const [y, m, d] = date.split('-').map(Number);
  const wd = WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const hm = time ? time.slice(0, 5) : '';
  return { m, d, wd, hm, mon: MONTH[m - 1] };
}

/** 사진이 없을 때 채널별 포스터 */
function posterOf(it: LoungeHighlightItem): Poster {
  if (it.imagePath) return { kind: 'photo', uri: it.imagePath };
  if (it.channel === 'HANGOUT' && it.meetDate) {
    const p = meetParts(it.meetDate, it.meetTime);
    return { kind: 'date', day: String(p.d), sub: `${p.mon} · ${p.wd}${p.hm ? ` ${p.hm}` : ''}`, bg: ['#C2416B', '#493087'] };
  }
  if (it.channel === 'CHALLENGE') return { kind: 'quote', text: it.text, bg: ['#7FB6E6', '#493087'] };
  return { kind: 'kicker', text: it.branchName ? `${it.branchName} · 라운지` : '라운지', bg: ['#D0798E', '#493087'] };
}

/** 카드 위 작은 글: 글은 '10분 전' · 번개는 '12.14 (일) 20:00' · 챌린지는 '128명 참여 중' */
function timeOf(it: LoungeHighlightItem, now: number): string {
  if (it.channel === 'COMMUNITY' && it.createdAt) return agoLabel(Date.parse(it.createdAt), now);
  if (it.channel === 'HANGOUT' && it.meetDate) {
    const p = meetParts(it.meetDate, it.meetTime);
    return `${p.m}.${p.d} (${p.wd})${p.hm ? ` ${p.hm}` : ''}`;
  }
  return it.participantCount !== null ? `${it.participantCount}명 참여 중` : '';
}

/** 서버 카드 → 슬라이드 카드 */
export function toLoungeHighlight(it: LoungeHighlightItem, now = Date.now()): LoungeHighlight {
  const ch = CHANNEL[it.channel];
  return {
    id: `${it.channel}:${it.id}`,
    channel: ch.label,
    channelColor: ch.color,
    whoCode: it.whoCode,
    who: it.whoName ?? it.tag ?? ch.label,
    time: timeOf(it, now),
    branch: it.branchName ?? '',
    langs: [],
    text: it.text,
    likes: it.likeCount,
    photos: it.photoCount,
    poster: posterOf(it),
    href: ch.href(it.id),
  };
}

export const toLoungeHighlights = (items: LoungeHighlightItem[]) => {
  const now = Date.now();
  // 모르는 채널(서버가 새로 더한 값) 한 줄 때문에 홈 라운지 줄 전체가 비지 않게 그 줄만 빼요 (2026-12-07 점검)
  return items.filter((it) => it.channel in CHANNEL).map((it) => toLoungeHighlight(it, now));
};

/** 미리보기 카드들 — 받기 전 · 실패면 data 없음 */
export function useLoungeHighlights() {
  return useQuery({ ...loungeHighlightsQuery(), select: toLoungeHighlights });
}
