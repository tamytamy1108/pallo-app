import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, View, type ViewProps } from 'react-native';

/*
 * 말풍선 · 피드백 칸이 줄바꿈된 글의 가장 긴 줄에 딱 맞게 (웹만).
 * 앱(iOS · Android)은 글 상자가 원래 가장 긴 줄만큼이라 그대로예요. 웹(CSS)은 글이 줄을 바꾸면 상자가 남은 폭을 다 써서
 * 오른쪽 여백이 왼쪽보다 넓어 보였어요 — 대화 칸 양옆 간격은 같아야 해요 (사용자 2026-12-08).
 * 글자 · 알약 · 아이콘이 실제로 그려진 오른쪽 끝을 재서 칸 너비를 그만큼(+ 안쪽 여백)으로 줄여요. 줄이 바뀌지 않게 1 더 줘요.
 * absolute 로 얹은 것(말풍선 안 듣기 버튼)은 재지 않아요 — 그 자리는 칸의 오른쪽 안쪽 여백(paddingRight 48)이 맡아요.
 */

const px = (v: string) => parseFloat(v) || 0;

/** el 과 box 사이(box 는 빼고)에 absolute · fixed 칸이 있으면 true — 한 번 잴 때 본 칸은 기억해요 (조상마다 다시 안 읽게) */
const hung = (el: Element | null, box: Element, seen: Map<Element, boolean>): boolean => {
  if (!el || el === box) return false;
  const known = seen.get(el);
  if (known !== undefined) return known;
  const v = /^(absolute|fixed)$/.test(getComputedStyle(el).position) || hung(el.parentElement, box, seen);
  seen.set(el, v);
  return v;
};

/** 테두리(왼 · 오) · 바탕색이 있는 칸 = 알약 · 형광펜처럼 글보다 넓게 그려지는 것 */
const drawn = (el: Element) => {
  if (el.tagName === 'svg' || el.tagName === 'IMG') return true;
  const s = getComputedStyle(el);
  const bg = s.backgroundColor;
  return px(s.borderLeftWidth) > 0 || px(s.borderRightWidth) > 0 || (!!bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg));
};

/** 재서 줄였으면(또는 줄일 게 없으면) true · 안 보이거나 글이 없어 못 쟀으면 false — 못 잰 건 다음에 다시 재요 */
export function hugBox(box: HTMLElement): boolean {
  // 검사(scripts/qa noLooseBubble)가 찾을 표시
  box.dataset.hug = '1';
  box.style.width = '';
  const rect = box.getBoundingClientRect();
  if (!rect.width || !box.offsetWidth) return false;
  // 나타날 때 커지는 움직임(scale) 중에도 같은 값이 나오게 화면 좌표 → 칸 좌표
  const k = box.offsetWidth / rect.width;
  const s = getComputedStyle(box);
  const sideL = px(s.borderLeftWidth) + px(s.paddingLeft);
  const sideR = px(s.borderRightWidth) + px(s.paddingRight);
  const left = rect.left + sideL / k;
  let right = -Infinity;
  const seen = new Map<Element, boolean>();
  const range = document.createRange();
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim() || hung(n.parentElement, box, seen)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 0) right = Math.max(right, r.right);
  }
  for (const el of box.querySelectorAll('*')) {
    if (hung(el, box, seen) || !drawn(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0) right = Math.max(right, r.right);
  }
  if (!Number.isFinite(right)) return false;
  const need = Math.ceil((right - left) * k + sideL + sideR + 1);
  if (need < box.offsetWidth - 1) box.style.width = `${need}px`;
  return true;
}

type HostRef = ComponentRef<typeof View>;
/** 다시 잴지 정하는 열쇠: 글 · 칸 모양(웹 스타일 이름 — 여백이 바뀌면 달라져요) · 화면 폭 */
const keyOf = (e: HTMLElement) => `${e.textContent ?? ''}|${e.className}|${window.innerWidth}`;

/**
 * 말풍선 View 의 ref 로 넘겨요: `<View ref={hug} style={styles.bubble}>` — 글이 바뀌거나(뜻 보기 · AI 교정이 늦게 와도)
 * 글꼴이 늦게 오거나 화면 폭이 바뀌면 다시 재요. 앱(iOS · Android)에선 아무것도 안 해요.
 * 그릴 때마다 다시 재지 않아요 — 글 · 화면 폭이 그대로면 건너뛰어요 (대화 화면은 글자를 칠 때마다 다시 그려서, 말풍선마다
 * 재면 긴 대화에서 입력이 느려져요 · 검토 2026-12-08). 칸이 부모보다 넓어지면(부모만 좁아질 때) 다시 재요.
 * 칸에 width 를 넘기는 곳엔 쓰지 마세요 (잴 때 width 를 비워요).
 */
export function useHugText(): ((node: HostRef | null) => void) | undefined {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const done = useRef('');
  const hug = useCallback((e: HTMLElement) => {
    done.current = hugBox(e) ? keyOf(e) : '';
  }, []);
  useLayoutEffect(() => {
    if (el && keyOf(el) !== done.current) hug(el);
  });
  useEffect(() => {
    if (!el) return;
    const again = () => hug(el);
    const mo = new MutationObserver(again);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    const parent = el.parentElement;
    const ro =
      parent && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (el.style.width && el.offsetWidth > parent.clientWidth + 1) again();
          })
        : null;
    if (parent) ro?.observe(parent);
    window.addEventListener('resize', again);
    document.fonts?.addEventListener?.('loadingdone', again);
    return () => {
      mo.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', again);
      document.fonts?.removeEventListener?.('loadingdone', again);
    };
  }, [el, hug]);
  // 같은 함수를 계속 넘겨야 그릴 때마다 ref 가 떼였다 붙지 않아요
  const ref = useCallback((node: HostRef | null) => setEl(node as unknown as HTMLElement | null), []);
  return Platform.OS === 'web' ? ref : undefined;
}

/** 글에 딱 맞는 말풍선 · 피드백 칸 — View 와 같아요 (웹에서만 가장 긴 줄에 맞춰 줄여요) */
export function HugView(props: ViewProps) {
  const hug = useHugText();
  return <View ref={hug} {...props} />;
}
