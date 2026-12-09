/**
 * 라이브러리 — 단계 구성 · 이름 규칙 + 가짜 서버 값(책장 BOOKS). 값은 프로토타입 LANGS · LIB · STUDY_STEPS 그대로예요.
 * 맞는 API: 16 `/library/maps` (맵 칩) · 17 `/library/books` (책장 · 과 목록) · 18 `/lessons/:id` · 24 `/lessons/:id/listen-items`
 * 화면은 BOOKS 를 직접 읽지 않고 api/queries 의 bookShelfQuery · situationMapsQuery 로 받아요.
 * - 상황 맵 · 장면은 @/data/maps 의 JSON 한 줄에서 와요 (한 줄 = 칩 · 3D 지도 · 장면 목록이 저절로).
 *   3D 지도 모양은 그 줄의 preset 키 (components/library/world/presets.ts).
 */
import { LAUNCH } from '@/constants/launch';
import { Colors } from '@/constants/theme';

import { JA_LEVELS, JA_LV, getJaLesson, isJaLevel } from './ja/levels';
import { JA_STEPS, type JaKind } from './ja/steps';
import { jaListenItems } from './ja/tasks';
import { BASIC_STEPS } from './lesson-lv0';
import { STEPS34 } from './steps34';
import { STUDY_LEVELS } from './library-lessons';
import { LISTEN_ITEMS } from './library-listen';
import { localSceneListenItems, sceneIdOf, type QuizLevel, type Scene, type SituationMap, type SoonMap } from './situation';

export type StageKey = 'pre' | 'main' | 'post';
export type StudyKind = 'basic' | 'pattern' | 'topic' | 'debate' | JaKind;

/** 단계 하나 (xp = 처음 끝낼 때 받는 포인트) */
export type Step = { id: string; t: string; d: string; min: number; xp: number };

export type Pdf = { path: string; name: string; size: string };

/** 과 화면 위 요약 카드에 쓰는 것만 (과 콘텐츠 전체는 레슨 화면이 따로 받아요) */
export type LessonSummary =
  /** Lv.0 왕기초: 오늘의 기본 문장 3개 (be동사 · 일반동사 · 조동사) */
  | { kind: 'basic'; bases: { p: string; m: string }[] }
  | { kind: 'pattern'; patterns: { p: string; m: string }[]; bankName: string; actTitle: string }
  | { kind: 'topic'; topicTitle: string; pdf?: Pdf }
  | { kind: 'debate'; q: string; qKo: string; pdf?: Pdf }
  /** 일본어 교재 (data/ja): 요약 카드 머리 · 줄 · 과마다 다른 단계 이름 · 레벨과 다른 단계 묶음(히라가나 · 카타카나 과) */
  | { kind: 'ja'; head: string; rows: { p: string; m: string }[]; titles: Record<string, string>; stepKind?: JaKind; pdf?: Pdf };

export type Lesson = { no: number; title: string; sub: string; pats?: string[]; data?: LessonSummary };

/** lv = 레벨 코드 (일본어는 10 + 레벨 · data/ja/levels) · lab = 화면에 보이는 레벨 이름 (없으면 'Lv.' + lv) · lang = 일본어 교재 */
export type StudyLevel = { lv: number; lab?: string; lang?: 'ja'; series: string; c: string; kind: StudyKind; total?: number; about: string; lessons: Lesson[] };

/** 화면에 보이는 레벨 이름: 'Lv.1' · 일본어도 'Lv.0' 처럼 */
export const levelLabel = (L: Pick<StudyLevel, 'lv' | 'lab'>) => L.lab ?? `Lv.${L.lv}`;
/** 표지 이름: 'フリートーク · ジャーナル' 처럼 긴 이름은 뒤 한 마디만 (작은 표지에 들어가게) */
export const coverName = (L: Pick<StudyLevel, 'series'>) => L.series.split(' · ').pop() ?? L.series;

/** 언어별 책장의 한 권 (study 가 없으면 잠긴 섬 · 교재 소개만) */
export type Book = { id: string; n: string; l: string; s?: string; c: string; jp?: boolean; lab?: string; study?: StudyLevel; mine?: boolean };

/** who: 말하는 인물 (상황 장면 대화 줄의 직원 · 리스닝 룸이 그 인물 목소리로 읽어요) */
export type ListenItem = { en: string; ko: string; tag: string; who?: string };

export type { Scene, SituationMap, SoonMap };

/** 공부하는 언어 (프로토타입 LANGS) */
export const LANGS = [
  { ko: '영어', g: 'EN', color: Colors.langEn, ink: Colors.white },
  { ko: '일본어', g: 'あ', color: Colors.langJa, ink: Colors.ink },
  { ko: '중국어', g: '中', color: Colors.langZh, ink: Colors.white },
  { ko: '스페인어', g: 'ES', color: Colors.langEs, ink: Colors.ink },
] as const;
/** LANGS 순서 번호 (라이브러리 언어 · 상황 맵 lang) */
export const LANG_INDEX = { en: 0, ja: 1, zh: 2, es: 3 } as const;
/** 출시 때 라이브러리에서 아직 안 여는 언어 (constants/launch) — 메뉴에서 흐리게, 저장된 언어였으면 영어로. 일본어는 스터디 맵 · 상황 맵 중 하나라도 열렸으면 열려요 */
export const langLaunched = (i: number) => i !== LANG_INDEX.ja || LAUNCH.japanese || LAUNCH.japaneseSituation;
/** 일본어 스터디 맵(교재 섬)은 LAUNCH.japanese 가 켜질 때까지 커밍순 — 상황 맵만 열려요 (2026-12-03) */
export const studyLaunched = (i: number) => i !== LANG_INDEX.ja || LAUNCH.japanese;

/** 가짜 서버 값: 언어별 책장 (프로토타입 LIB). 영어는 교재 5권 (Lv.0 ~ 4), 일본어는 교재 5권 (Lv.0 (0.5 포함) · 1 · 2 · 3 · 4), 중국어 · 스페인어는 아직 없어요 */
export const BOOKS: Book[][] = [
  [
    ...STUDY_LEVELS.map((L) => ({ id: `en-${L.lv}`, n: 'PALLO', l: `Lv.${L.lv}`, s: L.series, c: L.c, study: L, mine: L.lv === 1 })),
  ],
  [
    // 일본어 교재 5권 (data/ja/levels) — 표지 이름은 교재 PDF 표지 그대로 (Lv.2 는 속표지라 원래 이름 유지)
    ...JA_LEVELS.map((L) => ({ id: `ja-${L.lv - JA_LV['0']}`, n: coverName(L), l: `レベル ${(L.lab ?? '').replace('Lv.', '')}`, c: L.c, jp: true, lab: L.lab, study: L })),
  ],
  [],
  [],
];

/** 일본어 스터디 맵의 섬 (레벨 순서 · 일본 도시 섬 5개). Lv.0 섬에는 Lv.0 · Lv.0.5 두 권이 같이 있어요. 책장에 아직 없는 레벨은 커밍순 섬으로 보여요 */
export const JA_MAP_LEVELS = ['Lv.0', 'Lv.1', 'Lv.2', 'Lv.3', 'Lv.4'] as const;

/** 스터디 맵 섬 하나 = 레벨 하나. books = 그 섬에 있는 책장 번호들 (영어는 한 권씩 · 일본어 Lv.0 섬은 0 · 0.5 두 권) */
export type StudyIsland = { lv: string; books: number[] };

const levelNum = (label: string) => {
  const m = /(\d+(?:\.\d+)?)/.exec(label);
  return m ? Number(m[1]) : null;
};

/** 책장 → 스터디 맵 섬. 일본어는 레벨 정수 부분으로 묶어요 (0 · 0.5 → Lv.0 섬) */
export function studyIslands(shelf: Book[], ja: boolean): StudyIsland[] {
  if (!ja) return shelf.map((b, i) => ({ lv: b.lab ?? b.l, books: [i] }));
  return JA_MAP_LEVELS.map((lv) => ({
    lv,
    books: shelf.flatMap((b, i) => {
      const n = levelNum(b.lab ?? b.l);
      return n != null && Math.floor(n) === levelNum(lv) ? [i] : [];
    }),
  }));
}

/** 섬을 눌렀을 때 고를 책: 지금 보던 책 → 내 책 → 교재가 열린 책 → 첫 권 */
export function islandBook(shelf: Book[], isle: StudyIsland, current: number) {
  const { books } = isle;
  if (books.includes(current)) return current;
  return books.find((i) => shelf[i]?.mine) ?? books.find((i) => shelf[i]?.study) ?? books[0];
}

/** shelf = 17 `/library/books` 로 받은 책장 */
export const findBook = (shelf: Book[][], id: string) => shelf.flat().find((b) => b.id === id);

/** 3D 지도 이름표에 쓰는 짧은 교재 이름 */
const SHORT: Record<string, string> = { 'HELLO ENGLISH': 'HELLO', 'EVERYDAY ENGLISH': 'EVERYDAY', 'REAL ENGLISH': 'REAL', 'TOPIC TALK': 'TOPIC TALK', 'FREE TALK & DEBATE': 'DEBATE' };
/** 섬 이름표: 레벨 + 교재 이름 (영어 'Lv.4 DEBATE' · 일본어 'Lv.2 日本語の夢' — 일본어도 교재 이름을 붙여요 · 사용자 요청 2026-12-03) */
export const bookTag = (b: Book) => `${b.lab ?? b.l} ${b.jp ? b.n : (SHORT[b.s ?? ''] ?? '')}`.trim();

/** 맵의 언어 (없으면 영어) */
export const mapLang = (m: SituationMap | SoonMap) => m.lang;
/** 장면 id = '맵 id-장면 번호' (프로토타입 lkOf). /scene/[id] · sceneKey(id) 에 그대로 써요 */
export const sceneId = sceneIdOf;
/** 콘텐츠가 있는 장면만 열려요 */
export const sceneOpen = (s: Scene) => !!s.contentId;

/**
 * 레벨 구성마다 단계 (프로토타입 STUDY_STEPS). 아이스브레이킹은 모든 레벨에서 뺐어요.
 * 단계 id 는 레슨 화면 주소에 그대로 써요 — Lv.1 · 2 의 상황 활동만 프로토타입 'act' 대신 레슨 A 경로 id 'sit'.
 */
export const STUDY_STEPS: Record<StudyKind, Record<StageKey, Step[]>> = {
  /** 일본어 교재 (data/ja/steps) */
  ...JA_STEPS,
  /** Lv.0 HELLO ENGLISH (data/lesson-lv0) */
  basic: BASIC_STEPS,
  pattern: {
    pre: [
      { id: 'pat', t: '오늘의 패턴', d: '패턴 카드 · 예문 듣고 따라 말하기', min: 5, xp: 5 },
      { id: 'dlg', t: '대화문', d: '듣기 → 따라 말하기 → 마지막 대사 만들기', min: 6, xp: 10 },
      { id: 'bank', t: 'Bank 퀴즈', d: '상황 표현 10개 뜻 맞히기', min: 3, xp: 5 },
    ],
    main: [
      { id: 'sit', t: '상황 활동', d: '교재 활동을 AI와 역할극으로', min: 8, xp: 15 },
      { id: 'story', t: 'My Story', d: '내 경험 키워드 → 문단 완성', min: 7, xp: 15 },
      { id: 'talk', t: 'AI 프리토킹', d: '교재 질문으로 꼬리 질문 대화', min: 6, xp: 15 },
    ],
    post: [
      { id: 'quiz', t: '스피킹 퀴즈', d: '한국어 보고 영어로 · 단어 카드나 말하기로 문장 만들기', min: 5, xp: 10 },
      { id: 'chal', t: '30초 말하기 챌린지', d: '처음 보는 상황에서 패턴 써 보기', min: 3, xp: 10 },
    ],
  },
  /** Lv.3 · 4 단계는 data/lessons34 한 곳에서 (두 군데에 복사해 두면 한쪽만 고쳐져 어긋나요) */
  topic: STEPS34[3],
  debate: STEPS34[4],
};

export const STAGES: StageKey[] = ['pre', 'main', 'post'];


/** 이 과의 단계 묶음 — 보통은 레벨마다 같고, 일본어 Lv.0 히라가나 · 카타카나 과만 따로예요 */
export const stepsOf = (L: StudyLevel, ls?: Lesson) => STUDY_STEPS[ls?.data?.kind === 'ja' && ls.data.stepKind ? ls.data.stepKind : L.kind];
export const STAGE_KO: Record<StageKey, string> = { pre: '예습', main: '본학습', post: '복습' };
export const STAGE_COLOR: Record<StageKey, string> = { pre: Colors.yellow, main: Colors.rosePink, post: Colors.sky };
/** 단계 시작 창 머리 글자: '본학습 · 4단계' (n = 과 전체에서 몇 번째 단계 · 홈 맵 정류장 번호 · 과 화면 단계 카드 번호와 같아요) */
export const stepKick = (stage: StageKey, n: number) => `${STAGE_KO[stage]} · ${n}단계`;
/**
 * 지금 할 단계 (홈 맵 캐릭터 · 과 화면 '다음' · 라이브러리 '이어서'가 모두 이것만 써요):
 * 마지막으로 연 단계가 아직 안 끝났으면 그 단계, 아니면 앞에서부터 첫 안 한 단계. 다 끝냈으면 -1.
 */
export const nowStepIndex = (ids: readonly string[], done: (id: string) => boolean, lastId?: string) => {
  const at = lastId ? ids.indexOf(lastId) : -1;
  if (at >= 0 && !done(ids[at])) return at;
  return ids.findIndex((id) => !done(id));
};

/** 책장에서 레벨 찾기 (교재가 있는 권의 study) */
export const findLevel = (shelf: Book[][], lv: number) => shelf.flat().find((b) => b.study?.lv === lv)?.study;

/** 과 id (주소 /unit/[id]) = '레벨-과 번호' (프로토타입 lkOf) */
export const unitId = (lv: number, no: number) => `${lv}-${no}`;
export const parseUnitId = (id: string) => {
  const [lv, no] = id.split('-').map(Number);
  return { lv, no };
};

/** 회차로 세는 교재 (영어 Lv.3 · 4 · 일본어 Lv.3 · 4) — 나머지는 '과' */
export const isSessionKind = (k: StudyKind) => k === 'topic' || k === 'debate' || k === 'jaFree' || k === 'jaDebate';
/** 1차 출시 커밍순 (constants/launch): Lv.0~2 = 과 목록 전체 · Lv.3 · 4 = 과 화면의 리스닝 룸 · 예습 · 본학습 · 복습 (자료 PDF 는 열려요) */
export const lessonsSoon = (L: Pick<StudyLevel, 'kind'>) => !LAUNCH.studyLessons && !isSessionKind(L.kind);
export const stepsSoon = (L: Pick<StudyLevel, 'kind'>) => lessonsSoon(L) || (!LAUNCH.studySteps && isSessionKind(L.kind));
/** 레벨 코드로 교재 찾기 (영어 Lv.0 ~ 4 · 일본어 10 ~ — 코드가 겹치지 않아요) */
export const levelOf = (lv: number): StudyLevel | undefined => STUDY_LEVELS.find((L) => L.lv === lv) ?? JA_LEVELS.find((L) => L.lv === lv);
/** 교재 안 몇 번째 과인지 (1부터 · 과 번호가 101 처럼 띄엄띄엄이어도 목록 순서) · 목록에 없으면 0 */
export const unitOrder = (L: StudyLevel, no: number) => L.lessons.findIndex((x) => x.no === no) + 1;

/**
 * 과 이름 규칙 — 홈 스터디 맵 칩 · 라이브러리 · 과 화면 · 완료 화면 · 잠금 안내 · 친구 알림이 모두 이것만 써요.
 * 과로 세는 교재는 '3과' (과 번호 그대로), 회차로 세는 교재(Lv.3 · 4)는 교재 목록 순서로 '1회'.
 */
export const unitChip = (L: StudyLevel, no: number) => (isSessionKind(L.kind) ? `${unitOrder(L, no) || no}회` : `${no}과`);
/** 레벨 코드로 과 이름 ('3과' · '1회') — 교재를 못 찾으면 '3과' */
export const unitChipAt = (lv: number, no: number) => {
  const L = levelOf(lv);
  return L ? unitChip(L, no) : `${no}과`;
};
/** 번호 칸 글자: 교재 번호 그대로 두 자리 ('03' · 회차 교재는 자료 번호 '101') — 2026-12-08 사용자: 01 대신 자료의 101 · 102 */
export const noLabel = (_L: StudyLevel, no: number) => String(no).padStart(2, '0');
/** 과 이름 + 제목 ('1과 Cafe Complaint' · '1회 The Present') */
export const lessonName = (L: StudyLevel, ls: Lesson) => `${unitChip(L, ls.no)} ${ls.title}`;
/** 단계 이름 (프로토타입 stepTitle): Bank → 'Word Bank 퀴즈', 상황 활동 → 교재 활동 이름 */
export const stepTitle = (s: Step, d?: LessonSummary) =>
  d?.kind === 'pattern' && s.id === 'bank' ? `${d.bankName} 퀴즈` : d?.kind === 'pattern' && s.id === 'sit' ? d.actTitle : d?.kind === 'ja' ? (d.titles[s.id] ?? s.t) : s.t;
/** 레벨 · 과 · 단계 id 로 단계 이름 — 홈 맵 · 과 화면 · 완료 화면이 같은 이름을 쓰게 (못 찾으면 fallback) */
export const stepTitleAt = (lv: number, no: number, step: { id: string; t: string }) => {
  const L = levelOf(lv);
  const ls = L?.lessons.find((x) => x.no === no);
  return stepTitle({ id: step.id, t: step.t, d: '', min: 0, xp: 0 }, ls?.data);
};

/** 리스닝 룸 문장 (프로토타입 lrItemsOf · lrItemsOfLevel) */
export const listenItemsOf = (key: string): ListenItem[] => {
  if (LISTEN_ITEMS[key]) return LISTEN_ITEMS[key];
  const { lv, no } = parseUnitId(key);
  const D = isJaLevel(lv) ? getJaLesson(lv, no) : null;
  return D ? jaListenItems(D) : [];
};
export const listenItemsOfLevel = (L: StudyLevel) => L.lessons.filter((ls) => ls.data).flatMap((ls) => listenItemsOf(unitId(L.lv, ls.no)));
/** 상황 맵 전체 문장 · lv 를 주면 퀘스트마다 그 난이도 미션 문장도 */
export const listenItemsOfMap = (m: SituationMap, lv?: QuizLevel) => m.scenes.flatMap((s) => localSceneListenItems(s, lv));
