import type { ReactNode } from 'react';

import { Foot } from '@/components/ui/foot';

/**
 * 화면 아래 고정 바: 행동 버튼(신청하기 · 보내기 등)은 늘 여기에 둬요.
 * 프로토타입 .lg-dcta 와 같아요 — 크림 바탕 · 위쪽 잉크 선. 버튼이 여럿이면 칸을 똑같이 나눠요.
 * 자리 · 여백은 앱 전체 아래 버튼 줄 규칙(ui/foot FOOT)을 따라요: 위 12 · 안전 영역 위 18 · 양옆 16.
 */
export function BottomBar({ children }: { children: ReactNode }) {
  return <Foot>{children}</Foot>;
}
