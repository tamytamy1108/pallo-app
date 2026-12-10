import { useState } from 'react';

/**
 * 한 번이라도 연 시트만 그려요 — 글 카드마다 닫힌 시트(댓글 · 좋아요 · 신고 · 내 글 메뉴) 3~4개를 미리 만들어서,
 * 라운지를 열 때 카드 수 × 시트만큼 그리느라 멈칫했어요 (2026-12-10 · 느린 폰 라운지 탭 1.8초 멈춤). 연 뒤엔 남겨 둬요 (닫히는 움직임 그대로).
 */
export function useOpened<K extends string>(sheet: K | null) {
  const [opened, setOpened] = useState<ReadonlySet<K>>(() => new Set());
  if (sheet && !opened.has(sheet)) setOpened(new Set(opened).add(sheet));
  return (k: K) => sheet === k || opened.has(k);
}
