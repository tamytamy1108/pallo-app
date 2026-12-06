/** 이달의 소통 스파크: 가짜 서버는 앱 장부, 실서버는 응답 sparks 만 (2026-12-07) */
import { giveTalkSpark, talkSparkOf } from '../talk-spark';

const mockRefresh = jest.fn();
const mockToast = jest.fn();
const mockMonthTalk = jest.fn(() => 30);
jest.mock('@/api/server-rewards', () => ({ refreshAfterServerReward: (r: unknown) => mockRefresh(r) }));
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
  mockRefresh.mockClear();
  mockToast.mockClear();
  mockMonthTalk.mockClear();
});

describe('가짜 서버', () => {
  beforeAll(() => {
    mockConfig.useMock = true;
  });
  it('앱 장부로 받고 토스트', () => {
    expect(giveTalkSpark({ sparks: 99 })).toBe(30);
    expect(mockMonthTalk).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith('이달의 소통 · 스파크 +30');
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});

describe('실서버', () => {
  beforeAll(() => {
    mockConfig.useMock = false;
  });
  it('응답 sparks 를 알리고 잔액을 다시 받아요 · 앱 장부는 안 써요', () => {
    expect(giveTalkSpark({ sparks: 30 })).toBe(30);
    expect(mockMonthTalk).not.toHaveBeenCalled();
    expect(mockRefresh).toHaveBeenCalledWith({ sparks: 30 });
    expect(mockToast).toHaveBeenCalledWith('이달의 소통 · 스파크 +30');
  });
  it('이미 받은 달 · 백엔드가 아직 sparks 를 안 보내면 0 · 토스트 없음', () => {
    expect(giveTalkSpark({ sparks: 0 })).toBe(0);
    expect(talkSparkOf({})).toBe(0);
    expect(talkSparkOf(undefined)).toBe(0);
    expect(mockToast).not.toHaveBeenCalled();
  });
});
