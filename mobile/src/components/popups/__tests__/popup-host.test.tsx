/**
 * 알림 팝업 자리(PopupHost) — 엔진 줄에서 꺼내 띄우는 조건.
 * 탭 화면이 맨 앞 · 튜토리얼 없음 · 사용자가 연 창 없음일 때만 띄우고, 떠 있다가 탭이 아닌 화면이 위로 오면 내려 둬요.
 */
import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { finishPopup, requestPopup, resetPopupEngine, setPopupOwner } from '@/state/popup-engine';

import { POPUP_SHOW_DELAY_MS, PopupHost } from '../popup-host';

const mockEnv = { segments: ['(app)', '(tabs)', 'home'], tutorial: false, layers: 0 };

jest.mock('expo-router', () => ({ useSegments: () => mockEnv.segments }));
jest.mock('@/components/tutorial/state', () => ({ useTutorialShowing: () => mockEnv.tutorial }));
jest.mock('@/components/ui/sheet-stack', () => ({ useOpenLayerCount: () => mockEnv.layers }));
jest.mock('@/lib/device-storage', () => ({ readRaw: () => null, removeAllSaved: jest.fn(), writeLater: jest.fn() }));
jest.mock('@/state/me', () => ({ useMe: () => ({ id: 'u1' }) }));
// 그리기 부품은 이름만 (어느 팝업이 떴는지)
function mockShown(name: string) {
  return function Shown({ payload }: { payload: unknown }) {
    return <Text>{`${name}:${JSON.stringify(payload)}`}</Text>;
  };
}
jest.mock('@/components/home/link-rejected-popup', () => ({ LinkRejectedPopup: mockShown('rejected'), useLinkRejectedPopups: () => undefined }));
jest.mock('@/components/home/launch-popup', () => ({ NoticePopup: mockShown('notice'), useNoticePopups: () => undefined }));
jest.mock('@/components/my/badge-celebrate', () => ({ BadgePopup: mockShown('badge'), useBadgePopups: () => undefined }));
jest.mock('@/components/my/reward-sheet', () => ({ RewardPopup: mockShown('reward'), useRewardPopups: () => undefined }));

const tick = (ms = POPUP_SHOW_DELAY_MS) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

describe('알림 팝업 자리', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetPopupEngine();
    setPopupOwner('u1');
    Object.assign(mockEnv, { segments: ['(app)', '(tabs)', 'home'], tutorial: false, layers: 0 });
  });
  afterEach(() => jest.useRealTimers());

  it('탭 화면이면 잠깐 뒤 띄워요', async () => {
    requestPopup({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    expect(ui.queryByText('reward:"r1"')).toBeNull();
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
  });

  it('탭이 아닌 화면(레슨 등)이 맨 앞이면 기다렸다가, 탭으로 돌아오면 띄워요', async () => {
    mockEnv.segments = ['(app)', 'lesson'];
    requestPopup({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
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
    requestPopup({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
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
    requestPopup({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeNull();
    mockEnv.layers = 0;
    await ui.rerender(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
  });

  it('떠 있는 동안 탭이 아닌 화면이 위로 오면 내려 두고, 돌아오면 같은 팝업을 다시 그려요', async () => {
    requestPopup({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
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
    requestPopup({ id: 'notice', kind: 'notice', payload: [], remember: 'session' });
    requestPopup({ id: 'reward:r1', kind: 'reward', payload: 'r1' });
    const ui = await render(<PopupHost />);
    await tick();
    expect(ui.queryByText('reward:"r1"')).toBeTruthy();
    expect(ui.queryByText('notice:[]')).toBeNull();
    await act(async () => finishPopup('reward:r1'));
    await tick();
    expect(ui.queryByText('notice:[]')).toBeTruthy();
  });
});
