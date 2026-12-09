/**
 * 연동 반려 팝업은 다른 알림 팝업처럼 한 번 뜨면 끝 — 뜨는 순간 서버에 확인 표시, [확인] 을 기다리지 않아요 (사용자 결정 2026-12-09).
 */
import { fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { RejectedLink } from '@/api/branch-summary';

import { LinkRejectedPopup } from '../link-rejected-popup';

const mockMutate = jest.fn();
jest.mock('@/api/use-acknowledge-link-request', () => ({ useAcknowledgeLinkRequest: () => ({ mutate: mockMutate, isPending: false }) }));
jest.mock('@/api/queries', () => ({ branchSummaryQuery: () => ({}) }));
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
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
jest.mock('@/lib/feedback', () => ({ haptic: jest.fn() }));

const LINK = { id: 'r1', branchName: '하남점', rejectionReason: '번호가 달라요' } as RejectedLink;

describe('연동 반려 팝업', () => {
  beforeEach(() => mockMutate.mockClear());

  it('뜨는 순간 서버에 확인 표시를 한 번 보내요', async () => {
    await render(<LinkRejectedPopup payload={LINK} done={jest.fn()} />);
    expect(mockMutate).toHaveBeenCalledTimes(1);
    expect(mockMutate.mock.calls[0][0]).toBe('r1');
  });

  it('[확인] 은 서버를 기다리지 않고 바로 닫아요', async () => {
    const done = jest.fn();
    const ui = await render(<LinkRejectedPopup payload={LINK} done={done} />);
    fireEvent.press(ui.getByText('확인'));
    expect(done).toHaveBeenCalledTimes(1);
    expect(mockMutate).toHaveBeenCalledTimes(1);
  });
});
