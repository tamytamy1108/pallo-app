/**
 * AI 코너 공통 규칙 (lib/ai-coach): 바른 문장 · 자연스럽게 말하기 · 같은 예시 다시 안 보여 주기 (영어 · 일본어 · 사용자 요청 2026-12-07)
 */
import { coach, pickNatural, plainOf, samePlain } from '../ai-coach';

jest.mock('@/api/ai', () => ({
  aiFix: jest.fn(),
  aiBetter: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const api = require('@/api/ai') as { aiFix: jest.Mock; aiBetter: jest.Mock };

describe('plainOf · samePlain', () => {
  test('영어: 대소문자 · 끝 문장부호만 달라도 같은 문장', () => {
    expect(samePlain('i want a window seat', 'I want a window seat.')).toBe(true);
    expect(samePlain('I want a window seat', 'I want an aisle seat')).toBe(false);
  });
  test('일본어: 낱말 사이 띄어쓰기 · 구두점은 빼고 봐요', () => {
    expect(plainOf('東京に 五日間 滞在します。')).toBe(plainOf('東京に五日間滞在します'));
    expect(samePlain('かんこうです。', 'かんこう です')).toBe(true);
  });
});

describe('pickNatural', () => {
  test('이미 보여 준 문장 · 내 답 · 바른 문장과 같은 문장은 건너뛰고, 고른 건 적어 둬요', () => {
    const shown = new Set<string>();
    expect(pickNatural(['Can I have a window seat?', "I'd like a window seat."], shown, ['can i have a window seat'])).toBe("I'd like a window seat.");
    // 같은 후보로 다시 고르면 이미 보여 준 문장이라 없어요
    expect(pickNatural(["I'd like a window seat."], shown)).toBeNull();
  });
});

describe('coach', () => {
  beforeEach(() => {
    api.aiFix.mockReset();
    api.aiBetter.mockReset();
  });
  test('고친 게 있으면 바른 문장, 그 문장에서 자연스럽게 말하기를 받아요', async () => {
    api.aiFix.mockResolvedValue({ kind: 'fix', fixed: 'I want to go to the window seat.', why: ['to 를 넣었어요'], byAi: true });
    api.aiBetter.mockResolvedValue({ kind: 'better', better: "I'd like a window seat, please.", why: [] });
    const r = await coach({ text: 'i want go to window seat' });
    expect(r).toEqual({ byAi: true, fixed: 'I want to go to the window seat.', why: ['to 를 넣었어요'], better: "I'd like a window seat, please." });
    expect(api.aiBetter.mock.calls[0][0].text).toBe('I want to go to the window seat.');
  });
  test('끝 문장부호만 다르면 바른 문장 없음 · 자연스럽게 말하기가 내 답과 같으면 없음', async () => {
    api.aiFix.mockResolvedValue({ kind: 'fix', fixed: 'I want a window seat.', why: [] });
    api.aiBetter.mockResolvedValue({ kind: 'better', better: 'I want a window seat', why: [] });
    expect(await coach({ text: 'I want a window seat' })).toEqual({ byAi: false, fixed: null, why: [], better: null });
  });
  test('이미 보여 준 자연스럽게 말하기는 다시 안 줘요 · 일본어는 lang ja 로 물어요', async () => {
    api.aiFix.mockResolvedValue({ kind: 'fix', fixed: 'わたしは がくせいです', why: [] });
    api.aiBetter.mockResolvedValue({ kind: 'better', better: 'がくせいです。', why: [] });
    const shown = new Set([plainOf('がくせい です')]);
    const r = await coach({ text: 'わたしわ がくせいです', ja: true }, shown);
    expect(r.fixed).toBe('わたしは がくせいです');
    expect(r.better).toBeNull();
    expect(api.aiFix.mock.calls[0][0].lang).toBe('ja');
    expect(api.aiBetter.mock.calls[0][0].lang).toBe('ja');
  });
  test('서버가 실패해도 결과는 늘 돌려줘요', async () => {
    api.aiFix.mockRejectedValue(new Error('503'));
    api.aiBetter.mockRejectedValue(new Error('503'));
    expect(await coach({ text: 'Hello there' })).toEqual({ byAi: false, fixed: null, why: [], better: null });
  });
  test('질문과 함께 문장 전체를 보내요 · AI 가 고칠 게 없다고 하면 byAi 로 알려요 (화면은 낱말 규칙으로 되돌리지 않아요 · 2026-12-09)', async () => {
    api.aiFix.mockResolvedValue({ kind: 'fix', fixed: 'I have a window seat.', why: [], byAi: true });
    api.aiBetter.mockResolvedValue({ kind: 'better', better: 'I have a window seat.', why: [] });
    const r = await coach({ text: 'I have a window seat.', question: 'Do you have a seat preference?' });
    expect(r).toMatchObject({ byAi: true, fixed: null });
    expect(api.aiFix.mock.calls[0][0]).toMatchObject({ text: 'I have a window seat.', question: 'Do you have a seat preference?' });
  });
  test('fallback 은 aiFix 로 넘겨요 (AI 를 못 쓸 때 규칙 교정한 판에서 · 2026-12-09)', async () => {
    api.aiFix.mockResolvedValue({ kind: 'fix', fixed: "I don't like it.", why: [], byAi: false });
    api.aiBetter.mockResolvedValue({ kind: 'better', better: '', why: [] });
    const r = await coach({ text: 'i dont like it', fallback: "i don't like it" });
    expect(api.aiFix.mock.calls[0][0]).toMatchObject({ text: 'i dont like it', fallback: "i don't like it" });
    expect(r).toMatchObject({ byAi: false, fixed: "I don't like it." });
    expect(api.aiBetter.mock.calls[0][0].text).toBe("I don't like it.");
  });
});
