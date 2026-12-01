import { useEffect, type RefObject } from 'react';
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
