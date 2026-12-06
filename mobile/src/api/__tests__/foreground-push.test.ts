/**
 * 앱을 보고 있을 때 온 FCM → 푸시 배너 (api/push-to-banner.ts).
 * 제목 · 한 줄은 notification 에서, 갈 화면은 data.type(백엔드 PushNotificationType) · data.referenceId 로 정해요.
 */
import { pushToBanner } from '../push-to-banner';

describe('푸시 → 배너', () => {
  it('누가 한 일이면 그 사람 얼굴 (data.actorName · actorAvatarPath) — 없으면 앱 아이콘', () => {
    const liked = { notification: { title: '지우님이 좋아요를 눌렀어요' }, data: { type: 'SESSION_INVITE_LIKED', actorName: '지우', actorAvatarPath: 'https://cdn.example/a/1.png' } };
    expect(pushToBanner(liked)?.actor).toEqual({ name: '지우', avatarPath: 'https://cdn.example/a/1.png' });
    expect(pushToBanner({ notification: { title: '지우님이 좋아요를 눌렀어요' }, data: { actorName: '지우' } })?.actor).toEqual({ name: '지우', avatarPath: null });
    expect(pushToBanner({ notification: { title: '새 공지가 올라왔어요' }, data: { type: 'NOTICE' } })?.actor).toBeUndefined();
  });

  it('제목 · 한 줄을 싣고, PRO\'S NOTE 는 그 노트 화면으로', () => {
    expect(pushToBanner({ notification: { title: '새 PRO\'S NOTE 가 왔어요', body: '강남점 20:00 수업' }, data: { type: 'PROS_NOTE', referenceId: 'a1b2' } })).toEqual({
      title: '새 PRO\'S NOTE 가 왔어요',
      body: '강남점 20:00 수업',
      href: '/me/notes/a1b2',
    });
  });

  it.each([
    ['USER_INQUIRY', 'q1', '/me/support'],
    ['EVENT_PROPOSAL', 'p1', '/event'],
    ['CHALLENGE', 'c1', '/lounge?tab=chal'],
    ['CLUB', 'k1', '/club/k1'],
    ['CLUB', undefined, '/lounge?tab=meet'],
    ['HANGOUT_JOIN_REQUEST', undefined, '/meet/requests'],
    ['DEFERRAL_REQUEST', 'd1', '/me/study'],
    ['COURSE_CHANGE_REQUEST', 'r1', '/me/study'],
    ['BRANCH_TRANSFER_REQUEST', 't1', '/me/study'],
    ['BRANCH_LINK_REQUEST', 'l1', '/me/settings/branch'],
    ['HOST_CERTIFICATION', 'h1', '/lounge?tab=meet'],
    ['PROS_NOTE', undefined, '/me/notes'],
    ['BADGE', 'first-hangout', '/me/badges'],
    ['SPARK', undefined, '/me/rewards?tab=sparks'],
    ['BUG_REPORT', 'b1', '/me/support?view=bug&tab=list&open=b1'],
    ['BUG_REPORT', undefined, '/me/support?view=bug&tab=list'],
  ])('종류 %s → %s', (type, referenceId, href) => {
    const data: Record<string, string> = { type };
    if (referenceId) data.referenceId = referenceId;
    expect(pushToBanner({ notification: { title: '알림' }, data })?.href).toBe(href);
  });

  it('번개: 신청 도착은 참여 신청 관리(그 번개를 맨 위에), 결과는 그 번개 상세로', () => {
    expect(pushToBanner({ notification: { title: '번개 참여 신청이 왔어요' }, data: { type: 'HANGOUT_JOIN_REQUEST', referenceId: 'h1' } })?.href).toBe('/meet/requests?id=h1');
    expect(pushToBanner({ notification: { title: '번개 참여가 확정됐어요' }, data: { type: 'HANGOUT', referenceId: 'h1' } })?.href).toBe('/meet/h1');
    expect(pushToBanner({ notification: { title: '번개 참여가 확정됐어요' }, data: { type: 'HANGOUT' } })?.href).toBeUndefined();
  });

  it('종류가 없거나 모르는 종류면 갈 화면 없음 — 누르면 닫히기만', () => {
    expect(pushToBanner({ notification: { title: '모임이 취소되었어요' } })?.href).toBeUndefined();
    expect(pushToBanner({ notification: { title: '알림' }, data: { type: 'SOMETHING_NEW' } })?.href).toBeUndefined();
  });

  it('제목이 없으면(데이터만 온 푸시 · 빈 제목) 배너를 띄우지 않아요', () => {
    expect(pushToBanner({ data: { type: 'PROS_NOTE' } })).toBeNull();
    expect(pushToBanner({ notification: { title: '   ', body: '본문' } })).toBeNull();
  });

  it('한 줄이 비어 있으면 제목만', () => {
    expect(pushToBanner({ notification: { title: '새 공지', body: '  ' } })).toEqual({ title: '새 공지', body: undefined, href: undefined });
  });
});
