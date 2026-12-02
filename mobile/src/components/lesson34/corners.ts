/*
 * Lv.3 · 4 코너 → 문제 목록 (프로토타입 STEP_VIEW.kwl · warm · ttalk 와 RUN34 의 exprMatch · journalSpeak · free4 · key4 · side4 · debate4 · followUp4 · better4 · keyRecall4 · final4).
 * 문장 · 순서 · 기준은 프로토타입 그대로예요. 실제 앱은 AI 가 채점 · 칸 나누기 · 교정을 해요.
 */
import type { Lv3Unit, Lv4Unit, Unit34 } from '@/data/lessons34';
import { saveExpression } from '@/state/expressions';

import { answers, setAfter, setAns, setSide } from './store';
import { escRe, fullPhraseRe, MIN_SENT, phraseRe, sentences } from './text';
import type { Ask, BuildTask34, CheckRule, PickTask, SayTask, Task34 } from './types';

export type CornerEnv = {
  /** 회차 열쇠 (예: '4:101') — 내 입장 · FINAL 을 묶어요 */
  uk: string;
  /** 이 단계 답 열쇠 (예: '3:101:journal') */
  key: string;
  source: string;
  noSpeak: boolean;
};
export type Corner = { kick: string; build: () => Task34[] };

const LOGAN = '#2F4E8C';
const today = () => new Date().toLocaleDateString('ko-KR');

// ================= Lv.3 #101 (v2) =================

/** 예습 ① KEYWORDS 익히기: 예문 듣고 뜻 고르기 (말하지 않아요) */
const kwl = (D: Lv3Unit): Corner => ({
  kick: 'KEYWORDS 익히기',
  build: () =>
    D.keywords.map(([w, m, ex, exKo], i, K) => ({
      type: 'pick',
      kick: `KEYWORDS 익히기 · ${i + 1}/${K.length}`,
      // Lv.3 예문엔 한국어 뜻을 안 보여요 (저장할 땐 뜻도 함께)
      q: { en: ex, big: w, ex: [ex, ''] },
      opts: [m, K[(i + 3) % K.length][1], K[(i + 7) % K.length][1]],
      ans: 0,
      sayAns: ex,
      noCards: true,
      mark: [ex, exKo],
    })),
});

/** 예습 ③ USEFUL EXPRESSIONS: 30초 짝 맞추기 (표현으로 예문 만들기는 TOPIC 이야기하기에서 해요 · 프로토타입 v503) */
const exprMatch = (D: Lv3Unit): Corner => ({
  kick: 'USEFUL EXPRESSIONS',
  build: () => [{ type: 'match', id: 'expr', pairs: D.topic.expr, time: 30, kick: 'USEFUL EXPRESSIONS · 30초 타임어택' }],
});

/** 빈칸 문장: 예문에서 그 낱말(어미 변화 포함)을 _____ 로 */
const blankOf = (ex: string, w: string) => ex.replace(new RegExp(`\\b${escRe(w.split(' ')[0].replace(/e$/, ''))}\\w*`, 'i'), '_____');
const shuffled = <T,>(a: T[]) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/** 본학습 ① 지난주 단어: 5초 안에 뜻 고르기 → 준비된 예문 빈칸에 알맞은 단어 넣기 */
const warm = (D: Lv3Unit): Corner => ({
  kick: '지난주 단어',
  build: () => {
    const P = D.prev;
    const W = P.map((p) => p[0]);
    const meaning: Task34[] = P.map(([w, m, ex], i) => ({
      type: 'pick',
      kick: `지난주 단어 · 뜻 ${i + 1}/${P.length}`,
      q: { en: w, big: w },
      limit: 5,
      opts: [m, P[(i + 1) % P.length][1], P[(i + 2) % P.length][1]],
      ans: 0,
      sayAns: ex,
      noCards: true,
    }));
    // 빈칸은 낱말마다 예문 하나씩 (같은 4낱말 8문제는 지루하고 지워 가며 맞히기 쉬워요 · 2026-12-02) — 예문 · 보기 순서는 매번 섞어요
    const items = shuffled(P.map(([w, m, ...exs]) => ({ w, m, ex: exs[Math.floor(Math.random() * exs.length)] })));
    const blanks: Task34[] = items.map(({ w, m, ex }, i) => ({
      type: 'pick',
      kick: `지난주 단어 · 빈칸 ${i + 1}/${items.length}`,
      q: { en: ex, blank: blankOf(ex, w) },
      opts: W,
      ans: W.indexOf(w),
      sayAns: ex,
      noCards: true,
      mark: [ex, `${w} · ${m}`],
      explain: `${w} · ${m}`,
    }));
    return [...meaning, ...blanks];
  },
});

const HINT_SKIP = new Set(['the', 'a', 'an', 'and', 'or', 'to', 'of', 'at', 'in', 'on', 'for', 'his', 'her', 'he', 'she', 'it', 'was', 'is', 'writer', 'writers', 'writer’s']);
const hintWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .split(/[^a-z]+/)
    .filter((w) => w.length > 1 && !HINT_SKIP.has(w))
    .map((w) => w.replace(/(ing|ed|s)$/, ''));

/**
 * 독해 질문 힌트: 정답 보기와 낱말이 가장 많이 겹치는 지문 문장 + 바로 옆에서 함께 겹치는 문장(최대 3문장).
 * 지문에 문단 표시가 없어서 낱말 겹침으로 골라요.
 */
export function passageHint(lines: [string, string][], answer: string): [string, string] | undefined {
  const key = new Set(hintWords(answer));
  const score = lines.map(([en]) => new Set(hintWords(en).filter((w) => key.has(w))).size);
  const best = score.reduce((b, s, i) => (s > score[b] ? i : b), 0);
  if (!score[best]) return undefined;
  let from = best;
  let to = best;
  const near = (i: number) => i >= 0 && i < lines.length && score[i] > 0 && score[i] * 2 >= score[best];
  while (to - from < 2 && (near(from - 1) || near(to + 1))) {
    if (near(to + 1)) to += 1;
    else from -= 1;
  }
  const part = lines.slice(from, to + 1);
  return [part.map(([en]) => en).join(' '), part.map(([, ko]) => ko).join(' ')];
}

/** 꼬리 질문에 넣어 볼 표현: 질문 · 모범 답과 이어지는 표현부터, 모자라면 토픽 표현 순서대로 (3개) */
const exprsToTry = (expr: [string, string][], ...about: string[]) => {
  const near = expr.filter(([w]) => about.some((x) => phraseRe(w).test(x)));
  return [...near, ...expr.filter((e) => !near.includes(e))].slice(0, 3);
};

/** 본학습 ③ TOPIC 이야기하기: 꼬리 질문 → 독해 질문(답 3개 중 고르기) → 표현 칸마다 내 예문 만들기 */
const ttalk = (D: Lv3Unit): Corner => {
  const T = D.topic;
  const lineOf = (x: string) => T.lines.find(([e]) => phraseRe(x).test(e))?.[0] ?? '';
  const followModel = T.followModel;
  // 위 라운드 길: 꼬리 질문 → 독해 1 · 2 → 예문 (화면마다 머리말이 달라 지금 어디인지 알기 어려웠어요 · 2026-12-02)
  const roadNames = ['꼬리 질문', ...T.check.map((_, i) => `독해 ${i + 1}`), '예문'];
  return {
    kick: `TOPIC · ${T.title}`,
    build: () => [
      {
        type: 'say',
        kick: 'TOPIC · 꼬리 질문',
        road: 0,
        roadNames,
        ask: { en: T.follow[0], ko: T.follow[1] },
        minWords: 15,
        need: 0,
        model: followModel,
        // 예문은 지문에서 그 표현이 나온 문장
        use: exprsToTry(T.expr, T.follow[0], followModel ?? '').map(([w, m]): [string, string, string] => [w, m, lineOf(w)]),
      },
      ...T.check.map(([en, ko, model, wrong = []], i): Task34 => ({
        type: 'pick',
        kick: `TOPIC · 독해 질문 ${i + 1}/${T.check.length}`,
        road: i + 1,
        roadNames,
        q: { en, ko },
        opts: [model, ...wrong],
        ans: 0,
        sayAns: model,
        noCards: true,
        hint: passageHint(T.lines, model),
      })),
      { type: 'exprs', kick: 'TOPIC · 표현으로 예문 만들기', road: T.check.length + 1, roadNames, items: T.expr.map(([w, m]) => [w, m, lineOf(w)]), need: 3 },
    ],
  };
};

/** 복습 JOURNAL: 3칸 순서(요즘 하는 일 → 좋은 점 · 힘든 점 → 요즘 느끼는 것)를 보고 1분 말하기 → AI가 일기로 정리 + 오늘 단어 + 고칠 문장 */
/** JOURNAL: 미리 써 둔 요즘 일기 · 넣어 볼 단어 6개를 빈칸에 채워요 → 완성 글은 답으로 저장 · 표현함에 */
const journal = (D: Lv3Unit, env: CornerEnv): Corner => {
  const J = D.journal;
  return {
    kick: 'JOURNAL',
    build: () => [
      {
        type: 'fill',
        kick: 'JOURNAL · 빈칸 채우기',
        head: { k: J.title, p: J.q, m: J.ko, mHide: true },
        lines: J.fill,
        date: today(),
        done: (text) => {
          setAns(env.key, [text]);
          saveExpression({ en: text, ko: `JOURNAL 빈칸 연습 · ${today()}`, source: `${env.source} · JOURNAL` });
        },
      },
    ],
  };
};

// ================= Lv.4 =================
const DEB_CHECKS: CheckRule[] = [
  ['주장 (I believe / I think)', /\bi (strongly )?(believe|think)\b/i],
  ['이유 (because)', /because|since/i],
  ['예시 (For example)', /for example|for instance/i],
  [`${MIN_SENT}문장 이상`, (v) => sentences(v) >= MIN_SENT],
];
const sideOf = (env: CornerEnv) => answers().side[env.uk];
const other = (k: 'A' | 'B') => (k === 'A' ? 'B' : 'A');
/**
 * 상대 주장을 질문하기 좋은 한 줄씩으로 나눠요: 문장 → 쉼표로 이어진 주장(각 3낱말 이상 · while/because 로 시작하는 꼬리는 그대로)
 * 'Phones matter in emergencies, viral clips help artists, and a great show …' → 세 줄
 */
export function claimsOf(arg: string): string[] {
  return arg
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .flatMap((sen) => {
      const body = sen.replace(/[.!?]$/, '');
      const parts = body.split(/,\s+(?:and\s+)?/);
      const ok = parts.length > 1 && parts.every((x) => x.split(/\s+/).length >= 3 && !/^(while|which|because|although|if|when|so|but)\b/i.test(x));
      if (!ok) return [sen];
      return parts.map((x) => `${x[0].toUpperCase()}${x.slice(1)}.`);
    });
}

/** 예습 FREE TALK 준비: 5개 중 3개 → 1분씩 → 답 · 이유 · 예시 · 사회적 관점 칸 */
const free = (D: Lv4Unit, env: CornerEnv): Corner => ({
  kick: 'FREE TALK 준비',
  build: () => [
    {
      type: 'choose',
      kick: 'FREE TALK 준비',
      n: 3,
      items: D.free,
      msg: '말하고 싶은 질문 3개에 별표해요',
      make: (idx) =>
        idx.map((qi, k) => ({
          type: 'say',
          kick: `FREE TALK 준비 · ${k + 1}/${idx.length} · 1분`,
          head: { k: `FREE TALK ${qi + 1}`, p: D.free[qi].en, m: D.free[qi].ko, mHide: true },
          card: { kind: 'bg', text: D.free[qi].bg },
          limit: 60,
          prompt: '답 → 이유 → 예시 → 사회적 관점',
          split: { keys: ['choice', 'reason', 'example', 'society'] },
          model: D.free[qi].model,
          modelKo: D.free[qi].modelKo,
          modelLabel: '이렇게 말할 수도 있어요',
          save: (v) => {
            const a = [...(answers().ans[env.key] ?? [])];
            a[qi] = v;
            setAns(env.key, a);
          },
        })),
    },
  ],
});

/** 예습 KEY EXPRESSIONS: 뜻 30초 타임어택 → 표현 6개로 10초 즉석 문장 */
const key = (D: Lv4Unit): Corner => {
  const K = D.key;
  const parts = K.length > 6 ? [K.slice(0, 6), K.slice(6)] : [K];
  return {
    kick: 'KEY EXPRESSIONS',
    build: () => [
      ...parts.map(
        (part, j): Task34 => ({
          type: 'match',
          id: `key${j}`,
          pairs: part.map(([w, m]): [string, string] => [w, m]),
          time: 30,
          kick: `KEY EXPRESSIONS · ① 뜻 타임어택${parts.length > 1 ? (j ? ' · DEBATE' : ' · FREE TALK') : ''}`,
        }),
      ),
      // 즉석 문장은 표현 6개만 (12개 다 하면 너무 길어요 · 2026-12-02) — 뜻 타임어택은 전부
      ...shuffled(K.map((k, j) => ({ k, j }))).slice(0, 6).map(
        ({ k: [w, m, ex, ask], j }, i, S): SayTask => ({
          type: 'say',
          kick: `KEY EXPRESSIONS · ② 즉석 문장 ${i + 1}/${S.length}`,
          head: { k: 'KEY EXPRESSION · 10초', p: w, m, hl: true },
          ask,
          prompt: `‘${w}’ 넣어서 한 문장으로 답해요`,
          limit: 10,
          combo: true,
          checks: [[`${w} 넣었어요`, phraseRe(w)]],
          marks: [phraseRe(w)],
          model: ex,
          modelLabel: '예문',
          alt: { type: 'pick', label: `바르게 쓴 문장은? · ${w}`, opts: [ex, keyAltWrong(ex, w, K, j)], ans: 0 },
        }),
      ),
    ],
  };
};

/** 표현 안 한 단어만 살짝 틀리게: 전치사 바꾸기 → 관사 빼기 → s 빼기 · it 빼기 · 끝 단어에 s (while it lasts → while it last · on autopilot → in autopilot) */
const PREP_SWAP: Record<string, string> = { on: 'in', in: 'on', at: 'in', for: 'to', to: 'for', of: 'for', with: 'by', by: 'with', up: 'out', out: 'up' };
const nearMiss = (said: string) => {
  const ws = said.split(/(\s+)/);
  const prep = ws.findIndex((x) => PREP_SWAP[x.toLowerCase()]);
  if (prep >= 0) {
    const x = ws[prep];
    const to = PREP_SWAP[x.toLowerCase()];
    ws[prep] = x[0] === x[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
    return ws.join('');
  }
  if (/\b(the|a|an)\s+/i.test(said)) return said.replace(/\b(the|a|an)\s+/i, '');
  // 복수 · 3인칭 s 빼기 (miles away → mile away · lasts → last) → it 빼기 (play it cool → play cool) → 끝 단어에 s
  const plural = said.match(/\b(\w{3,}[^s\W])s\b/);
  if (plural) return said.replace(plural[0], plural[1]);
  if (/\bit\s+/i.test(said)) return said.replace(/\bit\s+/i, '');
  const last = said.match(/(\w+)$/)?.[1] ?? '';
  return last.length > 2 ? `${said}s` : '';
};
/**
 * '말하기가 어려워요' 고르기의 오답: 예문 속 그 표현(꼴이 바뀐 것까지 · fullPhraseRe) 안 한 단어만 틀리게 (nearMiss) — 안 되면 다른 표현으로 바꿔요.
 * 예문에 표현이 글자 그대로 없으면(was miles away · romanticizing) 예전엔 아무것도 안 바뀌어 같은 보기가 둘이었어요 —
 * 그래도 못 바꾸면 다른 표현의 예문을 오답으로 써요 (2026-12-02)
 */
const keyAltWrong = (ex: string, w: string, K: readonly (readonly [string, string, string, ...unknown[]])[], j: number) => {
  // 표현 자체를 다른 표현으로 바꾸면 문장이 깨져서 읽자마자 답이 보여요 — 표현 안 한 단어만 틀리게 (2026-12-02)
  const hit = ex.match(fullPhraseRe(w))?.[0];
  const near = hit ? nearMiss(hit) : '';
  if (hit && near && near !== hit) return ex.replace(hit, near);
  const other = K[(j + 1) % K.length];
  const swapped = ex.replace(fullPhraseRe(w), other[0]);
  if (swapped !== ex) return swapped;
  const plain = ex.replace(new RegExp(escRe(w), 'i'), other[0]);
  if (plain !== ex) return plain;
  return other[2] && other[2] !== ex ? other[2] : `${ex.replace(/[.!?]$/, '')} ${other[0]}.`;
};

/** 예습 내 입장 정하기: SITUATION 듣기 → 편 고르기 → 15초 준비 + 1분 30초 리허설 → 상대가 물을 질문 */
const side = (D: Lv4Unit, env: CornerEnv): Corner => {
  const deb = D.debate;
  const rehearse = (k: 'A' | 'B'): Task34[] => [
    {
      type: 'say',
      kick: `내 입장 · SIDE ${k} · 1분 30초 리허설`,
      head: { k: `SIDE ${k} · 1차 발언`, p: deb[k].t, m: deb[k].ko },
      prep: 15,
      limit: 90,
      need: 3,
      checks: DEB_CHECKS,
      card: { kind: 'bg', text: deb[k].arg },
      prompt: '주장 → 이유 → 예시',
      save: (v) => setSide(env.uk, { side: k, text: v }),
    },
    // '상대편이 나에게 물을 질문' 화면은 뺐어요 (사용자 결정 2026-12-01 · 보기만 하는 화면이라 할 일이 없어요)
  ];
  return {
    kick: '내 입장 정하기',
    build: () => [
      { type: 'explain', kick: '내 입장 · SITUATION', k: 'SITUATION · 한 문장씩 소리 내어', title: deb.q, ex: deb.situation.split(/(?<=[.!?”])\s+(?=[A-Z“])/).map((x): [string, string] => [x, '']), note: deb.situationKo, listen: deb.situation },
      {
        type: 'pick',
        kick: '내 입장 · 편 고르기',
        // 고르면 바로 리허설로 (FOLLOW-UP · FINAL 과 같은 방식 · 2026-12-02)
        head: { k: '내 입장', p: '어느 편에 설까요?', m: deb.q },
        keep: true,
        opts: [`A · ${deb.A.t}`, `B · ${deb.B.t}`],
        ans: -1,
        quick: true,
        sayAns: false,
        noCards: true,
        then: (sel) => {
          const k = sel === 0 ? 'A' : 'B';
          setSide(env.uk, { side: k, text: '' });
          return rehearse(k);
        },
      },
    ],
  };
};

/**
 * 본학습 DEBATE (2026-12-02 개편 · ② 골라서 받아치기): 위에 라운드 길(주장 → 반박 1 · 2 · 3 → 정리)
 * ① 내 주장 1분 (예습 때 내 말 카드) → 반박마다 Logan 말에서 받아칠 한 줄 고르기(고르는 동안 시계 안 감)
 * → 고른 말(노란 말풍선)을 20 · 15 · 10초 안에 받아치기 · 결과 아래 다음 Logan 말 예고 → ⑤ 받아친 말 다시 보고 마지막 한마디 30초 → 점수
 * Logan 말 조각은 교재 자료(상대 주장 · 재반박 줄 · 상대 질문)에서 나와요 — 자료만 올리면 AI 가 만들 수 있는 짜임이에요.
 */
const REBUT = 'DEBATE · 반박';
const debTasks = (D: Lv4Unit, env: CornerEnv, my: 'A' | 'B'): Task34[] => {
  const deb = D.debate;
  const op = other(my);
  const K = deb.dkey ? D.key.slice(-deb.dkey) : D.key;
  const keyRe = K.map(([w]) => phraseRe(w));
  const ask = my === 'A' ? deb.askA : deb.askB;
  const claims = claimsOf(deb[op].arg);
  const rebutLines = deb.rebut ? claimsOf(deb.rebut[op]) : [];
  const SEC = [20, 15, 10];
  const logan = (en: string, extra?: Partial<Ask>): Ask => ({ who: 'Logan', c: LOGAN, en, ...extra });
  // 반박 n: 받아칠 한 줄 고르기 (시계는 고른 뒤부터)
  const pickRound = (n: number, say: string, opts: string[], then: (line: string) => Task34[]): PickTask => ({
    type: 'pick',
    kick: `DEBATE · 고르기 ${n}`,
    road: n,
    waitSec: SEC[n - 1],
    head: { k: `반박 ${n}`, p: '어느 말을 받아칠까요?' },
    ask: logan(say),
    opts,
    ans: -1,
    keep: true,
    quick: true,
    sayAns: false,
    noCards: true,
    then: (sel) => then(opts[sel] ?? opts[0]),
  });
  // 고른 말 받아치기 · 결과 아래 다음 Logan 말 예고
  const rebut = (n: number, line: string, next?: { en: string; label: string }): SayTask => ({
    type: 'say',
    deb: true,
    kick: `${REBUT} ${n}`,
    road: n,
    ask: logan(line, { ko: '이 말을 받아쳐요', hl: true }),
    use: [['I see your point, but …', '']],
    limit: SEC[n - 1],
    need: 1,
    // 'But no.' 처럼 받는 말 하나로는 통과하지 않게 — 10초 라운드는 짧게 4단어, 나머지는 6단어 (2026-12-02)
    minWords: SEC[n - 1] <= 10 ? 4 : 6,
    marks: keyRe,
    checks: [
      ['상대 말 받기 (I see · but · however)', /\b(i see|but|however|fair point|i understand|i agree|i disagree|be that as it may)\b/i],
      ['근거 (because)', /because|since|for example/i],
      ['KEY 표현', (v) => keyRe.some((re) => re.test(v))],
    ],
    save: () => (next ? { extra: { kind: 'next', label: next.label, who: 'Logan', c: LOGAN, en: next.en } } : undefined),
  });
  // 라운드마다 Logan 이 하는 말 · 고를 줄
  const r1 = claims.slice(0, 3);
  const r2 = [...rebutLines.slice(0, 2), ask[0]].filter(Boolean);
  const say1 = `I'm on side ${op}. ${deb[op].arg}`;
  const say2 = [deb.rebut?.[op], ask[0]].filter(Boolean).join(' ');
  const round3 = (picked1: string): PickTask => {
    // 반박 3: 상대 질문 + 반박 1 에 안 나온 주장 → 반박 1 에서 안 고른 주장 (같은 말을 덜 되풀이하게)
    const r3 = [ask[1], ...claims.slice(3), ...claims.slice(0, 3).filter((c) => c !== picked1)].filter(Boolean).slice(0, 3);
    return pickRound(3, r3.join(' '), r3, (line) => [rebut(3, line, { en: 'Alright. Let’s hear your final words.', label: '다음은 마지막 한마디' })]);
  };
  const round2 = (picked1: string): PickTask => {
    const p3 = round3(picked1);
    return pickRound(2, say2, r2, (line) => [rebut(2, line, { en: p3.ask?.en ?? '', label: 'Logan이 다시 말해요 · 반박 3' }), p3]);
  };
  const before = sideOf(env)?.text;
  return [
    {
      type: 'say',
      deb: true,
      kick: 'DEBATE · 주장',
      road: 0,
      head: { k: `나는 SIDE ${my}`, p: '내 주장을 말해요', m: `${deb.q} · ${deb[my].t}` },
      card: before ? { kind: 'before', label: '처음 내 입장', text: before } : undefined,
      use: [['I believe …, because … For example, …', '']],
      limit: 60,
      need: 3,
      checks: DEB_CHECKS,
      marks: keyRe,
      save: () => ({ extra: { kind: 'next', label: 'Logan이 말해요 · 반박 1', who: 'Logan', c: LOGAN, en: say1 } }),
    },
    pickRound(1, say1, r1, (line) => [rebut(1, line, { en: say2, label: 'Logan이 다시 말해요 · 반박 2' }), round2(line)]),
    {
      type: 'say',
      deb: true,
      kick: 'DEBATE · 정리',
      road: 4,
      head: { k: 'CLOSING', p: '마지막 한마디', m: '가장 센 반박 하나로 마무리해요' },
      card: { kind: 'logs', label: '내가 받아친 말', prefix: REBUT },
      use: [['To sum up, …', '']],
      limit: 30,
      need: 1,
      checks: [
        ['정리 (To sum up / In conclusion)', /\b(to sum up|in conclusion|overall|that's why|all in all)\b/i],
        ['KEY 표현', (v) => keyRe.some((re) => re.test(v))],
      ],
      marks: keyRe,
      // 회차마다 데이터에서 (예전엔 장기 판매 문장이 모든 회차에 박혀 있었어요)
      model: deb.closing?.[my],
    },
    { type: 'score', kick: 'DEBATE · 결과', keys: K.map((k) => k[0]), q: deb.q },
  ];
};

const debate = (D: Lv4Unit, env: CornerEnv): Corner => ({
  kick: 'DEBATE',
  build: () => {
    const deb = D.debate;
    const my = sideOf(env)?.side;
    const intro: Task34 = {
      type: 'explain',
      kick: 'DEBATE · AI와 토론',
      k: 'HOW TO',
      title: '주장 → 반박 1 · 2 · 3 → 마지막 한마디',
      body: '상대는 AI Logan이에요. **받아칠 한 줄**을 고르면 시계가 시작돼요.',
      note: env.noSpeak ? '글로 반박해요' : '',
      go: '토론 시작',
    };
    const sidePick: Task34 = {
      type: 'pick',
      kick: 'DEBATE · 편 고르기',
      head: { k: 'DEBATE', p: '어느 편에 설까요?', m: deb.q },
      keep: true,
      opts: [`A · ${deb.A.t}`, `B · ${deb.B.t}`],
      ans: -1,
      quick: true,
      sayAns: false,
      noCards: true,
      then: (sel) => {
        const k = sel === 0 ? 'A' : 'B';
        setSide(env.uk, { side: k, text: '' });
        return debTasks(D, env, k);
      },
    };
    // 편을 이미 골랐어도 같은 자리에 '내 편' 카드를 둬요 — DEBATE 안에서 편을 고른 뒤 앱을 다시 켜면 목록이 한 칸 짧아져 멈춘 번호가 한 라운드 밀리던 것 (2026-12-02)
    const mine: Task34 | null = my
      ? {
          type: 'explain',
          kick: 'DEBATE · 내 편',
          k: `나는 SIDE ${my}`,
          title: deb[my].t,
          // 빈 화면이 되지 않게 내 편 주장을 한 줄씩 (영어 · 뜻) — 1차 주장 전에 한 번 보고 가요
          ex: deb[my].arg.split(/(?<=[.!?])\s+/).map((en, k): [string, string] => [en, deb[my].argKo?.[k] ?? '']),
          go: '1차 주장 하기',
        }
      : null;
    return mine && my ? [intro, mine, ...debTasks(D, env, my)] : [intro, sidePick];
  },
});

/**
 * 본학습 FOLLOW-UP (2026-12-02 개편 · 가볍게): ① Logan 말 중 하나 고르기 → ② 그 말에 질문 한 문장 (별 · Logan 답)
 * → ③ Logan 이 되묻는 질문에 답하기 (써 볼 표현 칩 하나). 긴 주장 박스 · 체크 목록 · 교재 질문 예시 카드는 빼요.
 * 교재 자료(상대 주장 · 질문 · 답 · USEFUL LINE)만 있으면 AI 가 다 만들 수 있는 짜임이에요.
 */
const followUp = (D: Lv4Unit, env: CornerEnv): Corner => ({
  kick: 'FOLLOW-UP 질문 만들기',
  // 내 편이 없으면(내 입장 정하기 · DEBATE 를 건너뛰었으면) 먼저 편을 골라요 — 예전엔 말없이 A 로 정해서 DEBATE 편과 어긋났어요 (2026-12-02)
  build: () => {
    const my = sideOf(env)?.side;
    return my ? followUpTasks(D, my) : [sidePickTask(D, env, 'FOLLOW-UP · 편 고르기', (k) => followUpTasks(D, k))];
  },
});

const followUpTasks = (D: Lv4Unit, my: 'A' | 'B'): Task34[] => {
    const deb = D.debate;
    const op = other(my);
    const lines = claimsOf(deb[op].arg);
    const replies = deb.claimReply?.[op] ?? [];
    const reply = (sel: number) => replies[sel] || deb.reply?.[op] || 'That’s a fair question. Let me think about it.';
    const U = deb.useful;
    const askMy = my === 'A' ? deb.askA : deb.askB;
    const askTask = (sel: number): Task34 => {
      const line = lines[sel] ?? lines[0];
      const words = line.toLowerCase().match(/[a-z]{5,}/g) || [];
      return {
        type: 'say',
        kick: 'FOLLOW-UP · 이 말에 질문해요',
        head: { k: 'Logan이 한 말', p: line, m: '' },
        prompt: '이 말에 영어로 질문해 봐요',
        ph: '영어로 질문해 보세요',
        // 어느 주장에나 맞는 질문 틀
        use: [
          ['Why do you think …?', ''],
          ['Is it really true that …?', ''],
          ['What if …?', ''],
        ],
        need: 0,
        // 질문 만들기라 질문 꼴은 꼭 (I like pizza 같은 평서문은 통과하지 않아요 · 2026-12-02)
        must: ['질문 형태'],
        minWords: 3,
        oneLine: true,
        checks: [
          ['질문 형태', /\?|^(what|why|how|if|should|would|do|does|is|are|can|who|isn't|aren't)\b/i],
          ['Logan 말을 짚었어요', (v) => words.some((w) => v.toLowerCase().includes(w))],
          ['가정 · 조건 (If / What if)', /\b(if|what if)\b/i],
          ['KEY 표현', (v) => D.key.some(([w]) => phraseRe(w).test(v))],
        ],
        save: (_v, { checksOn }) => ({ extra: { kind: 'sharp', n: 1 + checksOn, who: 'Logan', c: LOGAN, en: reply(sel), ko: 'Logan이 답했어요' } }),
      };
    };
    return [
      {
        type: 'pick',
        kick: 'FOLLOW-UP · 어느 말에 질문할까요',
        ask: { who: 'Logan', c: LOGAN, en: 'Ask me anything about my side!', ko: '' },
        head: { k: 'FOLLOW-UP', p: 'Logan의 어느 말에 질문할까요?', m: '반박하고 싶은 말 하나 고르기' },
        opts: lines,
        ans: -1,
        keep: true,
        quick: true,
        sayAns: false,
        noCards: true,
        then: (sel) => [askTask(sel)],
      },
      {
        type: 'say',
        kick: 'FOLLOW-UP · Logan 질문에 답하기',
        ask: { who: 'Logan', c: LOGAN, en: askMy[2], ko: '이번엔 Logan이 물어요' },
        listen: askMy[2],
        limit: 60,
        need: 2,
        use: U ? [[U[0], U[2]]] : undefined,
        checks: DEB_CHECKS.slice(1).concat([['질문에 바로 답했어요 (Yes / No / I think)', /^(yes|no|well|i think|i believe|honestly|that's)/i]], U ? [[`USEFUL LINE (${U[0]})`, /be that as it may/i]] : []),
      },
    ];
};

/** 편 고르기 (DEBATE · FOLLOW-UP · 내 편이 아직 없을 때) — 고른 편을 기억하고 rest 로 이어요 */
const sidePickTask = (D: Lv4Unit, env: CornerEnv, kick: string, rest: (k: 'A' | 'B') => Task34[]): Task34 => ({
  type: 'pick',
  kick,
  head: { k: 'DEBATE', p: '어느 편에 설까요?', m: D.debate.q },
  keep: true,
  opts: [`A · ${D.debate.A.t}`, `B · ${D.debate.B.t}`],
  ans: -1,
  quick: true,
  sayAns: false,
  noCards: true,
  then: (sel) => {
    const k = sel === 0 ? 'A' : 'B';
    setSide(env.uk, { side: k, text: '' });
    return rest(k);
  },
});

/** 복습 SAY IT BETTER: 평소 표현 듣고 10초 안에 업그레이드 (5개 연속 콤보) — 5초는 문장을 다시 읽을 시간밖에 안 돼서 10초 */
const better = (D: Lv4Unit): Corner => ({
  kick: 'SAY IT BETTER 즉시 변환',
  // 더 좋은 문장을 단어 카드로 골라 맞춰요 (사용자 결정 2026-12-01 · Lv.0~2 단어 카드와 같은 카드)
  build: () =>
    D.better.map(
      ([plain, up], i, B): BuildTask34 => ({
        type: 'build',
        kick: `SAY IT BETTER · ${i + 1}/${B.length}`,
        head: { k: 'SAY IT BETTER', p: 'SAY IT BETTER!', m: '카드로 더 좋은 문장 만들기' },
        card: { kind: 'plain', label: '평소 표현', en: plain },
        en: up,
        pool: [...plain.split(/\s+/), ...B[(i + 1) % B.length][1].split(/\s+/)],
        combo: true,
      }),
    ),
});

/** 예문에서 표현 자리를 통째로 비워요 ('be miles away' → 'was miles away' 자리) — 못 찾으면 느슨하게, 그래도 없으면 첫 낱말만 */
const keyBlank = (ex: string, w: string) => {
  const m = ex.match(fullPhraseRe(w)) ?? ex.match(phraseRe(w));
  return m ? ex.replace(m[0], '_____') : blankOf(ex, w);
};

/**
 * 복습 KEY EXPRESSIONS 다시 꺼내기 (편 바꾸기 대신 · 사용자 결정 2026-12-01): 예습에서 익힌 표현을 복습에서 한 번 더.
 * 표현 6개(많으면 섞어서 6개)마다 예문 빈칸에 맞는 표현 고르기 → 채운 문장을 10초 안에 소리 내어 말하기
 */
const keyRecall = (D: Lv4Unit): Corner => ({
  kick: 'KEY EXPRESSIONS 다시 꺼내기',
  build: () => {
    const K = D.key;
    const W = K.map(([w]) => w);
    // 복습 문장은 recall (예습 예문과 다른 문장), 없으면 예습 예문
    const picked = shuffled(K.map(([w, m, ex], j) => ({ w, m, ex: D.recall?.[j] ?? ex }))).slice(0, 6);
    // 말하는 시간: 10초 기본, 긴 문장(전산에서 AI가 만든 문장은 더 길 수 있어요)은 낱말 수에 맞춰 늘려요 (2낱말에 1초 + 4초)
    const sayTime = (ex: string) => Math.max(10, Math.ceil(ex.split(/\s+/).length / 2) + 4);
    return picked.flatMap(({ w, m, ex }, i): Task34[] => [
      {
        type: 'pick',
        kick: `KEY EXPRESSIONS 다시 꺼내기 · ${i + 1}/${picked.length}`,
        q: { en: ex, blank: keyBlank(ex, w) },
        opts: [w, ...shuffled(W.filter((x) => x !== w)).slice(0, 3)],
        ans: 0,
        sayAns: ex,
        noCards: true,
        mark: [ex, `${w} · ${m}`],
        // 보기는 원형(be miles away)인데 문장에선 꼴이 바뀌면(was miles away) 해설에 실제 꼴도 (2026-12-02)
        explain: (() => {
          const form = fullPhraseRe(w).exec(ex)?.[0];
          return form && form.toLowerCase() !== w.toLowerCase() ? `${w} · ${m} · 이 문장에선 '${form}'` : `${w} · ${m}`;
        })(),
      },
      {
        type: 'say',
        kick: `KEY EXPRESSIONS 다시 꺼내기 · ${i + 1}/${picked.length} · 말하기`,
        head: { k: `KEY EXPRESSION · ${sayTime(ex)}초`, p: ex, m: `${w} · ${m}` },
        // 안내 줄 · 예문 카드는 빼요: 말할 문장이 이미 위에 크게 있어요 (사용자 요청 2026-12-02)
        limit: sayTime(ex),
        combo: true,
        checks: [[`${w} 넣었어요`, phraseRe(w)]],
        marks: [phraseRe(w)],
      },
    ]);
  },
});

/** 복습 FINAL POSITION: 처음 ↔ 지금 입장 1분 → 보너스 즉흥 룰렛 (처음 보는 토픽 15초 + 1분) */
/** 즉흥 룰렛 토픽 · model: AI 모범 답 (답 → 이유 → 예시 · 사회적 관점) */
const ROULETTE = [
  {
    en: 'Should homework be banned?',
    model: 'I don’t think homework should be banned, but it should be shorter. Practice at home helps students remember what they learned in class. For example, ten minutes of math every night works better than two hours on the weekend. If schools cut busywork, kids would still have time to rest and play.',
  },
  {
    en: 'Is social media doing more harm than good?',
    model: 'I believe social media does a bit more harm than good, mainly because of how we use it. It keeps us comparing our lives with perfect pictures. For example, I often feel worse after scrolling for an hour before bed. If platforms limited endless feeds, people could enjoy the good parts without losing sleep.',
  },
  {
    en: 'Should tipping be required everywhere?',
    model: 'I don’t think tipping should be required everywhere. Workers deserve a fair wage that doesn’t depend on a customer’s mood. For example, in Korea the price on the menu is the price you pay, and service is still friendly. A clear, fair wage is better for both workers and customers.',
  },
  {
    en: 'Would you rather live 100 years ago or 100 years from now?',
    model: 'I would rather live 100 years from now, because medicine and technology will probably be much better. Many illnesses that are serious today might be easy to treat. For example, my grandmother’s knee surgery took months to recover from, but it could take days in the future. Society will still have problems, but I’m curious to see how people solve them.',
  },
];
/**
 * 복습 FINAL POSITION (2026-12-02 개편 · 가볍게): ① 예습 때 내 말을 보고 '지금도 같은 생각?' 둘 중 하나
 * → ② 왜 그런지 한두 문장 → ③ 보너스 해 볼래요? (안 해도 돼요) → ④ 토픽 한 장 · 15초 생각하고 1분.
 */
const finalPos = (D: Lv4Unit, env: CornerEnv): Corner => ({
  kick: 'FINAL POSITION',
  build: () => {
    const deb = D.debate;
    const B = sideOf(env);
    const before = B?.text || (B ? deb[B.side].t : '');
    const sayTask = (changed: boolean): Task34 => ({
      type: 'say',
      kick: 'FINAL POSITION · 왜 그런지',
      head: { k: 'FINAL POSITION', p: '왜 그런지 한두 문장으로', m: deb.q },
      use: [[changed ? 'At first I thought …, but now …' : 'I still think …, because …', '']],
      limit: 60,
      need: 1,
      oneLine: true,
      checks: [
        ['이유 (because)', /because|since/i],
        ['지금 내 생각 (still · now · changed)', /\b(still|now|changed my mind|at first)\b/i],
      ],
      save: (v) => setAfter(`${env.uk}:final`, v),
    });
    const bonus: Task34 = { type: 'say', kick: '보너스 · 즉흥 1분 스피치', head: { k: 'BONUS', p: '즉흥 1분 스피치', m: '' }, roulette: D.roulette?.length ? D.roulette : ROULETTE, prep: 15, limit: 60, need: 2, checks: DEB_CHECKS.slice(0, 3) };
    const bonusAsk: Task34 = {
      type: 'pick',
      kick: '보너스',
      head: { k: 'BONUS', p: '즉흥 1분 스피치 해 볼래요?', m: '안 해도 돼요' },
      opts: ['해 볼래요', '완료하기'],
      ans: -1,
      keep: true,
      quick: true,
      btns: true,
      sayAns: false,
      noCards: true,
      then: (k) => (k === 0 ? [bonus] : []),
    };
    // 처음 입장이 없으면(내 입장 · DEBATE 를 안 했으면) '같은 생각?' 대신 지금 어느 편인지 고르고 이유를 말해요 — 비교할 카드 없이 묻던 것 (2026-12-02)
    if (!B) {
      const nowTask: Task34 = {
        type: 'say',
        kick: 'FINAL POSITION · 왜 그런지',
        head: { k: 'FINAL POSITION', p: '왜 그런지 한두 문장으로', m: deb.q },
        use: [['I think …, because …', '']],
        limit: 60,
        need: 1,
        oneLine: true,
        checks: [['이유 (because)', /because|since/i]],
        save: (v) => setAfter(`${env.uk}:final`, v),
      };
      return [
        {
          type: 'pick',
          kick: 'FINAL POSITION',
          head: { k: 'FINAL POSITION', p: '지금 나는 어느 편이에요?', m: deb.q },
          opts: [`A · ${deb.A.t}`, `B · ${deb.B.t}`],
          ans: -1,
          keep: true,
          quick: true,
          sayAns: false,
          noCards: true,
          then: () => [nowTask, bonusAsk],
        },
      ];
    }
    return [
      {
        type: 'pick',
        kick: 'FINAL POSITION',
        head: { k: 'FINAL POSITION', p: '지금도 같은 생각이에요?', m: deb.q },
        card: before ? { kind: 'before', label: '처음 내 입장', text: before } : undefined,
        opts: ['네, 그대로예요', '조금 바뀌었어요'],
        ans: -1,
        keep: true,
        quick: true,
        sayAns: false,
        noCards: true,
        then: (sel) => [sayTask(sel === 1), bonusAsk],
      },
    ];
  },
});

/** 코너 id → 문제 목록 (진행기로 푸는 코너만 · 나머지는 단계 화면) */
export function corner34(u: Unit34, id: string, env: CornerEnv): Corner | null {
  if (u.lv === 3) {
    const L3: Record<string, (D: Lv3Unit, env: CornerEnv) => Corner> = { kwl, match: exprMatch, warm, ttalk, journal };
    return L3[id]?.(u.D, env) ?? null;
  }
  const L4: Record<string, (D: Lv4Unit, env: CornerEnv) => Corner> = { free, key, side, deb: debate, fq: followUp, better, krecall: keyRecall, final: finalPos };
  return L4[id]?.(u.D, env) ?? null;
}
