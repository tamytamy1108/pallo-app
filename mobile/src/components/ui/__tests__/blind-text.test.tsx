/**
 * 리스닝 룸 '영어 가리기' (테스트 앱 2026-12-10: 안드로이드에서 영어가 안 가려짐).
 * 폰은 그림자 흐림을 쓰지 않고 글자를 안 그린 뒤(opacity 0) 막대로 덮어요. 웹만 흐림.
 */
import { render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { BlindText } from '../blind-text';

const props = { style: { fontSize: 15 }, webBlur: { color: 'transparent', textShadowRadius: 12 }, cover: { backgroundColor: 'gray' } };
const setOS = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
afterEach(() => setOS('ios'));

it.each(['android', 'ios'] as const)('%s: 가리면 글자를 안 그리고(투명) 막대로 덮어요 — 그림자 흐림은 쓰지 않아요', async (os) => {
  setOS(os);
  await render(<BlindText hidden {...props}>Window seat, please.</BlindText>);
  const text = screen.getByText('Window seat, please.', { includeHiddenElements: true });
  // 화면 읽기(접근성)에도 안 보여요
  expect(screen.queryByText('Window seat, please.')).toBeNull();
  const flat = StyleSheet.flatten(text.props.style);
  expect(flat.textShadowRadius).toBeUndefined();
  expect(flat.color).not.toBe('transparent');
  // 글자를 감싼 칸이 투명이에요
  let node = text.parent;
  let hiddenWrap = false;
  while (node) {
    if (StyleSheet.flatten(node.props?.style)?.opacity === 0) hiddenWrap = true;
    node = node.parent;
  }
  expect(hiddenWrap).toBe(true);
  expect(screen.getByTestId('listen-blind')).toBeTruthy();
});

it('웹은 흐림 그대로 · 안 가리면 글자 그대로', async () => {
  setOS('web');
  await render(<BlindText hidden {...props}>Hi.</BlindText>);
  expect(StyleSheet.flatten(screen.getByText('Hi.').props.style).color).toBe('transparent');
  setOS('android');
  await render(<BlindText hidden={false} {...props}>Open.</BlindText>);
  expect(screen.queryByTestId('listen-blind')).toBeNull();
});
