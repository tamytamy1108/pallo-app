import type { Badge } from '@/data/my';

import { dropPopups, finishPopup, getPopupEngine, requestPopup, resetPopupEngine, setPopupOwner, takeNextPopup, type PopupRequest } from '../popup-engine';

jest.mock('@/lib/device-storage', () => ({ readRaw: () => null, removeAllSaved: jest.fn(), writeLater: jest.fn() }));

const badge = (code: string): PopupRequest => ({ id: `badge:${code}`, kind: 'badge', payload: { code } as Badge });
const notice: PopupRequest = { id: 'notice', kind: 'notice', payload: [], remember: 'session' };
const reward: PopupRequest = { id: 'reward:r1', kind: 'reward', payload: 'r1' };

/** 하나 띄우고 닫기 */
function showAndClose() {
  const r = takeNextPopup();
  if (r) finishPopup(r.id);
  return r?.id ?? null;
}

describe('팝업 엔진', () => {
  beforeEach(() => {
    resetPopupEngine();
    setPopupOwner('u1');
  });

  it('한 번 뜬 팝업은 다시 요청해도 안 떠요 (탭을 옮길 때마다 같은 배지가 다시 뜨던 것)', () => {
    requestPopup(badge('streak-7'));
    expect(showAndClose()).toBe('badge:streak-7');

    // 서버가 아직 안 본 배지로 다시 내려줘도 (본 것으로 보내기 전 · 실패)
    requestPopup(badge('streak-7'));
    expect(getPopupEngine().queue).toHaveLength(0);
    expect(takeNextPopup()).toBeNull();
  });

  it('줄에 있거나 떠 있는 팝업을 또 요청해도 한 번만 서요', () => {
    requestPopup(badge('a'));
    requestPopup(badge('a'));
    expect(getPopupEngine().queue).toHaveLength(1);
    takeNextPopup();
    requestPopup(badge('a'));
    expect(getPopupEngine().queue).toHaveLength(0);
  });

  it('한 번에 하나만 — 떠 있는 동안은 다음을 꺼내지 않아요', () => {
    requestPopup(badge('a'));
    requestPopup(badge('b'));
    expect(takeNextPopup()?.id).toBe('badge:a');
    expect(takeNextPopup()).toBeNull();
    finishPopup('badge:a');
    expect(takeNextPopup()?.id).toBe('badge:b');
  });

  it('차례: 연동 반려 → 시즌 보상 → 새 배지 → 공지 (같은 종류는 먼저 온 것부터)', () => {
    requestPopup(notice);
    requestPopup(badge('a'));
    requestPopup(badge('b'));
    requestPopup(reward);
    requestPopup({ id: 'linkRejected:1', kind: 'linkRejected', payload: { link: {} as never, total: 1 }, remember: 'session' });
    expect([showAndClose(), showAndClose(), showAndClose(), showAndClose(), showAndClose()]).toEqual([
      'linkRejected:1',
      'reward:r1',
      'badge:a',
      'badge:b',
      'notice',
    ]);
  });

  it('[배지 보기]: 줄에 남은 배지만 띄우지 않고 치우고, 다른 종류는 남겨요', () => {
    requestPopup(badge('a'));
    requestPopup(badge('b'));
    requestPopup(badge('c'));
    requestPopup(notice);
    takeNextPopup(); // a 가 떠 있음
    expect(dropPopups('badge').map((r) => r.id)).toEqual(['badge:b', 'badge:c']);
    finishPopup('badge:a');
    expect(showAndClose()).toBe('notice');
    // 치운 배지도 처리됨 — 다시 요청해도 안 떠요
    requestPopup(badge('b'));
    expect(takeNextPopup()).toBeNull();
  });

  it('처리됨은 사용자별 — 같은 기기에서 다른 계정은 같은 배지를 받아요', () => {
    requestPopup(badge('streak-7'));
    showAndClose();
    setPopupOwner('u2');
    requestPopup(badge('streak-7'));
    expect(showAndClose()).toBe('badge:streak-7');
  });

  it('사용자가 바뀌면 앞 사용자의 줄 · 떠 있던 팝업을 비워요', () => {
    requestPopup(badge('a'));
    requestPopup(badge('b'));
    takeNextPopup();
    setPopupOwner('u2');
    expect(getPopupEngine()).toEqual({ queue: [], current: null });
  });
});
