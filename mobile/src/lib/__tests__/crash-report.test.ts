import { reportCrash } from '../crash-report';

describe('크래시 남기기 (lib/crash-report)', () => {
  it('같은 예외 객체는 한 번만 남겨요', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('boom');
    reportCrash(error, { boundary: 'screen', route: '/home' });
    reportCrash(error, { boundary: 'screen', route: '/home' });
    reportCrash(new Error('other'), { boundary: 'app' });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenNthCalledWith(1, '[crash] screen /home', error);
    spy.mockRestore();
  });
});
