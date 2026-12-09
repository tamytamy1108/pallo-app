import { renderHook } from '@testing-library/react-native';

import type { Badge } from '@/data/my';

import * as engine from '../popup-engine';
import { popupHost, resetPopupEngine, usePopups, type PopupControl, type PopupRequest } from '../popup-engine';

// 기기 저장소 대역 — 앱을 다시 켠 것처럼 엔진을 새로 불러와도 남아 있어요 (모듈을 새로 불러도 같은 칸을 쓰게 globalThis 에)
jest.mock('@/lib/device-storage', () => {
  const g = globalThis as { mockPopupDisk?: Record<string, string | null> };
  const disk = (g.mockPopupDisk ??= {});
  return {
    readRaw: (k: string) => disk[k] ?? null,
    removeAllSaved: jest.fn(),
    writeLater: (k: string, make: () => string | null) => {
      disk[k] = make();
    },
  };
});
const mockClock = { now: new Date('2026-12-09T10:00:00') };
jest.mock('@/components/home/attendance', () => ({ nowDate: () => mockClock.now }));

/** 앱을 껐다 켬 — 이번 실행 기억은 사라지고 기기 저장만 남은 새 엔진 */
async function restartApp(owner = 'u1') {
  let fresh!: typeof engine;
  jest.isolateModules(() => {
    fresh = jest.requireActual<typeof engine>('../popup-engine');
  });
  fresh.popupHost.setOwner(owner);
  const control = (await renderHook(() => fresh.usePopups())).result.current;
  return { popups: control, host: fresh.popupHost };
}

const badge = (code: string): PopupRequest => ({ id: `badge:${code}`, kind: 'badge', payload: { code } as Badge });
const notice: PopupRequest = { id: 'notice', kind: 'notice', payload: [], hide: 'session' };
const reward: PopupRequest = { id: 'reward:r1', kind: 'reward', payload: 'r1' };

/** 하나 띄우고 닫기 */
function showAndClose() {
  const r = popupHost.take();
  if (r) popupHost.finish(r.id);
  return r?.id ?? null;
}

describe('팝업 엔진', () => {
  // 팝업을 띄우는 곳처럼 제어 훅으로만 요청 · 치우기
  let popups: PopupControl;
  beforeEach(async () => {
    mockClock.now = new Date('2026-12-09T10:00:00');
    resetPopupEngine();
    popupHost.setOwner('u1');
    popups = (await renderHook(() => usePopups())).result.current;
  });

  it('한 번 뜬 팝업은 다시 요청해도 안 떠요 (탭을 옮길 때마다 같은 배지가 다시 뜨던 것)', () => {
    popups.request(badge('streak-7'));
    expect(showAndClose()).toBe('badge:streak-7');

    // 서버가 아직 안 본 배지로 다시 내려줘도 (본 것으로 보내기 전 · 실패)
    popups.request(badge('streak-7'));
    expect(popupHost.get().queue).toHaveLength(0);
    expect(popupHost.take()).toBeNull();
  });

  it('줄에 있거나 떠 있는 팝업을 또 요청해도 한 번만 서요', () => {
    popups.request(badge('a'));
    popups.request(badge('a'));
    expect(popupHost.get().queue).toHaveLength(1);
    popupHost.take();
    popups.request(badge('a'));
    expect(popupHost.get().queue).toHaveLength(0);
  });

  it('한 번에 하나만 — 떠 있는 동안은 다음을 꺼내지 않아요', () => {
    popups.request(badge('a'));
    popups.request(badge('b'));
    expect(popupHost.take()?.id).toBe('badge:a');
    expect(popupHost.take()).toBeNull();
    popupHost.finish('badge:a');
    expect(popupHost.take()?.id).toBe('badge:b');
  });

  it('차례: 연동 반려 → 시즌 보상 → 새 배지 → 공지 (같은 종류는 먼저 온 것부터)', () => {
    popups.request(notice);
    popups.request(badge('a'));
    popups.request(badge('b'));
    popups.request(reward);
    popups.request({ id: 'linkRejected:1', kind: 'linkRejected', payload: {} as never });
    expect([showAndClose(), showAndClose(), showAndClose(), showAndClose(), showAndClose()]).toEqual([
      'linkRejected:1',
      'reward:r1',
      'badge:a',
      'badge:b',
      'notice',
    ]);
  });

  it('[배지 보기]: 줄에 남은 배지만 띄우지 않고 치우고, 다른 종류는 남겨요', () => {
    popups.request(badge('a'));
    popups.request(badge('b'));
    popups.request(badge('c'));
    popups.request(notice);
    popupHost.take(); // a 가 떠 있음
    expect(popups.drop('badge').map((r) => r.id)).toEqual(['badge:b', 'badge:c']);
    popupHost.finish('badge:a');
    expect(showAndClose()).toBe('notice');
    // 치운 배지도 처리됨 — 다시 요청해도 안 떠요
    popups.request(badge('b'));
    expect(popupHost.take()).toBeNull();
  });

  it('처리됨은 사용자별 — 같은 기기에서 다른 계정은 같은 배지를 받아요', () => {
    popups.request(badge('streak-7'));
    showAndClose();
    popupHost.setOwner('u2');
    popups.request(badge('streak-7'));
    expect(showAndClose()).toBe('badge:streak-7');
  });

  it('사용자가 바뀌면 앞 사용자의 줄 · 떠 있던 팝업을 비워요', () => {
    popups.request(badge('a'));
    popups.request(badge('b'));
    popupHost.take();
    popupHost.setOwner('u2');
    expect(popupHost.get()).toEqual({ queue: [], current: null });
  });

  it('팝업을 띄우는 곳은 usePopups() 로만 — 엔진은 요청 · 치우기 함수를 따로 내보내지 않아요', () => {
    expect(Object.keys(engine).sort()).toEqual(['POPUP_ORDER', 'popupHost', 'resetPopupEngine', 'usePopups']);
    expect(Object.keys(popupHost).sort()).toEqual(['finish', 'get', 'setOwner', 'setPersist', 'take', 'useQueue']);
  });

  describe('다시 안 띄우기 (숨김) — 팝업마다 따로 저장하지 않고 엔진이', () => {
    it('기본(forever): 앱을 다시 켜도 안 떠요', async () => {
      popups.request(badge('streak-7'));
      showAndClose();
      const app = await restartApp();
      app.popups.request(badge('streak-7'));
      expect(app.host.take()).toBeNull();
    });

    it("'session': 이번 실행에선 다시 안 뜨고, 앱을 다시 켜면 또 떠요", async () => {
      popups.request(notice);
      showAndClose();
      popups.request(notice);
      expect(popupHost.take()).toBeNull();
      const app = await restartApp();
      app.popups.request(notice);
      expect(app.host.take()?.id).toBe('notice');
    });

    it("닫을 때 done('today'): 오늘은 앱을 다시 켜도 안 뜨고, 내일은 다시 떠요 ('오늘은 그만 보기')", async () => {
      popups.request(notice);
      const r = popupHost.take();
      popupHost.finish(r!.id, 'today');
      let app = await restartApp();
      app.popups.request(notice);
      expect(app.host.take()).toBeNull();

      mockClock.now = new Date('2026-12-10T09:00:00');
      app = await restartApp();
      app.popups.request(notice);
      expect(app.host.take()?.id).toBe('notice');
    });

    it("닫을 때 done('forever'): 기본이 session 이어도 평생 안 떠요", async () => {
      popups.request(notice);
      popupHost.finish(popupHost.take()!.id, 'forever');
      mockClock.now = new Date('2027-01-01T09:00:00');
      const app = await restartApp();
      app.popups.request(notice);
      expect(app.host.take()).toBeNull();
    });
  });

  describe("'평생 숨김'은 서버에도 — 엔진 자리가 정한 setPersist 로 (엔진은 서버를 몰라요)", () => {
    let persisted: string[];
    beforeEach(() => {
      persisted = [];
      popupHost.setPersist((r) => persisted.push(r.id));
    });

    it('평생 숨김 팝업은 띄우는 순간 한 번 남기고, 이번 실행만 숨기는 것(공지)은 안 남겨요', () => {
      popups.request(badge('streak-7'));
      popups.request(notice);
      showAndClose();
      showAndClose();
      expect(persisted).toEqual(['badge:streak-7']);
    });

    it('줄에서 치운 것도 남겨요 ([배지 보기])', () => {
      popups.request(badge('a'));
      popups.request(badge('b'));
      popups.drop('badge');
      expect(persisted).toEqual(['badge:a', 'badge:b']);
    });

    it("닫을 때 done('forever') 로 바꾸면 그때 남겨요 · 'today' 는 기기에만", () => {
      popups.request(notice);
      popupHost.finish(popupHost.take()!.id, 'today');
      expect(persisted).toEqual([]);
      resetPopupEngine();
      popupHost.setOwner('u1');
      popupHost.setPersist((r) => persisted.push(r.id));
      popups.request(notice);
      popupHost.finish(popupHost.take()!.id, 'forever');
      expect(persisted).toEqual(['notice']);
    });

    it('기기엔 평생 숨김인데 서버가 또 주면(전에 보내다 실패) 띄우지 않고 다시 남겨요', () => {
      popups.request(badge('streak-7'));
      showAndClose();
      popups.request(badge('streak-7'));
      expect(popupHost.take()).toBeNull();
      expect(persisted).toEqual(['badge:streak-7', 'badge:streak-7']);
    });

    it('이번 실행만 숨긴 것을 서버가 또 주면 아무것도 안 남겨요', () => {
      popups.request(notice);
      showAndClose();
      popups.request(notice);
      expect(persisted).toEqual([]);
    });
  });
});
