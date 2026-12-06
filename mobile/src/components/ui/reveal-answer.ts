/**
 * 답한 뒤 아래 결과 띠가 올라와 본문이 줄면, 정답(노란 칸) · 내가 고른 보기 · 뜻 · 해설 카드가 띠 아래로 숨을 때가 있어요.
 * 띠가 자리 잡은 뒤 그것들이 띠 위로 다 보이게 본문을 살짝 내려 줘요 (이미 다 보이면 그대로 · 위로는 안 올려요).
 * 다 못 담을 만큼 길면 정답 칸이 먼저예요 — 정답 칸 위쪽이 화면 위로 밀려나지 않을 만큼만 내려요.
 *   const { scrollRef: answerScrollRef, mark: markAnswer } = useRevealAnswer(!!done);
 *   <ScrollView ref={answerScrollRef}> … <View ref={markAnswer('ans')} collapsable={false}><Opt … /></View> …
 * 이름 'ans' 가 정답 칸이에요. 다른 이름(고른 보기 · 해설 · 'opts' 보기 묶음 전체)은 들어가면 좋은 것들.
 * 보기 묶음('opts')을 달면 정답이 이미 보여도 보기 후보가 모두 띠 위로 보이게 내려요 (사용자 요청 2026-12-04).
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/** 결과 띠 위 크림색 흐림(26)에 가리지 않을 만큼 */
const BOTTOM_ROOM = 34;
/** 위로 밀어 올릴 때 정답 칸 위에 남길 틈 */
const TOP_ROOM = 12;
/** 띠가 그려진 뒤 한 번 · 보기 뜻 · 해설 카드가 톡 나타난 뒤 한 번 더 */
const REVEAL_AT_MS = [140, 560];

type Box = { top: number; bottom: number };

/** 엄지 자리 ref(useThumbGap) 와 보이게 할 칸 표시를 한 칸에 같이 달 때 */
export const withMark = (r: RefObject<ViewInstance | null>, m: (v: ViewInstance | null) => void) => (v: ViewInstance | null) => {
  r.current = v;
  m(v);
};
type Measurable = Pick<ViewInstance, 'measureInWindow'>;

const boxOf = (v: Measurable | null | undefined) =>
  new Promise<Box | null>((done) => {
    if (!v?.measureInWindow) return done(null);
    v.measureInWindow((_x, y, _w, h) => done(h > 0 ? { top: y, bottom: y + h } : null));
  });

export function useRevealAnswer(on: boolean, scrollRef?: RefObject<ScrollViewInstance | null>) {
  const own = useRef<ScrollViewInstance>(null);
  const scroll = scrollRef ?? own;
  // 렌더 중에 ref 를 읽지 않게 칸 목록은 처음 한 번 만든 그릇에 담아요
  const [marks] = useState(() => new Map<string, ViewInstance>());
  const [mark] = useState(() => {
    const setters = new Map<string, (v: ViewInstance | null) => void>();
    /** 보이게 할 칸에 다는 ref (이름마다 같은 함수라 다시 그려도 그대로) */
    return (name: string) => {
      let set = setters.get(name);
      if (!set) {
        set = (v) => {
          if (v) marks.set(name, v);
          else marks.delete(name);
        };
        setters.set(name, set);
      }
      return set;
    };
  });
  const still = useReducedMotion();

  useEffect(() => {
    if (!on) return;
    let live = true;
    const run = async () => {
      const sv = scroll.current;
      if (!sv) return;
      const [view, content] = await Promise.all([boxOf(sv), boxOf(sv.getInnerViewRef?.())]);
      const entries = await Promise.all([...marks].map(async ([name, v]) => [name, await boxOf(v)] as const));
      if (!live || !view || !content) return;
      const boxes = entries.filter((e): e is readonly [string, Box] => e[1] != null);
      if (!boxes.length) return;
      const main = boxes.find(([name]) => name === 'ans')?.[1] ?? boxes[0][1];
      const all = boxes.reduce<Box>((u, [, b]) => ({ top: Math.min(u.top, b.top), bottom: Math.max(u.bottom, b.bottom) }), main);
      const bottom = view.bottom - BOTTOM_ROOM;
      const top = view.top + TOP_ROOM;
      // 다 보이게 내리되 정답 칸이 위로 밀려나지 않게 · 정답 칸만큼은 꼭
      const by = Math.max(main.bottom - bottom, Math.min(all.bottom - bottom, main.top - top));
      if (by <= 1) return;
      sv.scrollTo({ y: view.top - content.top + by, animated: !still });
    };
    const timers = REVEAL_AT_MS.map((ms) => setTimeout(() => void run(), ms));
    return () => {
      live = false;
      timers.forEach(clearTimeout);
    };
  }, [on, scroll, still, marks]);

  return { scrollRef: scroll, mark };
}
