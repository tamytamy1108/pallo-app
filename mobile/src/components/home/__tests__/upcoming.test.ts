import type { TodayCourse } from '@/api/home';
import { firstStudyAction, upcomingOf } from '@/components/home/attendance';

const on = (ymd: string, hhmm = '12:00') => new Date(`${ymd}T${hhmm}:00`);

describe('첫 스터디 전 카드 (upcomingOf)', () => {
  it('counts days between local midnights, whatever the time of day', () => {
    expect(upcomingOf('2026-12-16', on('2026-12-09', '00:01')).d).toBe(7);
    expect(upcomingOf('2026-12-16', on('2026-12-09', '23:59')).d).toBe(7);
    // 달 · 해가 바뀌어도
    expect(upcomingOf('2027-01-01', on('2026-12-31')).d).toBe(1);
  });

  it('accepts a date with a time part from the server', () => {
    expect(upcomingOf('2026-12-16T20:00:00', on('2026-12-13'))).toMatchObject({ dday: 'D-3', short: '12.16', wd: '수' });
  });

  it('picks the pose by days left: standard D-4+, tilt D-3~2, jump D-1', () => {
    const pose = (n: number) => upcomingOf('2026-12-16', on(`2026-12-${String(16 - n).padStart(2, '0')}`)).pose;
    expect([pose(7), pose(4), pose(3), pose(2), pose(1)]).toEqual(['standard', 'standard', 'tilt', 'tilt', 'jump']);
  });

  it('labels D-7 and D-1 with the weekday of the first day', () => {
    expect(upcomingOf('2026-12-16', on('2026-12-09'))).toMatchObject({ dday: 'D-7', wd: '수', pose: 'standard' });
    expect(upcomingOf('2026-12-14', on('2026-12-13'))).toMatchObject({ dday: 'D-1', short: '12.14', wd: '월', pose: 'jump' });
  });

  it('shows D-DAY on the first day or later instead of D-1', () => {
    expect(upcomingOf('2026-12-16', on('2026-12-16')).pose).toBe('jump');
    expect(upcomingOf('2026-12-16', on('2026-12-16')).dday).toBe('D-DAY');
    expect(upcomingOf('2026-12-16', on('2026-12-18')).dday).toBe('D-DAY');
  });
});

describe('첫 스터디 카드 버튼 (firstStudyAction)', () => {
  const first = { courseId: 'c1', scheduledAt: '2026-12-16T20:00:00', time: '20:00' };
  const course = (over: Partial<TodayCourse> = {}): TodayCourse => ({
    courseId: 'c1',
    sessionId: null,
    branchCode: 'GN1',
    branchName: '강남점',
    title: '',
    languageCode: 'en',
    languageLabel: '영어',
    days: ['WEDNESDAY'],
    time: '20:00',
    endTime: '21:50',
    scheduledAt: '2026-12-16T20:00:00',
    role: 'MEMBER',
    status: 'SCHEDULED',
    preChecked: false,
    checkedIn: false,
    ...over,
  });

  it('첫날 전이면 누를 수 없는 날짜 알약 (오늘 스터디는 보지 않아요)', () => {
    const open = course({ status: 'OPEN', sessionId: 's1' });
    expect(firstStudyAction(first, [open], on('2026-12-13'))).toMatchObject({ action: { kind: 'wait', label: '12.16 수 첫 출석' }, badge: 'COMING SOON', course: null });
  });
  it('첫날 · 아직 안 열림 → 시작 시각부터', () => {
    expect(firstStudyAction(first, [course()], on('2026-12-16')).action).toEqual({ kind: 'wait', label: '20:00부터 첫 출석' });
    expect(firstStudyAction(first, [], on('2026-12-16')).action).toEqual({ kind: 'wait', label: '20:00부터 첫 출석' });
  });
  it('첫날 · 그 수업 회차가 열리면 QR 출석 버튼 (다른 수업이 열린 건 상관없어요)', () => {
    expect(firstStudyAction(first, [course({ status: 'OPEN', sessionId: 's1' })], on('2026-12-16', '20:05'))).toMatchObject({ action: { kind: 'go' }, badge: 'ACTION!', live: 'on' });
    const other = course({ courseId: 'c2', status: 'OPEN', sessionId: 's2' });
    expect(firstStudyAction(first, [other, course()], on('2026-12-16', '20:05')).action.kind).toBe('wait');
  });
  it('첫날 · 끝났으면 출석 마감', () => {
    expect(firstStudyAction(first, [course({ status: 'ENDED', sessionId: 's1' })], on('2026-12-16', '22:00'))).toMatchObject({ action: { kind: 'wait', label: '오늘 출석 마감' }, live: 'done' });
  });
});
