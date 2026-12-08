/**
 * 서버 학습 언어 code → 앱 언어 키. 실서버는 ENGLISH · JAPANESE (마스터데이터 LEARNING_LANGUAGE), 가짜 서버는 en · ja 라서
 * 둘 다 같은 앱 언어(색 · 인사말 · 첫 맵)로 이어져야 해요 — 예전엔 JAPANESE 가 '처음 보는 언어'로 그려지고 홈 맵 언어로도 안 이어졌어요.
 */
import { langLook } from '@/components/onboarding/app-parts';
import { toStudyLang } from '@/state/onboarding';

// 그리기 부품은 안 써요 (모양 고르기만) — 움직임 · 누르기 부품은 비워 둬요
jest.mock('@/components/ui/appear', () => ({ Appear: () => null }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: () => null }));
jest.mock('@/components/ui/text', () => ({ PText: () => null }));
jest.mock('@/components/onboarding/fx-motion', () => ({ Pop: () => null, useEntranceDelay: () => 0 }));
jest.mock('@/components/onboarding/parts', () => ({ FieldShell: () => null }));

describe('서버 언어 code → 앱 언어', () => {
  it.each([
    ['ENGLISH', 'en'],
    ['JAPANESE', 'ja'],
    ['CHINESE', 'zh'],
    ['SPANISH', 'es'],
    ['en', 'en'],
    ['JA', 'ja'],
    ['japanese', 'ja'],
  ])('%s → %s', (code, key) => {
    expect(toStudyLang(code)).toBe(key);
  });

  it('모르는 언어 · 빈 값은 없음', () => {
    expect(toStudyLang('KOREAN')).toBeUndefined();
    expect(toStudyLang(undefined)).toBeUndefined();
    expect(toStudyLang('')).toBeUndefined();
  });

  it('실서버 JAPANESE 도 일본어 색 · 인사말로 그리고, 서버 code · 이름은 그대로 둬요', () => {
    const l = langLook('JAPANESE', '일본어');
    expect(l.key).toBe('ja');
    expect(l.hello).toBe('こんにちは');
    expect(l.ko).toBe('일본어');
    expect(l.code).toBe('JAPANESE');
  });

  it('처음 보는 언어는 이름만 (중립)', () => {
    const l = langLook('KOREAN', '한국어');
    expect(l.key).toBeNull();
    expect(l.hello).toBe('한국어');
  });
});
