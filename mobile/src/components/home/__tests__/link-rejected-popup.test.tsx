/**
 * 연동 반려 팝업은 다른 알림 팝업처럼 한 번 뜨면 끝 — 확인 표시는 엔진이 띄우는 순간 서버에 남겨서(state/popup-engine),
 * 팝업은 서버를 부르지 않고 [확인] 은 바로 닫아요 (사용자 결정 2026-12-09).
 */
import { fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { RejectedLink } from '@/api/branch-summary';

import { LinkRejectedPopup } from '../link-rejected-popup';

jest.mock('@/components/ui/popup', () => ({
  // 틀은 빼고 안 내용만 (close 는 바로 onClose)
  Popup: ({ children, onClose }: { children: ReactNode | ((close: () => void) => ReactNode); onClose: () => void }) =>
    typeof children === 'function' ? children(onClose) : children,
}));
jest.mock('@/components/ui/button', () => ({
  Button: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const RN = jest.requireActual<typeof import('react-native')>('react-native');
    return (
      <RN.Pressable onPress={onPress}>
        <RN.Text>{label}</RN.Text>
      </RN.Pressable>
    );
  },
}));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
jest.mock('@/lib/feedback', () => ({ haptic: jest.fn() }));

const LINK = { id: 'r1', branchName: '하남점', rejectionReason: '번호가 달라요' } as RejectedLink;

describe('연동 반려 팝업', () => {
  it('지점 이름 · 지점에서 남긴 말을 보여 주고, [확인] 은 바로 닫아요', async () => {
    const done = jest.fn();
    const ui = await render(<LinkRejectedPopup payload={LINK} done={done} />);
    expect(ui.getByText('번호가 달라요')).toBeTruthy();
    fireEvent.press(ui.getByText('확인'));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('남긴 말이 없으면 그 칸을 안 그려요', async () => {
    const ui = await render(<LinkRejectedPopup payload={{ ...LINK, rejectionReason: null }} done={jest.fn()} />);
    expect(ui.queryByText('지점에서 남긴 말')).toBeNull();
  });
});
