/**
 * 알림 팝업 자리(PopupHost) — 엔진 줄에서 꺼내 띄우는 조건.
 * 탭 화면이 맨 앞 · 튜토리얼 없음 · 사용자가 연 창 없음일 때만 띄우고, 떠 있다가 탭이 아닌 화면이 위로 오면 내려 둬요.
 */
import { act, render, renderHook } from '@testing-library/react-native';
import { Text } from 'react-native';

import { persistPopupDismiss } from '@/api/use-my-popups';
import { popupHost, resetPopupEngine, usePopups, type PopupControl } from '@/state/popup-engine';

import { InfoPopups, POPUP_SHOW_DELAY_MS, PopupHost, tabOf } from '../popup-host';

const mockEnv = { segments: ['(app)', '(tabs)', 'home'], tutorial: false, layers: 0 };

jest.mock('expo-router', () => ({ useSegments: () => mockEnv.segments }));
jest.mock('@/components/tutorial/state', () => ({ useTutorialShowing: () => mockEnv.tutorial }));
jest.mock('@/components/ui/sheet-stack', () => ({ useOpenLayerCount: () => mockEnv.layers }));
jest.mock('@/lib/device-storage', () => ({ readRaw: () => null, removeAllSaved: jest.fn(), writeLater: jest.fn() }));
jest.mock('@/state/me', () => ({ useMe: () => ({ id: 'u1' }) }));
const mockRefresh = jest.fn();
const mockServer: { requests: unknown[] | undefined } = { requests: undefined };
jest.mock('@/api/use-my-popups', () => ({
  useRefreshPopupSources: () => mockRefresh,
  useMyPopupRequests: () => mockServer.requests,
  persistPopupDismiss: jest.fn(),
}));
// 그리기 부품은 이름만 (어느 팝업이 떴는지)
function mockShown(name: string) {
  return function Shown({ payload }: { payload: unknown }) {
    return <Text>{`${name}:${JSON.stringify(payload)}`}</Text>;
  };
}
jest.mock('@/components/home/link-rejected-popup', () => ({ LinkRejectedPopup: mockShown('rejected') }));
jest.mock('@/components/home/launch-popup', () => ({ NoticePopup: mockShown('notice') }));
jest.mock('@/components/my/badge-celebrate', () => ({ BadgePopup: mockShown('badge') }));
jest.mock('@/components/my/reward-sheet', () => ({ RewardPopup: mockShown('reward') }));

const tick = (ms = POPUP_SHOW_DELAY_MS) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

describe('알림 팝업 자리', () => {
  let popups: PopupControl;
  beforeEach(async () => {
    jest.useFakeTimers();
    resetPopupEngine();
    popupHost.setOwner('u1');
    popups = (await renderHook(() => usePopups())).result.current;
    Object.assign(mockEnv, { segments: ['(app)', '(tabs)', 'home'], tutorial: false, layers: 0 });
  });
  afterEach(() => jest.useRealTimers());

  it('탭 화면이면 잠깐 뒤 띄워요', async () => {
    popups.request({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    expect(ui.queryByText('reward:"r1"')).toBeNull();
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
  });

  it('탭이 아닌 화면(레슨 등)이 맨 앞이면 기다렸다가, 탭으로 돌아오면 띄워요', async () => {
    mockEnv.segments = ['(app)', 'lesson'];
    popups.request({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeNull();
    mockEnv.segments = ['(app)', '(tabs)', 'home'];
    await ui.rerender(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
  });

  it('튜토리얼이 떠 있거나 곧 뜰 동안은 기다려요', async () => {
    mockEnv.tutorial = true;
    popups.request({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeNull();
    mockEnv.tutorial = false;
    await ui.rerender(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
  });

  it('사용자가 연 시트 · 팝업이 있으면 다 닫힐 때까지 기다려요', async () => {
    mockEnv.layers = 1;
    popups.request({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeNull();
    mockEnv.layers = 0;
    await ui.rerender(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
  });

  it('떠 있는 동안 탭이 아닌 화면이 위로 오면 내려 두고, 돌아오면 같은 팝업을 다시 그려요', async () => {
    popups.request({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    await tick();
    mockEnv.segments = ['(app)', 'lesson'];
    await ui.rerender(<PopupHost />);
    expect(ui.queryByText('reward:"r1"')).toBeNull();
    mockEnv.segments = ['(app)', '(tabs)', 'my'];
    await ui.rerender(<PopupHost />);
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
  });

  it('하나를 닫으면 다음 차례가 떠요 (차례대로)', async () => {
    popups.request({ id: 'notice', kind: 'notice', payload: [], hide: 'session' });
    popups.request({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
    expect(ui.queryByText('notice:[]')).toBeNull();
    await act(async () => popupHost.finish('reward:r1'));
    await tick();
    expect(ui.queryByText('notice:[]')).toBeTruthy();
  });
});

describe('탭을 옮기면 팝업 원천을 다시 받아요 (같은 탭 안에서 쌓인 화면은 X)', () => {
  beforeEach(() => {
    mockRefresh.mockClear();
    resetPopupEngine();
    mockEnv.segments = ['(app)', '(tabs)', 'home'];
  });

  const go = async (ui: Awaited<ReturnType<typeof render>>, segments: string[]) => {
    mockEnv.segments = segments;
    await ui.rerender(<InfoPopups />);
  };

  it('tabOf: (tabs) 바로 아래가 탭 이름 · 탭이 아닌 화면이면 null', () => {
    expect(tabOf(['(app)', '(tabs)', 'my'])).toBe('my');
    expect(tabOf(['(app)', '(tabs)'])).toBe('home');
    expect(tabOf(['(app)', 'post', '[id]'])).toBeNull();
  });

  it('처음 탭에 들어올 때는 안 받고, 다른 탭으로 옮기면 받아요', async () => {
    const ui = await render(<InfoPopups />);
    expect(mockRefresh).not.toHaveBeenCalled();
    await go(ui, ['(app)', '(tabs)', 'my']);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    await go(ui, ['(app)', '(tabs)', 'lounge']);
    expect(mockRefresh).toHaveBeenCalledTimes(2);
  });

  it('탭 위에 화면이 쌓였다가 같은 탭으로 돌아오면 안 받아요', async () => {
    const ui = await render(<InfoPopups />);
    await go(ui, ['(app)', 'post', '[id]']);
    await go(ui, ['(app)', 'post', 'edit', '[id]']);
    await go(ui, ['(app)', '(tabs)', 'home']);
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('쌓인 화면을 거쳐 다른 탭으로 가면 한 번 받아요', async () => {
    const ui = await render(<InfoPopups />);
    await go(ui, ['(app)', 'notifications']);
    await go(ui, ['(app)', '(tabs)', 'my']);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});

describe('서버 알림 팝업(GET /me/popups)을 엔진에 맡겨요', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetPopupEngine();
    mockEnv.segments = ['(app)', '(tabs)', 'home'];
    (persistPopupDismiss as jest.Mock).mockClear();
  });
  afterEach(() => {
    mockServer.requests = undefined;
    jest.useRealTimers();
  });

  it('받은 차례대로 하나씩 띄우고, 평생 숨김은 띄우는 순간 서버에 남겨요', async () => {
    mockServer.requests = [
      { id: 'linkRejected:r1', kind: 'linkRejected', payload: { id: 'r1' }, hide: 'forever' },
      { id: 'notice:p1', kind: 'notice', payload: [], hide: 'session' },
    ];
    const ui = await render(<InfoPopups />);
    await tick();
    expect(ui.getByText(/^rejected:/)).toBeTruthy();
    expect(persistPopupDismiss).toHaveBeenCalledTimes(1);
    expect((persistPopupDismiss as jest.Mock).mock.calls[0][0].id).toBe('linkRejected:r1');
  });

  it('받기 전이면 아무것도 안 띄워요', async () => {
    const ui = await render(<InfoPopups />);
    await tick();
    expect(ui.queryByText(/:/)).toBeNull();
  });
});
