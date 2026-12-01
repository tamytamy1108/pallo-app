import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/**
 * 화면을 떠나면 그 화면의 시작 창(단계 팝업)을 닫아요 — 다른 화면이 위로 오거나, 탭을 바꾸거나, 브라우저 뒤로 · 앞으로 가도
 * 창이 새 화면 위에 남지 않게. (2026-11-29: 대화문 레슨 위에 과 화면의 '오늘의 패턴' 창이 떠 있던 것)
 */
export function useCloseOnBlur(close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useFocusEffect(
    useCallback(
      () => () => {
        latest.current();
      },
      [],
    ),
  );
}
