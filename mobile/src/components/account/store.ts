/**
 * 마이 B 화면들이 같이 쓰는 작은 상태 (가짜 서버 모드 · 기기 상태). 실서버 값은 각 api 훅이 서버에서 받아요.
 * - 변경 신청: 내 스터디 카드 · 신청서가 같이 봐요 (프로토타입 CHG · `pallo-chg`) — API 39 `/me/change-requests`
 * - PRO'S NOTE: 읽음 · 고마워요 · 보낸 인사 · 스터디 일기 (프로토타입 PNR · PNT · PNM · PND) — 가짜 서버(api/pros-notes.ts)만 써요, 실서버는 /me/pros-notes
 * - 설정 · 로그인 연결 (프로토타입 SET · LOGINS) — API 30 · 46 (1:1 문의는 서버: api/support). 설정은 실서버면 기기에 안 남아요 (아래 설정 칸)
 * 모두 기기에 남아요 (프로토타입 `pallo-chg` · `pallo-pn` · `pallo-set` 과 같은 일).
 */
import { LOGINS_DEFAULT, SETTINGS_DEFAULT, type Diary, type Settings } from '@/data/account';
import { createStore } from '@/lib/store';
import { mockOnlyPersist } from '@/state/app-prefs';

// ---------- 연기 · 팀 · 지점 변경 신청 ----------

/**
 * 신청은 바로 바뀌지 않아요: 운영진 전산으로 넘어가 확인(승인 · 반려)을 기다려요.
 * status: 대기(pending) → 승인(approved) · 반려(rejected) — 앱은 대기로만 넣고, 바꾸는 건 운영진 전산이에요.
 * reason: 1달 넘게 쉬기처럼 사유가 꼭 필요한 신청의 사유
 */
export type ChangeRequestStatus = 'pending' | 'approved' | 'rejected';
export type ChangeRequest = { label: string; txt: string; msg: string; at: number; status: ChangeRequestStatus; reason?: string };
const changeStore = createStore<ChangeRequest | null>(null, {
  persist: {
    key: 'change-request',
    // 예전에 남긴 신청(상태 없음)은 대기로 읽어요
    load: (v, initial) => (isObj(v) && typeof v.label === 'string' ? ({ status: 'pending', ...v } as ChangeRequest) : initial),
  },
});
export const useChangeRequest = () => changeStore.useStore();
/** 가짜 서버가 신청을 받아 대기로 넣어요 (화면은 api/change-requests 의 requestChange 로 불러요) */
export const submitChangeRequest = (r: Omit<ChangeRequest, 'at' | 'status'>): ChangeRequest => {
  const saved: ChangeRequest = { ...r, at: Date.now(), status: 'pending' };
  changeStore.set(saved);
  return saved;
};
/** 서버가 돌려준 신청을 그대로 남겨요 (내 스터디 카드가 '운영진 확인 중'으로 보여요) */
export const putChangeRequest = (r: ChangeRequest) => changeStore.set(r);
export const cancelChangeRequest = () => changeStore.set(null);

// ---------- PRO'S NOTE ----------

/** 가짜 서버가 남긴 감사 인사 (노트당 하나) — at 은 보낸 시각 · editedAt 은 고친 시각(ms), visibility 없으면 같은 반도 보기 */
export type NoteMessage = { kind: '감사 인사' | '질문'; text: string; at?: number; editedAt?: number; visibility?: 'CLASS' | 'LEADER_ONLY' };
type NoteState = {
  read: Record<string, boolean>;
  thanks: Record<string, boolean>;
  msgs: Record<string, NoteMessage[]>;
  diary: Record<string, Diary>;
};
const noteStore = createStore<NoteState>({ read: {}, thanks: {}, msgs: {}, diary: {} }, { persist: { key: 'pro-notes' } });
export const useNoteState = () => noteStore.useStore();
export const getNoteState = noteStore.get;
export const markNoteRead = (id: string) => noteStore.set((s) => (s.read[id] ? s : { ...s, read: { ...s.read, [id]: true } }));
export const setNoteThanks = (id: string, on: boolean) => noteStore.set((s) => ({ ...s, thanks: { ...s.thanks, [id]: on } }));
/** 그 노트의 내 감사 인사를 두거나(보내기 · 고치기) 지워요(null) — 노트당 하나 */
export const setNoteMessage = (id: string, m: NoteMessage | null) => noteStore.set((s) => ({ ...s, msgs: { ...s.msgs, [id]: m ? [m] : [] } }));
export const saveDiary = (id: string, d: Diary) => noteStore.set((s) => ({ ...s, diary: { ...s.diary, [id]: d } }));

// ---------- 설정 ----------

// 실서버: 알림 · 마케팅 · 퀘스트 공유는 서버(/me/notification-settings)가 출처라 기기에 안 남겨요 — 로그인 뒤 NotificationSettingsSync 가 넣어 줘요.
// 가짜 서버는 예전처럼 기기에 남아요. 나머지 칸(profile · goal · lang · branches · nSession1h)은 화면에서 빠져 아무도 안 읽어요
const settingsStore = createStore<Settings>({ ...SETTINGS_DEFAULT }, mockOnlyPersist<Settings>({ key: 'settings' }));
export const useSettings = () => settingsStore.useStore();
export const getSettings = settingsStore.get;
export const updateSettings = (patch: Partial<Settings>) => settingsStore.set((s) => ({ ...s, ...patch }));
/** 처음 값으로 (실서버 알림 설정 동기화가 빠질 때 — 다음 사람에게 앞사람 값이 안 보이게) */
export const resetSettings = () => settingsStore.set({ ...SETTINGS_DEFAULT });
/** 마케팅 정보 수신 (광고성 정보 · 약관 '마케팅 정보 수신 동의'): 켜면 동의 날짜를 기록해요 */
export const setMarketing = (on: boolean) => {
  const t = new Date();
  settingsStore.set((s) => ({ ...s, nMkt: on, mktAt: on ? `${t.getFullYear()}.${t.getMonth() + 1}.${t.getDate()}` : '' }));
};

const loginStore = createStore<Record<string, boolean>>({ ...LOGINS_DEFAULT }, { persist: { key: 'logins' } });
export const useLogins = () => loginStore.useStore();
/** 연결 ↔ 해제. 마지막 하나는 해제 못 해요 → false */
export function toggleLogin(name: string) {
  const L = loginStore.get();
  const on = Object.values(L).filter(Boolean).length;
  if (L[name] && on === 1) return false;
  loginStore.set({ ...L, [name]: !L[name] });
  return true;
}

/** 공지 읽음 (프로토타입 NREAD — 안 읽은 공지는 제목 옆 분홍 점) */
const noticeReadStore = createStore<Record<string, boolean>>({}, { persist: { key: 'notice-read' } });
export const useNoticeRead = () => noticeReadStore.useStore();
export const markNoticeRead = (id: string) => noticeReadStore.set((s) => ({ ...s, [id]: true }));

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
