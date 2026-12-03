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
