/**
 * toBranchBoard — 서버 지점 안내(GET /me/branch-guides) 한 줄을 마이 보드 칸으로 바꾸는 규칙.
 * 적지 않은 칸은 만들지 않고, 오시는 길 칸만 늘 있어요. 협업 업체는 서버 제휴업체를 카드 모양으로 바꿔요.
 */
import { MOCK_BRANCH_GUIDES, type BranchGuide } from '@/api/branch-guide';
import { partnerDiscountText, toBranchBoard, toPartner } from '@/data/my';

const [HANAM] = MOCK_BRANCH_GUIDES;
const BARE: BranchGuide = {
  ...HANAM,
  branchName: '판교점',
  addressDetail: null,
  phone: null,
  phoneHours: null,
  openHours: null,
  parking: null,
  bankAccount: null,
  wifi: null,
  managerNotice: null,
  partners: [],
};

describe('toBranchBoard', () => {
  it('다 적은 지점 — 주차 · 계좌 → 와이파이 → 오시는 길 → 문의 순, 고정 글엔 매니저 이름 · 한국 날짜', () => {
    const b = toBranchBoard(HANAM);
    expect(b.items.map((x) => x.ic)).toEqual(['park', 'wifi', 'loc', 'tel']);
    expect(b.addr).toBe('하남시 [주소] · 3층');
    expect(b.hrs).toBe('평일 10~23시 · 주말 10~18시');
    expect(b.pin).toEqual({ t: '11/22(토) 건물 점검으로 주차장 이용이 어려워요', by: '매니저 Jay', at: '11.18' });
    expect(b.partners.map((p) => p.n)).toEqual(['Cafe Tammy', '북스 미사', '스터디카페 온']);

    const park = b.items[0];
    expect(park.t).toBe('주차 · 입금 계좌');
    expect(park.cp).toEqual([['입금 계좌 · 예금주 [이름] · 주차 추가 · 이벤트 참가비', '[은행] 000-00-000000']]);
    expect(b.items[2].act).toEqual(['map', '하남시 [주소]']);
    expect(b.items[3]).toMatchObject({ d: '0507-0000-0000 · 평일 10~19시', act: ['tel', '0507-0000-0000'] });
  });

  it('아무것도 안 적은 지점 — 오시는 길 칸만, 고정 글 · 협업 업체 없음', () => {
    const b = toBranchBoard(BARE);
    expect(b.items.map((x) => x.ic)).toEqual(['loc']);
    expect(b.items[0].d).toBe('하남시 [주소]');
    expect(b.hrs).toBe('');
    expect(b.pin).toBeNull();
    expect(b.partners).toEqual([]);
  });

  it('주차만 · 계좌만이면 칸 제목이 하나로, 비밀번호 없는 와이파이는 이름만 복사', () => {
    expect(toBranchBoard({ ...BARE, parking: '지하 2층' }).items[0]).toMatchObject({ t: '주차', d: '지하 2층', cp: undefined });
    const acc = toBranchBoard({ ...BARE, bankAccount: { bankName: '국민', accountNumber: '1-2', holder: '홍', note: null } }).items[0];
    expect(acc).toMatchObject({ t: '입금 계좌', d: '', cp: [['입금 계좌 · 예금주 홍', '국민 1-2']] });
    const wifi = toBranchBoard({ ...BARE, wifi: { ssid: 'OPEN', password: null } }).items[0];
    expect(wifi.cp).toEqual([['이름', 'OPEN']]);
  });

  it('통화 가능 시간만 있으면 전화 버튼 없이 문의 칸, 작성자 없는 고정 글은 이름을 빼요', () => {
    const tel = toBranchBoard({ ...BARE, phoneHours: '평일 10~19시' }).items.find((x) => x.ic === 'tel');
    expect(tel).toMatchObject({ d: '평일 10~19시', act: undefined });
    const pin = toBranchBoard({ ...BARE, managerNotice: { content: '점검', authorName: null, updatedAt: '2026-11-18T15:30:00Z' } }).pin;
    // 15:30Z = 한국 11/19 00:30
    expect(pin).toEqual({ t: '점검', by: null, at: '11.19' });
  });
});

describe('toPartner — 서버 제휴업체 → 카드', () => {
  const base = { id: 7, name: '카페 탐미', phone: null, address: null, addressDetail: null, latitude: null, longitude: null, discounts: [], posterPaths: [] };

  it('할인 정보는 정률 % · 정액 원(천 단위 쉼표)으로 이어 붙여요', () => {
    expect(partnerDiscountText({ item: '음료', type: 'PERCENT', value: 10 })).toBe('음료 10% 할인');
    expect(partnerDiscountText({ item: '노트', type: 'AMOUNT', value: 12000 })).toBe('노트 12,000원 할인');
    const p = toPartner({ ...base, discounts: [{ item: '음료', type: 'PERCENT', value: 10 }, { item: '디저트', type: 'AMOUNT', value: 1000 }] });
    expect(p.b).toBe('음료 10% 할인 · 디저트 1,000원 할인');
  });

  it('주소 · 상세 주소 · 전화 · 포스터가 있으면 싣고, 없으면 비워요 (상세 주소만으로는 주소 칸을 안 만들어요)', () => {
    const full = toPartner({ ...base, phone: '031-000-0000', address: '하남시 미사대로 1', addressDetail: '1층', posterPaths: ['https://cdn/a.webp'] });
    expect(full).toMatchObject({ n: '카페 탐미', w: '카페 탐미', addr: '하남시 미사대로 1 1층', tel: '031-000-0000', posters: ['https://cdn/a.webp'] });
    const bare = toPartner({ ...base, addressDetail: '1층' });
    expect(bare.addr).toBeUndefined();
    expect(bare.tel).toBeUndefined();
    expect(bare.posters).toBeUndefined();
    expect(bare.b).toBe('');
  });

  it('카드 색은 id 로 돌려 써요 — 같은 업체는 늘 같은 색', () => {
    expect(toPartner(base).c).toBe(toPartner({ ...base, name: '다른 이름' }).c);
    expect(toPartner(base).c).not.toBe(toPartner({ ...base, id: 8 }).c);
  });
});
