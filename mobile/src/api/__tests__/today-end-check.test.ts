import type { TodayCourse } from '../home';
import { courseEndAt, END_CHECK_MAX, END_CHECK_RETRY_MS, nextEndCheck } from '../use-today-courses';

// 끝 시각 계산만 봐요 — 출석 카드 모듈(애니메이션 · 기기 저장소)과 앱 공용 queryClient 는 읽지 않게
jest.mock('../config', () => ({ apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 } }));
jest.mock('../query-client', () => ({ queryClient: {}, loadedOnly: {} }));
jest.mock('../server-rewards', () => ({ announceServerReward: jest.fn() }));
jest.mock('@/components/home/attendance', () => ({
  rewardAttendance: jest.fn(),
  nowDate: () => new Date(),
  minuteOfTime: (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  },
}));

const course = (over: Partial<TodayCourse>): TodayCourse => ({
  courseId: 'c1',
  sessionId: 's1',
  branchCode: 'B1',
  branchName: 'B1 지점',
  title: '',
  languageCode: 'ENGLISH',
  languageLabel: '영어',
  days: ['MONDAY'],
  time: '19:30',
  endTime: '21:20',
  scheduledAt: '2026-01-05T19:30:00',
  role: 'MEMBER',
  status: 'OPEN',
  preChecked: false,
  checkedIn: true,
  ...over,
});

const at = (hhmmss: string, day = '05') => new Date(`2026-01-${day}T${hhmmss}`).getTime();
const none = () => 0;

describe('courseEndAt', () => {
  it('is the start plus the start-to-end minutes', () => {
    expect(courseEndAt(course({}))).toBe(at('21:20:00'));
  });

  it('rolls over to the next day when the class ends after midnight', () => {
    expect(courseEndAt(course({ time: '23:00', endTime: '00:50', scheduledAt: '2026-01-05T23:00:00' }))).toBe(at('00:50:00', '06'));
  });
});

describe('nextEndCheck', () => {
  it('asks the server at the end time plus the random delay, not before', () => {
    expect(nextEndCheck([course({})], at('21:00:00'), none, 7_000)).toEqual({ courseId: 'c1', delay: 20 * 60_000 + 7_000 });
  });

  it('asks right away when the end time already passed and it was never asked', () => {
    expect(nextEndCheck([course({})], at('22:00:00'), none, 7_000)).toEqual({ courseId: 'c1', delay: 0 });
  });

  it('asks again after the retry interval plus the random delay when the server still says it is running', () => {
    expect(nextEndCheck([course({})], at('22:00:00'), () => 1, 7_000)).toEqual({ courseId: 'c1', delay: END_CHECK_RETRY_MS + 7_000 });
  });

  it('stops asking after the max tries and skips classes the server already ended', () => {
    expect(nextEndCheck([course({})], at('22:00:00'), () => END_CHECK_MAX, 0)).toBeNull();
    expect(nextEndCheck([course({ status: 'ENDED' })], at('21:00:00'), none, 0)).toBeNull();
  });

  it('picks the earliest end among the classes still running, including ones not opened yet', () => {
    const late = course({ courseId: 'late', time: '21:00', endTime: '22:50', scheduledAt: '2026-01-05T21:00:00', status: 'SCHEDULED', sessionId: null });
    const early = course({ courseId: 'early' });
    expect(nextEndCheck([late, early], at('21:00:00'), none, 0)?.courseId).toBe('early');
    expect(nextEndCheck([late, early], at('21:00:00'), (id) => (id === 'early' ? END_CHECK_MAX : 0), 0)?.courseId).toBe('late');
  });
});
