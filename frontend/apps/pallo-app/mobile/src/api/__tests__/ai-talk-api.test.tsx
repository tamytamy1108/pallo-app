/**
 * 레슨 AI 프리토킹 (api/ai-talk 가짜 서버 · use-ai-talk) — 한 과 하루 3번, 약한 답 다시 묻기, 끝나면 교정,
 * 대답이 실패하면 보낸 말풍선을 빼고 실패로 끝나요.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { fetchAiTalkQuota, replyAiTalk, startAiTalk, type AiTalkBook, type AiTalkStartBody } from '../ai-talk';
import { setMockOptions } from '../mock';
import { useAiTalk } from '../use-ai-talk';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

let lessonNo = 0;
/** 테스트마다 다른 과 (가짜 서버 횟수는 과마다 세요) — 대본은 Lv.1 1과 것을 쓰도록 lessonId 만 바꿔요 */
const BOOK: AiTalkBook = { textbookId: '00000000-0000-0000-0000-000000000001', setNumber: 1 };
const body = (lessonId = `1-1`, book: AiTalkBook | null = BOOK): AiTalkStartBody => ({ book, lessonId, partner: 'Lily', language: 'EN', sampleQuestions: ['What do you want in a good hotel room?'], patterns: ["I'd like to"] });

describe('AI 프리토킹 API (가짜 서버)', () => {
  it('한 과에서 하루 3번까지 시작하고, 4번째는 409 예요 (다른 과는 따로 세요)', async () => {
    const id = `90-${++lessonNo}`;
    expect(await fetchAiTalkQuota(id, BOOK)).toEqual({ limit: 3, used: 0, remaining: 3, ready: true });
    await startAiTalk(body(id));
    await startAiTalk(body(id));
    const third = await startAiTalk(body(id));
    expect(third.quota).toEqual({ limit: 3, used: 3, remaining: 0, ready: true });
    await expect(startAiTalk(body(id))).rejects.toMatchObject({ status: 409 });
    expect((await fetchAiTalkQuota(`90-${++lessonNo}`, BOOK)).remaining).toBe(3);
  });

  it('교재 세트가 연결되지 않은 과(대본도 없음)는 준비 중이라 시작하면 409, 횟수는 그대로예요', async () => {
    const id = `90-${++lessonNo}`;
    expect(await fetchAiTalkQuota(id, null)).toMatchObject({ ready: false, used: 0 });
    await expect(startAiTalk(body(id, null))).rejects.toMatchObject({ status: 409 });
    expect((await fetchAiTalkQuota(id, BOOK)).used).toBe(0);
  });

  it('약한 답은 한 번 다시 묻고, 3번 넘어가면 끝나 교정을 줘요', async () => {
    const s = await startAiTalk(body('1-1'));
    expect(s.partner.text).toBe('What do you want in a good hotel room?');
    expect(s.partner.examples).toHaveLength(2);

    const weak = await replyAiTalk({ id: s.id, text: 'bed' });
    expect(weak).toMatchObject({ grade: 'WEAK', retry: true, answeredTurns: 0, finished: false });

    await replyAiTalk({ id: s.id, text: "I'd like to have a big window." });
    await replyAiTalk({ id: s.id, text: 'I like an ocean view at night.' });
    const last = await replyAiTalk({ id: s.id, text: 'Yes, I ordered pizza but I got pasta.' });
    expect(last).toMatchObject({ finished: true, answeredTurns: 3 });
    expect(last.corrections.map((c) => c.answer)).toEqual(["I'd like to have a big window.", 'I like an ocean view at night.', 'Yes, I ordered pizza but I got pasta.']);
    await expect(replyAiTalk({ id: s.id, text: 'More?' })).rejects.toMatchObject({ status: 409 });
  });

  it('장난 글자 · 웃음은 길어도 약한 답 · 가짜 서버도 틀린 철자를 고쳐 줘요 (2026-12-04)', async () => {
    // 1-1 은 다른 테스트가 하루 3번을 다 써요 — 대본이 있는 다른 과로
    const s = await startAiTalk(body('1-2'));
    expect(await replyAiTalk({ id: s.id, text: 'ejfhajhdjk sdkfjh qwlekj' })).toMatchObject({ grade: 'WEAK', retry: true });
    await replyAiTalk({ id: s.id, text: 'I wnat a big room' });
    await replyAiTalk({ id: s.id, text: 'I like an ocean view at night.' });
    // 약한 답은 질문마다 한 번 다시 묻고, 두 번째엔 넘어가요
    expect(await replyAiTalk({ id: s.id, text: 'hahahaha hahaha hahaha' })).toMatchObject({ grade: 'WEAK', retry: true });
    const last = await replyAiTalk({ id: s.id, text: 'hahahaha hahaha hahaha' });
    expect(last).toMatchObject({ grade: 'WEAK', finished: true });
    expect(last.corrections[0]).toMatchObject({ answer: 'I wnat a big room', corrected: 'I want a big room' });
    // 알아볼 수 없는 답은 고치지 않아요 (끝 화면 자연스럽게 말하기가 예시 답을 보여 줘요)
    expect(last.corrections[2].corrected).toBe('hahahaha hahaha hahaha');
  });
});

describe('useAiTalk', () => {
  let queryClient: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  });

  it('시작하면 첫 질문이 대화에 들어가고 오늘 횟수가 바로 줄어요', async () => {
    const id = `91-${++lessonNo}`;
    const hook = await renderHook(() => useAiTalk({ ...body(id), sampleQuestions: ['Q?'] }), { wrapper });
    await waitFor(() => expect(hook.result.current.quota.data?.remaining).toBe(3));

    await act(async () => hook.result.current.start());
    await waitFor(() => expect(hook.result.current.started).toBe(true));
    expect(hook.result.current.log).toEqual([{ who: 1, en: 'Q?', ko: undefined }]);
    expect(hook.result.current.quota.data?.remaining).toBe(2);
  });

  it('대답이 실패하면 보낸 말풍선을 빼고 실패로 끝나요 — 다시 보내면 이어져요', async () => {
    const hook = await renderHook(() => useAiTalk(body(`1-1`)), { wrapper });
    await act(async () => hook.result.current.start());
    await waitFor(() => expect(hook.result.current.started).toBe(true));

    setMockOptions({ fail: ['aiTalkReply'] });
    await act(async () => {
      await expect(hook.result.current.send("I'd like to have a big window.")).rejects.toMatchObject({ code: 'mock_fail' });
    });
    expect(hook.result.current.log).toHaveLength(1);

    setMockOptions({ fail: [] });
    await act(async () => hook.result.current.send("I'd like to have a big window."));
    const log = hook.result.current.log;
    expect(log[1]).toEqual({ who: 0, en: "I'd like to have a big window.", retry: false });
    expect(log[log.length - 1]).toMatchObject({ who: 1, en: 'Nice! What kind of view do you like?' });
    expect(hook.result.current.answered).toBe(1);
  });

  it('3번 넘어가면 끝나고, 끝 화면 타임라인 · 마무리 인사가 생겨요', async () => {
    const hook = await renderHook(() => useAiTalk(body(`1-1`)), { wrapper });
    await act(async () => hook.result.current.start());
    await waitFor(() => expect(hook.result.current.started).toBe(true));
    for (const t of ["I'd like to have a big window.", 'I like an ocean view at night.', 'Yes, I ordered pizza but I got pasta.'])
      await act(async () => hook.result.current.send(t));

    expect(hook.result.current.finished).toBe(true);
    expect(hook.result.current.closing).toBeTruthy();
    expect(hook.result.current.timeline.map((x) => x.q)).toEqual(['What do you want in a good hotel room?', 'Nice! What kind of view do you like?', 'Have you ever received the wrong food or package?']);
    expect(hook.result.current.examples).toEqual([]);
  });
});
