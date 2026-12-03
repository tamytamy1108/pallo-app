/**
 * 마이 › 내 활동 바꾸기 (api/my-activity.ts) — 가짜 서버가 모임 찜 · 표현 빼기 · 되돌리기를 기기 상태로 똑같이 하는지.
 * 실서버 경로(PUT · DELETE /{clubs|hangouts|events}/{id}/save · DELETE · POST /me/expressions)는 백엔드 시나리오 테스트가 맡아요.
 */
import { getMeetStore } from '@/components/meet/meet-store';
import { getSavedExpressions } from '@/state/expressions';

import { setMockOptions } from '../mock';
import { EXPRESSION_MAX_LENGTH, expressionSaveBody, fetchMyExpressions, fetchMyMeets, removeMyExpression, restoreMyExpression, saveMyExpression, setMeetSaved } from '../my-activity';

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

describe('학습 화면 저장 (가짜 서버 · POST /me/expressions, 첨삭 요청 id 없이)', () => {
  it('기기 표현함 맨 위에 나온 곳과 함께 들어가고, 같은 표현을 두 번 보내도 한 장이에요', async () => {
    const before = getSavedExpressions().length;
    const body = expressionSaveBody({ en: 'Can I get it to go?', ko: '포장해 주세요', source: '리스닝 룸 · 카페' });
    expect(body).toEqual({ expression: 'Can I get it to go?', meaning: '포장해 주세요', fixedSentence: null, sourceKind: 'LISTENING', sourceTitle: '리스닝 룸 · 카페' });

    const saved = await saveMyExpression(body);
    const again = await saveMyExpression(body);
    expect(again.id).toBe(saved.id);
    expect(saved).toMatchObject({ example: 'Can I get it to go?', sourceKind: 'LISTENING', sourceTitle: '리스닝 룸 · 카페' });
    expect(getSavedExpressions()[0].en).toBe('Can I get it to go?');
    expect((await fetchMyExpressions()).totalCount).toBe(before + 1);
  });

  it('표현이 500자를 넘으면 보내지 않고 400 오류로 끝나요 — 표현함은 그대로', async () => {
    const before = getSavedExpressions().length;
    const body = expressionSaveBody({ en: 'a'.repeat(EXPRESSION_MAX_LENGTH + 1), ko: '', source: '프리토킹' });
    await expect(saveMyExpression(body)).rejects.toMatchObject({ status: 400, code: 'too_long' });
    expect(getSavedExpressions().length).toBe(before);
  });
});
