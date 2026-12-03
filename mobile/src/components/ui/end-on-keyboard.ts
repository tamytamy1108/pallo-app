import { useEffect, useState, type RefObject } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * 대화 화면: 키보드가 올라오면 맨 아래(가장 최근 말)로 다시 내려가요.
 * 화면이 키보드만큼 줄어도 스크롤 자리는 그대로라, 방금 받은 질문이 쓰기 칸 · 키보드 밑으로 숨어서요 (2026-12-02).
 */
export function useEndOnKeyboard(scroll: RefObject<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>, on = true) {
  useEffect(() => {
    if (!on) return;
    const sub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), Platform.OS === 'ios' ? 120 : 40);
    });
    return () => sub.remove();
  }, [scroll, on]);
}

/**
 * KeyboardAvoidingView 를 감싸는 View(box)의 onLayout 에 붙여요: 화면 안 세로 자리(위 줄 · 안전 영역 아래)를 재서 keyboardVerticalOffset 으로 넘겨요.
 * KeyboardAvoidingView 는 부모 안 자리로만 계산해서, 위 줄 높이만큼 덜 올라가 쓰기 칸이 키보드에 가렸어요 (2026-12-03).
 */
export function useKeyboardTop(box: RefObject<{ measureInWindow: (cb: (x: number, y: number) => void) => void } | null>) {
  const [top, setTop] = useState(0);
  const onLayout = () => box.current?.measureInWindow((_x, y) => setTop(Math.max(0, Math.round(y))));
  return [top, onLayout] as const;
}
