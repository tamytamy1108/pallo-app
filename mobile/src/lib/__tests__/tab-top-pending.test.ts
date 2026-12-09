/**
 * '맨 위부터 보여 줘' 부탁 (showTabFromTop): 탭 화면이 보이게 된 순간 그리기 전에 한 번 받아 가요 (takeTopPending).
 * 받아 가지 않고 남겨 두면 퀘스트에서 돌아올 때마다 라이브러리가 또 맨 위로 올라갔어요 (2026-12-09 리뷰).
 */
import { showTabFromTop, takeTopPending } from '../tab-reselect';

describe('takeTopPending', () => {
  it('부탁은 한 번만 받아 가요', () => {
    showTabFromTop('library');
    expect(takeTopPending('library')).toBe(true);
    expect(takeTopPending('library')).toBe(false);
  });

  it('다른 탭의 부탁은 건드리지 않아요', () => {
    showTabFromTop('home');
    expect(takeTopPending('library')).toBe(false);
    expect(takeTopPending('home')).toBe(true);
  });

  it('부탁이 없으면 false', () => {
    expect(takeTopPending('my')).toBe(false);
  });
});
