/**
 * 앱 버전 안내 (components/common/update-gate) — 서버 판정대로: REQUIRED 는 업데이트 화면, OPTIONAL 은 한 번 묻기 (2026-12-09).
 */
import { fireEvent, render } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { UpdateAvailablePrompt, UpdateRequiredScreen } from '../update-gate';

jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/components/ui/button', () => {
  const RN = jest.requireActual('react-native');
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <RN.Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
        <RN.Text>{label}</RN.Text>
      </RN.Pressable>
    ),
  };
});
jest.mock('@/components/ui/dialog', () => {
  const RN = jest.requireActual('react-native');
  return {
    ConfirmDialog: (p: { open: boolean; title: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onCancel: () => void }) =>
      p.open ? (
        <RN.View>
          <RN.Text>{p.title}</RN.Text>
          <RN.Pressable accessibilityRole="button" accessibilityLabel={p.confirmLabel} onPress={p.onConfirm} />
          <RN.Pressable accessibilityRole="button" accessibilityLabel={p.cancelLabel} onPress={p.onCancel} />
        </RN.View>
      ) : null,
  };
});

const STORE = 'https://play.google.com/store';
let openURL: jest.SpyInstance;
beforeEach(() => {
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => openURL.mockRestore());

describe('업데이트해야 할 때', () => {
  it('업데이트 화면 · [업데이트하러 가기] 는 서버가 준 스토어 주소를 열어요', async () => {
    const { getByText, getByRole } = await render(<UpdateRequiredScreen check={{ status: 'REQUIRED', latestVersion: '1.2.0', storeUrl: STORE }} />);
    expect(getByText('업데이트가 필요해요')).toBeTruthy();
    expect(getByText('새 버전 1.2.0')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: '업데이트하러 가기' }));
    expect(openURL).toHaveBeenCalledWith(STORE);
  });

  it('스토어 주소가 아직 없으면 버튼 없이 스토어에서 찾으라고만', async () => {
    const { queryByRole, getByText } = await render(<UpdateRequiredScreen check={{ status: 'REQUIRED', latestVersion: null, storeUrl: '' }} />);
    expect(queryByRole('button', { name: '업데이트하러 가기' })).toBeNull();
    expect(getByText(/스토어에서 팔로를 찾아/)).toBeTruthy();
  });
});

describe('새 버전이 있을 때(나중에 해도 됨)', () => {
  it('한 번 묻고 [나중에] 면 다시 안 물어요', async () => {
    const { getByText, getByRole, queryByText } = await render(<UpdateAvailablePrompt check={{ status: 'OPTIONAL', latestVersion: '1.2.0', storeUrl: STORE }} />);
    expect(getByText('새 버전이 나왔어요')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: '나중에' }));
    expect(queryByText('새 버전이 나왔어요')).toBeNull();
    expect(openURL).not.toHaveBeenCalled();
  });

  it('[업데이트] 는 스토어를 열고 창을 닫아요', async () => {
    const { getByRole, queryByText } = await render(<UpdateAvailablePrompt check={{ status: 'OPTIONAL', latestVersion: '1.2.0', storeUrl: STORE }} />);
    await fireEvent.press(getByRole('button', { name: '업데이트' }));
    expect(openURL).toHaveBeenCalledWith(STORE);
    expect(queryByText('새 버전이 나왔어요')).toBeNull();
  });

  it('최신 · 확인 실패 · 스토어 주소 없음이면 묻지 않아요', async () => {
    for (const check of [{ status: 'NONE' as const, latestVersion: null, storeUrl: STORE }, null, { status: 'OPTIONAL' as const, latestVersion: '1.2.0', storeUrl: '' }]) {
      const { queryByText, unmount } = await render(<UpdateAvailablePrompt check={check} />);
      expect(queryByText('새 버전이 나왔어요')).toBeNull();
      unmount();
    }
  });
});
