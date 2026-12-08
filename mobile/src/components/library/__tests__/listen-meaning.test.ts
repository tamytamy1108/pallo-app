/**
 * 리스닝 룸 뜻 듣기 (components/library/listen-player meaningParts) — 한국어 목소리는 한국어만 읽어요 (점검 2026-12-09).
 * - 일본어 문장 뜻에 로마자만 있는 조각은 읽지 않아요
 * - Lv.4 '평소 표현: I'm trying …' 의 영어 문장은 영어 목소리로
 */
import { meaningParts } from '../listen-player';

// jest.mock 은 import 보다 먼저 돌아요 (babel-jest 가 끌어올려요)
jest.mock('expo-speech', () => ({ speak: () => {}, stop: () => Promise.resolve() }));
jest.mock('@/components/lesson/voice', () => ({ baseVoice: () => undefined, castOf: () => ({}) }));
jest.mock('@/state/learn-prefs', () => ({ getLearnPrefs: () => ({ noListen: false }) }));

test('일본어 문장의 뜻: 로마자만 있는 조각은 한국어 목소리로 읽지 않아요', () => {
  expect(meaningParts('asa · 아침', 'あさ')).toEqual([{ text: '아침', lang: 'ko-KR' }]);
});

test('영어 문장 조각은 영어 목소리로 · 한국어 조각은 한국어 목소리로', () => {
  expect(meaningParts('평소 표현: I’m trying to do too much at once.', 'I’m spreading myself too thin.')).toEqual([
    { text: '평소 표현', lang: 'ko-KR' },
    { text: 'I’m trying to do too much at once.', lang: 'en-US' },
  ]);
});

test('한국어끼리는 한 줄로 이어 읽어요 (가나 과 \'아사 · 아침\' · 질문 속 \' · \' 로 문장이 쪼개지지 않게)', () => {
  expect(meaningParts('아사 · 아침', 'あさ')).toEqual([{ text: '아사 · 아침', lang: 'ko-KR' }]);
  expect(meaningParts('샤워할 때 · 버스 안에서 · 영화를 볼 때 나는 몇 점인가요?', 'Where are you?')).toEqual([{ text: '샤워할 때 · 버스 안에서 · 영화를 볼 때 나는 몇 점인가요?', lang: 'ko-KR' }]);
});

test('한국어 문장 안의 짧은 영어는 문장째 한국어 목소리로 · 보통 뜻은 그대로', () => {
  expect(meaningParts('엘리베이터 옆에 QR 코드가 있어요.', 'There is a QR code next to the elevator.')).toEqual([{ text: '엘리베이터 옆에 QR 코드가 있어요.', lang: 'ko-KR' }]);
  expect(meaningParts('아이스 라테 한 잔을 주문하고 싶어요.', "I'd like to order an iced latte.")).toEqual([{ text: '아이스 라테 한 잔을 주문하고 싶어요.', lang: 'ko-KR' }]);
});
