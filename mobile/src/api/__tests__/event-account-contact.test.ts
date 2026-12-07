/**
 * 이벤트 상세 입금 계좌 · 주최 문의 전화 (components/event/event-model fromServer · accountOf) — 서버 account(지점이 이벤트마다 등록) · contact(지점 안내 설정)를
 * 앱 모양 [은행, 계좌번호, 예금주] · [이름, 전화번호, 통화 가능 시간] 으로 옮겨요. 서버가 null 이면(목록 · 무료 · 회원 주최 · 지점이 안 적음) 칸이 없어요.
 */
import { accountOf, fromServer } from '@/components/event/event-model';

import type { ServerEvent } from '../events';

const event = (over: Partial<ServerEvent> = {}): ServerEvent => ({
  id: 'ev1',
  branchCode: 'B01',
  branchName: '연신내',
  categoryCode: 'PARTY',
  categoryLabel: '파티',
  title: '영어 파티',
  description: '',
  date: '2099-12-06',
  startTime: '19:00',
  endTime: '21:00',
  placeName: null,
  placeAddress: null,
  addressDetail: null,
  capacity: 20,
  fee: 15000,
  photos: [],
  card: null,
  host: null,
  mine: false,
  status: 'OPEN',
  participantCount: 1,
  applied: false,
  ...over,
});

describe('이벤트 입금 계좌 · 문의 전화', () => {
  it('서버 값을 앱 모양으로 — 문의 이름은 PALLO + 지점 이름', () => {
    const e = fromServer(event({
      account: { bankName: '국민은행', accountNumber: '123-45-678901', holder: 'PALLO 연신내' },
      contact: { phone: '0507-1234-5678', hours: '평일 10~19시' },
    }));
    expect(accountOf(e)).toEqual(['국민은행', '123-45-678901', 'PALLO 연신내']);
    expect(e.contact).toEqual(['PALLO 연신내', '0507-1234-5678', '평일 10~19시']);
  });

  it('통화 가능 시간을 안 적었으면 빈 글', () => {
    expect(fromServer(event({ contact: { phone: '0507-1234-5678', hours: null } })).contact).toEqual(['PALLO 연신내', '0507-1234-5678', '']);
  });

  it('서버가 null 이거나 안 보내면(목록) 칸이 없어요', () => {
    const nulls = fromServer(event({ account: null, contact: null }));
    expect(accountOf(nulls)).toBeUndefined();
    expect(nulls.contact).toBeUndefined();
    const list = fromServer(event());
    expect(accountOf(list)).toBeUndefined();
    expect(list.contact).toBeUndefined();
  });
});
