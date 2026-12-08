import { createContext, useContext, useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { BODY_GAP, BODY_TOP } from '@/components/lesson/lesson-ui';
import { ScrollView, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { BandFade } from '@/components/lesson/band-fade';
import { useFootPadStyle } from '@/components/ui/foot';

import { Colors, ScrollEnd } from '@/constants/theme';

import type { LogItem, Task34 } from './types';

/** 진행기가 문제(블록)에게 주는 것 (프로토타입 TK + tkNext · tkMark …) */
export type Runner = {
  soundOff: boolean;
  noSpeak: boolean;
  toggleNoSpeak: () => void;
  /** 마지막 문제면 '완료하기' */
  goLabel: string;
  /** 단계의 마지막 문제예요 */
  last: boolean;
  next: () => void;
  /** 이 문제의 결과 (처음 결과만 시간 기록) */
  mark: (ok: boolean) => void;
  combo: number;
  setCombo: (n: number) => void;
  log: (x: LogItem) => void;
  logs: () => LogItem[];
  /** 지금 문제 바로 뒤에 끼워요 (고른 질문 · 편 고르기 뒤 리허설) */
  insert: (tasks: Task34[]) => void;
  /** 지금 문제 뒤를 모두 이걸로 바꿔요 (저널 → 다시 읽기) */
  replaceRest: (tasks: Task34[]) => void;
  /** 최종 점수를 직접 정해요 (디베이트 20점 → 5점) */
  setScore: (right: number, total: number) => void;
  /** 위 작은 안내를 잠깐 바꿔요 (꼬리 질문) — null 이면 문제 것 */
  setKick: (k: string | null) => void;
  /** 같은 문제를 처음 상태로 다시 */
  again: () => void;
  /** 표현 저장 출처 (예: 'Lv.3 #101 The Present · KEYWORDS 익히기') */
  source: string;
  /** 교재 레벨 (3 · 4) — 말하기 필수 문장 수가 달라요 */
  lv?: number;
  /** 매치 최고 기록 열쇠 */
  bestKey: string;
  /** 보라 팔로가 오른쪽 옆에서 빼꼼 나와 한마디 (첫 오답 안내 등) */
  peek: (line: [string, string]) => void;
  /** 이 회차의 좋은 표현 — 모범 답에서 노랑 형광펜 (없으면 빈 목록) */
  phrases?: string[];
};
export const RunnerCtx = createContext<Runner | null>(null);
export function useRunner() {
  const r = useContext(RunnerCtx);
  if (!r) throw new Error('useRunner: TaskRunner 안에서만 써요');
  return r;
}

/** 문제 본문 (스크롤) · 결과가 아래에 생기면 끝까지 내려가요 */
/** center: 내용이 짧으면 화면 가운데에 (결과 화면) */
/** scrollRef: 블록이 본문을 직접 움직일 때 (예문 만들기 — 지금 쓰는 카드를 키보드 위로) */
export function Body({ children, toEnd, center, scrollRef }: { children: ReactNode; toEnd?: unknown; center?: boolean; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null> }) {
  const own = useRef<ComponentRef<typeof ScrollView>>(null);
  const ref = scrollRef ?? own;
  useEffect(() => {
    if (toEnd == null || toEnd === false) return;
    const t = setTimeout(() => ref.current?.scrollToEnd({ animated: true }), 150);
    return () => clearTimeout(t);
  }, [toEnd]);
  return (
    <ScrollView ref={ref} style={styles.flex} contentContainerStyle={center ? [styles.body, styles.bodyCenter] : styles.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

/** 아래 고정 칸 (프로토타입 #lsFoot): 말하기가 어려워요 · 답하는 방식 · 행동 단추 */
export function Foot({ children }: { children: ReactNode }) {
  // 자리: 앱 전체 아래 버튼 줄 규칙 (ui/foot) — 안전 영역 위 18 · 키보드만큼 올라간 칸(KeyboardLiftView) 안이면 같은 프레임에 접혀 키보드 위 10
  const pad = useFootPadStyle();
  return (
    <Animated.View style={[styles.foot, pad]}>
      <FootFade />
      {children}
    </Animated.View>
  );
}

/** 아래 고정 칸 위 흐림: 글이 칸 밑으로 스르르 사라지게 (리액션이 떠 있는 느낌) · 모든 레벨 · 상황 맵 같은 리액션 띠 흐림 (lesson/band-fade) — 아래 칸의 첫 자식으로 */
export const FootFade = BandFade;


const styles = StyleSheet.create({
  bodyCenter: { flexGrow: 1, justifyContent: 'center' },
  flex: { flex: 1 },
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: BODY_GAP },
  // 아래 고정 칸: 모든 레벨 같은 여백 · 칸 사이 10 (Lv.0~2 TaskLayout foot)
  foot: { paddingHorizontal: 20, paddingTop: 10, gap: 10, backgroundColor: Colors.cream },
});
