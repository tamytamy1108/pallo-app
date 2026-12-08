/**
 * 큰 교재 데이터는 쓸 때 불러와요 (2026-12-08 · 앱 켜기가 느려서 · 켤 때 실행 코드 8.6MB → 4.4MB).
 * 홈 · 라이브러리 · 진도 동기화가 앱을 켤 때 거쳐 가는 파일들을 불러오기만 해서는 큰 데이터가 실행되면 안 돼요.
 * 누가 맨 위에 `import { SCENE_CONTENT } …` 를 다시 쓰면 화면은 그대로라 다른 테스트로는 못 잡아서 여기서 잡아요.
 */
const loaded: string[] = [];
const JA_FILES = ['lv0', 'lv05', 'lv1a', 'lv1b', 'lv2a', 'lv2b', 'lv34'];
const watch = (name: string, path: string) =>
  jest.doMock(path, () => {
    loaded.push(name);
    return jest.requireActual(path);
  });

test('켤 때 거쳐 가는 파일을 불러오기만 해서는 큰 데이터를 실행하지 않고, 처음 쓸 때 불러와요', () => {
  jest.isolateModules(() => {
    watch('situation-content', '@/data/situation-content');
    // 일본어 과 파일 일곱 개 다 (하나만 다시 바로 불러와도 잡히게)
    for (const f of JA_FILES) watch(`ja-${f}`, `@/data/ja/${f}`);
    watch('scene-yomi', '@/data/ja/scene-yomi');
    watch('gloss-json', '@/data/scenes/ja-gloss-scenes.json');
    const { JA_LEVELS } = jest.requireActual<typeof import('@/data/ja/levels')>('@/data/ja/levels');
    jest.requireActual('@/data/library');
    jest.requireActual('@/data/situation');
    const { staffLookOf } = jest.requireActual<typeof import('@/data/staff-looks')>('@/data/staff-looks');
    const { autoRuby } = jest.requireActual<typeof import('@/data/ja/furigana')>('@/data/ja/furigana');
    const { glossOf } = jest.requireActual<typeof import('@/data/scenes/ja-gloss')>('@/data/scenes/ja-gloss');
    jest.requireActual('@/api/learn');

    // 책장 틀(이름 · 레벨 코드)은 바로 쓰고, 콘텐츠는 아직
    expect(JA_LEVELS[0].lab).toBe('Lv.0/0.5');
    expect(loaded).toEqual([]);

    // 처음 쓸 때 불러와요
    expect(JA_LEVELS[0].lessons.length).toBeGreaterThan(0);
    expect(loaded).toEqual(expect.arrayContaining(JA_FILES.map((f) => `ja-${f}`)));
    expect(staffLookOf('없는 사람', '없는 직업')).toBeUndefined();
    expect(loaded).toContain('situation-content');
    expect(autoRuby('旅行')).toContain('《');
    expect(loaded).toContain('scene-yomi');
    glossOf('없는 문장');
    expect(loaded).toContain('gloss-json');
  });
});
