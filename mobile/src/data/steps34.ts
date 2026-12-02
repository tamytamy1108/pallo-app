/**
 * Lv.3 · 4 한 회차의 단계 목록 (프로토타입 STUDY_STEPS.topic · .debate 그대로).
 * 다른 데이터 파일을 부르지 않아요 — data/library 와 data/lessons34 가 둘 다 이 목록을 써서, 여기서 다른 파일을 부르면
 * 서로 부르는 고리가 생겨 처음 읽을 때 'Cannot access STEPS34 before initialization' 으로 앱이 멈춰요 (2026-12-02).
 */
export type Stage = 'pre' | 'main' | 'post';
/** 단계 (xp = 처음 끝낼 때 받는 포인트) */
export type Step34 = { id: string; t: string; d: string; min: number; xp: number };

export const STEPS34: Record<3 | 4, Record<Stage, Step34[]>> = {
  3: {
    pre: [
      { id: 'kwl', t: 'KEYWORDS 익히기', d: '키워드 12개 · 예문 보고 뜻 고르기', min: 4, xp: 5 },
      { id: 'tread', t: 'TOPIC 지문 읽기', d: '지문 듣고 읽기 · 표현 6개 눈여겨보기', min: 4, xp: 5 },
      { id: 'match', t: 'USEFUL EXPRESSIONS', d: '지문 표현 6개 짝 맞추기', min: 2, xp: 5 },
      { id: 'pick6', t: '오늘의 질문 미리 보기', d: '질문 6개 훑고 3개 별표 · 답은 본학습에서', min: 2, xp: 5 },
    ],
    main: [
      { id: 'warm', t: '지난주 단어', d: '단어 4개 · 5초 안에 뜻 고르기 → 예문 빈칸 채우기', min: 3, xp: 5 },
      { id: 'dtalk', t: 'AI 대화 · DAILY TOPIC', d: '필수 · 질문 3개 답하기 (더 하면 보너스) · 꼬리 질문으로 이어 가요', min: 12, xp: 25 },
      { id: 'ttalk', t: 'TOPIC 이야기하기', d: '내 경험 말하기 · 독해 질문 2개 · 표현으로 예문 만들기', min: 5, xp: 10 },
    ],
    post: [
      { id: 'quiz', t: '스피킹 퀴즈', d: '키워드 · 표현 문장을 한국어 보고 영어로', min: 5, xp: 10 },
      { id: 'journal', t: 'JOURNAL 일기 완성', d: '요즘 일상 일기 · 빈칸에 표현 넣기', min: 6, xp: 15 },
      { id: 'ba', t: 'Before / After', d: 'AI 대화 때 답과 지금 답 비교', min: 3, xp: 10 },
    ],
  },
  4: {
    pre: [
      { id: 'free', t: 'FREE TALK 준비', d: '5개 중 3개 골라 1분씩 · 사회적 관점까지', min: 6, xp: 10 },
      { id: 'key', t: 'KEY EXPRESSIONS', d: '뜻 타임어택 → 표현 6개로 10초 즉석 문장', min: 4, xp: 5 },
      { id: 'side', t: '내 입장 정하기', d: 'SITUATION 듣기 → 편 고르기 → 1분 30초 리허설', min: 5, xp: 10 },
    ],
    main: [
      { id: 'free2', t: 'FREE TALK · 1:1', d: 'AI와 질문 3개 · 꼬리 질문 · SAY IT BETTER 표현 2개 넣기 미션', min: 8, xp: 15 },
      { id: 'deb', t: 'DEBATE · AI와 토론', d: '1차 주장 → 반박 20 · 15 · 10초 → 재반박 → 정리 · 점수와 MVP', min: 10, xp: 20 },
      { id: 'fq', t: 'FOLLOW-UP 질문 만들기', d: 'Logan 말 하나에 질문하기 → Logan 질문에 답하기', min: 5, xp: 15 },
    ],
    post: [
      { id: 'better', t: 'SAY IT BETTER 즉시 변환', d: '평소 표현을 단어 카드로 업그레이드 문장으로', min: 2, xp: 10 },
      { id: 'krecall', t: 'KEY EXPRESSIONS 다시 꺼내기', d: '예문 빈칸에 맞는 표현 고르기 → 그 문장 말하기', min: 3, xp: 10 },
      { id: 'final', t: 'FINAL POSITION + 즉흥 스피치', d: '지금도 같은 생각인지 한두 문장 · 보너스 즉흥 1분 스피치', min: 4, xp: 10 },
    ],
  },
};
