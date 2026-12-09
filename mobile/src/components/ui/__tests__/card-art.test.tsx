import { fireEvent, render, screen } from '@testing-library/react-native';

import { CardArt } from '../card-art';
import { CardMaker } from '../card-maker';
import { cleanChallengeCardWord } from '@/data/challenge';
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
  /** 첫 줄에 now 가 있는 카드 만들기에서 next 를 치면 첫 줄이 무엇이 되나요 */
  const typeFirst = async (now: string, next: string) => {
    const onChange = jest.fn();
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: [now, ''], design: 'stripe' };
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['NEW', 'EVENT']} />);
    await fireEvent.changeText(screen.getByLabelText('카드 문구 첫 줄'), next);
    return onChange.mock.calls.length ? (onChange.mock.calls[0][0] as MadeCard).words[0] : now;
  };

  it.each([
    ['한글은 8자까지', '가나다라마바사', '가나다라마바사아', '가나다라마바사아'],
    ['한글 9자째는 안 받아요', '가나다라마바사아', '가나다라마바사아자', '가나다라마바사아'],
    ['영문은 12자까지', 'ABCDEFGHIJK', 'ABCDEFGHIJKL', 'ABCDEFGHIJKL'],
    ['중국어 · 한자는 8자 (9자째는 안 받아요)', '我们一起学习说中', '我们一起学习说中文', '我们一起学习说中'],
    // 일본어는 끝에 이어 치는 가나 · 로마자 읽기를 잠깐 받아요 — 읽기(あさごはん)가 변환한 한자(朝ご飯)보다 넓어서 (칸을 떠날 때 한도까지 · 아래)
    ['일본어 읽기는 변환할 때까지 받아요', 'ありがとう', 'ありがとうあさごは', 'ありがとうあさごは'],
    ['일본어 읽기 → 한자 변환 (딱 12칸)', 'ありがとうあさごはん', 'ありがとう朝ご飯', 'ありがとう朝ご飯'],
    ['전각 ！ · 빈칸도 넓게 세요', 'あいうえおかき', 'あいうえおかき！', 'あいうえおかき！'],
    ['전각 9자째는 안 받아요', 'あいうえおかき！', 'あいうえおかき！　', 'あいうえおかき！'],
    ['스페인어는 영문처럼 12자', 'MAÑANA ÉXIT', 'MAÑANA ÉXITO', 'MAÑANA ÉXITO'],
    // 가운데 넣어 넘치면 마지막 글자를 버리지 않고 앞 글 그대로 (예전엔 '가하나다라마바사' 로 '아'가 사라졌어요)
    ['꽉 찬 줄 가운데 넣기는 안 받아요', '가나다라마바사아', '가하나다라마바사아', '가나다라마바사아'],
    // 한도 전에 만든 긴 카드도 고칠 수 있어요 (줄이기는 늘 받아요 · 지우기 한 번에 셋이 사라지지 않게)
    ['예전 긴 카드: 한 글자 지우기', '가나다라마바사아자차카타', '가나다라마바사아자차카', '가나다라마바사아자차카'],
    ['예전 긴 카드: 늘리기는 안 받아요', '가나다라마바사아자차카', '가나다라마바사아자차카타', '가나다라마바사아자차카'],
    ['예전 긴 카드: 같은 폭 글자 바꾸기는 받아요', '가나다라마바사아자차카타', '가나다라마바사아자차카하', '가나다라마바사아자차카하'],
    // 빈 줄에 긴 글을 붙여 넣으면(받아쓰기 · 자동 완성도) 통째로 버리지 않고 한도까지 받아요
    ['빈 줄에 한글 10자 붙여넣기 → 8자', '', '가나다라마바사아자차', '가나다라마바사아'],
    ['끝에 붙여 넣어 넘치면 한도까지 (영문 10 + 한글 1 = 11.5칸)', 'ABCDEFGHIJ', 'ABCDEFGHIJ가나다', 'ABCDEFGHIJ가'],
    ['영문 끝에 붙여넣기 → 12자', 'WALK', 'WALK EVERY DAY 30', 'WALK EVERY D'],
    // 전체 골라서 긴 글로 바꿔 붙이기 — 통째로 버리지 않고 한도까지 (리뷰 2026-12-07)
    ['전체 골라 바꿔 붙이기 → 한도까지', 'WALK', '가나다라마바사아자차', '가나다라마바사아'],
    ['가운데 넣은 영문도 안 받아요', 'ABCDEFGHIJKL', 'ABCDEFXGHIJKL', 'ABCDEFGHIJKL'],
    // 가운데를 골라 더 긴 글로 바꿔도 마지막 글자가 사라지지 않게 — 안 받아요 (두 번째 리뷰 2026-12-07: '다라' → '하하하' 에 '아' 가 사라졌어요)
    ['가운데 골라 바꾸기는 안 받아요', '가나다라마바사아', '가나하하하마바사아', '가나다라마바사아'],
    // 전체 골라 바꿔 붙인 글이 우연히 같은 글자로 끝나도 전체 바꾸기 (세 번째 리뷰 2026-12-07: 좋아요 → …모여요 가 버려졌어요)
    ['전체 바꾸기 · 끝 글자가 같아도 한도까지', '좋아요', '오늘 다같이 모여요', '오늘 다같이 모'],
    // 앞 글이 통째로 끝에 남으면 '맨 앞에 넣기'와 같은 글이라 구별할 수 없어요 → 넣기로 보고 안 받아요 (마지막 글자를 지키는 쪽)
    ['앞 글이 통째로 끝에 남으면 넣기로 봐요', 'WALK!', "LET'S GO FOR A WALK!", 'WALK!'],
    ['맨 앞에 넣기는 안 받아요', 'ABCDEFGHIJKL', 'XABCDEFGHIJKL', 'ABCDEFGHIJKL'],
    ['끝을 골라 바꾸기는 한도까지', '가나다라마바사아', '가나다라마바하하하', '가나다라마바하하'],
    ['예전 긴 카드: 전체 바꾸기는 한도까지', '가나다라마바사아자차카타', 'WWWWWWWWWWWWWWW', 'WWWWWWWWWWWW'],
    ['예전 긴 카드: 끝에 붙이기는 안 받아요', '가나다라마바사아자차카타', '가나다라마바사아자차카타하', '가나다라마바사아자차카타'],
  ])('%s', async (_, now, next, want) => {
    expect(await typeFirst(now, next)).toBe(want);
  });

  it('일본어를 한도 넘게 둔 채 칸을 떠나면 한도까지 맞춰요', async () => {
    const onChange = jest.fn();
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['ありがとうございます', ''], design: 'stripe' };
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['NEW', 'EVENT']} />);
    await fireEvent(screen.getByLabelText('카드 문구 첫 줄'), 'blur');
    expect((onChange.mock.calls[0][0] as MadeCard).words[0]).toBe('ありがとうござい');
  });

  it('챌린지 칸: 치는 중 남긴 일본어 읽기 로마자는 칸을 떠날 때 대문자로 (clean done · 2026-12-09)', async () => {
    const onChange = jest.fn();
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['ごはんwalk', ''], design: 'stripe' };
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['MY', 'CHALLENGE']} square clean={cleanChallengeCardWord} maxLength={9} />);
    await fireEvent(screen.getByLabelText('카드 문구 첫 줄'), 'blur');
    expect((onChange.mock.calls[0][0] as MadeCard).words[0]).toBe('ごはんWALK');
  });

  it('한도 안 글을 두고 칸을 떠나면 아무것도 안 바꿔요 (기본 clean)', async () => {
    const onChange = jest.fn();
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['hello', ''], design: 'stripe' };
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['NEW', 'EVENT']} />);
    await fireEvent(screen.getByLabelText('카드 문구 첫 줄'), 'blur');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('줄을 다 지우면 빈 줄로 받아요', async () => {
    expect(await typeFirst('WALK', '')).toBe('');
  });

  // 서버가 한 줄 카드를 돌려주면(동아리 수정 · 이벤트 제안) 둘째 줄에 칠 수 없었어요 — 2026-12-07 리뷰에서 찾음
  it('한 줄 카드도 둘째 줄에 칠 수 있어요', async () => {
    const onChange = jest.fn();
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['WALK'], design: 'stripe' };
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['NEW', 'EVENT']} />);
    await fireEvent.changeText(screen.getByLabelText('카드 문구 둘째 줄'), '30 MIN');
    expect((onChange.mock.calls[0][0] as MadeCard).words).toEqual(['WALK', '30 MIN']);
  });

  it('서버가 문구를 null 로 보내도 멈추지 않고 칠 수 있어요', async () => {
    const onChange = jest.fn();
    const card = { color: CARD_COLORS[0].hex, words: null, design: 'stripe' } as unknown as MadeCard;
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['NEW', 'EVENT']} />);
    await fireEvent.changeText(screen.getByLabelText('카드 문구 첫 줄'), 'HELLO');
    expect((onChange.mock.calls[0][0] as MadeCard).words).toEqual(['HELLO', '']);
  });

  it('챌린지 칸: 소문자는 대문자로 · 9자까지 (clean · maxLength 9)', async () => {
    const onChange = jest.fn();
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['WALKING', ''], design: 'stripe' };
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['MY', 'CHALLENGE']} square clean={cleanChallengeCardWord} maxLength={9} />);
    await fireEvent.changeText(screen.getByLabelText('카드 문구 첫 줄'), 'WALKING da');
    expect((onChange.mock.calls[0][0] as MadeCard).words[0]).toBe('WALKING D');
  });

  it('챌린지 칸: 한글도 쳐져요 (사용자 2026-12-09 — 한글이 다 빠져 안 쳐졌어요)', async () => {
    const onChange = jest.fn();
    const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['', ''], design: 'stripe' };
    await render(<CardMaker value={card} onChange={onChange} hasPhoto={false} example={['MY', 'CHALLENGE']} square clean={cleanChallengeCardWord} maxLength={9} />);
    await fireEvent.changeText(screen.getByLabelText('카드 문구 첫 줄'), 'ㄱ');
    expect((onChange.mock.calls[0][0] as MadeCard).words[0]).toBe('ㄱ');
    await fireEvent.changeText(screen.getByLabelText('카드 문구 첫 줄'), '매일 걷기');
    expect((onChange.mock.calls[1][0] as MadeCard).words[0]).toBe('매일 걷기');
  });
});

describe('카드 만들기 안내 (사용자 요청 2026-12-08)', () => {
  const card: MadeCard = { color: CARD_COLORS[0].hex, words: ['', ''], design: 'stripe' };

  it('문구 칸 아래 한 줄 최대 글자 수 · 설명에서 "색을 고르고 문구를 적어 주세요" 는 빼요', async () => {
    await render(<CardMaker value={card} onChange={() => {}} hasPhoto={false} example={['NEW', 'MEET']} />);
    expect(screen.getByText('최대 영문 12자 · 한글 8자')).toBeTruthy();
    expect(screen.getByText('포스터 사진이 없으면 이 카드가 대표로 보여요.')).toBeTruthy();
    expect(screen.queryByText(/색을 고르고/)).toBeNull();
    // 번개는 작은 칸이 없어요 — 첫 줄 안내는 동아리 · 챌린지만
    expect(screen.queryByText('작은 칸에는 첫 줄만 보여요')).toBeNull();
  });

  it('챌린지: 한 줄 최대 영문 9자 · 한글 6자 · 작은 칸 첫 줄 안내', async () => {
    await render(<CardMaker value={card} onChange={() => {}} hasPhoto={false} example={['MY', 'CHALLENGE']} square clean={cleanChallengeCardWord} maxLength={9} firstLineOnly />);
    expect(screen.getByText('최대 영문 9자 · 한글 6자')).toBeTruthy();
    expect(screen.getByText('작은 칸에는 첫 줄만 보여요')).toBeTruthy();
  });

  it('미리보기는 테두리 안쪽 크기로 그려요 (바깥 108 × 135 로 그리면 오른쪽 4px 가 잘려 긴 문구가 끝에 닿았어요)', async () => {
    const renderPreview = jest.fn(() => null);
    await render(<CardMaker value={card} onChange={() => {}} hasPhoto={false} example={['NEW', 'MEET']} renderPreview={renderPreview} />);
    expect(renderPreview).toHaveBeenCalledWith(expect.anything(), ['NEW', 'MEET'], 104, 131);
  });
});
