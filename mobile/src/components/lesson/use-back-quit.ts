import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * 안드로이드 뒤로 가기 버튼: 학습 화면에서 바로 나가지 않고 X 와 같은 '정말 그만할까요?' 창을 열어요 (창이 떠 있으면 창만 닫아요).
 * active 가 false 면(다 끝낸 뒤 · 이어서 하기 창이 떠 있을 때) 평소처럼 뒤로 가요. iOS 에는 이 버튼이 없어서 아무 일도 안 해요.
 */
export function useBackQuit(toggleQuit: () => void, active = true) {
  const fn = useRef(toggleQuit);
  useEffect(() => {
    fn.current = toggleQuit;
  });
  useEffect(() => {
    // 뒤로 가기 버튼은 안드로이드만 (웹 · iOS 에는 BackHandler 가 없어요)
    if (!active || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      fn.current();
      return true;
    });
    return () => sub.remove();
  }, [active]);
}
