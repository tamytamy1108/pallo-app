/**
 * 배경 음악 (lib/bgm · 2026-12-10): 맵마다 곡 하나를 반복 · 바꾸면 앞 곡은 서서히 꺼지고 치워요 ·
 * 설정에서 끄거나 앱이 내려가면 꺼지고, 다시 켜지면 보던 맵 곡을 다시 틀어요.
 */
import { AppState, type AppStateStatus } from 'react-native';

type FakePlayer = { src: number; loop: boolean; volume: number; playing: boolean; play: jest.Mock; pause: jest.Mock; remove: jest.Mock };
const mockPlayers: FakePlayer[] = [];
let mockFail = false;
jest.mock('expo-audio', () => ({
  createAudioPlayer: (src: number) => {
    if (mockFail) throw new Error('no audio');
    const p: FakePlayer = { src, loop: false, volume: 1, playing: false, play: jest.fn(), pause: jest.fn(), remove: jest.fn() };
    p.play.mockImplementation(() => {
      p.playing = true;
    });
    p.pause.mockImplementation(() => {
      p.playing = false;
    });
    mockPlayers.push(p);
    return p;
  },
}));
let appState: ((s: AppStateStatus) => void) | null = null;
jest.spyOn(AppState, 'addEventListener').mockImplementation((_, cb) => {
  appState = cb as (s: AppStateStatus) => void;
  return { remove: () => {} };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports -- 위 대역을 건 뒤에 불러요
const { playMapBgm, setBgmOn, hasBgm } = require('../bgm') as typeof import('../bgm');

beforeEach(() => {
  jest.useFakeTimers();
  mockFail = false;
  // jest 의 AppState 대역은 처음에 '켜짐'이 아니라서 켜진 걸로 알려요
  appState?.('active');
  playMapBgm(null);
  jest.advanceTimersByTime(2000);
  setBgmOn(true);
  mockPlayers.length = 0;
});
afterEach(() => jest.useRealTimers());

it('맵 곡을 반복해서 서서히 켜요', () => {
  expect(hasBgm('travel')).toBe(true);
  playMapBgm('travel');
  expect(mockPlayers).toHaveLength(1);
  const p = mockPlayers[0];
  expect(p.loop).toBe(true);
  expect(p.play).toHaveBeenCalled();
  expect(p.volume).toBe(0);
  jest.advanceTimersByTime(1000);
  expect(p.volume).toBeGreaterThan(0.2);
  expect(p.volume).toBeLessThan(0.5);
});

it('맵을 바꾸면 앞 곡은 서서히 꺼서 치우고 새 곡 · 같은 맵이면 그대로', () => {
  playMapBgm('travel');
  playMapBgm('travel');
  expect(mockPlayers).toHaveLength(1);
  playMapBgm('biz');
  expect(mockPlayers).toHaveLength(2);
  expect(mockPlayers[0].remove).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1000);
  expect(mockPlayers[0].remove).toHaveBeenCalled();
  expect(mockPlayers[1].remove).not.toHaveBeenCalled();
});

it('설정에서 끄면 꺼지고, 켜면 보던 맵 곡을 다시', () => {
  playMapBgm('cafe');
  setBgmOn(false);
  jest.advanceTimersByTime(1000);
  expect(mockPlayers[0].remove).toHaveBeenCalled();
  setBgmOn(true);
  expect(mockPlayers).toHaveLength(2);
});

it('앱이 뒤로 가면 바로 멈추고, 돌아오면 같은 곡을 그 자리에서 이어서 (처음부터 다시 틀지 않아요)', () => {
  playMapBgm('campus');
  jest.advanceTimersByTime(1000);
  appState?.('background');
  expect(mockPlayers[0].pause).toHaveBeenCalled();
  expect(mockPlayers[0].remove).not.toHaveBeenCalled();
  appState?.('active');
  expect(mockPlayers).toHaveLength(1);
  expect(mockPlayers[0].play).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(1000);
  expect(mockPlayers[0].volume).toBeGreaterThan(0.2);
});

it('iOS 의 잠깐 inactive (알림 센터 · 권한 창)에는 그대로 둬요', () => {
  playMapBgm('campus');
  appState?.('inactive');
  appState?.('active');
  expect(mockPlayers).toHaveLength(1);
  expect(mockPlayers[0].pause).not.toHaveBeenCalled();
});

it('뒤에 있는 동안 맵이 바뀌면 새 곡은 돌아온 뒤에 틀어요', () => {
  playMapBgm('campus');
  appState?.('background');
  playMapBgm('biz');
  expect(mockPlayers).toHaveLength(1);
  appState?.('active');
  expect(mockPlayers).toHaveLength(2);
  expect(mockPlayers[1].play).toHaveBeenCalled();
});

it('막혀 멈춘 곡(웹 첫 재생 · 다른 앱 소리)은 다시 부를 때 이어서 틀어요', () => {
  playMapBgm('cafe');
  mockPlayers[0].playing = false;
  playMapBgm('cafe');
  expect(mockPlayers).toHaveLength(1);
  expect(mockPlayers[0].play).toHaveBeenCalledTimes(2);
});

it('잠깐 inactive 사이 기기가 곡을 멈추고 안 틀어 줬으면(전화 · 이어폰 뺌) 돌아올 때 이어서 틀어요', () => {
  playMapBgm('campus');
  appState?.('inactive');
  mockPlayers[0].playing = false;
  appState?.('active');
  expect(mockPlayers).toHaveLength(1);
  expect(mockPlayers[0].play).toHaveBeenCalledTimes(2);
});

it('뒤에 있는 동안 설정에서 배경 음악을 끄면 돌아와도 안 틀어요', () => {
  playMapBgm('campus');
  appState?.('background');
  setBgmOn(false);
  appState?.('active');
  jest.advanceTimersByTime(1000);
  expect(mockPlayers[0].remove).toHaveBeenCalled();
  expect(mockPlayers[0].play).toHaveBeenCalledTimes(1);
  expect(mockPlayers).toHaveLength(1);
});

it('소리를 못 내는 기기면 조용히 넘어가요 (오류 없이)', () => {
  mockFail = true;
  expect(() => playMapBgm('travel')).not.toThrow();
  expect(mockPlayers).toHaveLength(0);
});

it('곡이 없는 맵 · 지도를 떠나면 소리 없음', () => {
  playMapBgm('no-such-map');
  expect(mockPlayers).toHaveLength(0);
  playMapBgm('study2');
  playMapBgm(null);
  jest.advanceTimersByTime(1000);
  expect(mockPlayers[0].remove).toHaveBeenCalled();
});
