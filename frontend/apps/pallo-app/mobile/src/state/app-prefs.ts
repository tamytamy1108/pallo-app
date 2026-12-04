/**
 * 앱 개인 설정의 서버 연결 — '함께 가자' 쉬기(state/invite-prompt) · 효과음(lib/feedback) · 리스닝 룸 설정(components/library/listen-prefs).
 * 실서버: 값의 출처는 서버(GET · PATCH /me/preferences)예요. 기기에는 남기지 않고, 로그인 뒤 PreferencesSync(api/use-preferences)가 받아 가게에 넣어 줘요.
 *   받기 전에는 ready 가 false — 틀린 값이 보이면 안 되는 곳(설정 › 효과음 · 함께 가자 시트)은 기다려요.
 *   가게가 값을 바꾸면 savePrefs 로 보내요 (누르자마자 바꿔 보여 주고, 실패하면 가게가 되돌려요 · 안내 토스트는 이어 준 쪽이 띄워요).
 * 가짜 서버: 예전처럼 기기에 남아요 (ready 는 처음부터 true · 보내는 곳 없음).
 */
import type { PreferencesPatch } from '@/api/preferences';
import { apiConfig } from '@/api/config';
import { createStore, type Persist } from '@/lib/store';

const ready = createStore<boolean>(apiConfig.useMock);

/** 서버 설정을 받았는지 (가짜 서버는 늘 true) */
export const usePrefsReady = () => ready.useStore();
export const prefsReady = () => ready.get();
/** PreferencesSync 만 불러요 — 받았으면 true, 로그아웃 · 탈퇴로 빠지면 false */
export const setPrefsReady = (on: boolean) => ready.set(on);

type Remote = (patch: PreferencesPatch) => Promise<void>;
let remote: Remote | null = null;

/** 서버로 보내는 곳을 이어요 (PreferencesSync). 돌려준 함수로 끊어요 */
export function connectPrefsRemote(r: Remote) {
  remote = r;
  return () => {
    if (remote === r) remote = null;
  };
}

/** 가게가 바꾼 칸을 서버로 — 이어 준 곳이 없으면(가짜 서버 · 로그인 전) 바로 끝나요. 실패하면 거절돼요(가게가 되돌려요) */
export const savePrefs = (patch: PreferencesPatch): Promise<void> => (remote ? remote(patch) : Promise.resolve());

/** createStore 의 persist — 가짜 서버일 때만 기기에 남겨요 (실서버는 서버가 출처) */
export const mockOnlyPersist = <T,>(p: Persist<T>): { persist?: Persist<T> } => (apiConfig.useMock ? { persist: p } : {});
