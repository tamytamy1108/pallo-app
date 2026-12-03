import { autoRuby, kanaRuby, noRuby } from '@/data/ja/furigana';

test('초급 히라가나에 한자가 남지 않아요 (試着 · バス停)', () => {
  const kana = (s: string) => noRuby(kanaRuby(autoRuby(s))).replace(/​/g, '');
  expect(kana('試着しても いいですか？')).toBe('しちゃくしても いいですか？');
  expect(kana('バス停は どこですか？')).toBe('バスていは どこですか？');
});
