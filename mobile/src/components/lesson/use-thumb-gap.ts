import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent, type ViewInstance } from 'react-native';

/**
 * 고르기 답 버튼 자리 (2026-11-30 정한 것 · 레슨 고르기 · 상황 맵 롤플레이 · 상황 퀴즈 같이 써요).
 * 답 버튼은 질문 아래 여백을 두고 시작해요 (엄지에 가깝게). 화면 높이로 한 번만 정해서, 답한 뒤 결과 띠가 올라와도 버튼이 움직이지 않아요.
 * 모든 문제 공통 질문 → 답 28px(ASK_GAP) 위에 더해요: 큰 폰(844) +60 · 중간(812) 약 +43 (2026-12-02 반으로 · 위 여백이 크다고 해서) · 작은 폰(740 이하) +0 — 작은 폰은 틀렸을 때 나오는 보라 팔로 · 결과 띠 자리가 모자라요.
 * 질문이 길면 여백을 줄여요: 첫 보기가 화면 가운데보다 아래로 내려가지 않게. 보기 묶음이 길어서 내리면 아래가 넘치면 내리지 않아요. 처음 그릴 때 여백 없이 잰 자리로 한 번만 정해요 (재는 동안 보기는 잠깐 투명 · measuring).
 * 힌트 글이 질문과 보기 사이에 열리면 그 여백을 먼저 써요 (onAboveLayout) — 여백보다 길 때만 보기가 내려가요.
 */
export function useThumbGap() {
  const { height: winH } = useWindowDimensions();
  const [maxGap] = useState(() => Math.round(Math.max(0, Math.min(60, (winH - 740) * 0.6))));
  const [gap, setGap] = useState<number | null>(maxGap ? null : 0);
  const ref = useRef<ViewInstance>(null);
  // 재는 동안 보기가 투명해요 — 재기가 늦거나 안 끝나면(웹 배경 탭 · 느린 기기) 0.4초 뒤 여백 없이 보여 줘요 (시계가 도는데 카드가 안 보이지 않게)
  useEffect(() => {
    if (gap !== null) return;
    const t = setTimeout(() => setGap((g) => (g === null ? 0 : g)), 400);
    return () => clearTimeout(t);
  }, [gap]);
  const onLayout = () => {
    if (gap !== null) return;
    // 보기 묶음이 길면(짝 맞추기 6줄 · 질문 고르기 5개처럼) 내리지 않아요: 내린 뒤에도 묶음 끝이 화면 78% 안(아래 버튼 · 결과 띠 위)에 들어올 때만 (2026-12-02)
    ref.current?.measureInWindow((_x, y, _w, h) => setGap(Math.round(Math.max(0, Math.min(maxGap, winH / 2 - y, winH * 0.78 - (y + h))))));
  };
  /** 질문과 보기 사이에 새로 생긴 칸(힌트 글) 높이 — 칸 사이 10 포함 */
  const [above, setAbove] = useState(0);
  const onAboveLayout = (e: LayoutChangeEvent) => setAbove(Math.round(e.nativeEvent.layout.height) + 10);
  return { ref, onLayout, gap: Math.max(0, (gap ?? 0) - above), measuring: gap === null, onAboveLayout };
}
