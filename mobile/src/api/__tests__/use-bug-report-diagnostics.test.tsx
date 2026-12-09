/**
 * 버그 보고 화면이 보낼 진단 정보 (api/use-bug-report-diagnostics) · 화면 주소 → 크래시 출처 (api/support crashSourceOf).
 */
import { act, renderHook } from '@testing-library/react-native';

import { crashSourceOf } from '../support';
import { useBugReportDiagnostics } from '../use-bug-report-diagnostics';

jest.mock('@/lib/device-info', () => ({
  deviceDiagnostics: () => ({ appVersion: '1.0.3', platform: 'android', osVersion: '14', deviceModel: 'Pixel 7' }),
}));

const CRASH = { route: '/club/c1', error: 'TypeError: x', eventId: 'evt-1' };

describe('화면 주소 → 크래시 출처 (crashSourceOf)', () => {
  it('?from= 이 있으면 화면 · 오류, 오류가 없거나 비었으면 null', () => {
    expect(crashSourceOf('/club/c1', 'TypeError: x', 'evt-1')).toEqual(CRASH);
    expect(crashSourceOf('/club/c1', undefined)).toEqual({ route: '/club/c1', error: null, eventId: null });
    expect(crashSourceOf('/club/c1', '', '')).toEqual({ route: '/club/c1', error: null, eventId: null });
  });

  it('?from= 이 없거나 비었으면(마이 › 버그 보고로 바로 옴) null — 오류만 있어도', () => {
    expect(crashSourceOf(undefined, undefined)).toBeNull();
    expect(crashSourceOf('', 'TypeError: x')).toBeNull();
  });
});

describe('버그 보고 진단 정보 (useBugReportDiagnostics)', () => {
  it('1:1 문의면 진단 정보를 보내지 않아요 — 크래시 출처가 있어도', async () => {
    const { result } = await renderHook(() => useBugReportDiagnostics(false, CRASH));
    expect(result.current.diagnostics()).toBeUndefined();
    expect(result.current.fromCrash).toBe(false);
  });

  it('크래시 화면에서 왔으면 화면 · 오류 + 기기 정보', async () => {
    const { result } = await renderHook(() => useBugReportDiagnostics(true, CRASH));
    expect(result.current.fromCrash).toBe(true);
    expect(result.current.diagnostics()).toMatchObject({ sourceRoute: '/club/c1', errorMessage: 'TypeError: x', crashEventId: 'evt-1', appVersion: '1.0.3', deviceModel: 'Pixel 7' });
  });

  it('마이 › 버그 보고로 바로 왔으면 기기 정보만', async () => {
    const { result } = await renderHook(() => useBugReportDiagnostics(true, null));
    expect(result.current.fromCrash).toBe(false);
    expect(result.current.diagnostics()).toMatchObject({ sourceRoute: null, errorMessage: null, appVersion: '1.0.3' });
  });

  it('첫 보고를 보낸 뒤 또 쓰는 보고에는 크래시 정보를 빼요 — 기기 정보는 그대로', async () => {
    const { result } = await renderHook(() => useBugReportDiagnostics(true, CRASH));
    await act(async () => result.current.markSent());
    expect(result.current.fromCrash).toBe(false);
    expect(result.current.diagnostics()).toMatchObject({ sourceRoute: null, errorMessage: null, crashEventId: null, appVersion: '1.0.3' });
  });
});
