/**
 * PRO'S NOTE 한 장 · 오늘 준비 중 (api/use-pros-note.ts tagOf · toNoteView · api/pros-notes.ts fetchProsNotesPreparing) —
 * 실서버 질문의 type(분류 주 유형)이 항목 종류로 바뀌는지, 오늘 준비 중인 노트를 받아 오는지.
 */
import { PN_WAIT, teamNameByNo } from '@/data/account';

import { fetchProsNotesPreparing, type ProsNoteDetail } from '../pros-notes';
import { setMockOptions } from '../mock';
import { tagOf, toNoteView } from '../use-pros-note';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

const detail = (questions: ProsNoteDetail['questions'], extras?: ProsNoteDetail['extras']): ProsNoteDetail => ({
  note: {
    id: 'n1',
    course: { courseId: 'c1', title: '비즈니스 영어', languageLabel: '영어', branchName: '강남', date: '2026-07-06', time: '19:00', endTime: '20:30' },
    leaderName: '김리더',
    questionCount: questions.length,
    participantCount: 3,
    readCount: 0,
    sentAt: '2026-07-06T11:30:00Z',
    viewerRole: 'PARTICIPANT',
    previewQuestion: questions[0]?.question ?? '',
  },
  questions,
  extras,
  thanked: false,
  thanksCount: 0,
  thankedBy: [],
  messages: [],
});

const q = (question: string, type?: ProsNoteDetail['questions'][number]['type']) => ({
  id: question,
  question,
  answer: '답',
  status: 'ANSWERED' as const,
  askedAt: '2026-07-06T10:10:00Z',
  type,
});

describe('질문 유형 → 항목 종류', () => {
  it('뜻 묻기 = 뜻 · 문법 = 바로잡기 · 번역 · 쓰임 · 예문 · 비교 · 발음 = 표현 · 나머지 · 분류 전 = 질문', () => {
    expect(tagOf('MEANING')).toBe('뜻');
    expect(tagOf('GRAMMAR')).toBe('바로잡기');
    for (const t of ['TRANSLATE', 'USAGE', 'EXAMPLE', 'COMPARE', 'PRONUNCIATION'] as const) expect(tagOf(t)).toBe('표현');
    expect(tagOf('NOT_A_QUESTION')).toBe('질문');
    expect(tagOf('OTHER')).toBe('질문');
    expect(tagOf(null)).toBe('질문');
    expect(tagOf(undefined)).toBe('질문');
  });

  it('실서버 노트(extras 없음)는 질문 type 으로 항목 종류를 정하고, 예문 · 반에 남긴 인사는 비워요', () => {
    const v = toNoteView(detail([q('commute?', 'MEANING'), q('왜 really?', 'GRAMMAR'), q('아직 분류 전', null)]));
    expect(v.items.map(([tag]) => tag)).toEqual(['뜻', '바로잡기', '질문']);
    expect(v.items.every(([, , , ex]) => ex.length === 0)).toBe(true);
    expect(v.bye).toBe('');
  });

  it('가짜 서버 extras 가 있으면 그 종류 · 예문 · 인사를 그대로', () => {
    const v = toNoteView(detail([q('a', 'MEANING')], { tags: ['표현'], examples: [['ex']], bye: '안녕!' }));
    expect(v.items[0][0]).toBe('표현');
    expect(v.items[0][3]).toEqual(['ex']);
    expect(v.bye).toBe('안녕!');
  });
});

describe('오늘 준비 중인 노트 (가짜 서버)', () => {
  it('예시 하나 — 수업 이름 · 끝 시각 · 리더 이름', async () => {
    const rows = await fetchProsNotesPreparing();
    expect(rows).toHaveLength(1);
    expect(rows[0].course.title).toBe(teamNameByNo(PN_WAIT.team));
    expect(rows[0].course.endTime).toBe(PN_WAIT.end);
    expect(rows[0].leaderName).toBe(PN_WAIT.pro);
  });

  it('서버가 실패하면 오류로 받아요', async () => {
    setMockOptions({ fail: ['prosNotesPreparing'] });
    await expect(fetchProsNotesPreparing()).rejects.toMatchObject({ code: 'mock_fail' });
  });
});
