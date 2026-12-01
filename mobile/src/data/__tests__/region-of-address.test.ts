import { regionOfAddress } from '@/data/meet';

describe('regionOfAddress (서버 LoungeRegion.fromAddress 와 같게)', () => {
  it('주소 첫 낱말로 지역을 정해요', () => {
    expect(regionOfAddress('서울 은평구 통일로 855')).toBe('서울');
    expect(regionOfAddress('경기 하남시 미사대로 750')).toBe('경기');
    expect(regionOfAddress('부산 해운대구 구남로 1')).toBe('부산');
  });

  it('긴 이름 · 특별자치도도 앞만 봐요', () => {
    expect(regionOfAddress('강원특별자치도 춘천시 중앙로 1')).toBe('강원');
    expect(regionOfAddress('전북특별자치도 전주시 완산구 1')).toBe('전북');
    expect(regionOfAddress('경상남도 창원시 성산구 1')).toBe('경남');
    expect(regionOfAddress('제주특별자치도 제주시 1')).toBe('제주');
  });

  it('충남 천안시는 천안, 다른 충남은 충남', () => {
    expect(regionOfAddress('충남 천안시 서북구 불당동 1004')).toBe('천안');
    expect(regionOfAddress('충청남도 천안시 동남구 1')).toBe('천안');
    expect(regionOfAddress('충남 아산시 배방읍 1')).toBe('충남');
  });

  it('모르는 주소 · 빈 값은 null', () => {
    expect(regionOfAddress('Tokyo Shibuya')).toBeNull();
    expect(regionOfAddress('')).toBeNull();
    expect(regionOfAddress(undefined)).toBeNull();
  });
});
