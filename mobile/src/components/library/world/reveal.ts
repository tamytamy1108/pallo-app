import { createContext, useContext } from 'react';

/**
 * 지도 아래 카드(퀘스트 · 초급 중급 고급 / 교재 보기)가 떠 있는 탭 바에 가리면 라이브러리 화면을 올려 주는 함수 (사용자 요청 2026-12-07).
 * bottom: 카드 아래 끝의 창 안 y (그림자까지). 라이브러리 화면이 주고, 없으면(다른 화면 · 테스트) 아무것도 안 해요.
 */
export type RevealAboveTabs = (bottom: number) => void;

export const RevealAboveTabsContext = createContext<RevealAboveTabs | null>(null);

export const useRevealAboveTabs = () => useContext(RevealAboveTabsContext);

/** 탭 바 위로 이만큼 띄워요 */
export const REVEAL_GAP = 12;

/**
 * 얼마나 올릴지: 카드 아래 끝(bottom)이 탭 바 위 끝 − REVEAL_GAP 보다 아래면 그 차이, 아니면 0.
 * barTop = 창 높이 − 탭 바 아래 여백 − 탭 바 높이 (components/tab-bar 와 같은 값)
 */
export function revealOffset(bottom: number, barTop: number): number {
  const over = bottom - (barTop - REVEAL_GAP);
  return over > 0.5 ? Math.ceil(over) : 0;
}
