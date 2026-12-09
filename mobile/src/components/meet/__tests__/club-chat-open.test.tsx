import { act, fireEvent, render } from '@testing-library/react-native';

import { CLUBS } from '@/data/meet';

import { markClubChatRead } from '../club/chat-read';
import { ClubChat } from '../club/club-chat';
import type { ChatMsg } from '../meet-store';

// 채팅 탭을 열 때 어디부터 보이는지만 봐요 — 글꼴 · 얼굴 · 아이콘 · 입력 줄 · 서버는 상관없어서 가볍게 바꿔요 (jest.mock 은 import 위로 올라가요)
const mockScrollTo = jest.fn();
const mockScrollToEnd = jest.fn();
let mockServerMsgs: ChatMsg[] = [];
let mockServerError = false;
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('../detail/detail-frame', () => ({ useDetailScrollTo: () => mockScrollTo, useDetailScrollToEnd: () => mockScrollToEnd }));
jest.mock('@/api/use-club-detail', () => ({
  useClubChatServer: () => ({ msgs: mockServerMsgs, hasOlder: false, isPending: false, isError: mockServerError, loadOlder: jest.fn(), refetch: jest.fn() }),
  useSendClubChat: () => ({ mutate: jest.fn(), isPending: false }),
}));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/ui/grow-input', () => ({ GrowInput: () => null }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/components/common/sheet-parts', () => ({ keepAll: {} }));
jest.mock('@/components/common/profile-tap', () => ({ ProfileTap: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/common/role-tag', () => ({ meetRoleKind: () => null, RoleTag: () => null }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
jest.mock('../icons', () => ({ Icon: () => null }));
jest.mock('../model', () => ({ clubContent: () => ({ chat: [], name: () => '', fill: (t: string) => t }) }));
jest.mock('../member-face', () => ({ CrownFace: () => null }));
jest.mock('../club/club-parts', () => ({ Peek: () => null }));
jest.mock('@/components/ui/state-view', () => {
  const { Text } = jest.requireActual('react-native');
  return { ErrorState: ({ message }: { message: string }) => <Text accessibilityLabel={message}>{message}</Text> };
});


const at = (min: number) => Date.UTC(2026, 11, 9, 10, min);
const club = (id: string) => ({ ...CLUBS[0], id });
const open = (id: string) => <ClubChat c={club(id)} inC myName="Tammy" docked server live />;
const READ_LINE = '여기까지 읽었어요';

describe('동아리 채팅을 못 받았을 때 (2026-12-09 속도 점검)', () => {
  afterEach(() => {
    mockServerError = false;
  });

  it('빈 채팅 인사 대신 다시 불러오기 칸', async () => {
    mockServerMsgs = [];
    mockServerError = true;
    const view = await render(open('club-open-error'));
    expect(view.getByLabelText('메시지를 불러오지 못했어요')).toBeTruthy();
    expect(JSON.stringify(view.toJSON())).not.toContain('아직 메시지가 없어요');
  });
});

describe('동아리 채팅을 열면 보이는 자리 (2026-12-09)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockScrollTo.mockClear();
    mockScrollToEnd.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('안 읽은 줄이 없으면(처음 연 동아리) 맨 아래 최신 메시지로 한 번만 내려가요', async () => {
    mockServerMsgs = [{ n: 'A', x: '안녕', at: at(0) }, { n: 'B', x: '반가워요', at: at(1) }];
    const view = await render(open('club-open-end'));
    expect(view.queryByLabelText(READ_LINE)).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
    expect(mockScrollTo).not.toHaveBeenCalled();

    // 보는 중에 새 메시지가 와도(줄이 생겨도) 다시 위로 올라가지 않아요
    mockServerMsgs = [...mockServerMsgs, { n: 'C', x: '새 메시지', at: at(5) }];
    await view.rerender(open('club-open-end'));
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
    expect(mockScrollTo).not.toHaveBeenCalled();
  });

  it('안 읽은 메시지가 있으면 여기까지 읽었어요 줄로 가요 (맨 아래로는 안 가요)', async () => {
    const old: ChatMsg[] = [{ n: 'A', x: '안녕', at: at(0) }];
    markClubChatRead('club-open-line', old);
    mockServerMsgs = [...old, { n: 'B', x: '안 읽은 말', at: at(3) }];
    const view = await render(open('club-open-line'));
    fireEvent(view.getByLabelText(READ_LINE), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 20 } } });
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(mockScrollTo).toHaveBeenCalledTimes(1);
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });

  it('메시지가 오기 전엔 내려가지 않아요', async () => {
    mockServerMsgs = [];
    await render(open('club-open-empty'));
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(mockScrollToEnd).not.toHaveBeenCalled();
  });
});
