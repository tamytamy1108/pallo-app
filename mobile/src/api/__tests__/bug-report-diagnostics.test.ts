/**
 * 버그 보고 진단 정보 (api/support bugReportDiagnostics) — 기기 · 앱 값은 늘, 크래시 화면 · 오류는 크래시 화면에서 왔을 때만.
 */
import { bugReportDiagnostics } from '../support';

jest.mock('@/lib/device-info', () => ({
  deviceDiagnostics: () => ({ appVersion: '1.0.3', platform: 'android', osVersion: '14', deviceModel: 'Pixel 7' }),
}));

describe('버그 보고 진단 정보', () => {
  it('크래시 화면에서 왔으면 죽은 화면 · 오류를 기기 정보와 같이 실어요', () => {
    expect(bugReportDiagnostics({ route: '/club/c1', error: 'TypeError: x', eventId: 'evt-1' })).toEqual({
      appVersion: '1.0.3',
      platform: 'android',
      osVersion: '14',
      deviceModel: 'Pixel 7',
      sourceRoute: '/club/c1',
      errorMessage: 'TypeError: x',
      crashEventId: 'evt-1',
    });
  });

  it('Sentry 가 꺼져 있어 이벤트 id 가 없으면 crashEventId 는 비워요', () => {
    expect(bugReportDiagnostics({ route: '/club/c1', error: null, eventId: null })).toMatchObject({ sourceRoute: '/club/c1', crashEventId: null });
  });

  it('마이 › 버그 보고로 바로 왔으면 기기 정보만 — 화면 · 오류는 비워요', () => {
    expect(bugReportDiagnostics(null)).toMatchObject({ appVersion: '1.0.3', sourceRoute: null, errorMessage: null, crashEventId: null });
  });
});
