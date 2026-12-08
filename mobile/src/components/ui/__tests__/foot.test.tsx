/**
 * 아래 고정 버튼 줄 규칙 (ui/foot · 2026-12-08 APK 폰 테스트): 안전 영역 위 18 · 키보드가 올라와 있으면 키보드 위 10.
 * 전엔 화면마다 12 · 16 · 22 · 26 · 40 으로 제각각이었어요 (알림 상세 40 → 버튼이 붕 떠 보였어요).
 */
import { render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { KeyboardLiftContext } from '@/lib/keyboard';

import { FOOT, Foot, InsetBottom } from '../foot';

// 움직임은 지금 값으로만 그려요 (UI 스레드 없이)
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: { View }, useAnimatedStyle: (fn: () => object) => fn(), useAnimatedKeyboard: () => ({ height: { value: 0 } }) };
});

/** 안드로이드 세 버튼 내비게이션 바 높이 */
const NAV = 48;
const insets = { top: 24, bottom: NAV, left: 0, right: 0 };
const lift = (value: number) => ({ value }) as never;

const padOf = (node: { props: { style: unknown } }) => StyleSheet.flatten(node.props.style as never) as { paddingBottom?: number; paddingTop?: number; height?: number };

async function footPad(props: Partial<Parameters<typeof Foot>[0]> = {}, liftValue?: number) {
  const ui = (
    <SafeAreaInsetsContext.Provider value={insets}>
      <KeyboardLiftContext.Provider value={liftValue == null ? null : lift(liftValue)}>
        <Foot {...props}>
          <Text>참석하기</Text>
        </Foot>
      </KeyboardLiftContext.Provider>
    </SafeAreaInsetsContext.Provider>
  );
  const r = await render(ui);
  // 감싼 Provider 는 화면에 칸을 안 만들어서, 맨 바깥 칸이 버튼 줄이에요
  return padOf(r.toJSON() as never);
}

describe('아래 버튼 줄 자리', () => {
  it('값은 하나: 위 12 · 안전 영역 위 18 · 키보드 위 10', () => {
    expect(FOOT).toEqual({ top: 12, bottom: 18, keyboard: 18, gap: 10 });
  });

  it('키보드가 없으면 내비게이션 바 위 18', async () => {
    const st = await footPad();
    expect(st.paddingBottom).toBe(FOOT.bottom + NAV);
    expect(st.paddingTop).toBe(FOOT.top);
  });

  it('시트 창 안에서 잰 안전 영역을 쓸 수 있어요', async () => {
    expect((await footPad({ inset: 34 })).paddingBottom).toBe(FOOT.bottom + 34);
  });

  it('키보드가 올라와 있으면 (안드로이드 시트 — 알림으로) 키보드 위 10', async () => {
    expect((await footPad({ keyboardUp: true })).paddingBottom).toBe(FOOT.keyboard);
  });

  it('키보드만큼 올라간 칸 안이면 올라온 만큼 안전 영역을 접어요 (같은 프레임)', async () => {
    expect((await footPad({}, 0)).paddingBottom).toBe(FOOT.bottom + NAV);
    // 키보드가 반쯤 (30) 올라왔을 때: 18 + 48 - 30
    expect((await footPad({}, 30)).paddingBottom).toBe(FOOT.bottom + NAV - 30);
    // 다 올라오면 키보드 위 10 — 내비게이션 바만큼 떠 있지 않아요
    expect((await footPad({}, 320)).paddingBottom).toBe(FOOT.keyboard);
  });

  it('버튼 줄이 없는 화면 아래 안전 영역 칸도 키보드만큼 접혀요', async () => {
    const r = await render(
      <SafeAreaInsetsContext.Provider value={insets}>
        <KeyboardLiftContext.Provider value={lift(20)}>
          <InsetBottom />
        </KeyboardLiftContext.Provider>
      </SafeAreaInsetsContext.Provider>,
    );
    expect(padOf(r.toJSON() as never).height).toBe(NAV - 20);
  });
});
