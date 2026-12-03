/**
 * 내 표현함 — 학습에서 저장한 표현 카드. 맞는 API: `/me/expressions`.
 * 담당: 마이 A (내 표현함 화면 · 예시 데이터). 레슨은 저장 · 빼기, 챌린지는 1개 이상 골라 불러오기에 써요.
 * 함수 이름 · 필드 뜻은 바꾸지 않아요 (늘리기만).
 *
 * 실서버: 기기 예시(SEED)를 쓰지 않고 빈 채로 시작해요 (기기에 남기지도 않아요 — 서버가 원본).
 * 로그인 뒤 api/use-expression-sync 의 ExpressionsSync 가 서버와 이어 줘요 (connectExpressionRemote).
 * - 처음 · 다시 받을 때마다 GET /me/expressions 목록으로 이 가게를 갈아 끼워요 (replaceExpressions) — 저장했는지(useIsSaved)도 서버 기준.
 *   처음 받기 전에는 useExpressionsReady() 가 false — 저장 버튼(lesson-ui SaveButton)은 누를 수 없게 흐리게 보여요
 * - 저장 · 빼기는 누르자마자 여기서 바꾸고(화면은 바로 바뀌어요) 서버로 보내요 (POST /me/expressions 학습 저장 · DELETE /me/expressions/{id}).
 *   실패하면 여기 값을 되돌리고 알려요. 같은 표현을 빠르게 저장 → 빼기 하면 앞 요청이 끝난 뒤 차례로 보내요 (빼기에 서버 id 가 필요해서)
 * - 로그아웃하면(이어 준 곳이 끊기면) 비우고 다시 '받기 전' 으로 돌아가요 (다른 계정 표현이 남지 않게)
 * 가짜 서버는 이어지지 않아 지금처럼 예시로 시작해 기기에만 남아요.
 */
import { apiConfig } from '@/api/config';
import { SEED_EXPRESSIONS } from '@/data/my';
import { createStore } from '@/lib/store';

/** 나온 곳 4가지 (프로토타입 CH_SRC): 교재 · 상황 · 프리토킹 · 리스닝 룸 */
export type ExpressionFrom = 'book' | 'trip' | 'free' | 'listen';

export type SavedExpression = {
  id: string;
  /** 저장한 영어 문장 · 표현 */
  en: string;
  ko: string;
  /** 고친 문장 (AI 프리토킹 등에서 고친 그대로 저장) */
  fixed?: string;
  /** 어디서 저장했는지 (예: 'Lv.1 · 6챕터 No Spoilers!' · '카페 · 주문 바꾸기' · '프리토킹 · 11.12 영등포 세션') */
  source: string;
  savedAt: number;
  /** 나온 곳 종류 — 없으면 source 글자로 짐작해요 (exprFrom) */
  from?: ExpressionFrom;
  /** 핵심 표현 · 뜻 — 없으면 문장에서 뽑아요 (exprCard) */
  core?: string;
  coreKo?: string;
  /** 서버 표현 노트가 나온 AI 첨삭 요청 id (GET /me/expressions) — 빼기를 되돌릴 때 써요. 기기 예시엔 없어요 */
  correctionRequestId?: string;
};

const real = !apiConfig.useMock;

// 가짜 서버: 처음엔 프로토타입 예시 14개가 들어 있어요 (어느 화면에서 먼저 열어도 같게). 저장 · 빼기는 기기에 남아요
// 실서버: 빈 채로 시작해 서버 목록을 받으면 채워요 (기기에 남기지 않아요)
const store = createStore<SavedExpression[]>(
  real ? [] : SEED_EXPRESSIONS,
  real
    ? {}
    : {
        persist: {
          key: 'expressions',
          load: (saved, initial) => (Array.isArray(saved) ? saved.filter((x): x is SavedExpression => !!x && typeof x.en === 'string' && typeof x.id === 'string') : initial),
        },
      },
);

/** 서버 목록을 받았는지 — 가짜 서버는 늘 true. 실서버는 처음 받기 전 · 로그아웃 뒤 false */
const ready = createStore<boolean>(!real);
/** 저장했는지를 믿어도 되는지 (실서버는 서버 목록을 받은 뒤). 받기 전에는 저장 버튼을 누를 수 없게 해요 */
export const useExpressionsReady = () => ready.useStore();

export const useSavedExpressions = () => store.useStore();
export const getSavedExpressions = store.get;
export const useIsSaved = (en: string) => store.useStore((list) => list.some((x) => x.en === en));
/** 저장한 표현 수 (마이 › 내 활동) */
export const useSavedCount = () => store.useStore((list) => list.length);

/**
 * 서버 연결 (실서버만). save: POST /me/expressions 학습 저장 → 서버 한 장(카드 모양) · remove: DELETE /me/expressions/{id}
 * settled: 저장 · 빼기 요청이 끝날 때마다(성공 · 실패 모두 — 표현함 · 마이 개수 다시 받기) · failed: 실패 (여기 값은 이미 되돌린 뒤)
 */
export type ExpressionRemote = {
  save: (e: Omit<SavedExpression, 'id' | 'savedAt'>) => Promise<SavedExpression>;
  remove: (id: string) => Promise<void>;
  settled: () => void;
  failed: (e: unknown, saving: boolean) => void;
};

let remote: ExpressionRemote | null = null;
/** 서버에서 받은(서버에 있는) 표현 id — 기기에만 있던 예시 · 저장 중인 임시 id 로는 서버에 빼기를 보내지 않아요 */
let serverIds = new Set<string>();
/** 표현(en)별로 보내는 중인 요청 줄 — 끝나면 그 표현의 서버 id (없으면 null) */
const chains = new Map<string, Promise<string | null>>();

/** 서버와 잇기 (api/use-expression-sync). 돌려주는 함수로 끊어요 — 끊으면(로그아웃) 실서버는 비우고 '받기 전' 으로 */
export function connectExpressionRemote(r: ExpressionRemote) {
  remote = r;
  return () => {
    if (remote !== r) return;
    remote = null;
    if (real) {
      serverIds = new Set();
      store.set([]);
      ready.set(false);
    }
  };
}

/** 서버 목록으로 갈아 끼워요 — 저장 · 빼기를 보내는 중인 표현은 누른 값(기기 값)을 그대로 둬요 */
export function replaceExpressions(list: SavedExpression[]) {
  serverIds = new Set(list.map((x) => x.id));
  store.set((cur) => [...cur.filter((x) => chains.has(x.en)), ...list.filter((x) => !chains.has(x.en))]);
  ready.set(true);
}

/** 같은 표현의 요청을 차례로 보내요. op 는 앞 요청이 끝난 뒤의 서버 id 를 받아 새 서버 id 를 돌려줘요. 실패하면 undo 를 불러요 */
function send(r: ExpressionRemote, en: string, firstId: string | null, op: (id: string | null) => Promise<string | null>, undo: (e: unknown) => void) {
  const prev = chains.get(en) ?? Promise.resolve(firstId);
  const next = prev.then(op).catch((e: unknown) => {
    undo(e);
    return firstId;
  });
  chains.set(en, next);
  void next.then(() => {
    if (chains.get(en) === next) chains.delete(en);
    r.settled();
  });
}

export function saveExpression(e: Omit<SavedExpression, 'id' | 'savedAt'>) {
  if (store.get().some((x) => x.en === e.en)) return;
  store.set((list) => [{ ...e, id: `x${Date.now()}${list.length}`, savedAt: Date.now() }, ...list]);
  const r = remote;
  if (!r) return;
  send(
    r,
    e.en,
    null,
    async () => {
      const saved = await r.save(e);
      serverIds.add(saved.id);
      // 그 사이 뺐으면 여기엔 없어요 — 뒤에 이어진 빼기가 돌려준 id 로 서버에서도 빼요
      store.set((list) => list.map((x) => (x.en === e.en ? { ...x, id: saved.id, savedAt: saved.savedAt, correctionRequestId: saved.correctionRequestId } : x)));
      return saved.id;
    },
    (err) => {
      store.set((list) => list.filter((x) => x.en !== e.en));
      r.failed(err, true);
    },
  );
}

export function removeExpression(en: string) {
  const list = store.get();
  const at = list.findIndex((x) => x.en === en);
  if (at < 0) return;
  const x = list[at];
  store.set((cur) => cur.filter((y) => y.en !== en));
  const r = remote;
  if (!r) return;
  send(
    r,
    en,
    serverIds.has(x.id) ? x.id : null,
    async (id) => {
      if (id) await r.remove(id);
      return null;
    },
    (err) => {
      restoreExpression(x, at);
      r.failed(err, false);
    },
  );
}

/** 빼기를 되돌릴 때: 원래 자리에 다시 넣어요 */
export function restoreExpression(x: SavedExpression, at: number) {
  store.set((list) => (list.some((y) => y.en === x.en) ? list : [...list.slice(0, Math.max(0, at)), x, ...list.slice(Math.max(0, at))]));
}

/** 저장 ↔ 빼기. 저장되면 true */
export function toggleExpression(e: Omit<SavedExpression, 'id' | 'savedAt'>) {
  const on = store.get().some((x) => x.en === e.en);
  if (on) removeExpression(e.en);
  else saveExpression(e);
  return !on;
}

/** 예시 데이터를 넣을 때 (마이 A) — 이미 저장한 게 있으면 그 뒤에 붙여요 */
export const seedExpressions = (list: SavedExpression[]) =>
  store.set((cur) => [...cur, ...list.filter((x) => !cur.some((y) => y.en === x.en))]);

/**
 * 나온 곳 종류: from 이 없으면 저장한 곳 글자로 (교재 'Lv.' · 프리토킹 · 리스닝 · 나머지는 상황).
 * PRO'S NOTE(세션 뒤 프로 노트)는 세션에서 나온 표현이라 프리토킹(세션)으로 묶어요 — 글자는 'PRO'S NOTE · …' 그대로 보여요.
 */
export function exprFrom(x: Pick<SavedExpression, 'from' | 'source'>): ExpressionFrom {
  if (x.from) return x.from;
  const s = x.source || '';
  if (/프리토킹|AI|세션|PRO'?S NOTE|프로 노트/i.test(s)) return 'free';
  if (/리스닝/.test(s)) return 'listen';
  if (/^Lv\.|교재|챕터|과/.test(s)) return 'book';
  return 'trip';
}

// 오늘의 패턴(Lv.1 1과 · Lv.2 1과)이 들어 있으면 그 패턴을 핵심 표현으로 (프로토타입 cardOf)
const PATTERNS: readonly (readonly [RegExp, string, string])[] = [
  [/i'?d like to|i would like to/i, "I'd like to", '~하고 싶어요'],
  [/do you have/i, 'Do you have', '~이/가 있나요?'],
  [/it (doesn'?t|does not|isn'?t|is not|'s not)/i, "It doesn't / isn't", '~하지 않아요 / ~이 아니에요'],
  [/(not (really )?)?in the mood( for| to)?/i, 'not in the mood for', '~할 기분이 아니에요'],
  [/too \w+ to/i, 'too ~ to', '~하기에는 너무 …해요'],
  [/until/i, 'not … until', '~할 때까지 …하지 않아요 / ~하고 나서야 …해요'],
];

/** 표현 카드: 핵심 표현 · 뜻 · 예문 · 내가 만든(고친) 문장인지 */
export function exprCard(x: SavedExpression) {
  const sentence = x.fixed || x.en;
  const mine = !!x.fixed || /고친|내가/.test(x.ko || '');
  if (x.core) return { p: x.core, m: x.coreKo ?? x.ko, ex: sentence, mine };
  const txt = sentence.replace(/[’]/g, "'");
  const pat = PATTERNS.find(([re]) => re.test(txt));
  if (pat) return { p: pat[1], m: pat[2], ex: sentence, mine };
  const w = sentence.trim().split(/\s+/);
  return { p: w.length <= 7 ? sentence.replace(/[.!?]+$/, '') : w.slice(0, 4).join(' ') + '…', m: x.ko || '', ex: sentence, mine };
}
