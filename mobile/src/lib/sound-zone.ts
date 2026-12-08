/**
 * 누르는 소리를 내는 화면인지 화면 주소로 정해요 (2026-12-09 사용자) — 라이브러리와 학습 화면(레슨 · 퀘스트 · 과 · 리스닝 룸 · 자료 ·
 * 건너뛰기 테스트 · 교재)만 버튼 '톡' · 도레미가 나고, 홈 · 라운지 · 이벤트 · 마이 · 설정 · 알림은 조용해요. 소리 규칙은 lib/feedback TAP_SOUNDS.
 */
import { usePathname } from 'expo-router';
import { useLayoutEffect } from 'react';

import { setTapSoundZone } from './feedback';

const TAP_SOUND_PATH = /^\/(library|lesson|lesson0|lesson34|lessonja|scene|unit|listening|material|skip-test|book)(\/|$)/;

export const isTapSoundPath = (path: string) => TAP_SOUND_PATH.test(path);

/**
 * 루트 레이아웃에서 한 번 — 화면이 바뀔 때마다 누르는 소리를 켜고 꺼요.
 * useLayoutEffect: 새 화면이 열리며 제 effect 에서 내는 소리(마이 '뽁' 등)보다 먼저 정해지게 (useEffect 면 앞 화면 기준으로 울려요)
 */
export function useTapSoundZone() {
  const path = usePathname();
  useLayoutEffect(() => setTapSoundZone(isTapSoundPath(path)), [path]);
}
