/**
 * 상황 맵 장면 콘텐츠의 모양(타입)과 난이도별 표현 · 단어 고르기 — 데이터는 없어요.
 * 단계 화면(Word Bank 등)이 levelWords 만 쓰려고 situation-content 를 불러오면 장면 64개(약 1.4MB)가 다 실행돼서 따로 뺐어요 (2026-12-09).
 */

/** [영어 표현, 뜻, 예문] */
export type Expr = [en: string, ko: string, example: string];
/** [영어, 한국어] (+ 1 = 마지막 말) */
export type Line = [en: string, ko: string] | [en: string, ko: string, last: 1];
/** 롤플레이 대본 (리스닝 룸 · 상황 퀴즈 말한 사람 이름에 써요) */
export type Roleplay = { who: string; c: string; title: string; intro: string; lines: Line[]; chips: string[] };
/** Word Bank: [예문, 단어, 뜻 빈칸 문장, 뜻] */
/** meaning: 빈칸 답(ko)에 조사 · 활용이 붙어 단어 뜻과 다를 때 짝 맞추기 · 힌트에 쓰는 단어 그대로의 뜻 (spilled → 쏟았다) */
export type BankRow = [en: string, word: string, koBlank: string, ko: string, meaning?: string];
/** 장면 롤플레이 한 순간: 직원 말 · 내가 할 일 · 레벨 0~4 문장(영어 · 한국어) */
export type Moment = { staff: [en: string, ko: string]; ko: string; lv: string[]; kos: string[] };
/** 미션: 제목 · 상황 · 미션 확인 정규식 */
export type Mission = Moment & { t: string; sit: string; re: string };
export type Twist = Moment & { k: string };
export type Flow = { who: string; role: string; c: string; arrive: Moment; mis: Mission[]; twist: Twist; end: [en: string, ko: string] };
/** 미션 뒤 이어지는 직원 질문: [영어, 한국어, 추천 답 3개] */
export type MoreQ = [en: string, ko: string, replies: string[]];
/** 상황 퀴즈 한 줄: [상황(한국어), 상대가 하는 말(없으면 null), 정답 문장, 정답 뜻, 빈칸 단어(없으면 null), 그럴듯하지만 틀린 말 2개, 어색한 직역 표현(지금은 보기로 안 써요), 빈칸 오답 2개] */
export type QuizRow = [ctx: string, line: string | null, ans: string, ansKo: string, blank: string | null, near: string[], awkward: string, blankWrong: string[]];
/** Lv.0 왕기초: 단어 ['w', 한국어, 예문, 정답 단어, 오답 3개] · 문법 ['g', 문장 뜻, 빈칸 문장(___), 정답, 오답 3개, 문법 팁] */
export type Q0Row = ['w', ko: string, example: string, ans: string, wrong: string[]] | ['g', ko: string, sentence: string, ans: string, wrong: string[], tip: string];

/**
 * 난이도별 KEY 표현 5개 · Word Bank 10개 (2026-12-03): 초급 easy (A1~A2 · N5) · 중급 mid (B1~B2 장면 전문 단어 · N3) · 고급 hard (C1 실무 · 관용 · N2~N1 · 경어).
 * mid 가 없으면 중급은 위 expr · bank (처음 만든 장면 기본 단어 — 쉬워서 mid 로 바꿔요)
 */
export type LevelWords = { expr: Expr[]; bank: BankRow[] };
export type SceneLevels = { easy: LevelWords; mid?: LevelWords; hard: LevelWords };

/** lvs: 난이도별 표현 · 단어 (없으면 세 난이도 모두 expr · bank) */
export type SceneContent = { expr: Expr[]; rp: Roleplay; bank: BankRow[]; flow: Flow; more: MoreQ[]; quiz: QuizRow[]; q0: Q0Row[]; lvs?: SceneLevels };

/** 난이도(콘텐츠 레벨 0~4)의 KEY 표현 · Word Bank: 0 · 1 초급 → easy · 2 중급 → mid · 3 · 4 고급 → hard */
export const levelWords = (c: SceneContent, lv: number): LevelWords => (lv <= 1 ? c.lvs?.easy : lv >= 3 ? c.lvs?.hard : c.lvs?.mid) ?? { expr: c.expr, bank: c.bank };
