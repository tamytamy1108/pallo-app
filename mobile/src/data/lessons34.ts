/**
 * Lv.3 · 4 레슨 (프리토킹 레벨) — 단계 목록 · 회차 콘텐츠 찾기 (가짜). 값 · id 는 프로토타입 STUDY_STEPS.topic · .debate 그대로예요.
 * 맞는 API: 18 `/lessons/:id` (회차 콘텐츠) · 21 `/lessons/:id/steps/:step` (단계 콘텐츠)
 *          · 19 `/me/progress` · 20 `/me/progress/:lesson/:step` (진행 · 완료)
 */
import { LV3_101, LV3_101_SQ } from '@/data/lesson34-lv3';
import { LV4_101, LV4_HW } from '@/data/lesson34-lv4';

// 단계 목록은 따로 둔 파일에서 (library ↔ lessons34 가 서로 부르면 처음 읽을 때 STEPS34 가 비어 앱이 멈춰요 · 2026-12-02)
import { STEPS34, type Stage } from '@/data/steps34';
export { STEPS34, type Stage, type Step34 } from '@/data/steps34';

/** 키워드: [표현, 뜻, 예문, 예문 뜻] */
export type Keyword = [string, string, string, string];
/** DAILY TOPIC 질문: kw = 키워드 번호 · fq = 꼬리 질문 · more = 더 이야기하기 · tw = 주제 낱말(벗어났는지 볼 때) */
export type DailyQ = { en: string; ko: string; kw: number[]; fq: [string, string][]; more: [string, string]; tw: RegExp };
/** 대화 중 바로 고쳐 주는 규칙: [찾기, 고치기, 이유] (실제 앱은 AI 교정) */
export type LiveFix = [RegExp, (v: string) => string, string];
export type SpeakItem = { en: string; ko: string; hint: string };

export type Lv3Unit = {
  title: string;
  daily: DailyQ[];
  keywords: Keyword[];
  /** 지난주 단어: [단어, 뜻, 예문] */
  /** [낱말, 뜻, 예문, 빈칸 예문 더…] — 지난주 단어 빈칸 채우기에 예문을 다 써요 */
  prev: [string, string, string, ...string[]][];
  topic: {
    title: string;
    follow: [string, string];
    /** 꼬리 질문 모범 답 (회차마다 · 없으면 모범 답 없이) */
    followModel?: string;
    lines: [string, string][];
    expr: [string, string][];
    /** 독해 질문: [질문, 뜻, 모범 답] */
    /** [질문, 뜻, 정답, 오답 보기] — 독해 질문은 3개 중 고르기 */
    check: [string, string, string, string[]?][];
  };
  /** fill: 미리 써 둔 일기 · 문장마다 빈칸(___) 하나 [문장, 정답 표현, 뜻] */
  journal: { title: string; q: string; ko: string; use: string[]; sample: string; fill: [string, string, string][] };
  live: LiveFix[];
};

/** model · modelKo: 예습 FREE TALK 준비의 모범 답 (답 → 이유 → 예시 → 사회적 관점) */
export type FreeQ = { bg: string; en: string; ko: string; model?: string; modelKo?: string };
/** KEY EXPRESSIONS 즉석 문장에서 묻는 질문 (그 표현으로 한 문장 답) */
export type KeyAsk = { en: string; ko: string };
/** argKo: 주장 문장마다 한국어 뜻 (arg 를 문장으로 나눈 순서 · 교재를 올리면 AI 가 함께 만들어요 · 없으면 영어만) */
export type Side = { t: string; ko: string; arg: string; argKo?: string[] };
export type Debate = {
  q: string;
  qKo: string;
  warm?: [string, string][];
  situation: string;
  situationKo: string;
  A: Side;
  B: Side;
  askA: string[];
  askB: string[];
  reply?: { A: string; B: string };
  /** 그 편(A · B)이 DEBATE ⑤ 재반박 때 새로 꺼내는 말 (1~2차 발언과 겹치지 않게 · 자료 올리면 AI 가 만들어요) */
  rebut?: { A: string; B: string };
  /** FOLLOW-UP: 상대 주장 한 줄(claimsOf 순서)마다 질문받으면 하는 답 — 없으면 reply */
  claimReply?: { A: string[]; B: string[] };
  /** 최종 정리 모범 답 (편마다) */
  closing?: { A: string; B: string };
  /** USEFUL LINE: [표현, 예문, 쓰임] */
  useful?: [string, string, string];
  /** key 의 뒤 n개가 DEBATE KEY EXPRESSIONS */
  dkey?: number;
};
export type Lv4Unit = {
  ice: { en: string; ko: string; hint: string }[];
  free: FreeQ[];
  /**
   * SAY IT BETTER: [평소 표현, 업그레이드 표현, 쓰임?, 핵심 구 글자?]
   * 핵심 구(정규식 · 대소문자 무시)가 있으면 FREE TALK 미션이 그 구를 썼는지로 봐요 — 없으면 업그레이드 문장의 2~4번째 낱말
   */
  better: [string, string, string?, string?][];
  /** KEY EXPRESSIONS: [표현, 뜻, 예문, 즉석 문장 질문?] */
  key: [string, string, string, KeyAsk?][];
  /** 복습 KEY EXPRESSIONS 다시 꺼내기 문장 (key 와 같은 순서 · 예습 예문과 다른 문장) — 없으면 예습 예문 */
  recall?: string[];
  /** FINAL 보너스 즉흥 스피치 토픽 (회차 주제와 이어지게) — 없으면 모든 회차 공통 토픽 */
  roulette?: { en: string; ko?: string; model?: string }[];
  debate: Debate;
};

export const ORDER3: Stage[] = ['pre', 'main', 'post'];

/** 회차: 데이터가 있는 회차만 (나머지는 라이브러리에서 '준비 중') */
export type Unit34 = { lv: 3; no: number; title: string; D: Lv3Unit; sq: SpeakItem[] } | { lv: 4; no: number; title: string; D: Lv4Unit };
/**
 * Lv.4 는 한국어 해석 없이 보여요 (2026-11-29): 질문 · 토론 주제 · 상황 지문 · 편 이름의 해석을 비워요.
 * KEY EXPRESSIONS 뜻 (짝 맞추기 문제) · SAY IT BETTER 쓰임 설명은 그대로 둬요. 해석 칸이 비면 화면이 그 줄을 안 그려요.
 */
const noKo4 = (D: Lv4Unit): Lv4Unit => ({
  ...D,
  ice: D.ice.map((q) => ({ ...q, ko: '' })),
  free: D.free.map((q) => ({ ...q, ko: '', modelKo: '' })),
  key: D.key.map(([w, m, ex, ask]) => [w, m, ex, ask ? { ...ask, ko: '' } : undefined]),
  debate: { ...D.debate, qKo: '', situationKo: '', warm: D.debate.warm?.map(([en]): [string, string] => [en, '']), A: { ...D.debate.A, ko: '', argKo: undefined }, B: { ...D.debate.B, ko: '', argKo: undefined } },
});
const UNITS: Unit34[] = [
  { lv: 3, no: 101, title: 'The Present', D: LV3_101, sq: LV3_101_SQ },
  { lv: 4, no: 101, title: 'The Present', D: noKo4(LV4_101) },
  { lv: 4, no: 102, title: 'Behind the Mask', D: noKo4(LV4_HW) },
];
export const findUnit34 = (lv: number, no: number) => UNITS.find((u) => u.lv === lv && u.no === no);

/** 단계 찾기 (같은 회차 예습 → 본학습 → 복습 순서로 펼친 목록 안에서) */
export function findStep34(lv: 3 | 4, id: string) {
  const all = ORDER3.flatMap((stage) => STEPS34[lv][stage].map((s) => ({ ...s, stage })));
  const index = all.findIndex((s) => s.id === id);
  const step = all[index];
  return step ? { step, all, index } : null;
}

/**
 * 회차 이름 ('1회 The Present'). chip = data/library unitChipAt 로 만든 과 이름 —
 * 이 파일은 data/library 를 불러오지 않아요 (data/library 가 STEPS34 를 불러서, 서로 부르면 앱이 켜질 때 멈춰요)
 */
export const unitName34 = (u: Unit34, chip: string) => `${chip} ${u.title}`;

/**
 * 이 회차에서 '알아 두면 좋은 표현' — 모범 답 · 더 좋은 답변 예시에서 노랑 형광펜으로 칠해요 (사용자 결정 2026-12-02).
 * Lv.3: KEYWORDS · USEFUL EXPRESSIONS · 저널 표현 · Lv.4: KEY EXPRESSIONS · SAY IT BETTER 표현 · USEFUL LINE
 */
export function goodPhrases34(u: Unit34): string[] {
  const list = u.lv === 3 ? [...u.D.keywords.map((k) => k[0]), ...u.D.topic.expr.map((e) => e[0]), ...u.D.journal.use] : [...u.D.key.map((k) => k[0]), ...u.D.better.map((b) => b[1]), ...(u.D.debate.useful ? [u.D.debate.useful[0]] : [])];
  return [...new Set(list.map((w) => w.trim()).filter((w) => w.length > 2))];
}
