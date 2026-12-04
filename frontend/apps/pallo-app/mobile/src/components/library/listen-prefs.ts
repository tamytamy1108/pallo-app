/**
 * 리스닝 룸 설정 (프로토타입 LRP) — 계정마다 서버에 남아 기기를 바꿔도 그대로예요 (PATCH /me/preferences · state/app-prefs).
 * 재생 중에 바로 읽어야 해서(listen-player) 값은 이 가게(메모리)에 두고, 실서버는 로그인 뒤 PreferencesSync 가 서버 값을 넣어 줘요.
 * 가짜 서버는 예전처럼 기기에 남아요.
 */
import { createStore } from '@/lib/store';
import { mockOnlyPersist, savePrefs } from '@/state/app-prefs';
import { listenPatch } from '@/api/preferences';

export type ListenOrder = 'en-ko' | 'en' | 'ko-en';
export type ListenPrefs = { auto: boolean; order: ListenOrder; gap: 0 | 2 | 4; rep: 1 | 2 | 3; rate: number; blind: boolean; shuf: boolean };

export const LR_ORD: Record<ListenOrder, string> = { 'en-ko': '영어→뜻', en: '영어만', 'ko-en': '뜻→영어' };
export const LR_SPD: Record<string, string> = { '0.7': '천천히', '0.92': '보통', '1.15': '빠르게' };

/** 처음 값 (서버 기본값과 같아요) */
export const LISTEN_DEFAULT: ListenPrefs = { auto: true, order: 'en-ko', gap: 2, rep: 1, rate: 0.92, blind: false, shuf: false };

export const listenPrefs = createStore<ListenPrefs>({ ...LISTEN_DEFAULT }, mockOnlyPersist<ListenPrefs>({ key: 'listen-prefs' }));

/** 바로 바꿔 보여 주고 서버로 보내요. 실패하면 그 칸이 아직 내가 넣은 값일 때만 되돌려요 (그 사이 또 누른 값은 그대로) */
export const setListenPrefs = (patch: Partial<ListenPrefs>) => {
  const prev = listenPrefs.get();
  listenPrefs.set((s) => ({ ...s, ...patch }));
  savePrefs(listenPatch(patch)).catch(() => {
    listenPrefs.set((s) => {
      const back = { ...s };
      let changed = false;
      for (const k of Object.keys(patch) as (keyof ListenPrefs)[]) {
        if (Object.is(s[k], patch[k])) {
          (back as Record<keyof ListenPrefs, unknown>)[k] = prev[k];
          changed = true;
        }
      }
      return changed ? back : s;
    });
  });
};

/** 서버 값으로 갈아 끼워요 (PreferencesSync 만 — 서버로 다시 보내지 않아요) */
export const applyListenPrefs = (p: ListenPrefs) => listenPrefs.set(p);

/** 칩을 누를 때마다 다음 값으로 (프로토타입 data-lrc) */
export const NEXT = {
  order: (o: ListenOrder): ListenOrder => ({ 'en-ko': 'en', en: 'ko-en', 'ko-en': 'en-ko' } as const)[o],
  gap: (g: 0 | 2 | 4): 0 | 2 | 4 => ({ 0: 2, 2: 4, 4: 0 } as const)[g],
  rep: (r: 1 | 2 | 3): 1 | 2 | 3 => ((r % 3) + 1) as 1 | 2 | 3,
  rate: (r: number) => (r === 0.92 ? 1.15 : r === 1.15 ? 0.7 : 0.92),
};
