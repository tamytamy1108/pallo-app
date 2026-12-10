import { render, screen } from '@testing-library/react-native';

import { PText } from '../text';

/*
 * 요미가나가 붙은 일본어는 낱말(띄어쓰기) 상자로 그려요. 띄어쓰기 없이 쓴 긴 답(내 말풍선)은 한 상자가 줄보다 길어서
 * 말풍선 · 화면 밖으로 나갔어요 (아이폰 사파리 2026-12-08) — 글자 사이에서 꺾이게 조각으로 나누고, 금칙 글자는 앞 · 뒤에 붙여요.
 */
jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: (_t, k) => String(k) }) }));

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
const flat = (n: Node) => Object.assign({}, ...([n.props.style].flat(3).filter(Boolean) as object[])) as Record<string, unknown>;
const textOf = (n: Node | string): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''));
const all = (n: Node | string, out: Node[] = []): Node[] => {
  if (typeof n === 'string') return out;
  out.push(n);
  (n.children ?? []).forEach((c) => all(c, out));
  return out;
};
/** 줄(가로 · 줄바꿈) 안 낱말 상자들 */
const words = async (sentence: string) => {
  await render(<PText style={{ fontSize: 15, lineHeight: 22 }}>{sentence}</PText>);
  const root = screen.toJSON() as Node;
  const line = all(root).find((n) => n.type === 'View' && flat(n).flexWrap === 'wrap' && flat(n).columnGap !== undefined);
  if (!line) throw new Error('요미가나 줄이 없어요');
  return (line.children ?? []) as Node[];
};

describe('요미가나 일본어 줄바꿈', () => {
  it('띄어쓰기 없는 긴 답은 한 낱말 상자 안에서 조각마다 꺾여요 (줄 폭까지 줄어들어요)', async () => {
    const [tok, ...rest] = await words('はい、スイカにチャージしたいです。千円《せんえん》お願《ねが》いします。');
    expect(rest).toHaveLength(0);
    const st = flat(tok);
    expect(st).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, minWidth: 0 });
    // 글자마다 조각 (요미가나 붙은 한자는 한 조각)
    expect((tok.children ?? []).length).toBeGreaterThan(10);
  });

  it('줄 맨 앞에 못 오는 글자(、 。 ー · 작은 가나)는 앞 조각에 붙어요', async () => {
    const [tok] = await words('はい、チャージしたいです。千円《せんえん》です。');
    const pieces = (tok.children ?? []).map((c) => textOf(c));
    for (const p of pieces) expect(p).not.toMatch(/^[、。ーャュョッ]/);
    expect(pieces).toContain('い、');
    expect(pieces.some((p) => p.startsWith('千円') || p.startsWith('せんえん'))).toBe(true);
  });

  it('영문 · 숫자 덩어리는 끊지 않아요', async () => {
    const [tok] = await words('Suicaに1000円《えん》チャージ');
    const pieces = (tok.children ?? []).map((c) => textOf(c));
    expect(pieces).toContain('Suica');
    // 요미가나 조각은 읽기(えん)가 먼저 적혀요
    expect(pieces).toContain('えん1000円');
  });

  it('이모지 · 드문 한자 · 탁점은 반으로 자르지 않아요 (깨진 네모가 나오지 않게)', async () => {
    const [tok] = await words('ありがとう😊👍🏽👨‍👩‍👧𠮟る千円《せんえん》か\u3099🇯🇵1️⃣番');
    const pieces = (tok.children ?? []).map((c) => textOf(c));
    expect(pieces).toEqual(expect.arrayContaining(['😊', '👍🏽', '👨‍👩‍👧', '𠮟', 'か\u3099', '🇯🇵', '1️⃣']));
    for (const p of pieces) expect(p).not.toMatch(/^[\udc00-\udfff]|[\ud800-\udbff]$/);
  });

  it('〜 … ” 같은 글자도 줄 맨 앞에 오지 않고, 여는 따옴표 “ 는 뒤 글자와 붙어요', async () => {
    const [tok] = await words('千円《せんえん》〜です…“はい”');
    const pieces = (tok.children ?? []).map((c) => textOf(c));
    for (const p of pieces) expect(p).not.toMatch(/^[〜…”]/);
    expect(pieces).toContain('“は');
  });

  it('띄어 쓴 영어 낱말 상자는 예전처럼 줄어들지 않아요 (낱말 사이에서만 꺾여요)', async () => {
    const toks = await words('Two 千円《せんえん》 please');
    expect(toks).toHaveLength(3);
    expect(flat(toks[0])).not.toHaveProperty('flexWrap');
    expect(flat(toks[2])).not.toHaveProperty('flexWrap');
  });
});

describe('단어 카드처럼 글에 맞춰 크기가 정해지는 상자 (noWrap)', () => {
  // 꺾이는 줄(flexWrap)은 폰(Yoga)에서 글 폭이 아니라 남은 폭 전체로 재져서, 미션 익히기 카드가 글자 수와 상관없이 늘어났어요 (테스트 앱 2026-12-10)
  it('noWrap 이면 줄 · 낱말 상자 어디에도 꺾임 · 줄어듦이 없어요', async () => {
    await render(
      <PText noWrap style={{ fontSize: 21, lineHeight: 27 }}>
        人気《にんき》の
      </PText>,
    );
    const nodes = all(screen.toJSON() as Node).filter((n) => n.type === 'View');
    expect(nodes.length).toBeGreaterThan(0);
    for (const n of nodes) {
      expect(flat(n).flexWrap).not.toBe('wrap');
      expect(flat(n).flexShrink).toBeUndefined();
    }
    expect(textOf(screen.toJSON() as Node)).toContain('人気');
  });
});
