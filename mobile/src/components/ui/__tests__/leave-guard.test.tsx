import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useEdited, useLeaveGuard } from '../leave-guard';

// 확인 창은 버튼 두 개만 (시트 · 효과음 없이) · 창이 다 내려간 뒤 할 일은 바로
jest.mock('../dialog', () => {
  const { Pressable: P, Text: T, View: V } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ConfirmDialog: ({ open, title, message, confirmLabel, cancelLabel, onConfirm, onCancel }: { open: boolean; title: string; message?: string; confirmLabel: string; cancelLabel?: string; onConfirm: () => void; onCancel: () => void }) =>
      open ? (
        <V>
          <T>{title}</T>
          <T>{message}</T>
          <P onPress={onCancel}>
            <T>{cancelLabel}</T>
          </P>
          <P onPress={onConfirm}>
            <T>{confirmLabel}</T>
          </P>
        </V>
      ) : null,
  };
});
jest.mock('../sheet', () => ({ runAfterSheetClose: (fn: () => void) => fn() }));
jest.mock('expo-router', () => ({ usePreventRemove: () => () => {} }));

/** 글 칸 하나 + '닫기'(바깥 누르기 자리) + '올리기' 폼 */
function Form({ onClose, since = null }: { onClose: () => void; since?: unknown }) {
  const [text, setText] = useState('');
  const guard = useLeaveGuard(useEdited([text], since));
  return (
    <View>
      <Pressable onPress={() => setText((t) => t + 'a')}>
        <Text>치기</Text>
      </Pressable>
      <Pressable onPress={() => setText('')}>
        <Text>지우기</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          if (guard.hold(onClose)) onClose();
        }}>
        <Text>닫기</Text>
      </Pressable>
      <Pressable onPress={() => guard.leave(onClose)}>
        <Text>올리기</Text>
      </Pressable>
      {guard.dialog}
    </View>
  );
}

describe('적던 폼 닫기 확인 (useLeaveGuard)', () => {
  it('아무것도 안 적었으면 바로 닫아요', async () => {
    const onClose = jest.fn();
    await render(<Form onClose={onClose} />);
    await fireEvent.press(screen.getByText('닫기'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('작성을 그만할까요?')).toBeNull();
  });

  it('적었으면 묻고 · [계속 쓰기] 면 그대로 · [나가기] 면 닫아요', async () => {
    const onClose = jest.fn();
    await render(<Form onClose={onClose} />);
    await fireEvent.press(screen.getByText('치기'));
    await fireEvent.press(screen.getByText('닫기'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('작성을 그만할까요?')).toBeTruthy();
    expect(screen.getByText('적은 내용은 사라져요.')).toBeTruthy();
    await fireEvent.press(screen.getByText('계속 쓰기'));
    expect(screen.queryByText('작성을 그만할까요?')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('닫기'));
    await fireEvent.press(screen.getByText('나가기'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('적었다가 다 지우면 다시 안 물어요', async () => {
    const onClose = jest.fn();
    await render(<Form onClose={onClose} />);
    await fireEvent.press(screen.getByText('치기'));
    await fireEvent.press(screen.getByText('지우기'));
    await fireEvent.press(screen.getByText('닫기'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('올리기를 마치고 나갈 때는 묻지 않아요', async () => {
    const onClose = jest.fn();
    await render(<Form onClose={onClose} />);
    await fireEvent.press(screen.getByText('치기'));
    await fireEvent.press(screen.getByText('올리기'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('작성을 그만할까요?')).toBeNull();
  });

  it('since 가 바뀌면(시트를 다시 열면) 그때 값이 처음 값이에요', async () => {
    const onClose = jest.fn();
    const r = await render(<Form onClose={onClose} since={1} />);
    await fireEvent.press(screen.getByText('치기'));
    await act(async () => r.rerender(<Form onClose={onClose} since={2} />));
    await fireEvent.press(screen.getByText('닫기'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('바뀐 게 없이 올리기(수정 없이 저장)를 해도 나가요', async () => {
    const onClose = jest.fn();
    await render(<Form onClose={onClose} />);
    await fireEvent.press(screen.getByText('올리기'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('올리기 뒤 칸을 비워도(저장 성공 뒤 초기화) 나가기가 사라지지 않아요', async () => {
    const onClose = jest.fn();
    await render(<Form onClose={onClose} />);
    await fireEvent.press(screen.getByText('치기'));
    await act(async () => {
      fireEvent.press(screen.getByText('올리기'));
      fireEvent.press(screen.getByText('지우기'));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
