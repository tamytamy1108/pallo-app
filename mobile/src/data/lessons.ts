/**
 * 레슨 (Lv.1 · 2) 단계 · 문제 데이터 (가짜). 값은 프로토타입 STUDY_STEPS.pattern · LV1_01 · LV2_01 · runPattern · runDialogue 와 같아요.
 * 맞는 API: 18 `/lessons/:id` (과 콘텐츠 한 덩어리) · 20 `/me/progress/:lesson/:step` (진행 저장)
 * 새 과는 LessonData 한 덩어리만 더하면 돼요 (LESSONS).
 */
import { LV1_01 } from '@/data/lesson-lv1';
import { LV2_01 } from '@/data/lesson-lv2';

/* ───────────── 과 콘텐츠 ───────────── */

/** 오늘의 패턴 (프로토타입 patterns[]: p 패턴 · short 형광펜 부분 · m 뜻 · re 쓰였는지 찾는 글자 · ex 예문) */
export type PatternDef = { id: string; p: string; short: string; m: string; re: string; ex: [string, string][] };
/** 대화문 한 줄: [인물, 영어, 뜻, 패턴 부분] */
export type DialogueLine = [string, string, string, string?];
/** Word · Speaking Bank 한 줄: [예문, 표현, 뜻 빈칸 문장, 빈칸 답] */
/** [영어 문장, 단어, 빈칸 한국어 문장, 빈칸 답, 짝 맞추기 뜻?] — 빈칸 답에 조사 · 활용이 붙어 단어 뜻과 다르면(뜨거운 물이) 다섯째에 단어 그대로의 뜻(뜨거운 물)을 둬요 */
export type BankRow = [string, string, string, string, string?];
/** 상황 활동 응대 대화 한 마디: [손님 영어, 손님 뜻, 내 답, 내 답 뜻] */
export type WcLine = [string, string, string, string];

export type LessonData = {
  lv: number;
  unit: number;
  title: string;
  ice: { en: string; ko: string; hint: string }[];
  patterns: PatternDef[];
  /** blank: 마지막 대사 만들기 — 교재(콘솔)에 없으면 그 문제 없이 대화문을 끝내요 */
  dialogue: { title: string; cast: string[]; roles: Record<string, string>; lines: DialogueLine[]; blank?: { sp: string; ko: string; sample: string; /** 만들 대사(sample)의 뜻 — 카드로 맞출 단서 */ sampleKo?: string } };
  bankName: string;
  bank: BankRow[];
  /** 챌린지 상황 카드: [상황, 모범 답] */
  chal: [string, string][];
  actTitle: string;
  /** Lv.1 상황 활동: 교재 그림 속 인물 → 단어 카드 응대 대화 */
  scene?: {
    /** 교재 그림: 앱에 든 그림 이름 (assets/images/lesson/<photo>.jpg) 또는 콘솔에서 올린 그림 주소 */
    photo: string;
    people: { name: string; x: number; y: number; clue: string; say: string }[];
    talks: { who: string; me: string; lines: WcLine[] }[];
  };
  /** Lv.2 상황 역할극 (차례마다 미션) */
  act?: {
    who: string;
    me: string;
    title: string;
    intro: string;
    opener: string;
    lines: [string, string][];
    turns: { t: string; re: string }[];
    replies: string[][];
  };
  story: { title: string; ask: string; options: string[]; qs: [string, string][]; template: string; ex?: string[][][] };
  talk: { who: string; lines: [string, string][]; replies: string[][] };
  /**
   * AI 프리토킹 첫 질문 · AI 지시(프롬프트)를 가져올 콘솔 교재 퀴즈 세트 — 교재 관리(materials)에서 등록한 교재 id 와 세트 번호.
   * 없으면 실서버에서는 AI 프리토킹이 '준비 중'이에요 (가짜 서버는 talk 대본으로 대신해요).
   */
  book?: { textbookId: string; setNumber: number };
  /** 콘솔에 등록한 스피킹 퀴즈 (한국어 뜻 → 영어 문장). 있으면 스피킹 퀴즈가 이 문장들로, 없으면 패턴 예문 · Bank 로 내요 (speakItems) */
  quiz?: { en: string; ko: string }[];
};

const LESSONS: LessonData[] = [LV1_01, LV2_01];

export const getLesson = (lv: number, unit: number) => LESSONS.find((l) => l.lv === lv && l.unit === unit) ?? null;

/* ───────────── 단계 ───────────── */

export type Stage = 'pre' | 'main' | 'post';
export type StepId = 'pat' | 'dlg' | 'bank' | 'sit' | 'story' | 'talk' | 'quiz' | 'chal';
export type StepDef = { id: StepId; stage: Stage; t: string; d: string; xp: number };

/** 한 과의 단계 (프로토타입 STUDY_STEPS.pattern · xp = 처음 완료할 때 받는 포인트). 상황 활동 id 는 앱에서 'sit' (프로토타입 'act') */
export const STEP_DEFS: StepDef[] = [
  { id: 'pat', stage: 'pre', t: '오늘의 패턴', d: '패턴 카드 · 예문 듣고 따라 말하기', xp: 5 },
  { id: 'dlg', stage: 'pre', t: '대화문', d: '듣기 → 따라 말하기 → 마지막 대사 만들기', xp: 10 },
  { id: 'bank', stage: 'pre', t: 'Bank 퀴즈', d: '상황 표현 10개 뜻 맞히기', xp: 5 },
  { id: 'sit', stage: 'main', t: '상황 활동', d: '교재 상황에서 미션을 하나씩 해내며 역할극', xp: 15 },
  { id: 'story', stage: 'main', t: 'My Story', d: '내 경험 키워드 → 문단 완성', xp: 15 },
  { id: 'talk', stage: 'main', t: 'AI 프리토킹', d: '교재 질문으로 꼬리 질문 대화', xp: 15 },
  { id: 'quiz', stage: 'post', t: '스피킹 퀴즈', d: '한국어 보고 영어로 · 단어 카드나 말하기로 문장 만들기', xp: 10 },
  { id: 'chal', stage: 'post', t: '30초 말하기 챌린지', d: '처음 보는 상황에서 패턴 써 보기', xp: 10 },
];
export const STAGE_KO: Record<Stage, string> = { pre: '예습', main: '본학습', post: '복습' };

export const stepDef = (id: string) => STEP_DEFS.find((s) => s.id === id || (id === 'act' && s.id === 'sit')) ?? null;

/** 단계 이름 (프로토타입 stepTitle: Bank 는 과마다 이름이 달라요) */
export const stepTitle = (s: StepDef, D: LessonData) => (s.id === 'bank' ? `${D.bankName} 퀴즈` : s.id === 'sit' ? D.actTitle || s.t : s.t);

/** 단계 하나의 공통 모양 (Lv.1 · 2 StepDef · Lv.0 Step0Def) */
export type AnyStepDef = { id: string; stage: Stage; t: string; d: string; xp: number };

/** 다음에 할 단계: 같은 구역에서 안 한 단계 → 다음 구역 (프로토타입 finishStep 의 nxt). defs = 그 레벨의 단계 목록 */
export function nextStepAfter<S extends AnyStepDef>(cur: S, isDone: (id: S['id']) => boolean, defs: readonly S[]) {
  // [이어서 하기]는 바로 다음 안 한 단계 (앞에 건너뛴 단계로 되돌아가지 않아요) — 뒤에 남은 게 없을 때만 앞에서 찾아요
  const at = defs.findIndex((s) => s.id === cur.id);
  return defs.slice(at + 1).find((s) => !isDone(s.id)) ?? defs.find((s) => s.id !== cur.id && !isDone(s.id)) ?? null;
}

/* ───────────── 레슨 진행기 문제 (프로토타입 TKV.*) ───────────── */

/** 따라 말하기: 한국어 뜻을 보고 섞인 단어 카드를 말로(또는 눌러서) 순서대로 이어요 */
export type ShadowTask = ShadowBase & ShadowLead;
/**
 * 문장 위에 무엇을 그리나: 상황 한 줄(sit · 상황 맵 미션 익히기) 또는 내 역할 말풍선(me) · 내 이야기 문구(own).
 * sit 이 있으면 me · own 자리를 대신 그려서 같이 쓸 수 없어요 — 타입으로 막아요
 */
type ShadowLead =
  | {
      /** 위 상황 한 줄 — 머리 대신 상황 퀴즈 문제칸의 상황 줄과 같은 글씨로. label: 화면 읽기용 (미션 n / N · 난이도 + 상황) */
      sit: { text: string; label: string };
      me?: never;
      own?: never;
    }
  | {
      sit?: never;
      /** My Story 따라 읽기: 내가 쓴 문장이라 뜻이 없어요 — 말하기에선 문장을 보여 주고, 단어 카드에선 답이 보이지 않게 몇 번째 문장인지만 */
      own?: { no: number; total: number };
      /** 내 역할 (대화문 역할 연기) — 노랑 말풍선에 뜻, 오른쪽에 내 인물 얼굴 */
      me?: string;
    };
type ShadowBase = {
  type: 'shadow';
  en: string;
  ko: string;
  kick?: string;
  /** 위 머리: 오늘의 패턴 n · 예문 k/3 */
  head?: { kicker: string; pattern: string; short: string; meaning: string };
  /** 패턴 부분 (보라 밑줄) */
  focus?: RegExp | null;
  /** 앞사람 대사 (대화문 역할 연기) */
  ctx?: { who: string; en: string; ko: string } | null;
  /** My Story 따라 읽기: 한 문장씩 · 맞춘 문장만 글자로, 남은 문장은 회색 점선 */
  para?: { ss: string[]; k: number; all: string } | null;
  /** 전구 힌트 (일본어 상황 맵 미션 · 교재): 누를 때마다 하나씩 */
  hints?: { k: string; text: string }[];
};
/** 줄 순서 맞추기 */
/** listen: 대화문 — 줄을 놓기 전에 대화 전체를 한 번 들려줘요 (스피커 버튼으로 다시 들어요 · 단계 설명 '듣기 → 순서 맞추기') */
export type OrderTask = { type: 'order'; lines: { who: string; en: string }[]; what?: string; after?: string; kick?: string; listen?: boolean };
/** 역할 고르기 → 내 대사만 따라 말하기 */
export type RoleTask = { type: 'role'; cast: string[]; roles: Record<string, string>; lines: DialogueLine[]; kick?: string; pool: string[] };
/** 단어 카드로 문장 만들기 */
/** ctx: 앞사람 대사 (대화문 마지막 대사 만들기) · tip: 뜻 아래 작은 안내 */
export type BuildTask = { type: 'build'; en: string; ko: string; label?: string; kick?: string; pool: string[]; ctx?: { who: string; en: string; ko: string } | null; tip?: string };
/** 짝 맞추기 타임어택 */
/** hint: 짝 맞추기 위 안내 줄에 덧붙일 말 (Lv.0 품사 이름 · 뜻) */
export type MatchTask = { type: 'match'; id: string; pairs: [string, string][]; time: number; kick?: string; hint?: string };
/** 질문에 답하기 (처음 답변으로 저장 → 복습 Before / After) */
/** free: 프리토킹 — 예시 답을 바로 보여 주지 않고 전구(예시 답 보기) 안에 둬요 */
export type AnswerTask = { type: 'answer'; q: { en: string; ko: string; hint: string }; qi: number; key: string; kick?: string; pool: string[]; free?: boolean };
/** 고르기: O/X · 듣고 고르기 · 빈칸 (소리 끄기면 readAlt 로) */
export type PickTask = {
  type: 'pick';
  kick?: string;
  label?: string;
  /** 단어 · 표현 머리 (큰 글씨 + 형광펜 · WordHead) — Lv.0 품사 고르기 */
  head?: { kicker: string; pattern: string; short: string; meaning: string };
  q?: { en?: string; ko?: string };
  /** 듣고 고르기: 이 문장을 들려줘요 (글로는 안 보여요) */
  play?: string;
  /** 소리 끄기일 때 대신 낼 문제 (글자 보고 고르기) */
  readAlt?: Omit<PickTask, 'readAlt'>;
  opts: string[];
  /** 정답 번호 (-1 이면 정답 없이 고르기만) */
  ans: number;
  /** 고른 보기를 내 답으로 저장해요 (정답 없는 고르기 — 일본어 Lv.4 私の立場 → 뒤 라운드가 이 입장을 써요) */
  save?: { key: string; qi: number };
  ox?: boolean;
  explain?: string;
  /** 정답 설명 아래 흰 예문 카드: 앞 · 형광펜 칠할 단어 · 뒤 · 해석 (예: I am [glad]. · 나는 기뻐요) */
  explainEx?: { pre: string; hl: string; post: string; ko: string };
  /** 문제 문장 듣기 버튼을 숨겨요 (한자 읽기 문제 — 소리가 곧 정답) */
  noSay?: boolean;
  /** 전구 힌트: 답하기 전에 눌러 보는 설명 (정답은 말하지 않아요) */
  hint?: string;
  /** 여러 가지 힌트를 하나씩 (일본어 교재 Lv.2 ~ : 고르는 법 · 읽기 · 패턴) — 있으면 hint 대신 이걸 보여 줘요 */
  hints?: { k: string; text: string }[];
  limit?: number;
};
export type Task = ShadowTask | OrderTask | RoleTask | BuildTask | MatchTask | AnswerTask | PickTask;

/** 문제 유형마다 제한 시간 (초) · 시간 안에 맞히면 빠른 답 (프로토타입 TK_LIMIT · 말하기가 어려우면 1.5배) */
const TK_LIMIT: Partial<Record<Task['type'], number>> = { pick: 10, order: 20, build: 20, match: 60, shadow: 25, answer: 40 };
/**
 * 제한 시간: 짝 맞추기는 그 문제의 time(실제 타임어택 시간), 순서 맞추기는 줄 수만큼 (한 줄 4초 · 처음에 대화를 들려주면 한 줄 3초 더), 단어 카드 문장은 낱말 수만큼(한 낱말 2.5초),
 * slow(Lv.0 왕기초)는 1.5배 더 — 처음 보는 단어를 읽는 시간까지 빼지 않게.
 */
export const taskLimit = (t: Task, noSpeak: boolean, slow = false) => {
  const b =
    t.type === 'match'
      ? t.time
      : t.type === 'order'
        ? Math.max(TK_LIMIT.order ?? 20, t.lines.length * (t.listen ? 7 : 4))
        : t.type === 'build'
          ? Math.max(TK_LIMIT.build ?? 20, Math.round(t.en.split(/\s+/).length * 2.5))
          : TK_LIMIT[t.type];
  // 모든 시계는 30초까지 (사용자 결정 2026-12-02 · 1.5배를 곱해도 넘지 않게 · 2026-12-03)
  return b ? Math.min(30, Math.round(b * (noSpeak ? 1.5 : 1) * (slow ? 1.5 : 1))) : 0;
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, "['’]");
export const patRe = (p: PatternDef) => new RegExp(p.re.replace(/'/g, "['’]"), 'i');
/** 다른 문제 카드에 섞을 낱말 (프로토타입 lessonWords) */
const lessonWords = (D: LessonData) => [...D.patterns.flatMap((p) => p.ex.flatMap((e) => e[0].split(/\s+/))), ...D.bank.flatMap((b) => b[0].split(/\s+/))];

/** 오늘의 패턴: 패턴마다 예문 3개 따라 말하기 (프로토타입 runPattern) */
export function patternTasks(D: LessonData = LV1_01): ShadowTask[] {
  return D.patterns.flatMap((p, pi) =>
    p.ex.slice(0, 3).map(([en, ko], k) => ({
      type: 'shadow' as const,
      en,
      ko,
      kick: `오늘의 패턴 · ${p.short}`,
      head: { kicker: `오늘의 패턴 ${pi + 1} · 예문 ${k + 1}/3`, pattern: p.p, short: p.short, meaning: p.m },
      focus: patRe(p),
    })),
  );
}

/** 대화문: 순서 맞추기 → 역할 골라 내 대사 따라 말하기 → 마지막 대사 만들기 (프로토타입 runDialogue) */
export function dialogueTasks(D: LessonData): Task[] {
  const G = D.dialogue;
  const pool = G.lines.flatMap((l) => l[1].split(/\s+/));
  const tasks: Task[] = [
    { type: 'order', lines: G.lines.map((l) => ({ who: l[0], en: l[1] })), kick: '대화문 · ① 듣고 순서 맞추기', after: '이제 역할을 골라 연기해요', listen: true },
    { type: 'role', cast: G.cast, roles: G.roles, lines: G.lines, kick: '대화문 · ② 역할 고르기', pool },
  ];
  const B = G.blank;
  if (!B) return tasks;
  return [
    ...tasks,
    // 마지막 대사: 바로 앞 대사(말풍선) + 만들 대사의 뜻을 보고 카드로 맞춰요 (뜻이 없으면 안내만)
    {
      type: 'build',
      en: B.sample,
      ko: B.sampleKo ?? B.ko,
      label: `마지막 대사 · ${B.sp}`,
      kick: '대화문 · ③ 마지막 대사 만들기',
      pool,
      ctx: (() => {
        const l = G.lines[G.lines.length - 1];
        return l ? { who: l[0], en: l[1], ko: l[2] } : null;
      })(),
    },
  ];
}

/** 역할을 고르면 내 대사마다 따라 말하기 문제가 생겨요 (앞사람 대사를 말풍선으로) */
export function roleLineTasks(t: RoleTask, me: string): ShadowTask[] {
  return t.lines.flatMap((l, i) => {
    if (l[0] !== me) return [];
    const prev = t.lines[i - 1];
    return [
      {
        type: 'shadow' as const,
        en: l[1],
        ko: l[2],
        me,
        kick: `대화문 · ${me} 역할 연기`,
        focus: l[3] ? new RegExp(escapeRe(l[3]), 'i') : null,
        ctx: prev ? { who: prev[0], en: prev[1], ko: prev[2] } : null,
      },
    ];
  });
}

/** Word · Speaking Bank: 짝 맞추기 타임어택 (프로토타입 runBank) */
/** 10쌍을 처음 맞추는 학습자도 끝낼 수 있게 한 쌍에 4.5초 (10쌍 45초) — 왼쪽 카드를 누르면 읽어 주는 시간까지 */
export const bankTasks = (D: LessonData): Task[] => {
  const time = Math.max(30, Math.round(D.bank.length * 4.5));
  return [{ type: 'match', id: 'bank', pairs: D.bank.map((b) => [b[1], b[4] ?? b[3]]), time, kick: `${D.bankName} · ${time}초 타임어택` }];
};

/**
 * My Story: 내 문단 문장 순서 맞추기 (프로토타입 runStory).
 * 한 문장씩 따라 읽기(단어 카드로 '내 이야기 N번째 문장' 맞추기)는 뺐어요 (사용자 결정 2026-12-01 · Lv.1 · 2).
 */
export function storyTasks(para: string): Task[] {
  // 문장 끝(. ! ?) 뒤에 닫는 따옴표가 와도 거기서 나눠요 — 따옴표 안의 문장(I said, "There is a problem. It doesn't …")은 한 줄로
  const sents = splitSentences(para);
  return [{ type: 'order', what: '문장', lines: sents.map((en) => ({ who: '', en })), kick: 'My Story · 문장 순서 맞추기', after: '내 이야기를 완성했어요' }];
}

/** 문단 → 문장: 따옴표 안에서는 나누지 않고, 문장 끝 뒤 닫는 따옴표까지 한 문장으로 */
export function splitSentences(para: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  const t = para.replace(/\s+/g, ' ').trim();
  for (let k = 0; k < t.length; k += 1) {
    const c = t[k];
    cur += c;
    if (c === '"' || c === '“' || c === '”') inQ = c === '“' ? true : c === '”' ? false : !inQ;
    if (!inQ && /[.!?"”]/.test(c) && t[k + 1] === ' ' && /[.!?]["”]?$/.test(cur)) {
      out.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** 챌린지 마무리: 모범 답 따라 말하기 (프로토타입 runShadowFinish) */
export const chalFinishTasks = (model: string, sit: string): Task[] => [{ type: 'shadow', en: model, ko: sit, kick: '30초 챌린지 · 모범 답 따라 말하기' }];

/** 단어 카드에 섞을 낱말 */
export const lessonPool = lessonWords;

/** 스피킹 퀴즈 문제: 콘솔에 등록한 스피킹 퀴즈가 있으면 그 문장들, 없으면 패턴 예문 3개씩 + Bank 표현 (프로토타입 speakItems) */
/** group: 뽑을 때 고르게 섞을 묶음 (패턴마다 · Bank) */
export const speakItems = (D: LessonData): { en: string; ko: string; hint: string; group: string }[] =>
  D.quiz?.length ? D.quiz.map((q) => ({ ...q, hint: '', group: 'quiz' })) : [
  ...D.patterns.flatMap((p) => p.ex.slice(0, 3).map(([en, ko]) => ({ en, ko, hint: p.p, group: p.id }))),
  ...D.bank.map(([en, k, ko, ans]) => ({ en, ko: ko.replace('___', ans), hint: k, group: 'bank' })),
];

/**
 * 스피킹 퀴즈 문제 (Lv.1 · 2 · 3 같아요): 한국어 보고 영어로 — Lv.0 오늘의 퍼즐 · 문장 연습과 같은 문장 만들기 화면
 * (단어 카드로 맞추기 · 말해서 맞추기). 문장 묶음에서 n개를 섞어 뽑아요 (진행기가 뽑은 목록을 저장해 이어 하기도 같아요).
 */
export function speakQuizTasks(items: { en: string; ko: string; group?: string }[], n = 8): ShadowTask[] {
  const mix = (a: number[]) => {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  };
  // 묶음(패턴마다 · Bank)에서 돌아가며 하나씩 뽑아요 — 어떤 패턴이 하나도 안 나오는 일이 없게
  const groups = new Map<string, number[]>();
  items.forEach((it, i) => groups.set(it.group ?? '', [...(groups.get(it.group ?? '') ?? []), i]));
  const queues = mix([...groups.keys()].map((_, k) => k)).map((k) => mix([...groups.values()][k]));
  const want = Math.min(n, items.length);
  const picked: number[] = [];
  while (picked.length < want) {
    for (const q of queues) {
      const k = q.shift();
      if (k != null && picked.length < want) picked.push(k);
    }
  }
  const pick = mix(picked);
  return pick.map((k, i) => ({ type: 'shadow', en: items[k].en, ko: items[k].ko, kick: `스피킹 퀴즈 · ${i + 1}/${pick.length}` }));
}

/* ───────────── 반응 · 축하 문구 ───────────── */

/** 잘했을 때 반응 (프로토타입 REACT_BY[0].good) */
export const GOOD_REACTIONS: [string, string][] = [
  ['Nailed it!', '정답이에요'],
  ['Spot on!', '정답이에요'],
  ['You got it!', '정답이에요'],
  ['Way to go!', '정답이에요'],
  ["That's exactly right!", '정답이에요'],
];

/** 틀렸을 때 보라 팔로 한마디 — 짧은 한 줄만 (말풍선이 길면 단어 카드를 가려요 · 사용자 결정 2026-12-03) */
export const BAD_REACTIONS: [string, string][] = [
  ['So close!', ''],
  ['Almost!', ''],
  ['Try again!', ''],
  ['You got this!', ''],
];

/** 일본어 문장(상황 맵 일본어 버전)일 때 */
export const GOOD_REACTIONS_JA: [string, string][] = [
  ['完璧！', '정답이에요'],
  ['その通り！', '정답이에요'],
  ['よくできました！', '정답이에요'],
];
export const BAD_REACTIONS_JA: [string, string][] = [
  ['惜しい！', ''],
  ['もう 少し！', ''],
  ['もう 一回！', ''],
];

/** 두 번 연속 맞히면 보라 팔로 응원 (프로토타입 CHEER.streak) */
export const CHEER_STREAK = ['잘하고 있어요!', '오, 감 잡았네요!', '이 기세로 쭉 가요!'];

/** 완료 화면 제목 (프로토타입 CEL_TITLE) */
export const CEL_TITLE = {
  perfect: ['완벽해요!', '하나도 안 틀렸어요!', '만점이에요!', '오늘 컨디션 최고!', '이건 그냥 실력이에요!'],
  good: ['훌륭해요!', '잘했어요!', '감 잡았어요!', '실력이 늘고 있어요!', '이 기세 좋아요!', '오늘도 해냈어요!'],
  tried: ['끝까지 해냈어요!', '포기하지 않았어요!', '틀린 만큼 배웠어요!', '한 걸음 더 왔어요!'],
};

export const pickOne = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
