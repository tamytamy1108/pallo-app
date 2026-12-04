/**
 * 일본어 교재 단계 — 영어 교재처럼 예습 · 본학습 · 복습으로 나눠요. 단계 id 는 레슨 화면 주소(/lessonja/[단계])에 그대로 써요.
 * 교재 한 과의 순서를 그대로 따라가요:
 * - 히라가나 · 카타카나 (Lv.0 1 · 2과): 오십음도 → 탁음 · 반탁음 · 요음 → 촉음 · 발음 · 장음 → 낱말 퍼즐 → 듣고 고르기 → しりとり
 * - 패턴 과 (Lv.0 3 ~ 18과 · Lv.1 · 2): 오늘의 패턴 → 대화문 → 오늘의 단어 → 예문 연습 → ACTIVITY 01 → 말해 보기 → 복습
 *   Lv.0 (jaBasic) 는 복습에 단어장, Lv.1 · 2 (jaPattern) 는 복습에 ACTIVITY 02 (言葉を作ろう · 日本語で言ってみよう) 도 더해요.
 * - Lv.3 (jaFree): ウォームアップ · ジャーナル → ディスカッション · AI 대화 · 内容確認 → 모범 답 따라 말하기 · Before / After
 * - Lv.4 (jaDebate): ウォームアップ · 本文 · 立場 → ディスカッション · 1R · 2R 반론 · 3R AI 반론에 답하기 → ゆさぶり質問 · 最終質問 (최종 입장 고르기)
 * AI 대화 단계(Lv.1 · 2 jtalk · Lv.3 jchat · Lv.4 jr3)는 영어 AI 프리토킹 화면(TalkView)으로 열려요 — data/ja/talk.
 * 'jact' · 'jtalk' · 'jextra' 는 과마다 교재 활동 이름으로 보여요 (요약 titles).
 */
import type { StageKey, Step } from '@/data/library';

export type JaKind = 'jaKana' | 'jaBasic' | 'jaPattern' | 'jaFree' | 'jaDebate';

const PATTERN_PRE: Step[] = [
  { id: 'jpat', t: '오늘의 패턴', d: '패턴 3개 · 예문 듣고 카드로 따라 말하기', min: 5, xp: 5 },
  { id: 'jdlg', t: '대화문', d: '듣기 → 순서 맞추기 → 역할 골라 연기하기', min: 6, xp: 10 },
  { id: 'jword', t: '오늘의 단어', d: '교재 낱말 카드 · 뜻 짝 맞추기 타임어택', min: 3, xp: 5 },
];
const PATTERN_MAIN: Step[] = [
  { id: 'jex', t: '예문 연습', d: '한국어 보고 단어 카드로 일본어 문장 만들기', min: 7, xp: 15 },
  { id: 'jact', t: '개념 활동', d: '교재 ACTIVITY 01 · 개념 확인 문제', min: 5, xp: 10 },
  { id: 'jtalk', t: '말해 보기', d: '교재 질문에 일본어로 답하기 · 모범 답 보며', min: 6, xp: 15 },
];
/** Lv.1 · 2 말해 보기: 교재 질문으로 AI 와 꼬리 질문 대화 (영어 AI 프리토킹과 같은 화면) */
const TALK_AI: Step = { id: 'jtalk', t: '話してみよう', d: 'AI와 교재 질문으로 꼬리 질문 대화', min: 6, xp: 15 };
const QUIZ: Step = { id: 'jquiz', t: '스피킹 퀴즈', d: '예문 보고 · 들으며 뜻 고르기 · 한국어 보고 일본어로', min: 5, xp: 10 };
// 초급(Lv.0 · 1)은 한자가 없어서 한자 읽기 고르기가 없어요 (2026-12-03)
const VOCAB: Step = { id: 'jvoc', t: '단어장 복습', d: '이 과 낱말 뜻 짝 맞추기 · Lv.2는 한자 읽기도', min: 4, xp: 10 };
const VOCAB0: Step = { ...VOCAB, d: '이 과 낱말 뜻 짝 맞추기' };
const EXTRA: Step = { id: 'jextra', t: '말하기 활동', d: '교재 ACTIVITY 02 · 표현 짝 맞추기 → 한국어 보고 일본어로', min: 6, xp: 15 };

const WARM: Step = { id: 'jwarm', t: 'ウォームアップ', d: '워밍업 질문 2개 · 예시 답 보고 내 답', min: 4, xp: 5 };
const DISCUSS: Step = { id: 'jdisc', t: 'ディスカッション', d: '토론 질문 6개 · 예시 답 보며 내 생각 말하기', min: 12, xp: 25 };
const SAMPLE: Step = { id: 'jsample', t: '모범 답 따라 말하기', d: '프리토크 예시 답 8개 · 카드로 이어 말하기', min: 5, xp: 10 };

export const JA_STEPS: Record<JaKind, Record<StageKey, Step[]>> = {
  jaKana: {
    pre: [
      { id: 'kread', t: '오십음도 읽기', d: '교재 낱말 · 글자 ↔ 발음 짝 맞추기', min: 5, xp: 5 },
      { id: 'kmark', t: '탁음 · 반탁음 · 요음', d: '゛ ゜ 작은 ゃゅょ 낱말 · 발음 짝 맞추기', min: 4, xp: 5 },
    ],
    main: [
      { id: 'ksmall', t: '촉음 · 발음 · 장음', d: '작은 っ · ん · 긴소리 낱말 · 뜻 짝 맞추기', min: 4, xp: 10 },
      { id: 'kpuz', t: '낱말 퍼즐', d: '교재 퍼즐 단서 · 뜻 보고 알맞은 낱말 고르기', min: 5, xp: 15 },
    ],
    post: [
      { id: 'klisten', t: '듣고 고르기', d: '낱말을 듣고 알맞은 글자 고르기', min: 4, xp: 10 },
      { id: 'kshiri', t: 'しりとり 끝말잇기', d: '끝 글자가 이어지게 낱말 순서 맞추기', min: 3, xp: 10 },
    ],
  },
  jaBasic: { pre: PATTERN_PRE, main: PATTERN_MAIN, post: [QUIZ, VOCAB0] },
  jaPattern: { pre: PATTERN_PRE, main: [PATTERN_MAIN[0], PATTERN_MAIN[1], TALK_AI], post: [QUIZ, EXTRA, VOCAB] },
  jaFree: {
    pre: [WARM, { id: 'jjread', t: 'ジャーナル 읽기', d: '본문 듣고 카드로 이어 읽기 · 今日の表現', min: 6, xp: 10 }],
    main: [DISCUSS, { id: 'jchat', t: 'AI 대화', d: '프리토크를 꼬리 질문으로 이어 가요', min: 6, xp: 15 }, { id: 'jcheck', t: '内容確認', d: '본문 질문 3개 고르기 → 생각 질문에 내 답', min: 6, xp: 15 }],
    post: [SAMPLE, { id: 'jba', t: 'Before / After', d: '처음 답을 보고 더 길게 다시 답하기', min: 5, xp: 10 }],
  },
  jaDebate: {
    pre: [WARM, { id: 'jdread', t: '本文 · 今日の表現', d: '상황 글 듣고 읽기 · 표현 짝 맞추기', min: 5, xp: 10 }, { id: 'jside', t: '내 입장 정하기', d: '立場 A · B 근거 읽고 편 고르기 (중립 없음)', min: 3, xp: 5 }],
    main: [DISCUSS, { id: 'jr1', t: '1R 最初の主張', d: '말 틀로 내 입장 · 이유 세 가지', min: 5, xp: 15 }, { id: 'jr2', t: '2R 指名して反論', d: '상대 편 근거 4개에 말 틀로 반론하기', min: 6, xp: 15 }, { id: 'jr3', t: '3R 反論に答える', d: 'AI가 내 입장에 반론 → 말 틀로 답하기', min: 5, xp: 15 }],
    post: [{ id: 'jshake', t: 'ゆさぶり質問', d: '입장을 흔드는 질문 4개에 답하기', min: 5, xp: 10 }, { id: 'jfinal', t: '最終質問 · 使える語彙', d: '어휘 짝 맞추기 → 처음 ↔ 지금 입장 정리', min: 4, xp: 10 }],
  },
};

/** 예습 → 본학습 → 복습 순서로 편 단계 (레슨 화면 · 완료 화면이 써요) */
export type JaStepDef = { id: string; stage: StageKey; t: string; d: string; xp: number };
export const jaStepDefs = (kind: JaKind, titles: Record<string, string> = {}): JaStepDef[] =>
  (['pre', 'main', 'post'] as const).flatMap((stage) => JA_STEPS[kind][stage].map((s) => ({ id: s.id, stage, t: titles[s.id] ?? s.t, d: s.d, xp: s.xp })));
