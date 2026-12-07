/** 이달의 소통 스파크: 가짜 서버는 앱 장부, 실서버는 앱이 주지 않아요 — 서버가 커밋 뒤 주고 푸시로 알려요 (2026-12-07) */
import { giveTalkSpark, talkSparkOf } from '../talk-spark';

const mockToast = jest.fn();
const mockMonthTalk = jest.fn(() => 30);
jest.mock('@/components/ui/toast', () => ({ showToast: (t: string) => mockToast(t) }));
jest.mock('@/state/sparks', () => ({ sparkMonthTalk: () => mockMonthTalk(), sparkNote: (n: number) => (n > 0 ? ` · 스파크 +${n}` : '') }));
const mockConfig = { useMock: true };
// import 가 위로 올라가서 바로 읽으면 아직 없어요 — 쓸 때 읽게
jest.mock('@/api/config', () => ({
  get apiConfig() {
    return mockConfig;
  },
}));

beforeEach(() => {
  mockToast.mockClear();
  mockMonthTalk.mockClear();
});

describe('가짜 서버', () => {
  beforeAll(() => {
    mockConfig.useMock = true;
  });
  it('앱 장부로 받고 토스트', () => {
    expect(giveTalkSpark()).toBe(30);
    expect(mockMonthTalk).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith('이달의 소통 · 스파크 +30');
  });
});

describe('실서버', () => {
  beforeAll(() => {
    mockConfig.useMock = false;
  });
  it('앱은 주지 않고 토스트도 없어요 — 서버가 커밋 뒤 주고 알림으로 알려요', () => {
    expect(giveTalkSpark()).toBe(0);
    expect(talkSparkOf()).toBe(0);
    expect(mockMonthTalk).not.toHaveBeenCalled();
    expect(mockToast).not.toHaveBeenCalled();
  });
});
