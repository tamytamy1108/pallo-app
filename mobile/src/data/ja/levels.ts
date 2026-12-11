/**
 * 일본어 책장 — 교재 5권 (Lv.0 (0.5 포함) · 1 · 2 · 3 · 4) 의 과 목록 · 과 화면 요약 · 과 콘텐츠 찾기.
 * 레벨 코드(lv)는 영어 교재(0 ~ 4)와 겹치지 않게 10 + 레벨. 화면에 보이는 이름은 lab ('Lv.0').
 * Lv.0 · 0.5 는 한 교재의 Part 1 · 2 라서 한 권(섬 하나)으로 묶어요: 0.5 의 1 ~ 10과 → Lv.0 의 9 ~ 18과.
 * 과 id (/unit/[id]) · 진도 열쇠 · 레슨 주소가 모두 이 코드를 써요 → 영어 진도와 섞이지 않아요.
 */
import type { Lesson, LessonSummary, Pdf, StudyLevel } from '@/data/library';

import { jaStepDefs, type JaKind } from './steps';
import type { JaLessonContent } from './types';

/** 교재 레벨 → 레벨 코드 */
export const JA_LV = { '0': 10, '1': 11, '2': 12, '3': 13, '4': 14 } as const;

/** 레벨 코드 → 일본어 교재인지 */
export const isJaLevel = (lv: number) => lv >= 10;

/**
 * 과 콘텐츠(약 1.6MB)는 처음 쓸 때 불러와요 — 이 파일은 진도 동기화 · 라이브러리 책장 · 홈이 앱을 켤 때 거쳐 가서,
 * 위에서 불러오면 숨겨 둔 스터디 맵 일본어 레슨까지 첫 화면 전에 다 실행됐어요 (2026-12-08). 레벨 코드 · 책장 틀은 바로 써요.
 */
let allCache: JaLessonContent[] | null = null;
function all(): JaLessonContent[] {
  if (allCache) return allCache;
  const { JA_LV0 } = require('./lv0') as typeof import('./lv0');
  const { JA_LV05 } = require('./lv05') as typeof import('./lv05');
  const { JA_LV1A } = require('./lv1a') as typeof import('./lv1a');
  const { JA_LV1B } = require('./lv1b') as typeof import('./lv1b');
  const { JA_LV2A } = require('./lv2a') as typeof import('./lv2a');
  const { JA_LV2B } = require('./lv2b') as typeof import('./lv2b');
  const { JA_LV3_19, JA_LV4_19 } = require('./lv34') as typeof import('./lv34');
  /** Lv.0.5 (Part 2) 를 Lv.0 뒤에 이어요 — 과 번호는 Part 1 (8과) 다음부터 */
  const asPart2 = (D: JaLessonContent): JaLessonContent => ({ ...D, lv: JA_LV['0'], unit: JA_LV0.length + D.unit, titleKo: `Part 2 · ${D.titleKo}` });
  allCache = [...JA_LV0, ...JA_LV05.map(asPart2), ...JA_LV1A, ...JA_LV1B, ...JA_LV2A, ...JA_LV2B, JA_LV3_19, JA_LV4_19];
  return allCache;
}

/** 모든 일본어 과 (읽어 주기 읽기 표 · data/ja/say-table) */
export const allJaLessons = () => all();

/** 18 /lessons/:id 일본어 한 과 */
export const getJaLesson = (lv: number, unit: number) => all().find((D) => D.lv === lv && D.unit === unit) ?? null;

/** 과마다 단계 묶음: 히라가나 · 카타카나 과는 레벨과 달라요 */
export const jaKindOf = (D: JaLessonContent, levelKind: JaKind): JaKind => (D.kind === 'kana' ? 'jaKana' : levelKind);

/** 과 화면 단계 이름 (교재 활동 이름) */
const titlesOf = (D: JaLessonContent): Record<string, string> =>
  D.kind === 'pattern' ? { jact: D.act.title, jtalk: D.talk.title, ...(D.extra ? { jextra: D.extra.title } : {}) } : {};

/** 일본어 Lv.3 · 4 회차 자료 PDF ('레벨 코드-과' · components/library/pdf-files 에 파일 · 쪽 그림) */
const JA_PDF: Record<string, Pdf> = {
  '13-19': { path: 'assets/ja-lv3-19.pdf', name: 'PALLO 일본어 Lv.3 UNIT 19.pdf', size: '257KB · 2쪽' },
  '14-19': { path: 'assets/ja-lv4-19.pdf', name: 'PALLO 일본어 Lv.4 UNIT 19.pdf', size: '534KB · 4쪽' },
};

function summaryOf(D: JaLessonContent): LessonSummary {
  switch (D.kind) {
    case 'kana':
      return { kind: 'ja', head: '오늘 익힐 글자', rows: D.groups.map((g) => ({ p: g.title, m: `낱말 ${g.words.length}개` })), titles: {}, stepKind: 'jaKana' };
    case 'pattern':
      return { kind: 'ja', head: '오늘의 패턴', rows: D.patterns.map((p) => ({ p: p.p, m: p.m })), titles: titlesOf(D) };
    case 'free':
      return {
        kind: 'ja',
        head: '이번 회차',
        rows: [
          { p: `フリートーク · ${D.title}`, m: `${D.titleKo} · 워밍업 ${D.warm.length} · 토론 질문 ${D.discuss.length}` },
          { p: `ジャーナル · ${D.journal.title}`, m: `${D.journal.titleKo} · 본문 · 今日の表現 · 内容確認` },
        ],
        titles: {},
        pdf: JA_PDF[`${D.lv}-${D.unit}`],
      };
    case 'debate':
      return {
        kind: 'ja',
        head: '이번 회차',
        rows: [
          { p: `フリートーク · ${D.title}`, m: `${D.titleKo} · 질문 ${D.warm.length + D.discuss.length}개` },
          { p: `ディベート · ${D.debate.q}`, m: D.debate.qKo },
        ],
        titles: {},
        pdf: JA_PDF[`${D.lv}-${D.unit}`],
      };
  }
}

const lessonOf = (D: JaLessonContent): Lesson => ({
  no: D.unit,
  title: D.title,
  sub: D.kind === 'debate' ? `${D.titleKo} · ${D.debate.qKo}` : D.kind === 'free' ? `${D.titleKo} · ${D.journal.titleKo}` : D.titleKo,
  pats: D.kind === 'pattern' ? D.patterns.map((p) => p.p) : D.kind === 'kana' ? D.groups.map((g) => g.title) : undefined,
  data: summaryOf(D),
});

const lessonsOf = (lv: number) => all().filter((D) => D.lv === lv).map(lessonOf);

/** 책장 한 권 — 과 목록(lessons)은 처음 읽을 때 만들어 두고 그대로 써요 (콘텐츠를 그때 불러와요) */
function level(L: Omit<StudyLevel, 'lessons'>): StudyLevel {
  let lessons: Lesson[] | null = null;
  return Object.defineProperty({ ...L }, 'lessons', { enumerable: true, get: () => (lessons ??= lessonsOf(L.lv)) }) as StudyLevel;
}

/** 일본어 교재 5권 (책장 순서 · 섬 5개) · Lv.0 은 Part 2 (Lv.0.5) 까지 한 권이라 이름이 'Lv.0/0.5' */
export const JA_LEVELS: StudyLevel[] = [
  level({ lv: JA_LV['0'], lab: 'Lv.0/0.5', lang: 'ja', series: '日本語の花', c: '#1E73C2', kind: 'jaBasic', about: 'Part 1 히라가나 · 카타카나 · 기본 문장 → Part 2 동사 활용 · こそあど · 의문사' }),
  level({ lv: JA_LV['1'], lab: 'Lv.1', lang: 'ja', series: '日本語の花', c: '#2A7F5A', kind: 'jaPattern', about: '패턴 3개 · 대화문 · 言葉を作ろう · 話してみよう' }),
  level({ lv: JA_LV['2'], lab: 'Lv.2', lang: 'ja', series: '日本語の夢', c: '#7C6CC0', kind: 'jaPattern', about: '패턴 3개 · 漢字 · 実用表現 · 日本語で言ってみよう' }),
  level({ lv: JA_LV['3'], lab: 'Lv.3', lang: 'ja', series: 'フリートーク · ジャーナル', c: '#C2416B', kind: 'jaFree', about: '프리토크 질문 8개 · 저널 읽기 · 내용 확인' }),
  level({ lv: JA_LV['4'], lab: 'Lv.4', lang: 'ja', series: 'フリートーク · ディベート', c: '#B5562B', kind: 'jaDebate', about: '프리토크 · 디베이트 3라운드 · ゆさぶり質問' }),
];

/** 이 과의 단계 목록 (레슨 화면 · 완료 화면) */
export function jaDefsFor(D: JaLessonContent) {
  const L = JA_LEVELS.find((x) => x.lv === D.lv);
  const kind = jaKindOf(D, (L?.kind as JaKind | undefined) ?? 'jaPattern');
  return jaStepDefs(kind, titlesOf(D));
}
