/**
 * 앱 개인 설정 실서버 모드 (state/app-prefs) — 받기 전엔 준비 안 됨, 가게가 바꾼 칸만 서버로(PATCH /me/preferences 본문 모양),
 * 실패하면 그 칸을 되돌리되 그 사이 또 바꾼 값은 그대로인지. 실행: npm test
 */
import { act, renderHook } from '@testing-library/react-native';

import { listenPrefs, setListenPrefs, LISTEN_DEFAULT } from '@/components/library/listen-prefs';
import { setSfxOn, useSfxOn } from '@/lib/feedback';
import { connectPrefsRemote, prefsReady } from '@/state/app-prefs';
import { INVITE_SNOOZE_MS, getInviteSnooze, snoozeInvite } from '@/state/invite-prompt';

// 효과음 모듈의 소리 · 진동은 여기선 안 써요 — 대역 (값 저장 · 되돌리기만 봐요)
jest.mock('expo-audio', () => ({ createAudioPlayer: () => ({ play: () => {}, seekTo: () => {}, remove: () => {} }), setAudioModeAsync: async () => {} }));
jest.mock('expo-haptics', () => ({ impactAsync: async () => {}, notificationAsync: async () => {}, ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));

jest.mock('@/api/config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('실서버 모드 · 앱 개인 설정', () => {
  beforeEach(() => listenPrefs.set({ ...LISTEN_DEFAULT }));

  it('서버 값을 받기 전엔 준비 안 됨 (함께 가자 시트를 묻지 않아요)', () => {
    expect(prefsReady()).toBe(false);
  });

  it('리스닝 룸 칩 — 바뀐 칸만 서버 이름으로 보내요', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const disconnect = connectPrefsRemote(save);
    setListenPrefs({ gap: 4, order: 'ko-en', rate: 1.15 });
    expect(listenPrefs.get()).toMatchObject({ gap: 4, order: 'ko-en', rate: 1.15 });
    expect(save).toHaveBeenCalledWith({ listenGapSeconds: 4, listenOrder: 'KO_EN', listenRate: 'FAST' });
    disconnect();
  });

  it('저장 실패 — 그 칸을 되돌리지만, 그 사이 다른 칸 · 다시 바꾼 값은 그대로', async () => {
    let fail: (e: Error) => void = () => {};
    const save = jest.fn().mockImplementationOnce(() => new Promise<void>((_, rej) => (fail = rej))).mockResolvedValue(undefined);
    const disconnect = connectPrefsRemote(save);
    setListenPrefs({ gap: 4 });
    setListenPrefs({ blind: true });
    fail(new Error('500'));
    await flush();
    expect(listenPrefs.get()).toMatchObject({ gap: 2, blind: true });

    const save2 = jest.fn().mockRejectedValueOnce(new Error('500')).mockResolvedValue(undefined);
    disconnect();
    const disconnect2 = connectPrefsRemote(save2);
    setListenPrefs({ rep: 3 });
    setListenPrefs({ rep: 2 }); // 첫 요청이 실패해도 마지막에 누른 2 는 그대로
    await flush();
    expect(listenPrefs.get().rep).toBe(2);
    disconnect2();
  });

  it('효과음 — soundOn 으로 보내고 실패하면 되돌려요', async () => {
    const { result } = await renderHook(() => useSfxOn());
    const save = jest.fn().mockRejectedValue(new Error('500'));
    const disconnect = connectPrefsRemote(save);
    await act(async () => setSfxOn(false));
    expect(save).toHaveBeenCalledWith({ soundOn: false });
    await act(flush);
    expect(result.current).toBe(true);
    disconnect();
    const ok = jest.fn().mockResolvedValue(undefined);
    const disconnect2 = connectPrefsRemote(ok);
    await act(async () => setSfxOn(false));
    await act(flush);
    expect(result.current).toBe(false);
    disconnect2();
  });

  it("'2주간 보지 않기' — 기한을 ISO 로 보내고, 실패하면 쉬기 전으로", async () => {
    const now = Date.parse('2026-12-03T00:00:00Z');
    const save = jest.fn().mockRejectedValue(new Error('400'));
    const disconnect = connectPrefsRemote(save);
    snoozeInvite(now);
    expect(save).toHaveBeenCalledWith({ inviteSnoozeUntil: new Date(now + INVITE_SNOOZE_MS).toISOString() });
    expect(getInviteSnooze()).toBe(now + INVITE_SNOOZE_MS);
    await flush();
    expect(getInviteSnooze()).toBe(0);
    disconnect();
  });
});
