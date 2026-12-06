/*
 * Lv.3 · 4 레슨 문제(블록) 모양 — 프로토타입 TKV.* 에 넘기던 객체를 그대로 데이터로.
 * 블록: say · pick · match · explain · choose · blind · duo · score · read(다듬은 글 다시 읽기) · exprs(표현 칸 예문) · fill(일기 빈칸)
 */
import type { Kw } from './kw-pills';
import type { SlotKey } from './text';

/** 문제 머리: k 작은 안내(안 보여요) · p 큰 글씨 · m 뜻 · hl 이면 p 전체에 형광펜 (단어 · 표현) */
export type Head = { k?: string; p?: string; m?: string; hl?: boolean; /** m 이 질문 번역이면 '뜻 보기'를 눌러야 보여요 (JOURNAL 질문 · 2026-12-02) */ mHide?: boolean };
/** 묻는 말풍선: who 가 없으면 팔로(보라)가 물어요 */
export type Ask = { who?: string; c?: string; en: string; ko?: string; /** 고른 말: 노란 말풍선 · 굵게 (DEBATE 받아치기) */ hl?: boolean; /** 말풍선 안에서 노란 형광펜을 칠할 부분 (DEBATE 반박 고르기에서 고른 줄 · 2026-12-03) */ mark?: string };
export type CheckFn = RegExp | ((v: string) => boolean);
export type CheckRule = [string, CheckFn];

/** 문제 위에 얹는 카드 (프로토타입 t.card 자리) */
export type CardBlock =
  | { kind: 'kw2'; items: { w: string; m: string; star?: boolean }[] }
  | { kind: 'chips'; items: string[]; label?: string; on?: boolean }
  | { kind: 'bg'; text: string }
  | { kind: 'before'; label: string; text: string }
  | { kind: 'plain'; label: string; en: string }
  | { kind: 'useful'; label: string; en: string }
  /** 순서 안내 (JOURNAL: 1 요즘 하는 일 → 2 좋은 점 · 힘든 점 → 3 요즘 느끼는 것) + 넣어 볼 단어 */
  | { kind: 'guide'; steps: [string, string][]; chips?: { label?: string; items: string[] } }
  /** 이번 판에 내가 한 말 다시 보기 (DEBATE 정리: 받아친 말) — 기록(logs)에서 kick 이 prefix 로 시작하는 답 */
  | { kind: 'logs'; label: string; prefix: string };

/** 말한 뒤 결과 아래에 더 보여 줄 것 (저널 정리 · 질문 날카로움) */
export type SayExtra =
  | { kind: 'journal'; date: string; text: string; marks: RegExp[]; use: string[]; used: string[]; fixes: [string, string][] }
  | { kind: 'sharp'; n: number; who: string; c: string; en: string; ko: string }
  /** 다음 라운드 예고: 상대가 다음에 할 말 (DEBATE) */
  | { kind: 'next'; label: string; who: string; c: string; en: string };

export type SaveCtx = { checksOn: number };
/** save 가 돌려주면: extra(결과 아래) · next(뒤 문제를 이걸로 바꿔요) */
export type SaveOut = { extra?: SayExtra; next?: Task34[] } | void;

export type SayTask = {
  type: 'say';
  kick: string;
  head?: Head;
  ask?: Ask;
  card?: CardBlock;
  /** 준비 시간(초) — 말하기 전에 원형 시계 (보라) */
  prep?: number;
  /** 말 시작 제한(초) — 화면이 열리면 바로 시계가 돌아요 */
  startIn?: number;
  /** 말하는 시간(초) */
  limit?: number;
  /** 먼저 읽어 주는 문장 (듣고 바로 말하기) */
  listen?: string;
  combo?: boolean;
  checks?: CheckRule[];
  /** 체크 몇 개면 통과 (없으면 전부) */
  need?: number;
  minWords?: number;
  /** 꼭 켜져야 하는 체크 이름 (need 개수와 따로 · 예: FOLLOW-UP '질문 형태') */
  must?: string[];
  marks?: RegExp[];
  model?: string;
  modelLabel?: string;
  modelKo?: string;
  prompt?: string;
  /** 답하기 전에 묻는 말풍선 안에 보여 주는 넣어 볼 표현 [표현, 뜻, 예문] (2~4개 · 누르면 뜻 · 예문이 펼쳐져요) */
  use?: Kw[];
  prepTip?: string;
  ph?: string;
  okMsg?: string;
  noMsg?: string;
  /** 칸 나누기 (선택 · 이유 · 예시 · 사회적 관점) */
  split?: { keys: SlotKey[]; ex?: string[] };
  /** 통과하면 팔로의 꼬리 질문 [질문, 뜻, 예시 답] */
  follow?: [string, string, string];
  upgrade?: boolean;
  /** 정답이 하나인 말하기 (바꿔 말하기): 틀리면 힌트 → 정답 카드 */
  exact?: boolean;
  oneLine?: boolean;
  noWrite?: boolean;
  /** 즉흥 룰렛 토픽 */
  roulette?: { en: string; ko?: string; model?: string }[];
  /** 디베이트 라운드 (점수 계산에 들어가요) */
  deb?: boolean;
  /** 위 라운드 길에서 지금 칸 (DEBATE: 0 주장 · 1~3 반박 · 4 정리) */
  road?: number;
  /** 라운드 길 칸 이름 (없으면 DEBATE 길) */
  roadNames?: string[];
  /** 말하기가 어려워요: 쓰기로 바꾸기 어려운 문제는 고르기로 */
  alt?: PickTask;
  save?: (v: string, ctx: SaveCtx) => SaveOut;
};

export type PickTask = {
  type: 'pick';
  kick?: string;
  head?: Head;
  label?: string;
  /** 문제 카드: big(큰 낱말) · ex(예문 + 뜻) · en(문장) · ko · blank(빈칸 문장) */
  q?: { en?: string; ko?: string; big?: string; ex?: [string, string]; blank?: string };
  /** 듣고 고르기 */
  play?: string;
  /** 소리 끄기일 때 대신 (글자 보고 고르기) */
  readAlt?: PickTask;
  limit?: number;
  combo?: boolean;
  opts: string[];
  /** 정답 번호 (-1 이면 아무거나 · 편 고르기) */
  ans: number;
  keep?: boolean;
  /** 정답 듣기 문장 (false 면 듣기 없음) */
  sayAns?: string | false;
  noCards?: boolean;
  mark?: [string, string];
  explain?: string;
  /** 힌트 (전구): 정답이 들어 있는 지문 부분 [영어, 뜻] */
  hint?: [string, string];
  footMsg?: string;
  ox?: boolean;
  /** 고른 뒤 뒤에 끼울 문제 */
  then?: (sel: number, ok: boolean) => Task34[];
  /** 이 기록 이름으로 앞에서 이미 고른 보기는 다른 색 + '받아침' (DEBATE 반박 고르기 · 2026-12-02) */
  usedFrom?: string;
  /** 위 상대 말풍선 (FOLLOW-UP 등) */
  ask?: Ask;
  /** 위 카드 (FINAL · 예습 때 내 말) */
  card?: CardBlock;
  /** 보기마다 아래 작은 한국어 뜻 */
  optsKo?: string[];
  /** 정답 없는 고르기: 고르면 결과 띠 없이 바로 다음 (FOLLOW-UP · FINAL 2026-12-02) */
  quick?: boolean;
  /** 보기 두 개를 아래 버튼으로 (opts[0] 노란 버튼 · opts[1] 흰 버튼) — '해 볼래요 / 완료하기' 같은 고르기 */
  btns?: boolean;
  /** 위 라운드 길에서 지금 칸 (DEBATE) */
  road?: number;
  roadNames?: string[];
  /** 고르면 시작하는 시계 (초) — 고르는 동안은 회색 '고르면 시작해요' */
  waitSec?: number;
};

export type MatchTask = { type: 'match'; kick: string; id: string; pairs: [string, string][]; time: number };
export type ExplainTask = { type: 'explain'; kick: string; head?: Head; k: string; title: string; body?: string; ex?: [string, string?][]; note?: string; go?: string; listen?: string };
export type ChooseTask = { type: 'choose'; kick: string; head?: Head; n: number; items: { en: string; ko: string }[]; msg?: string; make: (idx: number[]) => Task34[] };
export type ScoreTask = { type: 'score'; kick: string; keys: string[]; /** 토론 주제 (신문 키커 띠) */ q?: string };
/** 표현마다 칸 하나 · 내 예문 쓰기 [표현, 뜻, 지문 예문] (프로토타입 TKV.exprs) */
export type ExprsTask = { type: 'exprs'; kick: string; items: [string, string, string][]; need: number; /** 위 라운드 길 (Lv.3 TOPIC 이야기하기) */ road?: number; roadNames?: string[] };

/** 써 둔 일기 빈칸 채우기 (JOURNAL): lines [문장(___ 하나), 정답, 뜻] · 단어 칩을 눌러 넣어요 · 한 번 다시 · done(완성 글, 처음에 다 맞혔나) */
export type FillTask = { type: 'fill'; kick: string; head?: Head; lines: [string, string, string][]; date: string; done?: (text: string, firstTry: boolean) => void };

/** 단어 카드로 문장 만들기 (Lv.0~2 BuildTask 와 같은 카드) — pool: 헷갈리는 단어 후보 */
export type BuildTask34 = { type: 'build'; kick: string; head?: Head; card?: CardBlock; en: string; pool: string[]; combo?: boolean };
export type Task34 = SayTask | PickTask | MatchTask | ExplainTask | ChooseTask | ScoreTask | ExprsTask | FillTask | BuildTask34;

/** 문제마다 쌓는 기록 (디베이트 점수 · 콤보) */
export type LogItem = { k: string; v: string; ok: boolean; late?: boolean; deb?: boolean; /** 쓰기로 답했어요 (유창성은 말로 한 답만) */ typed?: boolean };
