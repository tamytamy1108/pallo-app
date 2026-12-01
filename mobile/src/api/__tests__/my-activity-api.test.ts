/**
 * 마이 › 내 활동 바꾸기 (api/my-activity.ts) — 가짜 서버가 모임 찜 · 표현 빼기 · 되돌리기를 기기 상태로 똑같이 하는지.
 * 실서버 경로(PUT · DELETE /{clubs|hangouts|events}/{id}/save · DELETE · POST /me/expressions)는 백엔드 시나리오 테스트가 맡아요.
 */
import { getMeetStore } from '@/components/meet/meet-store';
import { getSavedExpressions } from '@/state/expressions';

import { setMockOptions } from '../mock';
import { fetchMyExpressions, fetchMyMeets, removeMyExpression, restoreMyExpression, setMeetSaved } from '../my-activity';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

describe('모임 찜 (가짜 서버)', () => {
  it('찜하면 찜한 모임에 들어가고, 두 번 찜해도 그대로 · 두 번 취소해도 빠진 채예요', async () => {
    const id = 'e1';
    await setMeetSaved('EVENT', id, true);
    await setMeetSaved('EVENT', id, true);
    expect(getMeetStore().saved[id]).toBe(true);
    expect((await fetchMyMeets('SAVED')).events.map((e) => e.id)).toContain(id);

    await setMeetSaved('EVENT', id, false);
    await setMeetSaved('EVENT', id, false);
    expect(!!getMeetStore().saved[id]).toBe(false);
    expect((await fetchMyMeets('SAVED')).events.map((e) => e.id)).not.toContain(id);
  });

  it('서버가 실패하면 기기 찜은 그대로예요', async () => {
    setMockOptions({ fail: ['meetSave'] });
    await expect(setMeetSaved('EVENT', 'e2', true)).rejects.toMatchObject({ code: 'mock_fail' });
    expect(!!getMeetStore().saved.e2).toBe(false);
  });
});

describe('내 표현함 빼기 · 되돌리기 (가짜 서버)', () => {
  it('빼면 목록에서 빠지고, 되돌리면 원래 자리로 돌아와요 — 없는 id 를 빼도 그대로 끝나요', async () => {
    const before = getSavedExpressions();
    const card = before[1];
    await removeMyExpression(card.id);
    await removeMyExpression(card.id);
    await removeMyExpression('no-such-id');
    expect(getSavedExpressions().some((x) => x.id === card.id)).toBe(false);
    expect((await fetchMyExpressions()).totalCount).toBe(before.length - 1);

    const restored = await restoreMyExpression({ correctionRequestId: '', expression: card.en }, { card, at: 1 });
    expect(restored.id).toBe(card.id);
    expect(getSavedExpressions()[1].id).toBe(card.id);
    expect((await fetchMyExpressions()).totalCount).toBe(before.length);
  });
});
