/**
 * 일본어 교재 「日本語の花 · 旅 · 夢」 과 콘텐츠 모양. 값은 교재 PDF (팔로앱일본어레벨 0 · 0.5 · 1 · 2 · 3 · 4) 그대로예요.
 * - 문장은 교재처럼 낱말(어절) 사이를 띄어 써요 — 단어 카드가 띄어쓰기로 나뉘어요. 문장부호(。？！、)는 앞 낱말에 붙여요.
 * - 읽기(よみ)는 한자가 있는 문장 · 낱말에만 히라가나로. 한자가 없으면 '' 로 둬요.
 * - 교재에 정답 · 예시 답이 없는 칸(말해 보기 · 日本語で言ってみよう)은 그 과 패턴으로 모범 답을 채웠어요.
 */

/** 문장 한 줄: [일본어 (어절 띄어쓰기), 읽기 (한자 없으면 ''), 뜻] */
export type JaLine = [string, string, string];
/** 낱말 하나: [표기 (한자 있으면 한자), 읽기 (히라가나 · 표기가 가나면 ''), 뜻] */
export type JaWord = [string, string, string];

/** 오늘의 패턴 하나: 패턴 · 뜻 · 예문 (교재 예문 연습 8개) */
export type JaPattern = { p: string; m: string; ex: JaLine[] };

/** 대화문 한 줄: [인물, 일본어, 읽기, 뜻] */
export type JaDialogueLine = [string, string, string, string];

/** ACTIVITY 01 (개념 · 오늘의 표현 · 활용 · 한자): 보이는 것 → 고를 답. note 는 교재 개념 설명 요약 */
export type JaAct = {
  title: string;
  note: string;
  /** [문제로 보이는 말, 정답, 설명 (없으면 ''), 문제 읽기?, 정답 읽기?] — 보기는 다른 줄의 정답에서 섞어요. 읽기는 한자가 있을 때 요미가나로 */
  rows: [string, string, string, string?, string?][];
  /** 개념 예문 (따라 읽기 · 없으면 빈 배열) */
  ex: JaLine[];
};

/** 말해 보기 질문 하나 (Lv.0 · 0.5 초간단! 실전 회화 · Lv.1 · 2 話してみよう) */
export type JaTalkQ = {
  q: string;
  /** 질문 읽기 (한자가 있으면 · 어절 띄어쓰기 같게) — Lv.2 까지 요미가나로 */
  qYomi?: string;
  /** 질문 뜻 (한국어) */
  qKo: string;
  /** 답 틀 (Lv.0 · 0.5: 'よく ___ から ___ が きます。' · 없으면 '') */
  frame: string;
  /** 모범 답 [일본어, 읽기, 뜻] */
  ex: JaLine;
  /** 힌트 낱말 (Lv.1 · 2 질문 옆 어휘 · 없으면 빈 배열) */
  hints: JaWord[];
};

/** ACTIVITY 02 (Lv.1 言葉を作ろう · Lv.2 実用表現 + 日本語で言ってみよう) */
export type JaExtra = {
  title: string;
  note: string;
  /** 표현 · 도구 상자 · 어휘 카드 */
  expr: JaWord[];
  /** 한국어 보고 일본어로 말할 문장 [일본어, 읽기, 뜻] */
  rows: JaLine[];
  /** Lv.2 ACTIVITY 02 フリートーク 질문 3개 [일본어, 읽기, 뜻] (note 의 질문을 옮긴 것) */
  free?: JaLine[];
};

/** Lv.0 · 0.5 · 1 · 2 패턴 과 */
export type JaPatternLesson = {
  kind: 'pattern';
  /** 레벨 코드 (data/ja/levels JA_LV) */
  lv: number;
  unit: number;
  title: string;
  titleKo: string;
  patterns: JaPattern[];
  dialogue: { cast: string[]; lines: JaDialogueLine[] };
  /** ACTIVITY 02 오늘의 단어 12개 (Lv.0 · 0.5) · 활동 어휘 (Lv.1 · 2) */
  words: JaWord[];
  act: JaAct;
  talk: { title: string; qs: JaTalkQ[] };
  extra?: JaExtra;
  /** 과 끝 단어장 (없으면 대화문 · 예문 낱말에서 12개 이상) */
  vocab: JaWord[];
};

/** Lv.0 1 · 2과 히라가나 · 카타카나 */
export type JaKanaLesson = {
  kind: 'kana';
  lv: number;
  unit: number;
  title: string;
  titleKo: string;
  script: 'hira' | 'kata';
  /** 오십음도 · 탁음 · 반탁음 · 요음 · 촉음 · 발음 · 장음 묶음마다 낱말 [가나, 한글 발음, 뜻] */
  groups: { title: string; words: JaWord[] }[];
  /** 낱말 퍼즐 단서: [뜻, 정답 가나] */
  puzzle: [string, string][];
  /** しりとり 끝말잇기: 한 줄 = 이어지는 낱말 [가나, 뜻] */
  shiritori: [string, string][][];
};

/** Lv.3 · 4 프리토크 질문: 질문 · 뜻 · 예시 답 · 예시 답 뜻 */
export type JaFreeQ = { q: string; qKo: string; ex: string; exKo: string };

/** Lv.3 フリートーク + ジャーナル */
export type JaFreeUnit = {
  kind: 'free';
  lv: number;
  unit: number;
  title: string;
  titleKo: string;
  warm: JaFreeQ[];
  discuss: JaFreeQ[];
  journal: {
    title: string;
    titleKo: string;
    /** 본문 문장 [일본어, 뜻] */
    lines: [string, string][];
    /** 今日の表現 [표현, 읽기, 뜻, 예문] */
    expr: [string, string, string, string][];
    /** 内容確認: [질문, 정답, 오답 보기 2개] (교재 질문 1~3) */
    check: [string, string, string[]][];
    /** 생각 질문 (교재 질문 4~) */
    think: string[];
    /** 생각 질문 뜻 (think 와 같은 차례) */
    thinkKo?: string[];
    /** 생각 질문 예시 답 (단어 카드 · 전구 힌트) */
    thinkEx?: string[];
  };
};

/** 디베이트 입장 하나 */
/** argsKo: 근거마다 한국어 뜻 (리스닝 룸이 근거 한 줄 아래 편 요약 대신 이 뜻을 보여요 · 2026-12-11) */
export type JaSide = { t: string; ko: string; args: string[]; argsKo?: string[] };

/** Lv.4 フリートーク + ディベート */
export type JaDebateUnit = {
  kind: 'debate';
  lv: number;
  unit: number;
  title: string;
  titleKo: string;
  warm: JaFreeQ[];
  discuss: JaFreeQ[];
  debate: {
    q: string;
    qKo: string;
    /** 本文 문장 [일본어, 뜻] */
    lines: [string, string][];
    expr: JaWord[];
    A: JaSide;
    B: JaSide;
    /** 라운드 규칙 · 말 틀 */
    rounds: { t: string; rule: string; frames: string[] }[];
    /** ゆさぶり質問: 입장마다 2개 */
    shakeA: string[];
    shakeB: string[];
    /** ゆさぶり質問 뜻 (shakeA · shakeB 와 같은 차례) */
    shakeAKo?: string[];
    shakeBKo?: string[];
    final: string[];
    /** 使える語彙 [낱말, 읽기, 뜻] · A 편 · B 편 */
    vocabA: JaWord[];
    vocabB: JaWord[];
  };
};

export type JaLessonContent = JaPatternLesson | JaKanaLesson | JaFreeUnit | JaDebateUnit;

/**
 * AI 대화 대본 (영어 AI 프리토킹과 같은 흐름 · 실제 앱은 AI): 상대가 묻고 → 내가 답하고 → 꼬리 질문 → … → 마무리 한마디.
 * lines: 상대 말 [일본어 (어절 띄어쓰기), 읽기 (한자 있으면), 뜻] — 마지막 줄은 마무리 인사.
 * replies: 내 차례마다 예시 답 2 ~ 3개 (띄어쓰기 없는 자연스러운 일본어 · 그 과 패턴을 써요). replies 수 = 내 차례 수 = lines 수 - 1.
 */
export type JaChat = { who: string; lines: JaLine[]; replies: string[][] };
