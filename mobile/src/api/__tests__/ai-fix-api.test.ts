/**
 * AI 교정 (api/ai.ts aiFix) — byAi: AI 가 문장 전체를 읽고 낸 판단인지 · 규칙 교정은 fallback(화면이 규칙으로 고친 판)에서 (2026-12-09)
 */
import { aiFix } from '../ai';
import { http } from '../client';
import { apiConfig } from '../config';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('../client', () => ({ http: { post: jest.fn() } }));
const post = http.post as jest.Mock;
const cfg = apiConfig as { useMock: boolean };

afterEach(() => {
  post.mockReset();
  cfg.useMock = false;
});

describe('aiFix · byAi', () => {
  it('서버가 답하면 byAi true · 고칠 게 없다는 답도 그대로 · fallback 은 서버로 안 보내요', async () => {
    post.mockResolvedValue({ kind: 'fix', fixed: 'I like it.', why: [] });
    const r = await aiFix({ kind: 'fix', text: 'I like it.', question: 'Do you like it?', fallback: 'I like it!' });
    expect(r).toEqual({ kind: 'fix', fixed: 'I like it.', why: [], byAi: true });
    expect(post.mock.calls[0][1]).toEqual({ kind: 'fix', text: 'I like it.', question: 'Do you like it?' });
  });
  it('서버가 실패하면 byAi false · 규칙 교정은 fallback 에서 시작해요', async () => {
    post.mockRejectedValue(new Error('503'));
    const r = await aiFix({ kind: 'fix', text: 'i dont like it', fallback: "i don't like it" });
    expect(r.byAi).toBe(false);
    expect(r.fixed).toBe("I don't like it");
  });
  it('가짜 서버도 byAi false (규칙 교정)', async () => {
    cfg.useMock = true;
    const r = await aiFix({ kind: 'fix', text: 'i like it' });
    expect(r.byAi).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });
});
