/**
 * 라운지 내 글 고치기 · 지우기 (api/community.ts) — PUT · DELETE /community/posts/{id}, 고치기는 주제 · 글만 보내요 (2026-12-09).
 */
import { http } from '../client';
import { deleteCommunityPost, editCommunityPost } from '../community';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('../client', () => ({ http: { put: jest.fn(), delete: jest.fn() } }));
jest.mock('../upload-image', () => ({ uploadImage: jest.fn() }));
const put = http.put as jest.Mock;
const del = http.delete as jest.Mock;

afterEach(() => {
  put.mockReset();
  del.mockReset();
});

describe('내 글 고치기 · 지우기', () => {
  it('고치기는 PUT /community/posts/{id} 에 주제 · 글만 보내고 서버 카드를 그대로 돌려줘요', async () => {
    put.mockResolvedValue({ id: 'p 1', topic: 'STUDY', body: '고친 글' });
    const r = await editCommunityPost('p 1', { topic: 'STUDY', body: '고친 글' });
    expect(put).toHaveBeenCalledWith('/community/posts/p%201', { topic: 'STUDY', body: '고친 글' });
    expect(r).toEqual({ id: 'p 1', topic: 'STUDY', body: '고친 글' });
  });

  it('지우기는 DELETE /community/posts/{id}', async () => {
    del.mockResolvedValue(undefined);
    await deleteCommunityPost('abc');
    expect(del).toHaveBeenCalledWith('/community/posts/abc');
  });

  it('서버가 거절하면(남의 글 · 지운 글 409) 그대로 던져요 — 화면이 문구를 띄워요', async () => {
    put.mockRejectedValue(new Error('쓴 사람만 고칠 수 있어요.'));
    await expect(editCommunityPost('x', { topic: 'DAILY', body: '본문' })).rejects.toThrow('쓴 사람만 고칠 수 있어요.');
  });
});
