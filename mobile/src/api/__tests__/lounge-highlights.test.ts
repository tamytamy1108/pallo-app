/**
 * 홈 라운지 미리보기 서버 카드 → 슬라이드 카드 (api/use-lounge-highlights toLoungeHighlight). 실행: npm test
 */
import type { LoungeHighlightItem } from '../home';
import { toLoungeHighlight, toLoungeHighlights } from '../use-lounge-highlights';

const NONE = { whoCode: null, whoName: null, branchName: null, createdAt: null, likeCount: null, imagePath: null, photoCount: 0, tag: null, participantCount: null, meetDate: null, meetTime: null };
const NOW = Date.parse('2026-12-01T03:00:00Z');

describe('toLoungeHighlight', () => {
  it('글: 글쓴이 · 몇 분 전 · 하트 · 첫 사진 · 글 상세로', () => {
    const it: LoungeHighlightItem = { ...NONE, channel: 'COMMUNITY', id: 'a-1', text: '본문', whoCode: 'U1', whoName: '하나', branchName: '영등포', createdAt: new Date(NOW - 10 * 60_000).toISOString(), likeCount: 3, imagePath: 'https://img/x.jpg', photoCount: 2 };
    const v = toLoungeHighlight(it, NOW);
    expect(v).toMatchObject({ channel: '커뮤니티', who: '하나', whoCode: 'U1', time: '10분 전', branch: '영등포', likes: 3, photos: 2, href: '/post/a-1' });
    expect(v.poster).toEqual({ kind: 'photo', uri: 'https://img/x.jpg' });
  });

  it('번개: 날짜 · 요일 · 시각, 사진이 없으면 날짜 포스터 · 번개 상세로', () => {
    const v = toLoungeHighlight({ ...NONE, channel: 'HANGOUT', id: 'h1', text: '맥주 번개', whoCode: 'U2', whoName: '소라', meetDate: '2026-12-14', meetTime: '20:00:00' }, NOW);
    expect(v).toMatchObject({ channel: '번개', who: '소라', time: '12.14 (월) 20:00', likes: null, href: '/meet/h1' });
    expect(v.poster).toMatchObject({ kind: 'date', day: '14', sub: 'DEC · 월 20:00' });
  });

  it('챌린지: 얼굴 없이 분류 이름 · 참여 인원, 지점 칩 없음 · 챌린지 상세로', () => {
    const v = toLoungeHighlight({ ...NONE, channel: 'CHALLENGE', id: 'c1', text: '아침 7시 기상', tag: '생활', participantCount: 12 }, NOW);
    expect(v).toMatchObject({ channel: '챌린지', whoCode: null, who: '생활', time: '12명 참여 중', branch: '', href: '/challenge/c1' });
    expect(v.poster).toMatchObject({ kind: 'quote', text: '아침 7시 기상' });
  });

  it('채널이 달라도 같은 id 가 겹치지 않게 카드 id 는 채널을 붙여요', () => {
    expect(toLoungeHighlight({ ...NONE, channel: 'CHALLENGE', id: 'x', text: '' }, NOW).id).not.toBe(toLoungeHighlight({ ...NONE, channel: 'HANGOUT', id: 'x', text: '' }, NOW).id);
  });
});

describe('모르는 채널 (2026-12-07 점검)', () => {
  it('서버가 새 채널을 보내도 그 줄만 빼고 나머지는 보여요', () => {
    const rows = [
      { ...NONE, channel: 'COMMUNITY', id: 'p1', text: '첫 글' },
      { ...NONE, channel: 'STORY', id: 's1', text: '새 채널' },
      { ...NONE, channel: 'HANGOUT', id: 'h1', text: '번개', meetDate: '2026-12-14', meetTime: '20:00:00' },
    ] as unknown as Parameters<typeof toLoungeHighlights>[0];
    expect(toLoungeHighlights(rows).map((v) => v.id)).toEqual(['COMMUNITY:p1', 'HANGOUT:h1']);
  });
});
