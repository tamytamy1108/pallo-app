/**
 * 참여 전 설문 (components/event/event-model fromServer · joinSurveyOf · toServerAnswers) — 서버 설문(문항 id · 보기 id)을
 * 앱 시트 질문(보기 순서로 답함)으로 옮기고, 시트에서 고른 답을 다시 서버 모양으로 바꿔 신청과 함께 보내요.
 * 마감된 설문은 시트에 안 나오고 내 답 보기만 남아요. 지점이 신청을 마감한 이벤트(status CLOSED) · 이벤트 변경/취소 알림(종류 EVENT)도 여기서 봐요.
 */
import { fromServer, joinSurveyOf, surveyOf, toServerAnswers } from '@/components/event/event-model';

import { hrefOf } from '../push-to-banner';

import type { ServerApplicationSurvey, ServerEvent } from '../events';

const survey = (over: Partial<ServerApplicationSurvey> = {}): ServerApplicationSurvey => ({
  id: 'sv1',
  open: true,
  definition: {
    title: '참여 전 설문',
    description: '',
    questions: [
      { id: 'q_table', type: 'SINGLE_CHOICE', title: '테이블', required: true, options: [{ id: 'o_a', label: 'A' }, { id: 'o_b', label: 'B' }] },
      { id: 'q_food', type: 'MULTIPLE_CHOICE', title: '음식', required: false, options: [{ id: 'o_x', label: '고기' }, { id: 'o_y', label: '채식' }] },
      { id: 'q_allergy', type: 'TEXT', title: '알레르기', required: false, maxLength: 100 },
    ],
  },
  myAnswers: null,
  ...over,
});

const event = (applicationSurvey: ServerApplicationSurvey | null, status: ServerEvent['status'] = 'OPEN'): ServerEvent => ({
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
  fee: 0,
  photos: [],
  card: null,
  host: null,
  mine: false,
  status,
  participantCount: 1,
  applied: false,
  applicationSurvey,
});

describe('참여 전 설문', () => {
  it('서버 설문을 시트 질문으로 옮긴다 — 종류 · 보기 · 필수 · 글자 수', () => {
    const e = fromServer(event(survey()));
    expect(surveyOf(e)).toEqual([
      { id: 'q_table', q: '테이블', t: 'one', opts: ['A', 'B'], optIds: ['o_a', 'o_b'], req: true, max: undefined },
      { id: 'q_food', q: '음식', t: 'multi', opts: ['고기', '채식'], optIds: ['o_x', 'o_y'], req: false, max: undefined },
      { id: 'q_allergy', q: '알레르기', t: 'text', opts: [], optIds: [], req: false, max: 100 },
    ]);
    expect(joinSurveyOf(e)).toHaveLength(3);
  });

  it('시트 답을 서버 모양으로 — 보기 id · 다듬은 글, 빈 답은 뺀다', () => {
    const Q = surveyOf(fromServer(event(survey())));
    expect(toServerAnswers(Q, { 0: 1, 1: [0, 1], 2: '  땅콩  ' })).toEqual({ q_table: 'o_b', q_food: ['o_x', 'o_y'], q_allergy: '땅콩' });
    expect(toServerAnswers(Q, { 0: 0, 1: [], 2: '   ' })).toEqual({ q_table: 'o_a' });
  });

  it('내 답은 서버에서 받아 보기 순서로 — 모르는 보기는 뺀다', () => {
    const e = fromServer(event(survey({ myAnswers: { q_table: 'o_b', q_food: ['o_y', 'o_gone'], q_allergy: '없어요' } })));
    expect(e.myAnswers).toEqual({ 0: 1, 1: [1], 2: '없어요' });
  });

  it('마감된 설문 — 시트엔 안 나오고(답 없이 신청) 내 답 보기 질문은 남는다', () => {
    const e = fromServer(event(survey({ open: false, myAnswers: { q_table: 'o_a' } })));
    expect(joinSurveyOf(e)).toEqual([]);
    expect(surveyOf(e)).toHaveLength(3);
    expect(e.myAnswers).toEqual({ 0: 0 });
  });

  it('설문이 없으면 질문도 없다', () => {
    const e = fromServer(event(null));
    expect(surveyOf(e)).toEqual([]);
    expect(joinSurveyOf(e)).toEqual([]);
  });
});

describe('지점이 바꾼 이벤트', () => {
  it('신청 마감(CLOSED)이면 closed — 모집 중이면 아니에요', () => {
    expect(fromServer(event(null, 'CLOSED')).closed).toBe(true);
    expect(fromServer(event(null)).closed).toBe(false);
  });

  it('변경 · 취소 알림(EVENT)을 누르면 그 이벤트 상세로, id 가 없으면 이벤트 탭으로', () => {
    expect(hrefOf('EVENT', 'ev 1')).toBe('/events/ev%201');
    expect(hrefOf('EVENT', undefined)).toBe('/event');
  });
});
