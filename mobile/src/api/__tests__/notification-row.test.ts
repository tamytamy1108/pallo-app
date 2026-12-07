/**
 * 알림함 줄 (api/use-notifications.ts toNotiRow) — 실서버 알림(extras 없음)이 일으킨 회원(actor) 얼굴 · 종류 아이콘 · 지점 연동 동그라미로 그려지는지.
 */
import type { NotificationItem } from '../notifications';
import { toNotiRow } from '../use-notifications';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

const item = (over: Partial<NotificationItem>): NotificationItem => ({
  id: 'n1',
  type: 'SYSTEM',
  category: null,
  title: '제목',
  body: null,
  read: false,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  meta: null,
  ...over,
});

describe('실서버 알림 → 알림함 줄', () => {
  it('일으킨 회원(actor)이 있으면 그 이름 · 서버 얼굴 이미지를 줄 앞에', () => {
    const row = toNotiRow(
      item({
        type: 'PROS_NOTE_THANKED',
        meta: { kind: 'REFERENCE', referenceType: 'PROS_NOTE', referenceId: 'note-1' },
        actor: { code: 'ABC1234', name: '소라', avatarPath: 'https://cdn.example/a/1.png' },
      }),
    );
    expect(row.actor).toEqual({ name: '소라', avatarPath: 'https://cdn.example/a/1.png' });
    expect(row.who).toBeUndefined();
    expect(row.href).toBe('/me/notes/note-1');
    expect(row.icon).toBe('pen');
  });

  it('actor 가 없거나(null) 옛 서버라 칸이 없으면 얼굴 없이 종류 아이콘', () => {
    expect(toNotiRow(item({ type: 'HANGOUT_JOIN_APPROVED', actor: null })).actor).toBeUndefined();
    expect(toNotiRow(item({ type: 'HANGOUT_JOIN_APPROVED' })).actor).toBeUndefined();
  });

  it('종류마다 아이콘 — 세션 초대 책 · 번개 · 동아리 번개 · 정기 모임 · 연기 달력 · 챌린지 불꽃 · 이벤트 · 배지 깃발 · 모르는 종류 압정', () => {
    const icon = (type: string) => toNotiRow(item({ type })).icon;
    expect(icon('SESSION_INVITE_RECEIVED')).toBe('book');
    expect(icon('HANGOUT_REMINDER')).toBe('bolt');
    expect(icon('CLUB_APPROVED')).toBe('bolt');
    expect(icon('CLUB_MEETING_REMINDER')).toBe('cal');
    expect(icon('CLUB_BOARD_COMMENTED')).toBe('pen');
    expect(icon('DEFERRAL_APPROVED')).toBe('cal');
    expect(icon('CHALLENGE_MEMBER_JOINED')).toBe('flame');
    expect(icon('EVENT_VACANCY_OPENED')).toBe('flag');
    expect(icon('BADGE_EARNED')).toBe('flag');
    expect(icon('NOTICE_PUBLISHED')).toBe('tack');
    expect(icon('SOMETHING_NEW')).toBe('tack');
  });

  it('지점 연동 승인 = 연동됨(ok) · 반려 = 못 찾음(fail) 동그라미, 다른 종류는 없음', () => {
    expect(toNotiRow(item({ type: 'BRANCH_LINK_APPROVED' })).badge).toBe('ok');
    expect(toNotiRow(item({ type: 'BRANCH_LINK_REJECTED' })).badge).toBe('fail');
    expect(toNotiRow(item({ type: 'COURSE_CHANGE_APPROVED' })).badge).toBeUndefined();
  });

  it('[나도 이어서 하기]는 서버 알림엔 없어요 (가짜 서버 extras 만)', () => {
    const row = toNotiRow(item({ type: 'PROS_NOTE_RECEIVED' }));
    expect(row.action).toBeUndefined();
    expect(row.toMyLast).toBe(false);
    expect(row.time).toBe('5분 전');
  });
});
