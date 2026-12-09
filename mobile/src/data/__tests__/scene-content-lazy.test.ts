/**
 * 장면 콘텐츠를 맵 하나씩 불러와요 (data/scene-content · 2026-12-09).
 * - 맵별로 나눠도 내용은 예전 한 덩어리 표와 똑같아요 (장면 파일을 한꺼번에 불러 예전 방식으로 만든 표와 비교)
 * - 장면 하나를 열면 그 맵 파일만 실행돼요 · 단계 화면이 쓰는 levelWords(scene-levels)는 장면 파일을 하나도 안 불러요
 */
import { getMaps } from '@/data/maps';
import type { SceneContent, SceneLevels } from '@/data/scene-levels';

type Scenes = Record<string, SceneContent>;
type Levels = Record<string, SceneLevels>;

/** 예전 situation-content 처럼 모든 장면 파일을 한꺼번에 불러 만든 표 */
function oldEagerTable(): Scenes {
  const all: Scenes = {
    ...require('@/data/scenes/base-travel').BASE_TRAVEL_SCENES,
    ...require('@/data/scenes/base-biz').BASE_BIZ_SCENES,
    ...require('@/data/scenes/base-cafe').BASE_CAFE_SCENES,
    ...require('@/data/scenes/travel-a').TRAVEL_A_SCENES,
    ...require('@/data/scenes/travel-b').TRAVEL_B_SCENES,
    ...require('@/data/scenes/biz').BIZ_SCENES,
    ...require('@/data/scenes/biz-b').BIZ_B_SCENES,
    ...require('@/data/scenes/cafe').CAFE_SCENES,
    ...require('@/data/scenes/cafe-b').CAFE_B_SCENES,
    ...require('@/data/scenes/campus-a').CAMPUS_A_SCENES,
    ...require('@/data/scenes/campus-b').CAMPUS_B_SCENES,
    ...require('@/data/scenes/campus-c').CAMPUS_C_SCENES,
    ...require('@/data/scenes/ja-travel-a').JA_TRAVEL_A_SCENES,
    ...require('@/data/scenes/ja-travel-b').JA_TRAVEL_B_SCENES,
    ...require('@/data/scenes/ja-biz').JA_BIZ_SCENES,
    ...require('@/data/scenes/ja-biz-b').JA_BIZ_B_SCENES,
    ...require('@/data/scenes/ja-cafe').JA_CAFE_SCENES,
    ...require('@/data/scenes/ja-cafe-b').JA_CAFE_B_SCENES,
    ...require('@/data/scenes/ja-campus').JA_CAMPUS_SCENES,
    ...require('@/data/scenes/ja-campus-b').JA_CAMPUS_B_SCENES,
  };
  const lvs: Levels = {
    ...require('@/data/scenes-lv/travel').TRAVEL_LV,
    ...require('@/data/scenes-lv/biz').BIZ_LV,
    ...require('@/data/scenes-lv/cafe').CAFE_LV,
    ...require('@/data/scenes-lv/campus').CAMPUS_LV,
    ...require('@/data/scenes-lv/ja-travel').JA_TRAVEL_LV,
    ...require('@/data/scenes-lv/ja-biz').JA_BIZ_LV,
    ...require('@/data/scenes-lv/ja-cafe').JA_CAFE_LV,
    ...require('@/data/scenes-lv/ja-campus').JA_CAMPUS_LV,
  };
  return Object.fromEntries(Object.entries(all).map(([id, c]) => [id, lvs[id] ? { ...c, lvs: lvs[id] } : c]));
}

describe('맵별로 나눠도 장면 콘텐츠는 그대로', () => {
  const old = oldEagerTable();
  const { sceneContent } = jest.requireActual<typeof import('@/data/scene-content')>('@/data/scene-content');
  const { SCENE_CONTENT } = jest.requireActual<typeof import('@/data/situation-content')>('@/data/situation-content');

  it('장면 64개 · 예전과 같은 순서 (SCENE_CONTENT)', () => {
    expect(Object.keys(old)).toHaveLength(64);
    expect(Object.keys(SCENE_CONTENT)).toEqual(Object.keys(old));
    expect(SCENE_CONTENT).toEqual(old);
  });

  it.each(Object.keys(old))('%s: sceneContent(id) = 예전 표', (id) => {
    expect(sceneContent(id)).toEqual(old[id]);
  });

  it('맵 데이터의 장면 줄마다 콘텐츠가 있고, 없는 id 는 undefined', () => {
    const ids = getMaps().flatMap((m) => m.scenes.flatMap((s) => (s.contentId ? [s.contentId] : [])));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(sceneContent(id)).toBeDefined();
    expect(sceneContent('travel-99')).toBeUndefined();
    expect(sceneContent('없는맵-1')).toBeUndefined();
  });
});

describe('장면 하나는 그 맵 파일만 실행해요', () => {
  const FILES = ['base-travel', 'base-biz', 'base-cafe', 'travel-a', 'travel-b', 'biz', 'biz-b', 'cafe', 'cafe-b', 'campus-a', 'campus-b', 'campus-c', 'ja-travel-a', 'ja-travel-b', 'ja-biz', 'ja-biz-b', 'ja-cafe', 'ja-cafe-b', 'ja-campus', 'ja-campus-b'];
  const LV = ['travel', 'biz', 'cafe', 'campus', 'ja-travel', 'ja-biz', 'ja-cafe', 'ja-campus'];

  function watched(run: (loaded: string[]) => void) {
    const loaded: string[] = [];
    jest.isolateModules(() => {
      const watch = (name: string, path: string) =>
        jest.doMock(path, () => {
          loaded.push(name);
          return jest.requireActual(path);
        });
      for (const f of FILES) watch(f, `@/data/scenes/${f}`);
      for (const f of LV) watch(`lv:${f}`, `@/data/scenes-lv/${f}`);
      watch('situation-content', '@/data/situation-content');
      run(loaded);
    });
  }

  it('levelWords · 장면 타입(scene-levels)은 장면 파일을 하나도 안 불러요', () => {
    watched((loaded) => {
      const { levelWords } = jest.requireActual<typeof import('@/data/scene-levels')>('@/data/scene-levels');
      expect(typeof levelWords).toBe('function');
      jest.requireActual('@/data/scene-content');
      expect(loaded).toEqual([]);
    });
  });

  it("sceneContent('travel-1') → travel 맵 파일 셋 + 난이도 파일만", () => {
    watched((loaded) => {
      const { sceneContent } = jest.requireActual<typeof import('@/data/scene-content')>('@/data/scene-content');
      expect(sceneContent('travel-1')?.flow.who).toBeTruthy();
      expect([...loaded].sort()).toEqual(['base-travel', 'lv:travel', 'travel-a', 'travel-b']);
      sceneContent('travel-8');
      expect(loaded).toHaveLength(4);
      sceneContent('ja-cafe-2');
      expect([...loaded].sort()).toEqual(['base-travel', 'ja-cafe', 'ja-cafe-b', 'lv:ja-cafe', 'lv:travel', 'travel-a', 'travel-b']);
    });
  });

  it('리스닝 룸 · 장면 API 도 그 맵만 (situation-content 전체 표는 안 불러요)', async () => {
    let fetchSceneContent!: typeof import('@/api/learn').fetchSceneContent;
    let loaded!: string[];
    watched((l) => {
      loaded = l;
      jest.doMock('@/api/config', () => ({ apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 } }));
      ({ fetchSceneContent } = jest.requireActual<typeof import('@/api/learn')>('@/api/learn'));
      const { localSceneListenItems } = jest.requireActual<typeof import('@/data/situation')>('@/data/situation');
      const items = localSceneListenItems({ no: 1, title: '카페', sub: '', icon: '', contentId: 'cafe-1' } as never, 2);
      expect(items.length).toBeGreaterThan(0);
    });
    const c = await fetchSceneContent('cafe-2');
    expect(c.flow).toBeDefined();
    expect([...loaded].sort()).toEqual(['base-cafe', 'cafe', 'cafe-b', 'lv:cafe']);
  });

  it('직원 꾸밈: 연 맵에 있는 직원은 전체 표 없이 찾고, 전체 표로 찾은 것과 같아요', () => {
    watched((loaded) => {
      const { sceneContent } = jest.requireActual<typeof import('@/data/scene-content')>('@/data/scene-content');
      const { staffLookOf, STAFF_LOOKS } = jest.requireActual<typeof import('@/data/staff-looks')>('@/data/staff-looks');
      const f = sceneContent('biz-5')!.flow;
      // biz-2 · biz-5 는 같은 직원(이름 · 직업) — 전체 표처럼 뒤의 것
      expect(staffLookOf(f.who, f.role)).toBe(STAFF_LOOKS['biz-5']);
      expect(loaded).not.toContain('situation-content');
      expect(loaded.some((x) => x.startsWith('ja-') || x === 'base-travel')).toBe(false);
    });
  });
});
