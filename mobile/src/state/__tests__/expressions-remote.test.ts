/**
 * 내 표현함 서버 잇기 (state/expressions · connectExpressionRemote) — 실서버에서 저장 버튼이 누르자마자 바뀌고, 서버로 보내고,
 * 실패하면 되돌리는지. 빠른 저장 → 빼기는 앞 요청이 끝난 뒤 서버 id 로 빼는지. 서버 목록으로 갈아 끼울 때 보내는 중인 표현은 그대로인지.
 * 실서버 경로(PUT · DELETE /me/expressions)는 백엔드 시나리오 테스트가 맡아요. 실행: npm test
 */
import { connectExpressionRemote, getSavedExpressions, replaceExpressions, toggleExpression, type ExpressionRemote, type SavedExpression } from '@/state/expressions';

// 가짜 서버 모드에서 이은 경우만 봐요 (실서버 모드의 '받기 전' · 로그아웃은 expressions-real.test)
jest.mock('@/api/config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

const card = (id: string, en: string): SavedExpression => ({ id, en, ko: '뜻', source: '카페 · 주문 바꾸기', savedAt: 0, from: 'trip' });

/** 손으로 끝내는 가짜 서버 — 보낸 요청을 차례로 남기고, 끝낼 때까지 기다려요 */
function fakeRemote() {
  const calls: string[] = [];
  const pending: { resolve: () => void; reject: (e: unknown) => void }[] = [];
  let next = 100;
  const wait = () => new Promise<void>((resolve, reject) => pending.push({ resolve, reject }));
  const failed = jest.fn();
  const settled = jest.fn();
  const r: ExpressionRemote = {
    save: async (e) => {
      calls.push(`save ${e.en}`);
      await wait();
      return card(String(next++), e.en);
    },
    remove: async (id) => {
      calls.push(`remove ${id}`);
      await wait();
    },
    settled,
    failed,
  };
  const flush = () => new Promise<void>((res) => setTimeout(res, 0));
  return { r, calls, pending, failed, settled, flush };
}

let disconnect: () => void = () => {};
afterEach(() => disconnect());

beforeEach(() => replaceExpressions([]));

describe('실서버에 이었을 때', () => {
  it('저장하면 바로 보이고, 서버가 답하면 서버 id 로 바뀌어요', async () => {
    const f = fakeRemote();
    disconnect = connectExpressionRemote(f.r);
    expect(toggleExpression({ en: 'A', ko: '뜻', source: '카페' })).toBe(true);
    expect(getSavedExpressions().map((x) => x.en)).toEqual(['A']);
    await f.flush();
    expect(f.calls).toEqual(['save A']);
    f.pending.shift()!.resolve();
    await f.flush();
    expect(getSavedExpressions()[0].id).toBe('100');
    expect(f.settled).toHaveBeenCalledTimes(1);
  });

  it('저장이 실패하면 빠지고 알려요', async () => {
    const f = fakeRemote();
    disconnect = connectExpressionRemote(f.r);
    toggleExpression({ en: 'A', ko: '뜻', source: '카페' });
    await f.flush();
    f.pending.shift()!.reject(new Error('x'));
    await f.flush();
    expect(getSavedExpressions()).toEqual([]);
    expect(f.failed).toHaveBeenCalledWith(expect.any(Error), true);
  });

  it('저장 → 빼기를 빨리 누르면 저장이 끝난 뒤 그 서버 id 로 빼요', async () => {
    const f = fakeRemote();
    disconnect = connectExpressionRemote(f.r);
    toggleExpression({ en: 'A', ko: '뜻', source: '카페' });
    expect(toggleExpression({ en: 'A', ko: '뜻', source: '카페' })).toBe(false);
    expect(getSavedExpressions()).toEqual([]);
    await f.flush();
    expect(f.calls).toEqual(['save A']);
    f.pending.shift()!.resolve();
    await f.flush();
    expect(f.calls).toEqual(['save A', 'remove 100']);
    f.pending.shift()!.resolve();
    await f.flush();
    expect(getSavedExpressions()).toEqual([]);
  });

  it('서버 표현을 빼다 실패하면 원래 자리로 돌아와요', async () => {
    const f = fakeRemote();
    disconnect = connectExpressionRemote(f.r);
    replaceExpressions([card('1', 'A'), card('2', 'B')]);
    toggleExpression({ en: 'A', ko: '뜻', source: '카페' });
    await f.flush();
    expect(f.calls).toEqual(['remove 1']);
    f.pending.shift()!.reject(new Error('x'));
    await f.flush();
    expect(getSavedExpressions().map((x) => x.id)).toEqual(['1', '2']);
    expect(f.failed).toHaveBeenCalledWith(expect.any(Error), false);
  });

  it('서버에 없는 기기 표현(예시)을 빼면 서버로 보내지 않아요', async () => {
    const f = fakeRemote();
    replaceExpressions([card('1', 'A')]);
    disconnect = connectExpressionRemote(f.r);
    // 서버 목록 밖에서 기기에만 생긴 카드: 이은 적 없이 저장
    disconnect();
    toggleExpression({ en: 'Local', ko: '', source: '' });
    disconnect = connectExpressionRemote(f.r);
    toggleExpression({ en: 'Local', ko: '', source: '' });
    await f.flush();
    expect(f.calls).toEqual([]);
    expect(getSavedExpressions().map((x) => x.en)).toEqual(['A']);
  });

  it('서버 목록으로 갈아 끼울 때 보내는 중인 표현은 누른 값 그대로예요', async () => {
    const f = fakeRemote();
    disconnect = connectExpressionRemote(f.r);
    toggleExpression({ en: 'New', ko: '', source: '' });
    replaceExpressions([card('1', 'A')]);
    expect(getSavedExpressions().map((x) => x.en)).toEqual(['New', 'A']);
    await f.flush();
    f.pending.shift()!.resolve();
    await f.flush();
    replaceExpressions([card('100', 'New'), card('1', 'A')]);
    expect(getSavedExpressions().map((x) => x.id)).toEqual(['100', '1']);
  });
});

describe('잇지 않았을 때 (가짜 서버 · 로그인 전)', () => {
  it('지금처럼 기기에만 남아요', () => {
    expect(toggleExpression({ en: 'A', ko: '', source: '' })).toBe(true);
    expect(getSavedExpressions().map((x) => x.en)).toEqual(['A']);
    expect(toggleExpression({ en: 'A', ko: '', source: '' })).toBe(false);
    expect(getSavedExpressions()).toEqual([]);
  });
});
