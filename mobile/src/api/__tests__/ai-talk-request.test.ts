/**
 * AI 프리토킹 시작 요청 (api/ai-talk startAiTalk, 실서버 모드) — 상대 이름 · 언어 · 오늘의 패턴은 서버가 교재 세트에서 읽어서
 * 앱은 어느 세트 · 어느 과인지만 보내요 (2026-12-09).
 */
import { startAiTalk } from '../ai-talk';
import { http } from '../client';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('../client', () => ({ http: { post: jest.fn() } }));
const post = http.post as jest.Mock;

afterEach(() => post.mockReset());

describe('startAiTalk 요청', () => {
  it('교재 id · 세트 번호 · 과 id 만 보내요', async () => {
    post.mockResolvedValue({});
    await startAiTalk({ book: { textbookId: 'tb-1', setNumber: 3 }, lessonId: '1-3' });
    expect(post).toHaveBeenCalledWith('/ai-talks', { textbookId: 'tb-1', setNumber: 3, lessonId: '1-3' });
  });

  it('세트가 연결되지 않은 과는 교재 id · 세트 번호를 null 로 보내요 (서버가 409 · 횟수 안 씀)', async () => {
    post.mockResolvedValue({});
    await startAiTalk({ book: null, lessonId: '1-9' });
    expect(post).toHaveBeenCalledWith('/ai-talks', { textbookId: null, setNumber: null, lessonId: '1-9' });
  });
});
