/**
 * 마이 '이어서 공부하기' · 알림 '나도 이어서 하기'가 갈 곳 (2026-12-09 사용자: 마지막으로 공부한 곳이 상황 맵이라면 상황 맵이 보이게).
 * 스터디 맵 과(마지막으로 연 단계)와 상황 맵 퀘스트(마지막으로 열거나 끝낸 퀘스트 단계) 중 더 늦게 한 쪽 · 커밍순 과는 빼요.
 */
const saved = (d: unknown) => JSON.stringify({ v: 1, d });

/** 기기에 이 진도가 남아 있는 채로 앱을 켠 것처럼 progress 를 새로 불러와요 */
function loadWith(progress: Record<string, unknown>) {
  jest.resetModules();
  jest.doMock('@/lib/device-storage', () => ({
    ...jest.requireActual('@/lib/device-storage'),
    readRaw: (key: string) => (key === 'progress' ? saved({ done: {}, pos: {}, posOf: {}, best: {}, last: null, ...progress }) : null),
  }));
  return jest.requireActual<typeof import('@/state/progress')>('@/state/progress');
}

afterEach(() => {
  jest.dontMock('@/lib/device-storage');
  jest.restoreAllMocks();
});

/** 2026-12-09 10시 m분 */
const at = (m: number) => new Date(2026, 11, 9, 10, m).getTime();
/** Lv.1 과 단계를 m분에 열었어요 */
const lv1 = (unit: number, step: string, m: number) => ({ lv: 1, unit, step, at: at(m) });
const allOpen = () => true;

describe('lastStudyPlace — 마지막으로 공부한 곳', () => {
  it('퀘스트 단계를 더 늦게 끝냈으면 그 상황 맵', () => {
    const p = loadWith({ done: { '1:1:pat': at(1), 'cafe:2:mis': at(5) }, last: lv1(1, 'pat', 0) });
    expect(p.lastStudyPlace(allOpen)).toEqual({ kind: 'quest', map: 'cafe' });
  });

  it('과 단계를 더 늦게 열었으면 그 단계 — 멈춘 곳이 있으면 이어서', () => {
    const p = loadWith({ done: { 'cafe:2:mis': at(1) }, pos: { '1:3:dlg': 2 }, last: lv1(3, 'dlg', 4) });
    expect(p.lastStudyPlace(allOpen)).toEqual({ kind: 'lesson', lv: 1, unit: 3, step: 'dlg', resume: true });
  });

  it('퀘스트 단계를 열기만 해도(아직 못 끝냄) 그때가 더 늦으면 상황 맵', () => {
    const p = loadWith({ done: { '1:1:pat': at(1) }, last: lv1(1, 'pat', 2), lastQuest: { map: 'travel', at: at(3) } });
    expect(p.lastStudyPlace(allOpen)).toEqual({ kind: 'quest', map: 'travel' });
  });

  it('setLastQuest: 퀘스트 단계를 여는 순간이 남아요', () => {
    const p = loadWith({ done: { 'cafe:1:mis': at(1) }, last: lv1(1, 'pat', 5) });
    expect(p.lastStudyPlace(allOpen)).toMatchObject({ kind: 'lesson', unit: 1, step: 'pat' });
    jest.spyOn(Date, 'now').mockReturnValue(at(9));
    p.setLastQuest('ja-travel');
    expect(p.lastStudyPlace(allOpen)).toEqual({ kind: 'quest', map: 'ja-travel' });
  });

  it('중급 · 고급(@난이도) 퀘스트 키도 맵을 읽고, 도장 · 레벨 테스트 키는 퀘스트로 치지 않아요', () => {
    const p = loadWith({ done: { 'scene:cafe-1': at(9), 'skiptest:1:2:0': at(9), 'ja-travel:2:exq@3': at(3), 'travel:1:mis': at(2) } });
    expect(p.lastStudyPlace(allOpen)).toEqual({ kind: 'quest', map: 'ja-travel' });
  });

  it('커밍순 과는 빼요 — 퀘스트가 더 예전이어도 퀘스트, 퀘스트도 없으면 null', () => {
    const shut = () => false;
    const withQuest = loadWith({ done: { 'cafe:2:mis': at(1) }, last: lv1(1, 'pat', 5) });
    expect(withQuest.lastStudyPlace(shut)).toEqual({ kind: 'quest', map: 'cafe' });
    const lessonOnly = loadWith({ done: { '1:1:pat': at(1) }, last: lv1(1, 'pat', 5) });
    expect(lessonOnly.lastStudyPlace(shut)).toBeNull();
  });

  it('가짜 서버의 예시 자리(기록이 없을 때)보다 연 퀘스트가 이겨요', () => {
    const p = loadWith({ lastQuest: { map: 'biz', at: at(1) } });
    expect(p.lastStudyPlace(allOpen)).toEqual({ kind: 'quest', map: 'biz' });
  });
});
