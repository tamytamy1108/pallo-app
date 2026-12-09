/**
 * 이 기기 · 앱의 진단 값 (lib/device-info) — 값을 못 읽을 때 무엇으로 채우는지.
 */
import { Platform } from 'react-native';

import { deviceDiagnostics } from '../device-info';

const mockDevice: { osVersion: string | null; modelName: string | null } = { osVersion: '14', modelName: 'Pixel 7' };
const mockConstants: { expoConfig: { version?: string } | null } = { expoConfig: { version: '1.0.3' } };

jest.mock('expo-device', () => ({
  get osVersion() {
    return mockDevice.osVersion;
  },
  get modelName() {
    return mockDevice.modelName;
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockConstants.expoConfig;
    },
  },
}));

const setPlatform = (os: typeof Platform.OS, version: string | number) => {
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
  Object.defineProperty(Platform, 'Version', { get: () => version, configurable: true });
};

beforeEach(() => {
  mockDevice.osVersion = '14';
  mockDevice.modelName = 'Pixel 7';
  mockConstants.expoConfig = { version: '1.0.3' };
  setPlatform('android', 34);
});
afterAll(() => setPlatform('ios', '18.0'));

describe('기기 진단 값', () => {
  it('앱 버전 · 플랫폼 · OS 버전 · 기기 모델을 그대로', () => {
    expect(deviceDiagnostics()).toEqual({ appVersion: '1.0.3', platform: 'android', osVersion: '14', deviceModel: 'Pixel 7' });
  });

  it('OS 버전을 못 읽으면 폰은 Platform.Version 으로 채워요', () => {
    mockDevice.osVersion = null;
    expect(deviceDiagnostics().osVersion).toBe('34');
    setPlatform('ios', '18.1');
    expect(deviceDiagnostics().osVersion).toBe('18.1');
  });

  it('웹에서 OS 버전을 못 읽으면 null (브라우저 버전을 OS 로 적지 않게)', () => {
    mockDevice.osVersion = null;
    setPlatform('web', '');
    expect(deviceDiagnostics()).toMatchObject({ platform: 'web', osVersion: null });
  });

  it('기기 모델 · 앱 버전을 못 읽으면 null', () => {
    mockDevice.modelName = null;
    mockConstants.expoConfig = null;
    expect(deviceDiagnostics()).toMatchObject({ appVersion: null, deviceModel: null });
    mockConstants.expoConfig = {};
    expect(deviceDiagnostics().appVersion).toBeNull();
  });
});
