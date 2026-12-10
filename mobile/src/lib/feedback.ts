/**
 * 효과음 · 진동. 버튼 · 정답 · 오답 · 축하 등에서 불러요 (docs/pages/03-lesson.md '효과음', 08-common '효과음').
 * 소리는 프로토타입 SFX(Web Audio tone())를 같은 파형 · 소리 크기 곡선으로 구운 WAV 예요 (assets/sfx — 임시, 사운드 디자이너 음원으로 교체).
 * 담당: 공통 부품. 함수 이름 · 인자는 바꾸지 않아요(늘리기만).
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { quietFor } from '@/lib/quiet';
import { createStore } from '@/lib/store';
import { mockOnlyPersist, savePrefs } from '@/state/app-prefs';

/**
 * 프로토타입 이름과 짝: hop=boing(노랑 팔로 깡충) · big=pop(노란 큰 버튼 '뿅') · toggle=pluck(켜고 끄기 · 좋아요 '띵')
 * · card=key(단어 카드 '딱') · quit=sad(그만하기 트롬본) · nav(아래 탭 바 '통') · pick(칩 고르기 '뽁') · soft(글자 링크 '톡')
 * · tick(시계 1초마다 작은 '째깍') · tick-hi(마지막 3초 '삑')
 * · refresh(당겨서 새로고침 '뾱') · pull(끌어 내리기 시작 '뽀옹')
 * · 회차 완료 장면: whoosh(날아 들어오기 · 코스터 '휙') · burner(열기구 '화르륵') · launch(우주 발사 '슝') · sparkle(꾸미기 소품 받기 '반짝') · chime(관람차 불 '띵') — scripts/sfx/scene-sfx.py 로 구워요
 */
export type Sfx = 'correct' | 'wrong' | 'hop' | 'peek' | 'save' | 'fanfare' | 'quit' | 'tap' | 'back' | 'tab' | 'big' | 'toggle' | 'open' | 'send' | 'card' | 'nav' | 'pick' | 'soft' | 'tick' | 'tick-hi' | 'refresh' | 'pull' | 'whoosh' | 'burner' | 'launch' | 'sparkle' | 'twinkle' | 'chime' | 'celebrate' | 'count-0' | 'count-1' | 'count-2' | 'count-3' | 'count-4' | 'count-end' | 'aww';
export type HapticKind = 'tap' | 'select' | 'success' | 'warning' | 'error';

const FILES = {
  tap: require('@/assets/sfx/tap.wav'),
  correct: require('@/assets/sfx/correct.wav'),
  wrong: require('@/assets/sfx/wrong.wav'),
  // 짝 맞추기 시간이 끝났을 때 귀여운 '뿌-우…' (아래로 미끄러지는 두 음 · 2026-12-03)
  aww: require('@/assets/sfx/aww.wav'),
  hop: require('@/assets/sfx/hop.wav'),
  peek: require('@/assets/sfx/peek.wav'),
  save: require('@/assets/sfx/save.wav'),
  fanfare: require('@/assets/sfx/fanfare.wav'),
  celebrate: require('@/assets/sfx/celebrate.wav'),
  quit: require('@/assets/sfx/quit.wav'),
  back: require('@/assets/sfx/back.wav'),
  tab: require('@/assets/sfx/tab.wav'),
  big: require('@/assets/sfx/big.wav'),
  toggle: require('@/assets/sfx/toggle.wav'),
  open: require('@/assets/sfx/open.wav'),
  send: require('@/assets/sfx/send.wav'),
  nav: require('@/assets/sfx/nav.wav'),
  pick: require('@/assets/sfx/pick.wav'),
  soft: require('@/assets/sfx/soft.wav'),
  tick: require('@/assets/sfx/tick.wav'),
  'tick-hi': require('@/assets/sfx/tick-hi.wav'),
  refresh: require('@/assets/sfx/refresh.wav'),
  pull: require('@/assets/sfx/pull.wav'),
  whoosh: require('@/assets/sfx/whoosh.wav'),
  burner: require('@/assets/sfx/burner.wav'),
  launch: require('@/assets/sfx/launch.wav'),
  sparkle: require('@/assets/sfx/sparkle.wav'),
  // 지도 착지 반짝 '차르르' (scripts/sfx/twinkle-sfx.py · 사용자 2026-12-11)
  twinkle: require('@/assets/sfx/twinkle.wav'),
  chime: require('@/assets/sfx/chime.wav'),
  // 축하 화면 점수 · 보상 줄: 줄마다 한 음씩 올라가는 마림바 · 점수 다 참 (scripts/sfx/soft-celebrate-sfx.py)
  'count-0': require('@/assets/sfx/count-0.wav'),
  'count-1': require('@/assets/sfx/count-1.wav'),
  'count-2': require('@/assets/sfx/count-2.wav'),
  'count-3': require('@/assets/sfx/count-3.wav'),
  'count-4': require('@/assets/sfx/count-4.wav'),
  'count-end': require('@/assets/sfx/count-end.wav'),
  'card-0': require('@/assets/sfx/card-0.wav'),
  'card-1': require('@/assets/sfx/card-1.wav'),
  'card-2': require('@/assets/sfx/card-2.wav'),
  'note-0': require('@/assets/sfx/note-0.wav'),
  'note-1': require('@/assets/sfx/note-1.wav'),
  'note-2': require('@/assets/sfx/note-2.wav'),
  'note-3': require('@/assets/sfx/note-3.wav'),
  'note-4': require('@/assets/sfx/note-4.wav'),
  'note-5': require('@/assets/sfx/note-5.wav'),
  'note-6': require('@/assets/sfx/note-6.wav'),
} satisfies Record<string, number>;
type SfxFile = keyof typeof FILES;

/**
 * 효과음 켜고 끄기 (설정 › 효과음). 계정마다 서버에 남아요 (PATCH /me/preferences soundOn · state/app-prefs) — 소리 낼 때마다 바로 읽어서 값은 이 가게(메모리)에.
 * 실서버는 로그인 뒤 PreferencesSync 가 서버 값을 넣어 줘요. 가짜 서버는 프로토타입 `pallo-sound` 처럼 기기에 남아요.
 */
const soundStore = createStore({ on: true }, mockOnlyPersist<{ on: boolean }>({ key: 'sound' }));
// React Compiler 가 x.use() 를 React use() 로 보지 않게 useXxx 이름으로 꺼내 써요
const useSoundStore = soundStore.use;
export const useSfxOn = () => useSoundStore((s) => s.on);
/** 바로 바꿔 보여 주고 서버로 — 실패하면(아직 그 값이면) 되돌려요 */
export const setSfxOn = (on: boolean) => {
  const prev = soundStore.get().on;
  soundStore.set({ on });
  if (on) warmTapSounds();
  savePrefs({ soundOn: on }).catch(() => {
    if (soundStore.get().on === on) soundStore.set({ on: prev });
  });
};
/** 서버 값으로 맞춰요 (PreferencesSync 만 — 서버로 다시 보내지 않아요) */
export const applySfxOn = (on: boolean) => {
  soundStore.set({ on });
  if (on) warmTapSounds();
};

// 소리마다 플레이어 하나 (첫 화면 뒤 preloadSfx 로 만들어 두고 계속 다시 써요 · 그 전에 울리면 그때 만들어요)
// updateInterval: 재생 상태 알림 간격 — 효과음은 상태를 안 읽어서 길게 둬요. 기본(0.5초)이면 플레이어 44개가 안드로이드에서 0.5초마다 계속 깨어났어요 (2026-12-08)
// keepAudioSessionActive: 효과음이 끝나도 앱 소리 창구(아이폰 AVAudioSession)를 닫지 않아요.
// 기본값(false)이면 '톡'이 끝나고 0.1초 뒤 expo-audio 가 창구를 닫는데, 기기 음성 읽기(expo-speech)도 같은 창구를 써서
// 읽던 문장이 중간에 끊겨요 (듣기 버튼: 두 번째부터 반만 읽힘). 다른 앱 소리와 섞는 모드라 열어 둬도 음악을 끊지 않아요.
const players = new Map<SfxFile, AudioPlayer>();
const STATUS_EVERY_MS = 60_000;
/** 파일마다 소리 크기 (없으면 1) — 열기구 '화르륵' 은 너무 커서 줄여요 (2026-12-01) */
const VOLUME: Partial<Record<SfxFile, number>> = { burner: 0.35 };
function player(file: SfxFile) {
  let p = players.get(file);
  if (!p) {
    p = createAudioPlayer(FILES[file], { keepAudioSessionActive: true, updateInterval: STATUS_EVERY_MS });
    p.volume = VOLUME[file] ?? 1;
    players.set(file, p);
  }
  return p;
}

function make(file: SfxFile) {
  try {
    player(file);
  } catch {
    // 못 만들면 처음 울릴 때 다시 만들어요
  }
}

/**
 * 효과음 플레이어는 앱을 켤 때(스플래시 동안) 만들지 않고, 첫 화면이 뜬 뒤 하나씩 사이를 두고 만들어요.
 * 전엔 스플래시 동안 44개를 한꺼번에 만들어서 안드로이드에서 켜기가 늦었어요 (소리마다 재생기 하나 · 안드로이드는 만들 때마다 화면이 잠깐 멈춰요 · 2026-12-08).
 * 1) 학습 화면 소리(정답 · 오답 · 단어 카드 · 팡파르 · 홈 퀘스트로 뛰는 깡충 …)는 짧은 사이로,
 * 2) 나머지(축하 장면 · 점수 줄 마림바 · 시계 · '뿌-우')는 첫 몇 초 안엔 쓸 일이 없어서 넓은 사이로 — 홈이 막 뜬 바쁜 때 덜 끊기게.
 * 누르는 소리(버튼 톡 · 도레미 · 칩 …)는 홈에서 안 울려서 앱을 켤 때 만들지 않고 라이브러리 · 학습 화면에 처음 들어갈 때 만들어요 (setTapSoundZone).
 * 다 만들어 두면 결과 화면 점수 줄처럼 빠르게 이어지는 소리 사이에 만들다 멈칫하지 않아요. 효과음을 꺼 둔 사람은 미리 만들지 않아요 (울릴 때 만들어요).
 */
const STUDY_FIRST: SfxFile[] = ['correct', 'wrong', 'card-0', 'card-1', 'card-2', 'quit', 'hop', 'peek', 'fanfare', 'celebrate'];
/** 앞 묶음 · 누르는 소리는 하나씩 이만큼(ms) 사이로 — 한꺼번에 만들면 그 순간 화면이 멈칫해요 */
const PRELOAD_GAP_MS = 60;
/** 나머지 묶음은 이만큼(ms) 사이로 */
const PRELOAD_LATE_GAP_MS = 200;

/**
 * 누르는 소리(버튼 '톡' · 도레미 · 뒤로 · 탭 · 켜고 끄기 · 열기 · 보내기 · 칩 · 글자 링크 · 저장 · 큰 버튼)는
 * 라이브러리 · 학습 화면(레슨 · 퀘스트 · 과 · 리스닝 룸 · 자료 · 건너뛰기 테스트 · 교재)에서만 울려요 — 홈 · 라운지 · 이벤트 · 마이 · 설정 · 알림 · 시트는 조용히,
 * 아래 탭 바는 어디서나 조용히 (2026-12-09 사용자). 정답 · 오답 · 깡충(홈 퀘스트로 뛰기) · 축하처럼 누르는 소리가 아닌 건 어디서나 그대로.
 * 어느 화면인지는 lib/sound-zone 이 화면 주소로 알려 줘요.
 */
const TAP_SOUNDS: ReadonlySet<Sfx> = new Set<Sfx>(['tap', 'back', 'tab', 'toggle', 'open', 'send', 'nav', 'pick', 'soft', 'save', 'big']);
const TAP_FILES: SfxFile[] = ['tap', 'note-0', 'note-1', 'note-2', 'note-3', 'note-4', 'note-5', 'note-6', 'nav', 'pick', 'soft', 'toggle', 'back', 'open', 'tab', 'save', 'big', 'send'];
/** 당겨서 새로고침 소리는 어디서도 안 내요 (2026-12-09 사용자) */
const SILENT: ReadonlySet<SfxFile> = new Set<SfxFile>(['pull', 'refresh']);
/** 라이브러리 · 학습 화면에 처음 들어가고 이만큼 뒤부터 누르는 소리를 만들어요 (들어가는 순간의 그리기와 겹치지 않게) */
const TAP_WARM_DELAY_MS = 800;
let tapZone = false;
let tapWarmed = false;

/** 지금 화면이 누르는 소리를 내는 곳인지 (lib/sound-zone 이 화면이 바뀔 때마다 불러요) — 처음 들어가면 누르는 소리를 만들어 둬요 */
export function setTapSoundZone(on: boolean) {
  tapZone = on;
  warmTapSounds();
}

/** 누르는 소리를 내는 화면에 있고 효과음이 켜져 있으면 한 번만 만들어 둬요 (효과음을 껐다가 켜도 그때 만들어요) */
function warmTapSounds() {
  if (!tapZone || tapWarmed || !isSfxOn()) return;
  tapWarmed = true;
  TAP_FILES.forEach((f, k) => {
    setTimeout(() => {
      if (isSfxOn()) make(f);
      // 만드는 사이 효과음을 껐으면 다음에 켤 때 다시 만들어요
      else tapWarmed = false;
    }, TAP_WARM_DELAY_MS + k * PRELOAD_GAP_MS);
  });
}

/** 효과음 플레이어를 자주 쓰는 것부터 하나씩 다 만들어 둬요 (첫 화면이 뜬 뒤 한 번 · 이미 만든 건 건너뛰어요) */
/** 화면을 만지는 중이면 조금 뒤에 — 안드로이드는 플레이어를 만들 때마다 화면이 잠깐 멈춰서, 스크롤 · 누르기 중에 만들면 끊겨 보여요 */
const SFX_QUIET_MS = 400;
const SFX_RETRY_MS = 300;
function makeWhenQuiet(f: SfxFile) {
  if (!isSfxOn() || players.has(f)) return;
  if (quietFor() < SFX_QUIET_MS) {
    setTimeout(() => makeWhenQuiet(f), SFX_RETRY_MS);
    return;
  }
  make(f);
}

export function preloadSfx() {
  const early = STUDY_FIRST;
  const late = (Object.keys(FILES) as SfxFile[]).filter((f) => !early.includes(f) && !TAP_FILES.includes(f) && !SILENT.has(f));
  let at = 0;
  const plan = (list: SfxFile[], gap: number) =>
    list
      .filter((f) => !players.has(f))
      .forEach((f) => {
        setTimeout(() => makeWhenQuiet(f), at);
        at += gap;
      });
  plan(early, PRELOAD_GAP_MS);
  plan(late, PRELOAD_LATE_GAP_MS);
}

/** 곧 울릴 소리들을 지금 만들어 둬요 — 미리 만들기가 아직 거기까지 못 갔을 때(앱을 켜자마자 그 화면) 대비 (축하 장면처럼 정해진 때에 울릴 소리) */
export function warmSfx(names: readonly Sfx[]) {
  for (const n of names) {
    if (n === 'card') (['card-0', 'card-1', 'card-2'] as const).forEach(make);
    else if (n in FILES) make(n as SfxFile);
  }
}

let cardTurn = 0;
// 그 밖의 버튼은 도레미솔라시도 중 하나 — 같은 버튼(같은 글자)은 늘 같은 음 (프로토타입 tapv · TAP_NOTES)
function noteFor(key: string): SfxFile {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return `note-${h % 7}` as SfxFile;
}

/**
 * 효과음 울리기. 설정에서 끄면 아무 소리도 안 나요.
 * @param noteKey 'tap' 일 때 버튼 글자를 넘기면 버튼마다 다른 음 (안 넘기면 기본 '톡')
 */
export function sfx(name: Sfx, noteKey?: string) {
  if (pending) {
    // 버튼 기본 소리가 기다리는 중이면 그건 취소하고 이 소리 하나만 (프로토타입 tapPend). 그냥 'tap' 이면 기본 소리의 음을 써요
    clearTimeout(pending.timer);
    if (name === 'tap' && !noteKey) [name, noteKey] = [pending.name, pending.key];
    pending = null;
  }
  play(name, noteKey);
}

let pending: { timer: ReturnType<typeof setTimeout>; name: Sfx; key?: string } | null = null;

/**
 * 누르는 것마다 나는 기본 소리 (components/ui/pressable 이 불러요).
 * 바로 울리지 않고 버튼의 onPress 가 끝나길 기다려서, 그 안에서 sfx(...) 로 자기 소리를 내면 기본 소리는 빼요.
 * pressable 이 onPress 를 부른 직후 flushTapSound() 로 바로 울려요. 혹시 못 불러도 한 틱 뒤엔 울려요.
 */
export function tapSound(name: Sfx, key?: string) {
  if (pending) clearTimeout(pending.timer);
  const timer = setTimeout(() => {
    pending = null;
    play(name, key);
  }, 0);
  pending = { timer, name, key };
}

/** 기다리던 버튼 기본 소리를 지금 울려요 (기다리는 게 없으면 아무것도 안 해요) */
export function flushTapSound() {
  if (!pending) return;
  clearTimeout(pending.timer);
  const { name, key } = pending;
  pending = null;
  play(name, key);
}

/**
 * 효과음이 끝나는 때 — 리액션 한마디(lesson/react-voice)가 정답 '딩' · 오답 · 축하 종소리와 겹치지 않고 그 뒤에 나오게.
 * 길이는 assets/sfx WAV 길이(ms) · 짧은 버튼 소리는 겹쳐도 괜찮아서 안 적어요.
 */
const LEN_MS: Partial<Record<SfxFile, number>> = { correct: 540, wrong: 470, aww: 900, fanfare: 1100, celebrate: 1600, hop: 380, sparkle: 710, twinkle: 800, whoosh: 700, burner: 900, launch: 1400, chime: 890 };
let sfxUntil = 0;
/** 지금 울리는(또는 곧 울릴) 긴 효과음이 끝날 때까지 남은 ms */
export const sfxBusyFor = () => Math.max(0, sfxUntil - Date.now());
/** 곧 울릴 효과음 자리를 미리 잡아요 — 지금부터 ms 뒤까지 (짝 맞추기 '뿌-우'처럼 늦게 울리는 소리) */
export const holdSfx = (ms: number) => {
  sfxUntil = Math.max(sfxUntil, Date.now() + ms);
};
/** 효과음이 켜져 있는지 (설정 › 효과음 · 화면 밖에서 읽을 때) */
export const isSfxOn = () => soundStore.get().on;

function play(name: Sfx, noteKey?: string) {
  if (!soundStore.get().on) return;
  // 누르는 소리는 라이브러리 · 학습 화면에서만 · 당겨서 새로고침 소리는 안 내요 (위 TAP_SOUNDS)
  if ((TAP_SOUNDS.has(name) && !tapZone) || SILENT.has(name as SfxFile)) return;
  const file: SfxFile = name === 'card' ? (`card-${cardTurn++ % 3}` as SfxFile) : name === 'tap' && noteKey ? noteFor(noteKey) : name;
  holdSfx(LEN_MS[file] ?? 0);
  try {
    const p = player(file);
    void p.seekTo(0);
    p.play();
  } catch {
    // 소리를 못 내도 화면 동작은 그대로
  }
}

/** 진동 — 아껴 써요 (정답 · 오답 · 완료 같은 순간에만). 웹은 없어요 */
export function haptic(kind: HapticKind = 'tap') {
  if (Platform.OS === 'web') return;
  let p: Promise<void>;
  try {
    if (kind === 'success') p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (kind === 'warning') p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else if (kind === 'error') p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    else if (kind === 'select') p = Haptics.selectionAsync();
    else p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    return;
  }
  // 진동이 없는 기기 · 앱(일부 Expo Go 판)이면 조용히 넘어가요 — 빨간 오류 창을 띄우지 않게
  p.catch(() => {});
}
