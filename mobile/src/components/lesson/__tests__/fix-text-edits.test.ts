/** '어떻게 고쳤나' 줄 (editsOfParts) — 낱말만 보여 주고 앞뒤 문장부호는 빼요 */
import { editsOfParts } from '../fix-text';

// 화면 부품(애니메이션)은 안 그려요 — 글자 계산만 봐요
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/feedback', () => ({}));

describe('editsOfParts', () => {
  it('seet? → seat? 가 아니라 seet → seat (2026-12-09)', () => {
    expect(editsOfParts([{ t: 'seet?', fix: 'seat?' }, { t: ' ' }, { t: '"windo,', fix: '"window,' }])).toEqual(['seet → seat', 'windo → window']);
  });
  it('대문자 · 문장부호만 바뀐 건 빼요 · 줄임말 \' 는 남겨요', () => {
    expect(editsOfParts([{ t: 'can', fix: 'Can' }, { t: 'dont', fix: "don't" }])).toEqual(["dont → don't"]);
  });
  it('문장부호만 바뀐 조각은 줄을 만들지 않아요 (Really… → Really? · 。 → ？ · 2026-12-09 리뷰)', () => {
    expect(editsOfParts([{ t: 'Really…', fix: 'Really?' }, { t: '。', fix: '？' }, { t: 'ok;', fix: 'ok:' }])).toEqual([]);
  });
  it('일본어 문장부호도 빼요', () => {
    expect(editsOfParts([{ t: 'わ', fix: 'は' }, { t: 'です。', fix: 'ですか？' }])).toEqual(['わ → は', 'です → ですか']);
  });
});
