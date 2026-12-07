/**
 * 알림 모양 이동형(LINK) · 상세형(DETAIL) — 알림함 줄이 갈 곳 (toNotiRow), 알림 상세의 '보러 가기' (toNotificationDetail),
 * 푸시를 열거나 배너를 눌렀을 때 갈 곳 (push-to-banner, data.notificationId).
 */
import type { NotificationItem } from '../notifications';
import { hrefOfOpenedPush, pushToBanner } from '../push-to-banner';
import { toNotificationDetail, toNotiRow } from '../use-notifications';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

const item = (over: Partial<NotificationItem>): NotificationItem => ({
  id: 'n-1',
  type: 'EVENT_PLAN_CHANGED',
  category: null,
  title: '‘영어 파티’ 이벤트 안내가 바뀌었어요',
  body: '날짜: 12월 20일(토) → 12월 27일(토)\n장소: 하남 스터디룸 → 잠실 라운지',
  read: false,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  meta: { kind: 'REFERENCE', referenceType: 'EVENT', referenceId: 'ev-1' },
  ...over,
});

describe('알림함 줄 — display 로 갈 곳', () => {
  it('상세형(DETAIL)이면 알림 상세로', () => {
    expect(toNotiRow(item({ display: 'DETAIL' })).href).toBe('/notifications/n-1');
  });

  it('이동형(LINK) · 칸이 없는 옛 서버 응답이면 지금처럼 참조 화면으로', () => {
    expect(toNotiRow(item({ display: 'LINK' })).href).toBe('/events/ev-1');
    expect(toNotiRow(item({})).href).toBe('/events/ev-1');
  });
});

describe('알림 상세 — 본문 전체와 보러 가기', () => {
  it('본문은 줄바꿈 그대로, 참조가 있으면 종류별 버튼 글 + 그 화면', () => {
    const v = toNotificationDetail(item({ display: 'DETAIL' }));
    expect(v.body).toBe('날짜: 12월 20일(토) → 12월 27일(토)\n장소: 하남 스터디룸 → 잠실 라운지');
    expect(v.link).toMatchObject({ label: '이벤트 보러 가기', href: '/events/ev-1', refType: 'EVENT', memberOnly: null });
  });

  it('회원 전용 화면(내 스터디)으로 가는 버튼은 회원 전용 표시', () => {
    const v = toNotificationDetail(item({ type: 'DEFERRAL_REJECTED', meta: { kind: 'REFERENCE', referenceType: 'DEFERRAL_REQUEST', referenceId: null } }));
    expect(v.link).toMatchObject({ label: '내 스터디 보러 가기', href: '/me/study', memberOnly: { feature: 'myStudy' } });
  });

  it('참조가 없거나 모르는 종류면 버튼 없음', () => {
    expect(toNotificationDetail(item({ type: 'SYSTEM', meta: null })).link).toBeNull();
    expect(toNotificationDetail(item({ meta: { kind: 'REFERENCE', referenceType: 'SOMETHING_NEW', referenceId: 'x' } })).link).toBeNull();
  });
});

describe('푸시 — 상세형이면 알림 상세로', () => {
  it('data.notificationId 가 있으면 열었을 때 · 배너를 눌렀을 때 그 알림 상세', () => {
    const data = { type: 'EVENT', referenceId: 'ev-1', notificationId: 'n-9' };
    expect(hrefOfOpenedPush({ data })).toBe('/notifications/n-9');
    expect(pushToBanner({ notification: { title: '바뀌었어요', body: '날짜가 바뀌었어요' }, data })?.href).toBe('/notifications/n-9');
  });

  it('없으면(이동형 · 옛 서버) 지금처럼 type 으로', () => {
    expect(hrefOfOpenedPush({ data: { type: 'EVENT', referenceId: 'ev-1' } })).toBe('/events/ev-1');
  });
});
