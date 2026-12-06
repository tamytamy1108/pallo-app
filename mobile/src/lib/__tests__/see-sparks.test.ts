/**
 * 스파크 토스트 [보기] (lib/see seeSparks) — 받은 게 있을 때만 · 내 리워드 › 스파크로. 실행: npm test
 */
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) }, useFocusEffect: jest.fn() }));

jest.mock('@/components/ui/sheet', () => ({ runAfterSheetClose: jest.fn() }));

import { seeSparks } from '@/lib/see';

describe('seeSparks', () => {
  it('받은 스파크가 없으면 버튼 없음', () => {
    expect(seeSparks(0)).toBeUndefined();
  });
  it('받았으면 [보기] → /me/rewards?tab=sparks', () => {
    const a = seeSparks(20);
    expect(a?.label).toBe('보기');
    a?.onPress();
    expect(mockPush).toHaveBeenCalledWith('/me/rewards?tab=sparks');
  });
});
