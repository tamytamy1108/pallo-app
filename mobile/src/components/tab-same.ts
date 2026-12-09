/**
 * 아래 탭 화면을 다시 그릴 때 (components/tab-bar TabContent): 그 탭이 보이거나 숨을 때 · 그 탭의 길(주소 · params)이 바뀔 때만.
 * 예전엔 탭을 옮길 때마다 가 본 탭이 모두 다시 그려졌어요 (느린 폰에서 한 번에 0.1~0.4초 · 2026-12-09).
 * 주의: 길(route)은 params 가 바뀌면 새 것이 되지만 안쪽 화면 쌓기(중첩 Stack 의 state)는 같은 길로 와요 —
 * 지금 아래 탭 다섯은 모두 화면 하나(중첩 navigator 없음)라 괜찮아요. 탭 안에 Stack 을 두면 여기서 그 state 도 비교해야 해요.
 */
export type TabProps = { focused: boolean; descriptor: { route: object } };

export const sameTab = (a: TabProps, b: TabProps) => a.focused === b.focused && a.descriptor.route === b.descriptor.route;
