/**
 * '맨 위부터 보여 줘' 부탁 (showTabFromTop): 탭 화면이 보이게 된 순간 그리기 전에 한 번 받아 가요 (takeTopPending · useTopOnShow).
 * 받아 가지 않고 남겨 두면 퀘스트에서 돌아올 때마다 라이브러리가 또 맨 위로 올라갔어요 (2026-12-09 리뷰).
 */
import { renderHook } from '@testing-library/react-native';

import { showTabFromTop, takeTopPending, useTopOnShow } from '../tab-reselect';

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

describe('useTopOnShow — 탭 화면이 보이게 된 순간', () => {
  type Props = { shown: boolean; force: boolean };
  const setup = async (initialProps: Props) => {
    const scroll = { current: { scrollTo: jest.fn() } };
    const hook = await renderHook(({ shown, force }: Props) => useTopOnShow('library', shown, force, scroll), { initialProps });
    return { scrollTo: scroll.current.scrollTo, rerender: hook.rerender };
  };

  it('부탁이 있으면 보이는 순간 맨 위로 올리고 부탁을 받아 가요', async () => {
    const { scrollTo, rerender } = await setup({ shown: false, force: false });
    showTabFromTop('library');
    expect(scrollTo).not.toHaveBeenCalled();
    await rerender({ shown: true, force: false });
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    expect(takeTopPending('library')).toBe(false);
  });

  it('받아 간 뒤엔 다시 보여도 보던 자리 그대로 (또 올라가지 않아요)', async () => {
    const { scrollTo, rerender } = await setup({ shown: false, force: false });
    showTabFromTop('library');
    await rerender({ shown: true, force: false });
    scrollTo.mockClear();
    await rerender({ shown: false, force: false });
    await rerender({ shown: true, force: false });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('부탁이 없어도 force(점프하러 돌아옴)면 맨 위로', async () => {
    const { scrollTo, rerender } = await setup({ shown: true, force: false });
    expect(scrollTo).not.toHaveBeenCalled();
    await rerender({ shown: true, force: true });
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
  });

  it('가려져 있는 동안엔 부탁을 받아 가지 않아요 (보일 때까지 남아요)', async () => {
    const { scrollTo } = await setup({ shown: false, force: false });
    showTabFromTop('library');
    expect(scrollTo).not.toHaveBeenCalled();
    expect(takeTopPending('library')).toBe(true);
  });
});
