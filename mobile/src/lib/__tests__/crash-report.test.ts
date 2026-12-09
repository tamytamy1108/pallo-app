/**
 * 크래시 남기기 (lib/crash-report) — 콘솔 + Sentry(켜져 있을 때), 같은 예외는 한 번, 보낸 이벤트 id 는 예외로 다시 찾기.
 */
import * as Sentry from '@sentry/react-native';

import { crashEventIdOf, reportCrash } from '../crash-report';

let mockEnabled = true;
jest.mock('../sentry', () => ({
  get sentryEnabled() {
    return mockEnabled;
  },
}));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));

const capture = jest.mocked(Sentry.captureException);
let consoleSpy: jest.SpyInstance;

beforeEach(() => {
  mockEnabled = true;
  capture.mockReset();
  capture.mockReturnValueOnce('evt-1').mockReturnValueOnce('evt-2');
  consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => consoleSpy.mockRestore());

describe('크래시 남기기 (lib/crash-report)', () => {
  it('같은 예외 객체는 한 번만 남겨요 — 콘솔도 Sentry 도', () => {
    const error = new Error('boom');
    reportCrash(error, { boundary: 'screen', route: '/home' });
    reportCrash(error, { boundary: 'screen', route: '/home' });
    reportCrash(new Error('other'), { boundary: 'app' });
    expect(consoleSpy).toHaveBeenCalledTimes(2);
    expect(consoleSpy).toHaveBeenNthCalledWith(1, '[crash] screen /home', error);
    expect(consoleSpy).toHaveBeenNthCalledWith(2, '[crash] app', expect.any(Error));
    expect(capture).toHaveBeenCalledTimes(2);
  });

  it('화면 크래시는 error, 앱 틀 크래시는 fatal — 경계 · 화면 주소를 태그로', () => {
    const screen = new Error('s');
    const app = new Error('a');
    reportCrash(screen, { boundary: 'screen', route: '/club/c1' });
    reportCrash(app, { boundary: 'app' });
    expect(capture).toHaveBeenNthCalledWith(1, screen, { level: 'error', tags: { boundary: 'screen', route: '/club/c1' } });
    expect(capture).toHaveBeenNthCalledWith(2, app, { level: 'fatal', tags: { boundary: 'app', route: '(none)' } });
  });

  it('보낸 이벤트 id 를 돌려주고, 같은 예외로 다시 찾을 수 있어요 (두 번째 남기기도 같은 id)', () => {
    const error = new Error('boom');
    expect(crashEventIdOf(error)).toBeNull();
    expect(reportCrash(error, { boundary: 'screen', route: '/home' })).toBe('evt-1');
    expect(crashEventIdOf(error)).toBe('evt-1');
    expect(reportCrash(error, { boundary: 'screen', route: '/home' })).toBe('evt-1');
  });

  it('Sentry 가 꺼져 있으면 콘솔에만 남기고 id 는 null', () => {
    mockEnabled = false;
    const error = new Error('boom');
    expect(reportCrash(error, { boundary: 'screen' })).toBeNull();
    expect(capture).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalledWith('[crash] screen', error);
    expect(crashEventIdOf(error)).toBeNull();
  });

  it('객체가 아닌 예외(문자열 · null)도 남기고, 거르지 않아요(매번 남김) · id 로 다시 찾진 못해요', () => {
    expect(reportCrash('boom', { boundary: 'app' })).toBe('evt-1');
    expect(reportCrash(null, { boundary: 'app' })).toBe('evt-2');
    expect(crashEventIdOf('boom')).toBeNull();
    expect(consoleSpy).toHaveBeenCalledTimes(2);
  });
});
