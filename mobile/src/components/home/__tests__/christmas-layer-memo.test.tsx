/**
 * 크리스마스 장식 층(XmasBackLayer)은 피할 자리(avoid)가 값으로 같으면 다시 그리지 않아요 (2026-12-09 · 홈 첫 화면).
 * 상황 맵 카드는 다시 그려질 때마다 새 배열을 줘서, 전엔 홈을 켤 때 별 · 떨어지는 장식 층을 여러 번 헛되이 다시 그렸어요.
 * 그릴 때마다 한 번 부르는 useDecoMotion 으로 셉니다.
 */
import { render } from '@testing-library/react-native';

import { XmasBackLayer, type DecoBox } from '../christmas';

const mockDrawn = jest.fn();
// 움직임 라이브러리는 jest 에서 못 불러와서 대역 (장식은 움직임 줄이기 · 멈춤으로 그려요)
jest.mock('react-native-reanimated', () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View: RN.View, createAnimatedComponent: (c: unknown) => c },
    css: { keyframes: (k: unknown) => k, create: (k: unknown) => k },
    cubicBezier: () => 'ease',
    Easing: { bezier: () => () => 0, bezierFn: () => () => 0 },
    cancelAnimation: () => undefined,
    interpolate: () => 0,
    useSharedValue: (v: unknown) => jest.requireActual<typeof import('react')>('react').useState(() => sv(v))[0],
    useAnimatedStyle: (f: () => object) => f(),
    useAnimatedProps: () => ({}),
    useReducedMotion: () => true,
    withTiming: (v: unknown) => v,
    withDelay: (_: number, v: unknown) => v,
    withRepeat: (v: unknown) => v,
  };
});
jest.mock('../deco-on-screen', () => ({
  ...jest.requireActual('../deco-on-screen'),
  useDecoMotion: () => {
    mockDrawn();
    return { reduced: true, paused: true };
  },
}));

const box = (x: number): DecoBox => ({ x, y: 10, w: 20, h: 20 });

it('같은 자리의 새 배열이면 다시 그리지 않고, 자리가 바뀌면 다시 그려요', async () => {
  const view = await render(<XmasBackLayer avoid={[box(1), box(2)]} />);
  const first = mockDrawn.mock.calls.length;
  await view.rerender(<XmasBackLayer avoid={[box(1), box(2)]} />);
  expect(mockDrawn.mock.calls.length).toBe(first);
  await view.rerender(<XmasBackLayer avoid={[box(1), box(3)]} />);
  expect(mockDrawn.mock.calls.length).toBeGreaterThan(first);
});
