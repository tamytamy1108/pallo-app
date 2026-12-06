/**
 * 내 앱 개인 설정 동기화 (실서버만) — '함께 가자' 쉬기(state/invite-prompt) · 효과음(lib/feedback) · 리스닝 룸 설정(components/library/listen-prefs).
 * - GET /me/preferences 를 받으면 세 가게에 넣고 준비됨(state/app-prefs ready)으로 바꿔요. 기기에는 남기지 않아요.
 * - 가게가 값을 바꾸면 PATCH /me/preferences 로 바뀐 칸만 보내요. 실패하면 가게가 되돌리고 여기서 경고 토스트를 띄워요.
 * - 처음 한 번: 서버에 저장한 적이 없고(saved=false) 이 기기에 예전 값(기기 저장 'sound' · 'listen-prefs' · 'invite-snooze')이
 *   처음 값과 다르면 그 값을 한 번 올려요. 올렸거나 서버에 이미 있으면 기기 저장은 지워요 (올리다 실패하면 남겨 두고 다음 실행 때 다시).
 * 로그인 · 가입을 마친 뒤 루트 레이아웃(PreferencesSync)이 불러요. 빠지면(탈퇴 등) 가게를 처음 값으로 돌려요. 가짜 서버는 잇지 않아요 (기기 값 = 가짜 서버).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { LISTEN_DEFAULT, applyListenPrefs, type ListenPrefs } from '@/components/library/listen-prefs';
import { showWarnToast } from '@/components/ui/toast';
import { applySfxOn } from '@/lib/feedback';
import { readRaw, writeLater } from '@/lib/device-storage';
import { connectPrefsRemote, setPrefsReady, usePrefsReady } from '@/state/app-prefs';
import { INVITE_SNOOZE_MS, applyInviteSnooze } from '@/state/invite-prompt';

import { apiConfig } from './config';
import { apiErrorMessage } from './errors';
import { listenPatch, patchPreferences, toListenPrefs, type AppPreferencesDto, type PreferencesPatch } from './preferences';
import { preferencesQuery, queryKeys } from './queries';

/** 예전에 기기에 남기던 키 (lib/store persist 의 key) */
const LEGACY_KEYS = ['sound', 'listen-prefs', 'invite-snooze'] as const;

/** 기기 저장 한 덩어리 ({ v, d }) 의 d — 없거나 못 읽으면 undefined */
function readLegacy(key: string): Record<string, unknown> | undefined {
  const raw = readRaw(key);
  if (raw == null) return undefined;
  try {
    const parsed = JSON.parse(raw) as { d?: unknown };
    const d = parsed?.d;
    return d && typeof d === 'object' && !Array.isArray(d) ? (d as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** 기기에 남은 예전 값 중 처음 값과 다른 것만 서버 본문으로 (없으면 null). 쉬기 기한은 아직 안 지났을 때만 · 2주를 넘지 않게 */
export function legacyDevicePatch(now: number): PreferencesPatch | null {
  const out: PreferencesPatch = {};
  const sound = readLegacy('sound');
  if (sound?.on === false) out.soundOn = false;
  const listen = readLegacy('listen-prefs');
  if (listen) {
    const diff: Partial<ListenPrefs> = {};
    const L = LISTEN_DEFAULT as Record<keyof ListenPrefs, unknown>;
    if (typeof listen.auto === 'boolean' && listen.auto !== L.auto) diff.auto = listen.auto;
    if ((listen.order === 'en' || listen.order === 'ko-en') && listen.order !== L.order) diff.order = listen.order;
    if ((listen.gap === 0 || listen.gap === 4) && listen.gap !== L.gap) diff.gap = listen.gap;
    if ((listen.rep === 2 || listen.rep === 3) && listen.rep !== L.rep) diff.rep = listen.rep;
    if (typeof listen.rate === 'number' && listen.rate !== L.rate) diff.rate = listen.rate;
    if (listen.blind === true) diff.blind = true;
    if (listen.shuf === true) diff.shuf = true;
    Object.assign(out, listenPatch(diff));
  }
  const snooze = readLegacy('invite-snooze');
  if (typeof snooze?.snoozeUntil === 'number' && snooze.snoozeUntil > now) {
    out.inviteSnoozeUntil = new Date(Math.min(snooze.snoozeUntil, now + INVITE_SNOOZE_MS)).toISOString();
  }
  return Object.keys(out).length ? out : null;
}

/** 예전 기기 저장을 지워요 (실서버는 서버가 출처) — 'settings' 는 알림 설정을 담아 두던 곳이라 같이 지워요 (서버 /me/notification-settings 가 출처) */
function clearLegacyDevicePrefs() {
  for (const k of [...LEGACY_KEYS, 'settings']) writeLater(k, () => null);
}

/** 서버 값 → 세 가게 */
function applyServerPrefs(d: AppPreferencesDto) {
  applySfxOn(d.soundOn);
  applyListenPrefs(toListenPrefs(d));
  applyInviteSnooze(d.inviteSnoozeUntil ? Date.parse(d.inviteSnoozeUntil) || 0 : 0);
}

/** 처음 값으로 (로그아웃 · 탈퇴로 동기화가 빠질 때 — 다음 사람에게 앞사람 값이 안 보이게) */
function resetPrefs() {
  applySfxOn(true);
  applyListenPrefs({ ...LISTEN_DEFAULT });
  applyInviteSnooze(0);
  setPrefsReady(false);
}

export function useSyncPreferences() {
  const queryClient = useQueryClient();
  const enabled = !apiConfig.useMock;
  const { data } = useQuery({ ...preferencesQuery(), enabled });
  // 이 기기에서 처음 한 번만 올려요 (같은 실행에서 다시 받아도 또 올리지 않게)
  const uploaded = useRef(false);
  // 올리다 실패했으면 이번 실행은 기기 값 그대로 (서버 처음 값으로 덮지 않아요)
  const keepLegacy = useRef(false);
  // 보낸 PATCH 의 응답으로 캐시만 맞춘 값 — 가게에 다시 넣지 않아요 (그 사이 또 누른 값을 덮지 않게)
  const fromPatch = useRef<AppPreferencesDto | null>(null);

  useEffect(() => {
    if (!enabled || !data || data === fromPatch.current) return;
    if (!data.saved) {
      const legacy = uploaded.current ? null : legacyDevicePatch(Date.now());
      uploaded.current = true;
      if (legacy) {
        // 올리는 동안에도 기기 값 그대로 보여요
        applyServerPrefs({ ...data, ...legacy });
        setPrefsReady(true);
        patchPreferences(legacy)
          .then((saved) => {
            clearLegacyDevicePrefs();
            queryClient.setQueryData(queryKeys.preferences, saved);
          })
          .catch(() => {
            // 못 올렸으면 기기 저장을 남겨 두고 다음 실행 때 다시 올려요 (이번 실행은 기기 값으로 보여요)
            keepLegacy.current = true;
          });
        return;
      }
      if (keepLegacy.current) return;
    }
    clearLegacyDevicePrefs();
    applyServerPrefs(data);
    setPrefsReady(true);
  }, [enabled, data, queryClient]);

  useEffect(() => {
    if (!enabled) return;
    const disconnect = connectPrefsRemote(async (patch) => {
      try {
        const saved = await patchPreferences(patch);
        fromPatch.current = saved;
        queryClient.setQueryData(queryKeys.preferences, saved);
      } catch (e) {
        showWarnToast(`설정을 저장하지 못했어요 · ${apiErrorMessage(e)}`);
        throw e;
      }
    });
    return () => {
      disconnect();
      resetPrefs();
    };
  }, [enabled, queryClient]);
}

/** 설정 화면용 — 서버 설정을 받았는지 · 못 받았으면 다시 받기 (가짜 서버는 늘 준비됨) */
export function usePreferencesStatus() {
  const ready = usePrefsReady();
  const q = useQuery({ ...preferencesQuery(), enabled: !apiConfig.useMock });
  return { ready, failed: !ready && q.isError, retry: () => void q.refetch() };
}

/** 루트 레이아웃에 두는 빈 칸 — 화면 없이 내 앱 개인 설정만 맞춰요 */
export function PreferencesSync() {
  useSyncPreferences();
  return null;
}
