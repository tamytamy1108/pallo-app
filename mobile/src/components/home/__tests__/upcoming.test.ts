import { upcomingOf } from '@/components/home/attendance';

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
