import { fixParts, marked, sceneNatural } from '@/components/scene/talk-grade';
import { fixJa, jaNatural } from '@/lib/ja-fix';
import { diffWords } from '@/lib/talk';

describe('일본어 답 고치기 (AI 미션 대화)', () => {
  it('한자 앞에 남은 읽기를 지우고 질문 끝에 か를 붙여요', () => {
    expect(fixJa('目的はなん何です')).toBe('目的は何ですか？');
  });
  it('자주 틀리는 철자 · 주제 조사 わ', () => {
    expect(fixJa('ありがとうござます')).toBe('ありがとうございます');
    expect(fixJa('私わ学生です')).toBe('私は学生です');
    expect(fixJa('こんにちわ')).toBe('こんにちは');
  });
  it('맞는 문장은 그대로', () => {
    for (const s of ['観光です。', '三日間です。', 'ホテルに泊まります。', '何日ですか？', '友だちに会いに来ました。']) expect(fixJa(s)).toBe(s);
  });
  it('글자 단위로 고친 곳만 조각이 돼요', () => {
    const parts = diffWords('目的はなん何です', '目的は何ですか？');
    expect(parts.map((p) => p.fix ?? p.t).join('')).toBe('目的は何ですか？');
    expect(parts.map((p) => p.t).join('')).toBe('目的はなん何です');
    expect(parts.filter((p) => p.fix != null).length).toBeGreaterThan(0);
  });
  it('fixParts · marked 가 영어처럼 바른 문장을 돌려줘요', () => {
    const r = marked(fixParts('目的はなん何です', new Set()), []);
    expect(r.fixed).toBe(true);
    expect(r.text).toBe('目的は何ですか？');
  });
  it('자연스럽게 말하기 (일본어)', () => {
    expect(jaNatural('水がほしいです')).toBe('水をお願いします。');
    expect(jaNatural('トイレどこ')).toBe('トイレはどこですか？');
    expect(jaNatural('ありがとう')).toBe('ありがとうございます。');
    expect(sceneNatural('観光です。')).toBeNull();
  });
});

describe('맞는 일본어 문장은 고치지 않아요 (코드 점검 2026-12-03)', () => {
  it.each([
    'どうぞよろしくお願いします',
    'いつもありがとうございます',
    '何でもいいです',
    'どこでも大丈夫です',
    'いつか行きたいです',
    '10時です',
    '２人です',
    'バス停はどこですか',
    'どうして手が痛いですか',
    'たべて手を洗います',
    'これわかります',
    '名前わすれました',
  ])('%s', (s) => {
    expect(fixJa(s)).toBe(s);
    expect(marked(fixParts(s, new Set()), []).fixed).toBe(false);
  });
  it('してくれ 는 바꾸지 않아요', () => {
    expect(jaNatural('してくれ')).toBeNull();
  });
  it('띄어쓰기는 고친 곳으로 안 쳐요 · 같은 글자는 한 조각', () => {
    const parts = diffWords('目的は 何です', '目的は何ですか？');
    expect(parts.filter((p) => p.fix != null).map((p) => p.fix)).toEqual(['か？']);
    expect(parts[0]).toEqual({ t: '目的は何です' });
  });
});

describe('일본어 형광펜은 낱말 단위로 (사용자 요청 2026-12-06)', () => {
  const fixes = (a: string, b: string) => diffWords(a, b).filter((p) => p.fix != null).map((p) => p.fix);
  it('낱말 가운데를 자르지 않아요', () => {
    expect(fixes('観光です。', '観光できました。')).toEqual(['できました']);
    expect(fixes('友達と東京を回ります。', '友達と東京を回りました。')).toEqual(['回りました']);
    expect(fixes('新宿のホテルです。', '新宿のホテルに泊まります。')).toEqual(['に泊まります']);
  });
  it('새로 넣은 말 · 한자로 시작하는 말은 그대로', () => {
    expect(fixes('いっしゅうかんです。', 'いっしゅうかんの よていです。')).toEqual(['のよてい']);
    expect(fixes('観光です。', '観光で来ました。')).toEqual(['来ました']);
  });
});

describe('가나만 쓴 글도 낱말만 칠해요 (점검 2026-12-07)', () => {
  const fixes = (a: string, b: string) => diffWords(a, b).filter((p) => p.fix != null).map((p) => p.fix);
  it('조사 앞에서 멈춰요', () => {
    expect(fixes('わたしはがくせいです。', 'わたしはがくせいでした。')).toEqual(['でした']);
    expect(fixes('ねこがすきです。', 'いぬがすきです。')).toEqual(['いぬ']);
    expect(fixes('東京にいきます。', '東京にいきました。')).toEqual(['いきました']);
  });
});
