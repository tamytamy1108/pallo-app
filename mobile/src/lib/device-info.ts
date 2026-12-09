import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

/**
 * 이 기기 · 앱의 진단 값 — 버그 보고에 자동으로 실어 보내요(api/support BugReportDiagnostics). 사용자가 쓰지 않아요.
 * 앱 버전은 app.json version (마이 › 설정의 앱 버전과 같아요). 웹이면 기기 모델이 없을 수 있어요.
 */
export function deviceDiagnostics(): { appVersion: string | null; platform: string; osVersion: string | null; deviceModel: string | null } {
  return {
    appVersion: Constants.expoConfig?.version ?? null,
    platform: Platform.OS,
    osVersion: Device.osVersion ?? (Platform.OS === 'web' ? null : String(Platform.Version)),
    deviceModel: Device.modelName ?? null,
  };
}
