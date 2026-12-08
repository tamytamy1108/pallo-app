import { clubChatReadAt, isUnread, markClubChatRead, unreadCount } from '../club/chat-read';
import type { ChatMsg } from '../meet-store';

const at = (min: number) => Date.UTC(2026, 11, 8, 10, min);
const msgs: ChatMsg[] = [{ day: '12월 8일 (화)' }, { n: 'A', x: '안녕', at: at(0) }, { n: '나', me: true, x: '반가워요', at: at(1) }, { sys: 'B님이 들어왔어요' }, { n: 'B', x: '저도요', at: at(2) }];

describe('동아리 채팅 읽음 (여기까지 읽었어요 · 채팅 탭 숫자)', () => {
  it('처음 동아리는 기록이 없어요 → 숫자 · 줄 없이 시작', () => {
    expect(clubChatReadAt('club-x')).toBeUndefined();
  });

  it('보면 받은 메시지 중 가장 늦은 시각까지 읽은 걸로 · 되돌아가지 않아요', () => {
    markClubChatRead('club-1', msgs);
    expect(clubChatReadAt('club-1')).toBe(at(2));
    markClubChatRead('club-1', msgs.slice(0, 2));
    expect(clubChatReadAt('club-1')).toBe(at(2));
  });

  it('다른 멤버가 그 뒤에 보낸 메시지만 안 읽은 메시지예요 (내 말 · 날짜 · 알림 줄은 빼요)', () => {
    const readAt = at(0);
    expect(msgs.filter((m) => isUnread(m, readAt)).map((m) => m.x)).toEqual(['저도요']);
  });

  it('시각이 없는 메시지(기기 예시 동아리)는 세지 않아요', () => {
    expect(isUnread({ n: 'A', x: '예시' }, 0)).toBe(false);
  });
});

describe('채팅 탭 숫자', () => {
  it('기록이 없으면 0 · 있으면 그 뒤 다른 멤버 메시지 수', () => {
    expect(unreadCount(msgs, undefined)).toBe(0);
    expect(unreadCount(msgs, at(0))).toBe(1);
    expect(unreadCount(msgs, at(-1))).toBe(2);
  });
});
