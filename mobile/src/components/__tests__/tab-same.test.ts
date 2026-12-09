/**
 * 아래 탭 화면은 그 탭이 보이거나 숨을 때 · 그 탭의 길이 바뀔 때만 다시 그려요 (tab-same · tab-bar TabContent · 2026-12-09 속도).
 * 다른 탭으로 옮길 때 가 본 탭이 모두 다시 그려지던 것을 막아요.
 */
import { sameTab } from '../tab-same';

const route = { key: 'home-1', name: 'home' };

it('같은 길 · 같은 보임이면 다시 그리지 않아요', () => {
  expect(sameTab({ focused: false, descriptor: { route } }, { focused: false, descriptor: { route } })).toBe(true);
});

it('보임이 바뀌면 다시 그려요', () => {
  expect(sameTab({ focused: false, descriptor: { route } }, { focused: true, descriptor: { route } })).toBe(false);
});

it('길이 새 것이면(주소 · params 가 바뀜) 다시 그려요', () => {
  expect(sameTab({ focused: true, descriptor: { route } }, { focused: true, descriptor: { route: { ...route } } })).toBe(false);
});
