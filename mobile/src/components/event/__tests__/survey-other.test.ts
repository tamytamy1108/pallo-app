/**
 * 참여 전 설문의 '기타(직접 입력)' · 고를 수 한도 · 여러 줄 글 (서버 SurveyQuestion allowOther · minSelect · maxSelect · multiline).
 * 앱이 이 칸을 몰라서 '기타'가 안 보이고, 한도를 넘게 고르면 신청이 400 으로 막혔어요 (2026-12-09 점검).
 */
import type { ServerApplicationSurvey, ServerEvent } from '@/api/events';
import { fromServer, surveyOf, toServerAnswers } from '@/components/event/event-model';
import { surveyAnswerLines, surveyDone } from '@/components/event/survey';

// 계산만 봐요 — 글 칸 · 화면 스크롤 · 토스트 부품은 가볍게 바꿔요 (네이티브 애니메이션 모듈을 안 읽게 · jest.mock 은 import 위로 올라가요)
jest.mock('@/components/ui/grow-input', () => ({ GrowInput: () => null }));
jest.mock('@/components/ui/form-scroll', () => ({ useRevealNext: () => () => undefined }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/meet/icons', () => ({ Icon: () => null }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));

const survey = (myAnswers: ServerApplicationSurvey['myAnswers'] = null): ServerApplicationSurvey => ({
  id: 'sv1',
  open: true,
  definition: {
    title: '참여 전 설문',
    description: '',
    questions: [
      { id: 'q_seat', type: 'SINGLE_CHOICE', title: '자리', required: true, allowOther: true, options: [{ id: 'o_a', label: '창가' }, { id: 'o_b', label: '복도' }] },
      { id: 'q_food', type: 'MULTIPLE_CHOICE', title: '음식', required: false, allowOther: true, minSelect: 2, maxSelect: 2, options: [{ id: 'o_x', label: '고기' }, { id: 'o_y', label: '채식' }, { id: 'o_z', label: '해산물' }] },
      { id: 'q_note', type: 'TEXT', title: '하고 싶은 말', required: false, maxLength: 300, multiline: true },
    ],
  },
  myAnswers,
});

const event = (s: ServerApplicationSurvey): ServerEvent => ({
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
  status: 'OPEN',
  participantCount: 1,
  applied: false,
  applicationSurvey: s,
});

describe("참여 전 설문 '기타' · 고를 수 한도", () => {
  const Q = surveyOf(fromServer(event(survey())));

  it('서버 칸을 시트 질문으로 — 기타 · 최소 · 최대 · 여러 줄', () => {
    expect(Q[0]).toMatchObject({ t: 'one', other: true });
    expect(Q[1]).toMatchObject({ t: 'multi', other: true, minSel: 2, maxSel: 2 });
    expect(Q[2]).toMatchObject({ t: 'text', multiline: true, max: 300 });
  });

  it("'기타' 답은 서버 모양 { optionIds, other } — 하나 고르기는 보기 없이, 빈 기타는 빼요", () => {
    expect(toServerAnswers(Q, { 0: { picks: [], other: ' 맨 앞 ' }, 1: { picks: [0], other: '샐러드' } })).toEqual({
      q_seat: { optionIds: [], other: '맨 앞' },
      q_food: { optionIds: ['o_x'], other: '샐러드' },
    });
    expect(toServerAnswers(Q, { 0: 1, 1: { picks: [0, 2], other: '  ' } })).toEqual({ q_seat: 'o_b', q_food: ['o_x', 'o_z'] });
  });

  it('보낼 수 있는지 — 필수 기타는 글이 있어야 · 여럿은 최소 수 (답했으면) · 최대 수', () => {
    expect(surveyDone(Q, {})).toBe(false);
    expect(surveyDone(Q, { 0: { picks: [], other: '' } })).toBe(false);
    expect(surveyDone(Q, { 0: { picks: [], other: '맨 앞' } })).toBe(true);
    // 음식은 필수가 아니지만 골랐으면 2개
    expect(surveyDone(Q, { 0: 0, 1: [0] })).toBe(false);
    expect(surveyDone(Q, { 0: 0, 1: { picks: [0], other: '샐러드' } })).toBe(true);
    expect(surveyDone(Q, { 0: 0, 1: [0, 1, 2] })).toBe(false);
  });

  it("내 답 보기 — 서버 기타 답을 되살리고 '기타 · 글'로 보여요", () => {
    const e = fromServer(event(survey({ q_seat: { optionIds: [], other: '맨 앞' }, q_food: { optionIds: ['o_y'], other: '샐러드' } })));
    expect(e.myAnswers).toEqual({ 0: { picks: [], other: '맨 앞' }, 1: { picks: [1], other: '샐러드' } });
    expect(surveyAnswerLines(surveyOf(e), e.myAnswers ?? {})).toEqual([
      ['자리', '기타 · 맨 앞'],
      ['음식', '채식, 기타 · 샐러드'],
    ]);
  });
});
