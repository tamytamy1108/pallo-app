/**
 * 스터디 맵 과 콘텐츠 (레벨 0 · 1 · 2) — 백엔드 `GET /app/api/v2/study-map/lessons/{setNumber}?language=&level=`.
 * 서버는 교재 관리(콘솔)에 등록한 그 레벨 교재의 퀴즈 세트를 콘솔 상세와 같은 모양으로 줘요. 여기서 레슨 화면 모양
 * (Lv.0 `Lesson0` · Lv.1 · 2 `LessonData`)으로 바꿔요. 그림 · 맵 같은 에셋은 앱에 든 그대로예요 — 콘텐츠만 서버에서 와요.
 *
 * 콘솔에 칸이 없는 것 (앱이 정해요 · 비워 둬요)
 * - Lv.1 · 2 워밍업 질문의 뜻 · 예시 답, Word Bank 짝 맞추기 뜻(다섯째 칸), AI 프리토킹 연습 대본(talk.lines) → 비워요
 * - 패턴 찾기 정규식(re) → 패턴의 짧은 꼴(highlight)로 만들어요 · 역할극 미션 정규식 → 미션 낱말(keywords)로
 * - Bank 이름 · 상황 활동 이름 → 레벨로 (Lv.1 Word Bank · Look, Find & Choose / Lv.2 Speaking Bank · 역할극 이름)
 * - Lv.0 과 우리말 제목(titleKo) → 비워요
 */
import type { Lesson0, Line0, Puzzle, VerbKind, Word0 } from '@/data/lesson-lv0';
import type { BankRow, DialogueLine, LessonData, PatternDef, WcLine } from '@/data/lessons';

import { http } from './client';
import { STUDY_MAP_LANGUAGE } from './study-map';

type Opts = { signal?: AbortSignal };

/* ───────── 서버 모양 (백엔드 QuizSetResponse 중 앱이 쓰는 칸) ───────── */

type Sentence = { text: string; translation: string; speakerIndex?: number | null };
type Reply = { text: string; translation: string };
type SpokenLine = { text: string; pronunciation: string; translation: string };

export type ServerQuizSet = {
  setNumber: number;
  setName: string;
  speakers: { name: string; voiceId?: string | null; role?: string | null }[];
  dialogue: {
    title: string;
    subtitle?: string | null;
    questions: string[];
    lines: { speakerIndex: number; text: string; translation: string; highlight?: string | null }[];
    lastLine?: { speakerIndex: number; prompt: string; sample: string } | null;
  } | null;
  patterns: { pattern: string; meaning: string; examples: Sentence[]; advancedExamples: Sentence[]; highlight?: string | null }[];
  wordBank: { text: string; translation: string; answer: string; wrongOptions: string[]; expression?: string | null }[];
  lookFind: {
    imagePath: string;
    spots: {
      speakerIndex: number;
      name: string;
      situation?: string | null;
      text: string;
      translation: string;
      x: number;
      y: number;
      myRole?: string | null;
      exchanges?: { text: string; translation: string; reply: string; replyTranslation: string }[] | null;
    }[];
  } | null;
  myStory: { text: string; translation: string; examples: { text: string; translation?: string | null }[] }[];
  speakingQuiz: { meaning: string; cards: string[]; answer: number[] }[];
  speakingChallenges: { prompt: string; modelAnswer: string }[];
  freeTalk: { openingQuestion: string; prompt?: string | null } | null;
  myStoryGuide: { title: string; ask: string; topics: { name: string; keywords: string[][] }[]; template?: string | null } | null;
  rolePlay: {
    title: string;
    partnerSpeakerIndex: number;
    meSpeakerIndex: number;
    intro: string;
    opener: string;
    turns: { partnerLine: Reply; mission: string; keywords: string[]; replies: string[] }[];
    closing?: Reply | null;
  } | null;
  basic: {
    keywords: { partOfSpeech: 'NOUN' | 'VERB' | 'ADJECTIVE'; word: string; pronunciation: string; meaning: string; politeForm?: string | null }[];
    puzzles: { verbKind: 'BE' | 'GENERAL' | 'AUXILIARY'; base: SpokenLine; rows: { label: string; question: string; answer: string; tip: string }[] }[];
    ourStory: { text: string; pronunciation: string; translation: string; tag: string; example: string }[];
    selfGrids: { title: string; rows: { label: string; korean: string; english: string }[] }[];
    drills: SpokenLine[];
    talkQuestions: { text: string; pronunciation: string; translation: string; example: string }[];
  } | null;
};

/** 백엔드 StudyLessonResponse */
export type ServerStudyLesson = { textbookId: string; textbookTitle: string; level: number; set: ServerQuizSet };

export function fetchStudyLesson(level: number, setNumber: number, { signal }: Opts = {}): Promise<ServerStudyLesson> {
  return http.get(`/study-map/lessons/${setNumber}`, { query: { language: STUDY_MAP_LANGUAGE, level }, signal });
}

/* ───────── 서버 → 레슨 화면 모양 ───────── */

const VERB_KIND: Record<'BE' | 'GENERAL' | 'AUXILIARY', VerbKind> = { BE: 'be', GENERAL: 'gen', AUXILIARY: 'aux' };

const line0 = (l: SpokenLine): Line0 => [l.text, l.pronunciation, l.translation];

/** Lv.0 HELLO ENGLISH 한 과 */
export function toLesson0({ set }: ServerStudyLesson): Lesson0 {
  const B = set.basic;
  const words = (pos: 'NOUN' | 'VERB' | 'ADJECTIVE'): Word0[] =>
    (B?.keywords ?? [])
      .filter((k) => k.partOfSpeech === pos)
      .map((k) => (k.politeForm ? [k.word, k.pronunciation, k.meaning, k.politeForm] : [k.word, k.pronunciation, k.meaning]));
  return {
    lv: 0,
    unit: set.setNumber,
    title: set.setName,
    titleKo: '',
    words: { noun: words('NOUN'), verb: words('VERB'), adj: words('ADJECTIVE') },
    puzzles: (B?.puzzles ?? []).map(
      (p): Puzzle => ({ kind: VERB_KIND[p.verbKind] ?? 'gen', base: line0(p.base), rows: p.rows.map((r) => ({ label: r.label, q: r.question, ans: r.answer, tip: r.tip })) }),
    ),
    story: (B?.ourStory ?? []).map((q) => ({ en: q.text, pron: q.pronunciation, ko: q.translation, tag: q.tag, ex: q.example })),
    self: (B?.selfGrids ?? []).map((g) => ({ title: g.title, rows: g.rows.map((r): [string, string, string] => [r.label, r.korean, r.english]) })),
    drill: (B?.drills ?? []).map(line0),
    free: (B?.talkQuestions ?? []).map((q) => [q.text, q.pronunciation, q.translation]),
    freeEx: (B?.talkQuestions ?? []).map((q) => q.example),
  };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 낱말 하나 → 찾기 정규식 조각: 대소문자는 화면이 무시하고, 따옴표는 곧은 · 둥근 · 생략 모두 */
const wordRe = (s: string) => escapeRe(s.trim().toLowerCase()).replace(/['’]/g, "['’]?");

/** 패턴의 짧은 꼴 — 콘솔 형광펜 칸, 없으면 문형의 '+' 앞 ('Do you have + 명사?' → 'Do you have') */
export const patternShort = (p: { pattern: string; highlight?: string | null }) => (p.highlight?.trim() ? p.highlight.trim() : p.pattern.split('+')[0].trim());

/** 미션 낱말 → 미션 정규식 (낱말이 없으면 빈 정규식 — 어떤 답이든 미션을 지켜요) */
export const missionRe = (keywords: string[]) => keywords.filter((k) => k.trim()).map(wordRe).join('|');

/** Lv.1 · 2 한 과 */
export function toLessonData({ textbookId, level, set }: ServerStudyLesson): LessonData {
  const name = (i: number | null | undefined) => (i == null ? '' : (set.speakers[i]?.name ?? ''));
  const D = set.dialogue;
  const patterns: PatternDef[] = set.patterns.map((p, i) => {
    const short = patternShort(p);
    return { id: `p${i + 1}`, p: p.pattern, short, m: p.meaning, re: short.split('/').map(wordRe).filter(Boolean).join('|'), ex: p.examples.map((e): [string, string] => [e.text, e.translation]) };
  });
  const dialogueLines: DialogueLine[] = (D?.lines ?? []).map((l) => (l.highlight?.trim() ? [name(l.speakerIndex), l.text, l.translation, l.highlight] : [name(l.speakerIndex), l.text, l.translation]));
  const roles: Record<string, string> = {};
  for (const s of set.speakers) if (s.role?.trim()) roles[s.name] = s.role;
  const lf = set.lookFind;
  const rp = set.rolePlay;
  const guide = set.myStoryGuide;
  return {
    lv: level,
    unit: set.setNumber,
    title: set.setName || D?.title || '',
    ice: (D?.questions ?? []).map((en) => ({ en, ko: '', hint: '' })),
    patterns,
    dialogue: {
      title: D?.title ?? '',
      cast: set.speakers.map((s) => s.name),
      roles,
      lines: dialogueLines,
      blank: D?.lastLine ? { sp: name(D.lastLine.speakerIndex), ko: D.lastLine.prompt, sample: D.lastLine.sample } : undefined,
    },
    bankName: level >= 2 ? 'Speaking Bank' : 'Word Bank',
    bank: set.wordBank.map((w): BankRow => [w.text, w.expression?.trim() ?? '', w.translation, w.answer]),
    chal: set.speakingChallenges.map((c): [string, string] => [c.prompt, c.modelAnswer]),
    actTitle: level >= 2 ? (rp?.title ?? '상황 역할극') : 'Look, Find & Choose',
    scene: lf
      ? {
          photo: lf.imagePath,
          people: lf.spots.map((s) => ({ name: s.name, x: s.x, y: s.y, clue: s.situation ?? '', say: s.text })),
          talks: lf.spots
            .filter((s) => (s.exchanges ?? []).length > 0)
            .map((s) => ({ who: s.name, me: s.myRole ?? '', lines: (s.exchanges ?? []).map((e): WcLine => [e.text, e.translation, e.reply, e.replyTranslation]) })),
        }
      : undefined,
    act: rp
      ? {
          who: name(rp.partnerSpeakerIndex),
          me: name(rp.meSpeakerIndex),
          title: rp.title,
          intro: rp.intro,
          opener: rp.opener,
          lines: [...rp.turns.map((t): [string, string] => [t.partnerLine.text, t.partnerLine.translation]), ...(rp.closing ? [[rp.closing.text, rp.closing.translation] as [string, string]] : [])],
          turns: rp.turns.map((t) => ({ t: t.mission, re: missionRe(t.keywords) })),
          replies: rp.turns.map((t) => t.replies),
        }
      : undefined,
    story: {
      title: guide?.title ?? '',
      ask: guide?.ask ?? '',
      options: guide?.topics.map((t) => t.name) ?? [],
      qs: set.myStory.map((q): [string, string] => [q.text, q.translation]),
      template: guide?.template ?? '',
      ex: guide?.topics.map((t) => t.keywords),
    },
    // AI 프리토킹은 서버 AI 가 세트(book)의 첫 질문 · 지시로 대화해요. 연습 대본은 콘솔에 없어요
    talk: { who: rp ? name(rp.partnerSpeakerIndex) : name(0), lines: [], replies: [] },
    quiz: set.speakingQuiz.map((q) => ({ en: q.answer.map((i) => q.cards[i] ?? '').join(' '), ko: q.meaning })),
    book: { textbookId, setNumber: set.setNumber },
  };
}
