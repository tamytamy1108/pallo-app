/**
 * 캐릭터 그리기 겹침 (components/character/avatar — 서버 카탈로그 레이어를 z 한 줄로) 테스트. 실행: npm test
 * 서버 몸 그림이 없거나 못 불러오면 앱에 든 같은 색 몸 그림('bundle')으로 — 캐릭터는 무조건 보여요 (사용자 2026-12-07)
 */
import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { AssetCatalog, CatalogWearable } from '@/api/onboarding';
import { AvatarChar } from '@/components/character/avatar';
import { localBodyOf, localShadeOf } from '@/components/character/body-art';
import { avFresh, BUNDLED_BODY_CODES, memberAvatar, type Avatar } from '@/data/my';
import { applyAvatarCatalog, resetAvatarCatalog } from '@/state/av-catalog';

// 그림은 그리는 대신 받은 값을 순서대로 적어 둬요 (그리는 순서 = 겹침 순서)
type ImgProps = { source: { uri?: string } | number; tintColor?: string; onError?: () => void };
const mockDrawn: ImgProps[] = [];
// 못 불러온 몸 그림을 뒤에서 다시 받아 보기 (Image.prefetch) — 받아지는지는 테스트마다 정해요
const mockPrefetch = jest.fn(async (_url: string) => true);
jest.mock('expo-image', () => {
  const Image = (p: ImgProps) => {
    mockDrawn.push(p);
    return null;
  };
  Image.prefetch = (url: string) => mockPrefetch(url);
  return { Image };
});
// 깜빡임(움직임)은 테스트에서 끄고 그려요 — 모듈만 대신해요 (눈꺼풀 빛깔 테스트만 mockStill = false 로 켜요)
let mockStill = true;
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { __esModule: true, default: { View }, css: { keyframes: () => ({}) }, useReducedMotion: () => mockStill };
});
// 눈꺼풀 그라데이션 가운데 칸(offset 0.7) = 눈꺼풀 빛깔 그대로 — 칠한 색을 순서대로 적어 둬요
const mockLids: string[] = [];
jest.mock('react-native-svg', () => {
  const actual = jest.requireActual<typeof import('react-native-svg')>('react-native-svg');
  return {
    ...actual,
    __esModule: true,
    Stop: (p: { offset: string; stopColor: string }) => {
      if (p.offset === '0.7') mockLids.push(p.stopColor);
      return null;
    },
  };
});
// 글꼴 파일은 테스트에서 읽지 않아요 (말풍선 글자는 겹침과 무관)
jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: () => 'System' }) }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual<typeof import('react-native')>('react-native').Text }));

const FULL = [-35 / 520, -214 / 332, 680 / 520, 580 / 332];
const base: AssetCatalog = { formatVersion: 1, canvas: { width: 680, height: 580 }, bodyBox: { x: 35, y: 214, width: 520, height: 332 }, pallolos: [] };
const item = (code: string, slot: string, layers: CatalogWearable['layers'], hat: CatalogWearable['hat'] = null): CatalogWearable => ({
  code,
  slot,
  name: code,
  rarity: 'BASIC',
  acquisition: 'SHOP',
  price: 0,
  rewardLabel: null,
  version: 1,
  layers,
  hat,
  flipUrl: null,
});
const layer = (url: string, z: number, tint: 'hair' | 'body' | null = null, part: 'back' | 'front' | null = null) => ({ url, rect: FULL, z, tint, part });
const BODY = 'https://cdn/body-yellow.png';
const yellow = { code: 'yellow', name: '노랑', tint: '#E0D121', isDefault: true, version: 1, imageUrl: BODY };

const bare = (eq: Partial<Avatar['eq']>): Avatar => {
  const a = avFresh();
  (Object.keys(a.eq) as (keyof Avatar['eq'])[]).forEach((k) => (a.eq[k] = null));
  return { ...a, eq: { ...a.eq, ...eq } };
};
/** 그려진 그림 순서 — 서버 그림 주소 (앱에 든 그림이면 'bundle' — 서버 몸 그림이 없을 때 몸만) */
const draw = async (av: Avatar) => {
  mockDrawn.length = 0;
  await render(<AvatarChar av={av} width={260} blink={false} />);
  return mockDrawn.map((p) => (typeof p.source === 'object' && p.source.uri ? p.source.uri : 'bundle'));
};
const tintOf = (uri: string) => mockDrawn.find((p) => typeof p.source === 'object' && p.source.uri === uri)?.tintColor;

afterEach(async () => act(async () => resetAvatarCatalog()));

describe('AvatarChar 겹침', () => {
  it('카탈로그를 받기 전(또는 비었으면)에도 몸은 앱 몸 그림으로 보여요 — 아이템은 서버 그림만', async () => {
    expect(await draw(bare({ hat: 'h-beanie' }))).toEqual(['bundle']);
  });

  it('서버 몸 그림을 못 불러오면 앱 몸 그림으로 바꿔 그려요 (캐릭터가 사라지지 않게)', async () => {
    const broken = 'https://cdn/body-yellow-broken.png';
    await act(async () => applyAvatarCatalog({ ...base, pallolos: [{ ...yellow, imageUrl: broken }] }));
    expect(await draw({ ...bare({}), body: 'yellow' })).toEqual([broken]);
    const server = mockDrawn.find((p) => typeof p.source === 'object' && p.source.uri === broken);
    mockDrawn.length = 0;
    await act(async () => server?.onError?.());
    expect(mockDrawn.map((p) => (typeof p.source === 'object' && p.source.uri ? p.source.uri : 'bundle'))).toEqual(['bundle']);
  });

  it('못 불러온 몸 그림은 새 카탈로그 · 앱으로 돌아올 때 뒤에서 다시 받아 보고, 받아지면 그때 서버 그림으로 (다시 받는 동안에도 몸은 보여요)', async () => {
    const broken = 'https://cdn/body-yellow-retry.png';
    const drawn = () => mockDrawn.map((p) => (typeof p.source === 'object' && p.source.uri ? p.source.uri : 'bundle'));
    const catalog = { ...base, pallolos: [{ ...yellow, imageUrl: broken }] };
    await act(async () => applyAvatarCatalog(catalog));
    await draw({ ...bare({}), body: 'yellow' });
    const server = mockDrawn.find((p) => typeof p.source === 'object' && p.source.uri === broken);
    await act(async () => server?.onError?.());
    // 새 카탈로그를 받았는데 아직 못 받으면: 앱 몸 그림 그대로 (빈 몸 아님)
    mockPrefetch.mockClear().mockImplementation(async (url) => url !== broken);
    mockDrawn.length = 0;
    await act(async () => applyAvatarCatalog({ ...catalog }));
    expect(mockPrefetch).toHaveBeenCalledWith(broken);
    expect(drawn()).toEqual(['bundle']);
    // 앱으로 돌아와서 받아지면: 서버 그림으로
    mockPrefetch.mockClear().mockImplementation(async () => true);
    mockDrawn.length = 0;
    const onAppState = jest.mocked(AppState.addEventListener).mock.calls.filter(([type]) => type === 'change').map(([, fn]) => fn);
    await act(async () => onAppState.forEach((fn) => fn('active')));
    expect(mockPrefetch).toHaveBeenCalledWith(broken);
    expect(drawn()).toEqual([broken]);
  });

  it('같은 주소는 다시 받는 중이면 한 번만 받아요 (카탈로그 · 앱 복귀가 겹쳐도)', async () => {
    const broken = 'https://cdn/body-yellow-once.png';
    const catalog = { ...base, pallolos: [{ ...yellow, imageUrl: broken }] };
    await act(async () => applyAvatarCatalog(catalog));
    await draw({ ...bare({}), body: 'yellow' });
    await act(async () => mockDrawn.find((p) => typeof p.source === 'object' && p.source.uri === broken)?.onError?.());
    let finish: (ok: boolean) => void = () => {};
    mockPrefetch.mockClear().mockImplementation((url) => (url === broken ? new Promise<boolean>((done) => (finish = done)) : Promise.resolve(true)));
    await act(async () => applyAvatarCatalog({ ...catalog }));
    const onAppState = jest.mocked(AppState.addEventListener).mock.calls.filter(([type]) => type === 'change').map(([, fn]) => fn);
    await act(async () => onAppState.forEach((fn) => fn('active')));
    expect(mockPrefetch.mock.calls.filter(([url]) => url === broken)).toHaveLength(1);
    await act(async () => finish(true));
    mockPrefetch.mockImplementation(async () => true);
  });

  it('서버 레이어는 z 순서로 몸(200) 앞뒤에 서요 — 뒤(100) · 몸 · 옷(300) · 모자(700)', async () => {
    await act(async () =>
      applyAvatarCatalog({
        ...base,
        pallolos: [yellow],
        items: [
          item('h-cap', 'hat', [layer('cap', 700)], { cover: true, clipY: 244 }),
          item('w-tee', 'wear', [layer('tee', 300)]),
          item('d-flag', 'hand', [layer('flag', 100)]),
        ],
      }),
    );
    const order = await draw({ ...bare({ hat: 'h-cap', wear: 'w-tee', hand: 'd-flag' }), body: 'yellow' });
    const body = order.indexOf(BODY);
    expect(order.indexOf('flag')).toBeLessThan(body);
    expect(order.indexOf('tee')).toBeGreaterThan(body);
    expect(order.indexOf('cap')).toBeGreaterThan(order.indexOf('tee'));
  });

  it('칠하기 자리: hair 레이어는 회원이 고른 머리 색으로 칠하고, 옛 body 레이어는 칠하지 않아요 (색은 그림 그대로)', async () => {
    await act(async () =>
      applyAvatarCatalog({
        ...base,
        items: [item('hr-bowl', 'hair', [layer('back', 100, null, 'back'), layer('back-fill', 100, 'hair', 'back')]), item('e-sleepy', 'eye', [layer('lid', 400, 'body')])],
      }),
    );
    await draw({ ...bare({ hair: 'hr-bowl', eye: 'e-sleepy' }), body: 'pink' });
    expect(tintOf('back')).toBeUndefined();
    expect(tintOf('back-fill')).toBe('#3B2A20'); // 고르지 않았으면 기본 머리 색
    expect(tintOf('lid')).toBeUndefined();

    await draw({ ...bare({ hair: 'hr-bowl' }), hc: '#8B5CF6' });
    expect(tintOf('back-fill')).toBe('#8B5CF6');
  });

  it('팔로로(몸)는 서버 그림으로 그려요 — 아이템 목록이 없는 카탈로그여도', async () => {
    const pallolo = { code: 'g-rainbow', name: '무지개', tint: '#FFDF03', isDefault: false, version: 1, imageUrl: 'https://cdn/body-g-rainbow.png' };
    await act(async () => applyAvatarCatalog({ ...base, pallolos: [pallolo] }));
    const order = await draw({ ...bare({}), body: 'g-rainbow' });
    expect(order).toEqual(['https://cdn/body-g-rainbow.png']);
  });

  it('모르는 몸 code(없어진 몸 색)는 서버 기본 팔로로 그림으로 (비우면 옷만 보였어요 · 2026-12-03) · 서버 팔로로가 하나도 없으면 앱 몸 그림(노랑)', async () => {
    expect(await draw({ ...bare({}), body: 'g-unknown' })).toEqual(['bundle']);
    await act(async () => applyAvatarCatalog({ ...base, pallolos: [yellow] }));
    expect(await draw({ ...bare({}), body: 'g-unknown' })).toEqual([BODY]);
  });

  it('서버에만 있는 팔로로여도 옛 body 칠하기 자리를 조명 색으로 칠하지 않아요', async () => {
    await act(async () =>
      applyAvatarCatalog({
        ...base,
        pallolos: [{ code: 'g-ocean', name: '오션', tint: '#34C6E2', isDefault: false, version: 1, imageUrl: 'https://cdn/body-g-ocean.png' }],
        items: [item('e-sleepy', 'eye', [layer('lid', 400, 'body')])],
      }),
    );
    await draw({ ...bare({ eye: 'e-sleepy' }), body: 'g-ocean' });
    expect(tintOf('lid')).toBeUndefined();
  });

  it('카탈로그에 없는 코드(숨김 · 모르는 것)는 그리지 않아요 — 있는 것만', async () => {
    await act(async () => applyAvatarCatalog({ ...base, pallolos: [yellow], items: [item('w-tee', 'wear', [layer('tee', 300)])] }));
    const order = await draw({ ...bare({ wear: 'w-tee', hat: 'h-beanie' }), body: 'yellow' });
    expect(order).toEqual([BODY, 'tee']);
  });
});

describe('앱 몸 그림 (서버 그림이 없을 때)', () => {
  it('멤버 색 목록(BUNDLED_BODY_CODES)마다 앱 몸 그림이 있어요 — 노랑이 아닌 색이 노랑으로 대신 그려지지 않게', () => {
    const yellow = localBodyOf('yellow');
    for (const code of BUNDLED_BODY_CODES) expect([code, code === 'yellow' || localBodyOf(code) !== yellow]).toEqual([code, true]);
  });
  it('서버 팔로로가 없으면 멤버마다 앱 몸 색이 나뉘어요 (모두 노랑 아님)', () => {
    const bodies = new Set(['하나', 'Leo', '민준', '소라', '지우', '태오', 'Mina', 'Jun'].map((n) => memberAvatar(n).body));
    expect(bodies.size).toBeGreaterThan(2);
    for (const b of bodies) expect(BUNDLED_BODY_CODES).toContain(b);
  });
});

describe('눈꺼풀 빛깔 (깜빡임) — 그리는 몸 그림을 따라가요', () => {
  beforeEach(() => {
    mockStill = false;
  });
  afterEach(() => {
    mockStill = true;
  });
  /** 깜빡이는 캐릭터를 그리고 마지막으로 칠한 눈꺼풀 빛깔 */
  const lidOf = async (body: string) => {
    mockLids.length = 0;
    await render(<AvatarChar av={{ ...bare({}), body }} width={260} />);
    return mockLids.at(-1);
  };

  it('서버 그림이 없으면 앱 몸 그림의 살빛 — 노랑 아닌 팔로로가 노란 눈꺼풀로 깜빡이지 않게 (2026-12-07)', async () => {
    expect(await lidOf('coral')).toBe('#FF7251');
    expect(await lidOf('purple')).toBe('#472D89');
    expect(await lidOf('g-unknown')).toBe('#FFE200');
    expect(new Set(BUNDLED_BODY_CODES.map(localShadeOf)).size).toBe(BUNDLED_BODY_CODES.length);
  });

  it('서버 그림이 있으면 서버 조명 색(tint)', async () => {
    await act(async () => applyAvatarCatalog({ ...base, pallolos: [yellow] }));
    expect(await lidOf('yellow')).toBe('#E0D121');
  });

  it('서버 몸 그림을 못 불러오면 몸과 눈꺼풀이 함께 앱 그림 쪽으로 — 몸은 코랄 앱 그림인데 눈꺼풀만 서버 색이지 않게', async () => {
    const broken = 'https://cdn/body-coral-broken.png';
    await act(async () => applyAvatarCatalog({ ...base, pallolos: [{ ...yellow, code: 'coral', tint: '#E0603F', isDefault: false, imageUrl: broken }] }));
    expect(await lidOf('coral')).toBe('#E0603F');
    const server = mockDrawn.find((p) => typeof p.source === 'object' && p.source.uri === broken);
    await act(async () => server?.onError?.());
    expect(mockLids.at(-1)).toBe('#FF7251');
  });
});
