import type { TodayCourse } from '@/api/home';
import { countOf, courseSub, heroOf, todayCourse } from '@/components/home/attendance';

const course = (over: Partial<TodayCourse> = {}): TodayCourse => ({
  courseId: 'c1',
  sessionId: null,
  branchCode: 'HN',
  branchName: '하남점',
  title: '일본어10',
  languageCode: 'ja',
  languageLabel: '일본어',
  days: ['MONDAY'],
  time: '18:00',
  endTime: '19:50',
  scheduledAt: '2026-12-08T18:00:00',
  role: 'MEMBER',
  status: 'SCHEDULED',
  preChecked: false,
  checkedIn: false,
  ...over,
});
const at = (hhmm: string) => new Date(`2026-12-08T${hhmm}:00`);

describe('home card after the class is ended in admin (ENDED)', () => {
  it('stops the running +mm:ss timer and shows 수업 종료', () => {
    const c = course({ status: 'ENDED', sessionId: 's1' });
    expect(countOf(c, at('18:37'))).toEqual({ name: '일본어10 6시', label: '수업', value: '종료', big: false });
    // 시간이 지나도 그대로
    expect(countOf(c, at('21:10')).value).toBe('종료');
  });

  it('shows CUT instead of READY, whether or not the member checked in', () => {
    for (const checkedIn of [false, true]) {
      const c = course({ status: 'ENDED', sessionId: 's1', checkedIn });
      const hero = heroOf(c, [c], at('18:37'));
      expect(hero.kind).toBe('ended');
      expect(hero.badge).toBe('CUT · 수업 종료');
      expect(hero.badge).not.toMatch(/READY|ON AIR/);
    }
  });

  it('still prefers a class that is not over yet', () => {
    const ended = course({ courseId: 'a', status: 'ENDED', sessionId: 's1', checkedIn: true });
    const next = course({ courseId: 'b', time: '20:00' });
    expect(todayCourse([ended, next])?.courseId).toBe('b');
  });
});

describe('home card while the class is running', () => {
  it('keeps the running timer for an open class', () => {
    const c = course({ status: 'OPEN', sessionId: 's1', checkedIn: true });
    expect(countOf(c, at('18:37'))).toMatchObject({ label: '진행 중', value: '+37:00', big: true });
    expect(heroOf(c, [c], at('18:37')).kind).toBe('onair');
  });

  it('does not say READY once the start time passed but the class is not opened yet', () => {
    const c = course();
    expect(heroOf(c, [c], at('17:30')).badge).toBe('READY');
    expect(heroOf(c, [c], at('18:05')).badge).toBe('STANDBY');
    const rsvp = course({ preChecked: true });
    expect(heroOf(rsvp, [rsvp], at('17:30')).badge).toBe('READY · 참석 예정');
    expect(heroOf(rsvp, [rsvp], at('18:05')).badge).toBe('STANDBY · 참석 예정');
  });
});

describe('attend sheet line', () => {
  it('says 사전 출석 완료 for a pre-attended class', () => {
    expect(courseSub(course({ preChecked: true }), 'rsvp')).toBe('사전 출석 완료');
    expect(courseSub(course(), 'rsvp')).toBe('참석을 알려요!');
    expect(courseSub(course({ status: 'ENDED' }), 'rsvp')).toBe('출석 마감');
  });
});
