import { fireEvent, render, screen } from '@testing-library/react-native';

import { CardArt } from '../card-art';
import { CardMaker } from '../card-maker';
import { CARD_COLORS, CARD_DESIGNS, LEGACY_DESIGN, type MadeCard } from '@/data/poster-colors';

// 글꼴 파일 · 효과음은 대역 (그림 구조만 봐요 · jest.mock 은 import 보다 먼저 돌아요)
jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: () => 'System' }) }));
jest.mock('@/components/ui/text', () => ({
  PText: jest.requireActual<typeof import('react-native')>('react-native').Text,
  tightLines: (size: number, ratio: number) => ({ fontSize: size, lineHeight: size * ratio }),
}));
jest.mock('@/lib/feedback', () => ({ sfx: () => {}, haptic: () => {} }));

/** 카드 칸 크기를 알려 줘야 그림이 그려져요 (onLayout) */
const drawCard = async (design: string, color: string, words: string[], w = 132, h = 166) => {
  await render(<CardArt testID="art" design={design} color={color} words={words} />);
  // 카드 그림은 누르기 · 읽기에서 빠져 있어요 (pointerEvents none) — 숨은 것도 찾아요
  await fireEvent(screen.getByTestId('art', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { width: w, height: h } } });
  return JSON.stringify(screen.toJSON());
};

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
// SVG 글자는 content 에 들어 있어요
const textOf = (n: Node | string): string => (typeof n === 'string' ? n : String(n.props.content ?? '') + (n.children ?? []).map(textOf).join(''));
const sizeOf = (n: Node): number | undefined => {
  const font = n.props.font as { fontSize?: number } | undefined;
  if (typeof font?.fontSize === 'number') return font.fontSize;
  const st = [n.props.style].flat(3) as ({ fontSize?: number } | null | undefined)[];
  return st.reduce<number | undefined>((v, x) => x?.fontSize ?? v, undefined);
};
/** 문구가 든 글자 칸들의 글자 크기 */
const wordSizes = (n: Node | string | null, word: string, out: number[] = []): number[] => {
  if (!n || typeof n === 'string') return out;
  const fs = sizeOf(n);
  if (fs !== undefined && textOf(n).includes(word)) out.push(fs);
  for (const c of n.children ?? []) wordSizes(c, word, out);
  return out;
};

describe('대표 카드 그림', () => {
  it.each(CARD_DESIGNS.map((d) => d.key))('%s 디자인을 색마다 그려요', async (design) => {
    for (const c of [CARD_COLORS[0], CARD_COLORS[2], CARD_COLORS[10]]) {
      const json = await drawCard(design, c.hex, ['EAT', 'WELL']);
      // 무늬(SVG · 그림)와 글자가 그려졌어요
      expect(json).toContain('EAT');
      expect(json.length).toBeGreaterThan(800);
    }
  });

  it.each(Object.keys(LEGACY_DESIGN))('예전 디자인 %s 도 새 디자인으로 그려요 (빈 칸 없이)', async (legacy) => {
    const json = await drawCard(legacy, CARD_COLORS[11].hex, ['OLD']);
    const same = await drawCard(LEGACY_DESIGN[legacy as keyof typeof LEGACY_DESIGN], CARD_COLORS[11].hex, ['OLD']);
    expect(json).toContain('OLD');
    expect(json).toBe(same);
  });

  it('긴 낱말은 칸 폭에 맞게 글자를 줄여요', async () => {
    const LONG = 'WWWWWWWWWWWW';
    for (const d of CARD_DESIGNS) {
      await drawCard(d.key, CARD_COLORS[0].hex, [LONG]);
      // 문구가 든 글자 칸의 글자 크기 (RN 글자: style.fontSize · SVG 글자: fontSize) — 카드 폭은 시안 좌표 132 (배율 1)
      const sizes = wordSizes(screen.toJSON() as Node | null, LONG);
      expect(sizes.length).toBeGreaterThan(0);
      const fs = Math.max(...sizes);
      // W 12자 (Anton W 0.712 · 줄무늬 띠는 Unbounded W 1.375) 가 카드 폭 132 안에 들어가요
      expect(fs * 12 * (d.key === 'stripe' ? 1.375 : 0.712)).toBeLessThan(132);
    }
  });
});

describe('카드 만들기 디자인 고르기 줄', () => {
  it('고른 20가지만 보이고 뺀 디자인은 없어요', async () => {
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['', ''], design: 'stripe' };
    await render(<CardMaker value={card} onChange={() => {}} hasPhoto={false} example={['NEW', 'EVENT']} />);
    const picks = screen.getAllByLabelText(/^카드 디자인 /);
    expect(picks).toHaveLength(20);
    expect(picks.map((p) => p.props.accessibilityLabel)).toEqual(CARD_DESIGNS.map((d) => `카드 디자인 ${d.name}`));
    for (const old of ['큰 원', '무대 캐릭터', '무대 조명', '체크 띠']) expect(screen.queryByLabelText(`카드 디자인 ${old}`)).toBeNull();
  });

  it('예전 디자인으로 만든 카드는 바뀐 새 디자인이 골라져 있어요', async () => {
    const card = { color: CARD_COLORS[0].hex, words: ['', ''], design: 'circle' } as unknown as MadeCard;
    await render(<CardMaker value={card} onChange={() => {}} hasPhoto={false} example={['NEW', 'EVENT']} />);
    expect(screen.getByLabelText('카드 디자인 무지개').props.accessibilityState).toEqual({ selected: true });
  });
});


describe('카드 문구 한 줄 한도 (폭 기준 · 2026-12-07)', () => {
  const { fitCardLine } = jest.requireActual<typeof import('@/lib/script-fonts')>('@/lib/script-fonts');
  it.each([
    ['한글은 8자', '가나다라마바사아자차카타', '가나다라마바사아'],
    ['영문은 12자', 'ABCDEFGHIJKLMNOP', 'ABCDEFGHIJKL'],
    ['일본어도 8자', 'ありがとうございますね', 'ありがとうござい'],
    ['중국어도 8자', '我们一起学习说中文吧', '我们一起学习说中'],
    ['스페인어는 영문처럼 12자', 'MAÑANA ÉXITO!!', 'MAÑANA ÉXITO'],
    ['섞으면 그 사이 (영문 7 · 빈칸 2 · 한글 2)', 'ENGLISH 영어 클럽', 'ENGLISH 영어 '],
  ])('%s', (_, input, want) => {
    expect(fitCardLine(input, 12)).toBe(want);
  });
});
