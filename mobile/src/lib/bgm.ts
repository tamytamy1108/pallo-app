/**
 * 배경 음악 — 라이브러리 지도를 보는 동안 맵마다 작은 소리로 (사용자 2026-12-10 "메이플스토리처럼 백그라운드 뮤직").
 * - 폰 오디오가 따로 틀어요 (JS 를 막지 않아 지도 · 탭 이동이 느려지지 않아요).
 * - 곡은 반복해도 이음매가 안 들리게 끝 3초를 처음과 겹친 30~40초 조각 (assets/bgm · scripts/cut-bgm.mjs) — 곡당 0.4MB 안팎.
 * - 다른 탭 · 퀘스트 화면으로 가거나 앱이 내려가면 서서히 꺼지고, 돌아오면 다시 서서히.
 * - 설정 › 소리 › 배경 음악으로 끌 수 있어요 (기기에 남아요 · 효과음과 따로).
 * 곡 출처 · 라이선스는 BGM_CREDITS (설정 › 음악 출처).
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { AppState, Platform } from 'react-native';

import { createStore } from './store';

const TRACKS: Record<string, number> = {
  travel: require('@/assets/bgm/travel.m4a'),
  biz: require('@/assets/bgm/biz.m4a'),
  cafe: require('@/assets/bgm/cafe.m4a'),
  campus: require('@/assets/bgm/campus.m4a'),
  'travel-ja': require('@/assets/bgm/travel-ja.m4a'),
  'biz-ja': require('@/assets/bgm/biz-ja.m4a'),
  'cafe-ja': require('@/assets/bgm/cafe-ja.m4a'),
  'campus-ja': require('@/assets/bgm/campus-ja.m4a'),
  study2: require('@/assets/bgm/study2.m4a'),
  japan: require('@/assets/bgm/japan.m4a'),
};

/** 설정 › 음악 출처 — CC BY 곡은 이 표기가 앱 안에 있어야 해요 (곡 · 작가 · 라이선스 · 주소) */
export const BGM_CREDITS: readonly { map: string; title: string; by: string; license: string; url: string }[] = [
  { map: '여행', title: 'Chee Zee Beach', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '비즈니스', title: 'Lobby Time', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '카페', title: 'Bossa Antigua', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '캠퍼스', title: 'Carefree', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '스터디 맵', title: 'Glitter Blast', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '여행 (일본어)', title: 'Hot Springs Town', by: 'Kistol (opengameart.org)', license: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  { map: '비즈니스 (일본어)', title: 'Kawai Kitsune', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '카페 (일본어)', title: 'Ishikari Lore', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '캠퍼스 (일본어)', title: 'Rainbows', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { map: '스터디 맵 (일본어)', title: 'Life of Riley', by: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
];

/** 소리 크기 (효과음 · 문장 읽기보다 작게) · 서서히 켜고 끄는 시간 */
const VOLUME = 0.32;
const FADE_MS = 700;
const STEP_MS = 50;

const bgmStore = createStore({ on: true }, { persist: { key: 'bgm' } });
// React Compiler 가 x.use() 를 React use() 로 보지 않게 useXxx 이름으로 꺼내 써요
const useBgmStore = bgmStore.use;
export const useBgmOn = () => useBgmStore((s) => s.on);
export const setBgmOn = (on: boolean) => {
  bgmStore.set({ on });
  sync();
};

/** 지금 틀어야 할 맵 (화면이 알려줘요 · null = 끄기) */
let want: string | null = null;
/**
 * 앱이 뒤로 갔어요 ('background' 만 — iOS 의 잠깐 'inactive'(알림 센터 · 제어 센터 · 권한 창 · Face ID)는 그대로 둬요.
 * 전엔 그때마다 곡을 껐다가 처음부터 다시 틀었어요 · 리뷰 2026-12-10)
 */
let away = AppState.currentState === 'background';
let now: { id: string; p: AudioPlayer; fade: ReturnType<typeof setInterval> | null } | null = null;

function fade(cur: NonNullable<typeof now>, to: number, done?: () => void) {
  if (cur.fade) clearInterval(cur.fade);
  const from = cur.p.volume;
  const steps = Math.max(1, Math.round(FADE_MS / STEP_MS));
  let k = 0;
  cur.fade = setInterval(() => {
    k += 1;
    try {
      cur.p.volume = from + ((to - from) * k) / steps;
    } catch {
      // 치운 플레이어
    }
    if (k >= steps) {
      if (cur.fade) clearInterval(cur.fade);
      cur.fade = null;
      done?.();
    }
  }, STEP_MS);
}

/** 틀던 곡을 서서히 끄고 치워요 */
function stopNow() {
  const cur = now;
  if (!cur) return;
  now = null;
  fade(cur, 0, () => {
    try {
      cur.p.pause();
      cur.p.remove();
    } catch {
      // 이미 치움
    }
  });
}

function sync() {
  const id = bgmStore.get().on ? want : null;
  if (now && now.id === id) {
    // 같은 곡: 앱으로 돌아왔거나(웹은 처음 누를 때까지 막혔던 재생) 멈춰 있으면 그 자리에서 이어서
    if (!away && !now.p.playing) resume(now);
    return;
  }
  stopNow();
  const src = id ? TRACKS[id] : undefined;
  if (!id || away || src == null) return;
  try {
    const p = createAudioPlayer(src, { keepAudioSessionActive: true, updateInterval: 60_000 });
    p.loop = true;
    p.volume = 0;
    p.play();
    now = { id, p, fade: null };
    fade(now, VOLUME);
  } catch {
    // 소리를 못 내는 기기 · 환경이면 조용히 (지도는 그대로)
  }
}

function resume(cur: NonNullable<typeof now>) {
  try {
    cur.p.play();
    fade(cur, VOLUME);
  } catch {
    // 다음 기회에
  }
}

/** 라이브러리 지도가 보여요: 이 맵 곡을 틀어요 (null = 지도에서 벗어났어요) */
export function playMapBgm(id: string | null) {
  want = id;
  sync();
}

/** 이 맵에 곡이 있는지 */
export const hasBgm = (id: string) => id in TRACKS;

// 뒤로 가면 바로 멈추고(서서히 끄는 타이머는 뒤에서 멈춰서 늦어져요) 플레이어는 남겨 둬요 → 돌아오면 그 자리에서 이어서
AppState.addEventListener('change', (st) => {
  const gone = st === 'background';
  // 잠깐 inactive 에서 돌아와도 한 번 봐요 — 그사이 기기가 소리를 멈추고 다시 안 틀어 줬으면(전화 · 이어폰 뺌) 이어서 (틀고 있으면 그냥 지나가요)
  if (gone === away) {
    if (st === 'active') sync();
    return;
  }
  away = gone;
  if (gone && now) {
    if (now.fade) clearInterval(now.fade);
    now.fade = null;
    try {
      now.p.pause();
    } catch {
      // 치운 플레이어
    }
    return;
  }
  sync();
});

// 웹은 사용자가 한 번 누르기 전에는 브라우저가 소리를 막아요 — 막힌 곡은 첫 누르기 때 다시 틀어요
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => sync(), true);
}
