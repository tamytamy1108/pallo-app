import { STUDY_LEVELS } from '@/data/library-lessons';
import { dialogueTasks, speakItems } from '@/data/lessons';

import { fetchBookShelf, fetchPatternLesson, mergeServerLessons } from '../learn';
import { missionRe, toLesson0, toLessonData, type ServerQuizSet, type ServerStudyLesson } from '../study-lesson';

// 실서버 모드: 스터디 맵 Lv.0 ~ 2 콘텐츠는 서버(GET /study-map · /study-map/lessons/:n)에서 와요
jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.example.com', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const mockGet = jest.fn();
jest.mock('../client', () => ({ http: { get: (...a: unknown[]) => mockGet(...a) } }));

afterEach(() => mockGet.mockReset());

const EMPTY_SET: ServerQuizSet = {
  setNumber: 1,
  setName: '',
  speakers: [],
  dialogue: null,
  patterns: [],
  wordBank: [],
  lookFind: null,
  myStory: [],
  speakingQuiz: [],
  speakingChallenges: [],
  freeTalk: null,
  myStoryGuide: null,
  rolePlay: null,
  basic: null,
};

const lv1: ServerStudyLesson = {
  textbookId: 'tb-1',
  textbookTitle: 'Everyday English',
  level: 1,
  set: {
    ...EMPTY_SET,
    setNumber: 3,
    setName: 'Cafe Complaint',
    speakers: [
      { name: 'Lily', role: '카페 직원' },
      { name: 'Sonya', role: '' },
    ],
    dialogue: {
      title: 'Cafe Complaint',
      subtitle: 'Something’s wrong',
      questions: ['What did you drink today?'],
      lines: [
        { speakerIndex: 0, text: 'Hi. What can I get you?', translation: '안녕하세요. 뭘 드릴까요?', highlight: '' },
        { speakerIndex: 1, text: 'Do you have oat milk?', translation: '오트밀크 있나요?', highlight: 'Do you have' },
      ],
      lastLine: { speakerIndex: 0, prompt: 'Lily 가 되어 마지막 대사를 만들어요', sample: 'Sure, here you go.' },
    },
    patterns: [
      { pattern: "I'd like to + 동사", meaning: '~하고 싶어요', highlight: "I'd like to", examples: [{ text: "I'd like to order.", translation: '주문하고 싶어요.' }], advancedExamples: [] },
      { pattern: 'Do you have + 명사?', meaning: '~ 있나요?', highlight: '', examples: [{ text: 'Do you have Wi-Fi?', translation: '와이파이 있나요?' }], advancedExamples: [] },
    ],
    wordBank: [{ text: "The remote doesn't work.", translation: '리모컨이 ___ 않아요.', answer: '작동하지', wrongOptions: ['a', 'b', 'c'], expression: 'work' }],
    lookFind: {
      imagePath: 'https://cdn.example.com/lobby.jpg',
      spots: [
        { speakerIndex: 0, name: 'Logan', situation: '리모컨을 들고 있어요', text: 'My remote doesn’t work.', translation: '리모컨이 안 돼요.', x: 51, y: 34, myRole: '프런트 직원', exchanges: [{ text: 'Hi.', translation: '안녕하세요.', reply: 'Let me check.', replyTranslation: '확인할게요.' }] },
        { speakerIndex: 1, name: 'Aiden', situation: null, text: 'It doesn’t fit.', translation: '안 맞아요.', x: 37, y: 64, myRole: null, exchanges: [] },
      ],
    },
    myStory: [{ text: 'When was it?', translation: '언제였나요?', examples: [] }],
    myStoryGuide: { title: 'Small Problems', ask: '하나 골라요', topics: [{ name: '배달 주문', keywords: [['home last Friday']] }], template: 'I was at ___.' },
    speakingQuiz: [{ meaning: '와이파이 있나요?', cards: ['Wi-Fi', 'have', 'Do', 'you', 'milk'], answer: [2, 3, 1, 0] }],
    speakingChallenges: [{ prompt: '창가 자리를 묻고 싶어요.', modelAnswer: 'Do you have any seats by the window?' }],
    freeTalk: { openingQuestion: 'What do you want in a hotel room?', prompt: '' },
  },
};

describe('서버 세트 → Lv.1 · 2 레슨 (toLessonData)', () => {
  const D = toLessonData(lv1);

  it('대화문: 화자 이름 · 역할 · 패턴 부분 · 마지막 대사 만들기', () => {
    expect(D).toMatchObject({ lv: 1, unit: 3, title: 'Cafe Complaint', bankName: 'Word Bank', actTitle: 'Look, Find & Choose' });
    expect(D.dialogue.cast).toEqual(['Lily', 'Sonya']);
    expect(D.dialogue.roles).toEqual({ Lily: '카페 직원' });
    expect(D.dialogue.lines).toEqual([
      ['Lily', 'Hi. What can I get you?', '안녕하세요. 뭘 드릴까요?'],
      ['Sonya', 'Do you have oat milk?', '오트밀크 있나요?', 'Do you have'],
    ]);
    expect(D.dialogue.blank).toEqual({ sp: 'Lily', ko: 'Lily 가 되어 마지막 대사를 만들어요', sample: 'Sure, here you go.' });
  });

  it('패턴: 짧은 꼴은 형광펜 칸, 비면 문형의 + 앞 — 찾기 정규식은 대소문자 · 둥근 따옴표 · 생략을 받아요', () => {
    expect(D.patterns.map((p) => [p.id, p.short])).toEqual([
      ['p1', "I'd like to"],
      ['p2', 'Do you have'],
    ]);
    const re = new RegExp(D.patterns[0].re, 'i');
    expect(re.test('i’d like to try')).toBe(true);
    expect(re.test('Id like to go')).toBe(true);
    expect(re.test('I would like to')).toBe(false);
    expect(D.patterns[0].ex).toEqual([["I'd like to order.", '주문하고 싶어요.']]);
  });

  it('Word Bank · 챌린지 · Look Find 그림 주소 · 응대 대화 있는 인물만 대화', () => {
    expect(D.bank).toEqual([["The remote doesn't work.", 'work', '리모컨이 ___ 않아요.', '작동하지']]);
    expect(D.chal).toEqual([['창가 자리를 묻고 싶어요.', 'Do you have any seats by the window?']]);
    expect(D.scene?.photo).toBe('https://cdn.example.com/lobby.jpg');
    expect(D.scene?.people.map((p) => [p.name, p.clue])).toEqual([
      ['Logan', '리모컨을 들고 있어요'],
      ['Aiden', ''],
    ]);
    expect(D.scene?.talks).toEqual([{ who: 'Logan', me: '프런트 직원', lines: [['Hi.', '안녕하세요.', 'Let me check.', '확인할게요.']] }]);
    expect(D.act).toBeUndefined();
  });

  it('My Story 는 주제 · 질문 · 문단 틀 · 주제별 예시 키워드, AI 프리토킹은 세트를 가리켜요 (연습 대본 없음)', () => {
    expect(D.story).toEqual({ title: 'Small Problems', ask: '하나 골라요', options: ['배달 주문'], qs: [['When was it?', '언제였나요?']], template: 'I was at ___.', ex: [[['home last Friday']]] });
    expect(D.book).toEqual({ textbookId: 'tb-1', setNumber: 3 });
    expect(D.talk).toEqual({ who: 'Lily', lines: [], replies: [] });
  });

  it('스피킹 퀴즈는 콘솔에 등록한 문항(정답 카드 순서) — 없으면 패턴 예문 · Bank 로', () => {
    expect(speakItems(D)).toEqual([{ en: 'Do you have Wi-Fi', ko: '와이파이 있나요?', hint: '', group: 'quiz' }]);
    const noQuiz = toLessonData({ ...lv1, set: { ...lv1.set, speakingQuiz: [] } });
    expect(speakItems(noQuiz).map((i) => i.group)).toEqual(['p1', 'p2', 'bank']);
  });

  it('마지막 대사가 없는 과는 대화문 문제가 둘 (순서 맞추기 · 역할)', () => {
    const noLast = toLessonData({ ...lv1, set: { ...lv1.set, dialogue: { ...lv1.set.dialogue!, lastLine: null } } });
    expect(noLast.dialogue.blank).toBeUndefined();
    expect(dialogueTasks(noLast).map((t) => t.type)).toEqual(['order', 'role']);
    expect(dialogueTasks(D).map((t) => t.type)).toEqual(['order', 'role', 'build']);
  });

  it('Lv.2: Speaking Bank · 역할극 (상대 대사 + 마무리, 차례마다 미션 · 추천 답)', () => {
    const D2 = toLessonData({
      ...lv1,
      level: 2,
      set: {
        ...lv1.set,
        lookFind: null,
        rolePlay: {
          title: 'Not Today',
          partnerSpeakerIndex: 1,
          meSpeakerIndex: 0,
          intro: '상황 설명',
          opener: 'Are we still going out?',
          turns: [
            { partnerLine: { text: 'I had a long day.', translation: '긴 하루였어.' }, mission: '공감하기', keywords: ['must be', "that's rough"], replies: ['You must be tired.'] },
            { partnerLine: { text: 'Maybe.', translation: '그럴지도.' }, mission: '제안하기', keywords: [], replies: ['How about a walk?', 'Let’s stay in.'] },
          ],
          closing: { text: 'Deal!', translation: '좋아!' },
        },
      },
    });
    expect(D2).toMatchObject({ lv: 2, bankName: 'Speaking Bank', actTitle: 'Not Today' });
    expect(D2.scene).toBeUndefined();
    expect(D2.act).toEqual({
      who: 'Sonya',
      me: 'Lily',
      title: 'Not Today',
      intro: '상황 설명',
      opener: 'Are we still going out?',
      lines: [
        ['I had a long day.', '긴 하루였어.'],
        ['Maybe.', '그럴지도.'],
        ['Deal!', '좋아!'],
      ],
      turns: [
        { t: '공감하기', re: "must be|that['’]?s rough" },
        { t: '제안하기', re: '' },
      ],
      replies: [['You must be tired.'], ['How about a walk?', 'Let’s stay in.']],
    });
    expect(D2.talk.who).toBe('Sonya');
  });

  it('미션 낱말 정규식: 따옴표 생략 · 둥근 따옴표, 정규식 글자는 그대로', () => {
    const re = new RegExp(missionRe(["let's", 'a.m.']), 'i');
    expect(re.test('Lets go')).toBe(true);
    expect(re.test('let’s go')).toBe(true);
    expect(re.test('at 9 a.m.')).toBe(true);
    expect(re.test('at 9 axmx')).toBe(false);
  });
});

describe('서버 세트 → Lv.0 레슨 (toLesson0)', () => {
  it('키워드는 품사별 · 퍼즐 동사 종류 · Our Story · 스스로 변형 · 문장 연습 · 프리토킹', () => {
    const D = toLesson0({
      textbookId: 'tb-0',
      textbookTitle: 'Hello English',
      level: 0,
      set: {
        ...EMPTY_SET,
        setNumber: 2,
        setName: 'How is your day?',
        basic: {
          keywords: [
            { partOfSpeech: 'NOUN', word: 'Bread', pronunciation: '브레드', meaning: '빵', politeForm: null },
            { partOfSpeech: 'VERB', word: 'Eat', pronunciation: '잇', meaning: '먹다', politeForm: '먹어요' },
            { partOfSpeech: 'ADJECTIVE', word: 'Happy', pronunciation: '해피', meaning: '행복한', politeForm: '행복해요' },
          ],
          puzzles: [{ verbKind: 'GENERAL', base: { text: 'I eat bread.', pronunciation: '아이 잇 브레드', translation: '나는 빵을 먹어요.' }, rows: [{ label: '부정', question: 'I ___ eat bread.', answer: "don't", tip: '동사 앞에 don’t' }] }],
          ourStory: [{ text: 'What do you eat?', pronunciation: '왓 두 유 잇?', translation: '뭘 먹어요?', tag: '일반동사', example: 'I eat rice.' }],
          selfGrids: [{ title: '① 현재 · I', rows: [{ label: '부정하기', korean: '나는 빵을 안 먹는다.', english: "I don't eat bread." }] }],
          drills: [{ text: 'I eat bread.', pronunciation: '아이 잇 브레드', translation: '나는 빵을 먹어요.' }],
          talkQuestions: [{ text: 'What do you eat?', pronunciation: '왓 두 유 잇?', translation: '뭘 먹어요?', example: 'I eat rice.' }],
        },
      },
    });
    expect(D).toMatchObject({ lv: 0, unit: 2, title: 'How is your day?', titleKo: '' });
    expect(D.words).toEqual({ noun: [['Bread', '브레드', '빵']], verb: [['Eat', '잇', '먹다', '먹어요']], adj: [['Happy', '해피', '행복한', '행복해요']] });
    expect(D.puzzles).toEqual([{ kind: 'gen', base: ['I eat bread.', '아이 잇 브레드', '나는 빵을 먹어요.'], rows: [{ label: '부정', q: 'I ___ eat bread.', ans: "don't", tip: '동사 앞에 don’t' }] }]);
    expect(D.story).toEqual([{ en: 'What do you eat?', pron: '왓 두 유 잇?', ko: '뭘 먹어요?', tag: '일반동사', ex: 'I eat rice.' }]);
    expect(D.self).toEqual([{ title: '① 현재 · I', rows: [['부정하기', '나는 빵을 안 먹는다.', "I don't eat bread."]] }]);
    expect(D.drill).toEqual([['I eat bread.', '아이 잇 브레드', '나는 빵을 먹어요.']]);
    expect(D.free).toEqual([['What do you eat?', '왓 두 유 잇?', '뭘 먹어요?']]);
    expect(D.freeEx).toEqual(['I eat rice.']);
  });
});

describe('책장: 영어 Lv.0 ~ 2 과 목록은 서버, 틀은 앱 (mergeServerLessons · fetchBookShelf)', () => {
  const L1 = STUDY_LEVELS.find((x) => x.lv === 1)!;
  const unit = (n: number, name: string) => ({
    textbookId: 'tb-1',
    textbookTitle: 'Everyday English',
    setNumber: n,
    setName: name,
    summary: { subtitle: `sub ${n}`, patterns: [{ pattern: 'Can you + 동사?', highlight: 'Can you', meaning: '~해 줄래요?' }], bases: [], rolePlayTitle: null },
  });

  it('서버에 있는 과는 서버 요약으로 열리고, 차례에만 있는 과는 콘텐츠 없이(커밍순), 차례에 없는 서버 과는 뒤에', () => {
    const L = mergeServerLessons(L1, { level: 1, units: [unit(2, 'Operation Cookbook'), unit(25, 'Bonus')] });
    const one = L.lessons.find((x) => x.no === 1)!;
    expect(one.data).toBeUndefined();
    expect(L.lessons.find((x) => x.no === 2)).toEqual({
      no: 2,
      title: 'Operation Cookbook',
      sub: 'sub 2',
      pats: ['Can you'],
      data: { kind: 'pattern', patterns: [{ p: 'Can you + 동사?', m: '~해 줄래요?' }], bankName: 'Word Bank', actTitle: 'Look, Find & Choose' },
    });
    expect(L.lessons.map((x) => x.no)).toEqual([...L1.lessons.map((x) => x.no), 25]);
  });

  it('Lv.0 요약은 기본 문장 + 동사 종류 이름', () => {
    const L0 = STUDY_LEVELS.find((x) => x.lv === 0)!;
    const L = mergeServerLessons(L0, {
      level: 0,
      units: [{ ...unit(1, 'Nice to meet you!'), summary: { subtitle: '', patterns: [], bases: [{ text: 'I am happy.', translation: '나는 행복해요', verbKind: 'BE' }], rolePlayTitle: null } }],
    });
    expect(L.lessons[0].data).toEqual({ kind: 'basic', bases: [{ p: 'I am happy.', m: 'be동사 · 나는 행복해요' }] });
  });

  it('책장은 /study-map 을 레벨 0 · 1 · 2 로 부르고, 레벨 3 · 4 · 일본어는 앱에 든 그대로', async () => {
    mockGet.mockImplementation((_path: string, { query }: { query: { level: number } }) => Promise.resolve({ level: query.level, units: query.level === 1 ? [unit(1, 'From Server')] : [] }));
    const shelf = await fetchBookShelf();
    expect(mockGet.mock.calls.map((c) => [c[0], c[1].query])).toEqual([
      ['/study-map', { language: 'ENGLISH', level: 0 }],
      ['/study-map', { language: 'ENGLISH', level: 1 }],
      ['/study-map', { language: 'ENGLISH', level: 2 }],
    ]);
    const en1 = shelf[0].find((b) => b.study?.lv === 1)!.study!;
    expect(en1.lessons[0]).toMatchObject({ no: 1, title: 'From Server' });
    const en3 = shelf[0].find((b) => b.study?.lv === 3)!.study!;
    expect(en3).toBe(STUDY_LEVELS.find((x) => x.lv === 3));
    expect(shelf[1].length).toBeGreaterThan(0);
  });
});

describe('과 콘텐츠는 서버 GET /study-map/lessons/:n', () => {
  it('Lv.1 과를 부르면 그 레벨 · 번호로 받아 레슨 모양으로 바꿔요', async () => {
    mockGet.mockResolvedValue(lv1);
    const D = await fetchPatternLesson(1, 3);
    expect(mockGet).toHaveBeenCalledWith('/study-map/lessons/3', { query: { language: 'ENGLISH', level: 1 }, signal: undefined });
    expect(D.title).toBe('Cafe Complaint');
  });
});
