import { BandFade } from '@/components/lesson/band-fade';
import { BODY_GAP, BODY_TOP } from '@/components/lesson/lesson-ui';
import { createContext, useCallback, useContext, useRef, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { useKeyboardLift, useKeyboardPinEnd } from '@/components/ui/end-on-keyboard';
import { useFootPadStyle } from '@/components/ui/foot';
import { Colors, ScrollEnd } from '@/constants/theme';
import type { Task } from '@/data/lessons';

/** 레슨 진행기가 문제 화면에 내려 주는 것 (프로토타입 TK · tkMark · tkNext · lsPeek) */
export type TaskApi = {
  task: Task;
  index: number;
  total: number;
  isLast: boolean;
  /** 다음으로 가는 버튼 이름: 마지막 문제이고 구역이 끝나면 '완료하기', 아니면 '다음' (모든 레벨 같은 규칙) */
  goLabel: string;
  soundOff: boolean;
  noSpeak: boolean;
  /** 표현 저장 출처 (예: 'Lv.1 1과 · 대화문') */
  source: string;
  /** 결과 기록 — 문제마다 마지막 결과가 최종 점수. once: 이미 기록했으면 그대로 */
  mark: (ok: boolean, once?: boolean) => void;
  next: () => void;
  /** 이 문제를 처음부터 다시 (짝 맞추기 '한 번 더' · 순서 '한 번 더') */
  again: () => void;
  /** 다음 자리에 문제 끼워 넣기 (역할 고르기 → 내 대사들) */
  insertAfter: (tasks: Task[]) => void;
  /** 보라 팔로 빼꼼 한마디 */
  peek: (line: [string, string]) => void;
  setFootH: (h: number) => void;
  /** 레벨 테스트: 기회 한 번 (처음 틀리면 바로 오답 · 다시 고르기 없음) */
  oneTry?: boolean;
};

export const TaskCtx = createContext<TaskApi | null>(null);
export function useTask() {
  const c = useContext(TaskCtx);
  if (!c) throw new Error('useTask 는 레슨 진행기 안에서만 써요');
  return c;
}

/**
 * 한 문제 화면 틀 (프로토타입 #lsBody + #lsFoot): 위는 스크롤(아래 칸 위 BandFade 로 흐리게), 아래는 버튼 자리 고정.
 * 아래 높이를 진행기에 알려 줘요 → 보라 팔로가 버튼 위 빈 곳에서 나와요.
 */
export function TaskLayout({ children, foot, scrollRef, onScrollY }: { children: ReactNode; foot?: ReactNode; scrollRef?: RefObject<ScrollViewInstance | null>; onScrollY?: (y: number) => void }) {
  const { setFootH } = useTask();
  // 키보드가 올라오면 아래 조작 묶음(쓰기 칸 · 버튼)이 키보드와 같은 프레임에 따라 올라가요 (UI 스레드 · 2026-12-04)
  // 맨 아래를 보고 있었으면 본문도 같이 붙어 올라가요
  const kbBox = useRef<ViewInstance>(null);
  const kb = useKeyboardLift(kbBox);
  const pin = useKeyboardPinEnd(kb.lift);
  const footPad = useFootPadStyle(kb.lift);
  const pinRef = pin.ref;
  // 화면이 들고 있는 스크롤 ref(고른 칸 보이게 내리기 등)에도 같은 스크롤 칸을 이어 줘요
  const setScroll = useCallback(
    (node: Animated.ScrollView | null) => {
      pinRef(node);
      if (scrollRef) scrollRef.current = node;
    },
    [pinRef, scrollRef],
  );
  return (
    <View ref={kbBox} onLayout={kb.onLayout} style={styles.flex}>
    <Animated.View style={[styles.flex, kb.style]}>
      <View style={styles.flex}>
        <Animated.ScrollView
          ref={setScroll}
          onContentSizeChange={pin.onContentSizeChange}
          style={styles.flex}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onScroll={onScrollY ? (e) => onScrollY(e.nativeEvent.contentOffset.y) : undefined}>
          {children}
        </Animated.ScrollView>
      </View>
      {/* 아래 칸 자리: 앱 전체 아래 버튼 줄 규칙 (ui/foot) — 안전 영역 위 18 · 키보드가 올라오면 같은 프레임에 접혀 키보드 위 10 */}
      <Animated.View style={[styles.foot, footPad]} onLayout={(e) => setFootH(e.nativeEvent.layout.height)}>
        {/* 리액션 띠 위 흐림: 위 내용이 띠 앞에서 잘리지 않고 스르르 사라져요 (모든 문제 같은 BandFade) */}
        <BandFade />
        {foot}
      </Animated.View>
    </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: BODY_GAP },
  foot: { paddingHorizontal: 20, paddingTop: 10, gap: 10, backgroundColor: Colors.cream },
});
