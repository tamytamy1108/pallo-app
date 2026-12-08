/**
 * 따라 말하기 문장 위에 그리는 것: 상황 한 줄(sit) 또는 내 역할(me) · 내 이야기(own) — 같이 쓸 수 없어요.
 * sit 이 있으면 shadow-task 가 me · own 자리를 대신 그려서 조용히 사라지니까 타입으로 막아요 (typecheck 가 확인해요).
 */
import type { ShadowTask } from '../lessons';

/** 타입 단위로 정확히: sit 이 있는 갈래에선 me · own 이 undefined 뿐 (@ts-expect-error 는 그 줄의 다른 오류도 막을 수 있어서 같이 봐요) */
type Expect<T extends true> = T;
type WithSit = Extract<ShadowTask, { sit: object }>;
/** sit 이름이 바뀌어 WithSit 이 never 가 되면 아래 두 확인이 아무것도 막지 못해요 — 그때 여기서 먼저 실패해요 */
export type SitBranchExists = Expect<[WithSit] extends [never] ? false : true>;
export type SitBlocksMe = Expect<[WithSit['me']] extends [undefined] ? true : false>;
export type SitBlocksOwn = Expect<[WithSit['own']] extends [undefined] ? true : false>;

const sit = { text: '직원이 원하는 자리를 물어봐요', label: '미션 1 / 3 · 초급. 직원이 원하는 자리를 물어봐요' };

describe('ShadowTask sit · me · own', () => {
  it('sit 만 · me 만 · own 만은 돼요', () => {
    const tasks: ShadowTask[] = [
      { type: 'shadow', en: 'Can I have a window seat?', ko: '창가 자리로 주실 수 있나요?', sit },
      { type: 'shadow', en: 'Hi.', ko: '안녕.', me: 'Tammy' },
      { type: 'shadow', en: 'Hi.', ko: '안녕.', own: { no: 1, total: 3 } },
    ];
    expect(tasks).toHaveLength(3);
  });

  it('sit 과 me · own 을 같이 쓰면 타입 오류', () => {
    // @ts-expect-error sit 과 me 는 같이 못 써요
    const withMe: ShadowTask = { type: 'shadow', en: 'Hi.', ko: '안녕.', sit, me: 'Tammy' };
    // @ts-expect-error sit 과 own 은 같이 못 써요
    const withOwn: ShadowTask = { type: 'shadow', en: 'Hi.', ko: '안녕.', sit, own: { no: 1, total: 3 } };
    expect([withMe, withOwn]).toHaveLength(2);
  });
});
