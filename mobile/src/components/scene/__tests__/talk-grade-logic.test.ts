/**
 * AI 미션 대화 채점 · 고치기 · 힌트 빈칸 (talk-grade) — 화면 없이 규칙만.
 * 장난 글자 · 한국어 답 규칙은 talk-grade-unreadable.test 에 있어요.
 */
import type { Mission } from '@/data/situation-content';

import { blankOne, dictOf, fixParts, grade, isJaMis, missionHits, sceneNatural, type Piece } from '../talk-grade';
import { pairsOf } from '@/lib/words';

const mis = (re: string, lv: string, t = 't'): Mission => ({ t, sit: '', ko: '', re, staff: ['', ''], lv: ['', lv, lv, lv, lv], kos: [] });
const EN = [mis('window', 'Can I have a window seat?'), mis("I'd like to check", "I'd like to check this bag.")];
const JA = [mis('窓側', '窓側の 席を お願いします。')];
const fixedText = (parts: Piece[]) => parts.map((p) => p.fix ?? p.t).join('');

describe('missionHits · isJaMis', () => {
  it('영어: 둥근 따옴표(’)도 미션 표현으로 맞아요 · 대소문자 상관없이', () => {
    expect(missionHits(EN, 'I’d like to check my bag')).toEqual([false, true]);
    expect(missionHits(EN, 'A WINDOW seat please')).toEqual([true, false]);
  });
  it('일본어: 띄어쓰기 없이 맞춰요 (들린 말에 빈칸이 섞여도)', () => {
    expect(missionHits(JA, '窓 側の 席')).toEqual([true]);
  });
  it('미션 문장 글자로 일본어 장면인지', () => {
    expect(isJaMis(JA)).toBe(true);
    expect(isJaMis(EN)).toBe(false);
  });
});

describe('grade (영어)', () => {
  it('미션 표현을 쓰면 good · 오늘의 패턴', () => {
    expect(grade('I want a window seat for the flight', EN)).toMatchObject({ k: 'good', why: '오늘의 패턴을 썼어요' });
  });
  it('이유(because · but …)를 붙이면 good', () => {
    expect(grade('The room was nice but a bit small', EN)).toMatchObject({ k: 'good', why: '이유까지 말했어요' });
  });
  it('일곱 낱말 이상이면 good', () => {
    expect(grade('The hotel room is very nice today', EN)).toMatchObject({ k: 'good', why: '' });
  });
  it('짧은 한 문장은 ok + because 팁', () => {
    expect(grade('The room is nice', EN)).toMatchObject({ k: 'ok', why: 'because로 이유를 붙여 보면 더 좋아요' });
  });
});

describe('grade (일본어)', () => {
  it('미션 표현 → good', () => {
    expect(grade('窓側の席をお願いします', JA)).toMatchObject({ k: 'good', why: '오늘의 표현을 썼어요' });
  });
  it('から · ので 이유 → good', () => {
    expect(grade('ホテルが好きだから', JA)).toMatchObject({ k: 'good', why: '이유까지 말했어요' });
  });
  it('열두 글자 이상 → good', () => {
    expect(grade('東京のホテルはとても静かでした', JA)).toMatchObject({ k: 'good', why: '' });
  });
  it('짧은 한 문장 → ok + 〜から 팁', () => {
    expect(grade('ホテルが好きです', JA)).toMatchObject({ k: 'ok' });
  });
  it('はい 한마디 → weak', () => {
    expect(grade('はい', JA).k).toBe('weak');
  });
});

describe('fixParts (영어 고치기)', () => {
  const dict = dictOf(['Do you have a seat preference?'], [['I want a window seat.']], EN);
  it('혼자 쓴 i → I', () => {
    expect(fixedText(fixParts('i like it', dict))).toBe('I like it');
  });
  it('he have → has · she don’t → doesn’t · they has → have', () => {
    expect(fixedText(fixParts('he have a bag', dict))).toBe('He has a bag');
    expect(fixedText(fixParts("she don't like it", dict))).toBe("She doesn't like it");
    expect(fixedText(fixParts('they has a car', dict))).toBe('They have a car');
  });
  it('a + 모음 → an (university · one 은 그대로)', () => {
    expect(fixedText(fixParts('I want a apple', dict))).toBe('I want an apple');
    expect(fixedText(fixParts('a university', dict))).toBe('a university');
  });
  it('빠진 a / an 은 바른 문장에서 채워요 — 문장 전체가 맞게 (2026-12-10)', () => {
    expect(fixedText(fixParts('I want window seat', dict))).toBe('I want a window seat');
    expect(fixedText(fixParts('I want check bag', dict))).toBe('I want to check a bag');
    expect(fixedText(fixParts('I want aisle seat please', dict))).toBe('I want an aisle seat please');
    expect(fixedText(fixParts('can i get receipt', dict))).toBe('Can I get a receipt');
    expect(fixedText(fixParts('I have reservation', dict))).toBe('I have a reservation');
    expect(fixedText(fixParts('I want early check-in', dict))).toBe('I want an early check-in');
    expect(fixedText(fixParts('I would like to take taxi to the hotel', dict))).toBe('I would like to take a taxi to the hotel');
  });
  it('관사가 없어도 맞는 문장은 그대로', () => {
    for (const t of ['I want water', 'I have room for dessert', 'I want room service', 'I want to check my bag', 'I want the window seat', 'I like coffee', 'Window seat please'])
      expect(fixParts(t, dict).some((p) => p.fix)).toBe(false);
    expect(fixedText(fixParts('I need two ticket', dict))).toBe('I need two tickets');
  });
  it('철자: 아는 낱말과 한두 글자 차이 · 두 글자 자리 바꿈도 한 번', () => {
    expect(fixedText(fixParts('my freind', dict))).toBe('My friend');
    expect(fixedText(fixParts('windw seat', dict))).toBe('Window seat');
  });
  it('세 글자 이하 · 문장 가운데 대문자(이름) · 숫자는 그대로', () => {
    expect(fixParts('sky', dict).some((p) => p.fix)).toBe(false);
    expect(fixParts('I met Logan', dict).some((p) => p.fix)).toBe(false);
    expect(fixParts('room 23b', dict).some((p) => p.fix)).toBe(false);
  });
  it('띄어쓰기 · 문장부호는 그대로 남아요', () => {
    expect(fixedText(fixParts('i  like it!', dict))).toBe('I  like it!');
  });
  it('오타 후보는 앞뒤 낱말과 이어지는 것 먼저 (문장 흐름 · 2026-12-09) — shet: 거리만 보면 shot, 앞이 bed 라 sheet', () => {
    const d = new Set(['a', 'bed', 'shot', 'sheet']);
    expect(fixedText(fixParts('a bed shet', d))).toBe('A bed shot');
    expect(fixedText(fixParts('a bed shet', d, pairsOf(['a bed sheet'])))).toBe('A bed sheet');
  });
  it('흔한 낱말은 사전에 없어도 그대로 (near → hear · station → situation 이 되던 일 · 2026-12-09)', () => {
    expect(fixedText(fixParts('a hotel near the station', dict))).toBe('a hotel near the station');
  });
  it('want 뒤 빠진 to · 숫자 뒤 복수 (문장 흐름)', () => {
    expect(fixedText(fixParts('i want check two bag', dict))).toBe('I want to check two bags');
  });
  it('고칠 곳이 있으면 첫 글자도 대문자 · 대문자만 다른 답은 그대로 (2026-12-09)', () => {
    expect(fixedText(fixParts('can i have a windw seat?', dict))).toBe('Can I have a window seat?');
    expect(fixParts('yes', dict).some((p) => p.fix)).toBe(false);
  });
});

describe('blankOne (전구 힌트: 한 낱말만 빈칸)', () => {
  it('미션 핵심 낱말을 빈칸으로', () => {
    expect(blankOne('Can I have a window seat, please?', EN[0])).toBe('Can I have a ____ seat, please?');
  });
  it('미션 낱말이 없으면 가장 긴 낱말 (please · 줄임말은 빼요 · 같은 길이면 앞쪽)', () => {
    expect(blankOne('Could you call a taxi for me?')).toBe('Could you ____ a taxi for me?');
    expect(blankOne("I'd like the bill, please.")).toBe("I'd ____ the bill, please.");
  });
  it('뺄 낱말뿐이면 그대로', () => {
    expect(blankOne('Thanks really')).toBe('Thanks really');
  });
  it('일본어: 미션 표현이 든 구절의 그 말을 빈칸으로', () => {
    expect(blankOne('窓側の 席を お願いします。', JA[0])).toBe('____の 席を お願いします。');
  });
  it('일본어: 미션 표현이 없으면 가장 긴 구절 (문장부호는 남겨요)', () => {
    expect(blankOne('窓側の 席を お願いします。')).toBe('窓側の 席を ____。');
  });
});

describe('sceneNatural (가게 · 공항에서 더 공손하게)', () => {
  it('I want / I need → I’d like', () => {
    expect(sceneNatural('I want a coffee')).toBe("I'd like a coffee.");
    expect(sceneNatural('I want to check in')).toBe("I'd like to check in.");
    expect(sceneNatural('I need a taxi.')).toBe("I'd like a taxi.");
  });
  it('부탁(can you · can I get)은 Could … ? 로', () => {
    expect(sceneNatural('can you help me')).toBe('Could you help me?');
    expect(sceneNatural('Can I get a receipt.')).toBe('Could I get a receipt?');
  });
  it('Could … 는 첫 문장만 물음표 · 뒤 문장 끝은 그대로 (2026-12-09)', () => {
    expect(sceneNatural('Can I have a window seat? I like to look outside.')).toBe('Could I have a window seat? I like to look outside.');
    expect(sceneNatural('Can I get a receipt. Thanks')).toBe('Could I get a receipt? Thanks.');
  });
  it('Could … 첫 문장 끝은 . ! ? 뒤가 빈칸일 때만 — 2.5 · Mr. · 말줄임은 문장 끝 아님 (2026-12-09 리뷰)', () => {
    expect(sceneNatural('Can you call Mr. Kim')).toBe('Could you call Mr. Kim?');
    expect(sceneNatural('Can I get 2.5 kg of rice')).toBe('Could I get 2.5 kg of rice?');
    expect(sceneNatural('Can I have a window seat... I like the view')).toBe('Could I have a window seat... I like the view?');
  });
  it('빠진 a / an 을 채워요 — "I want window seat" 가 "I\'d like window seat." 로 남던 일 (2026-12-10)', () => {
    expect(sceneNatural('I want window seat')).toBe("I'd like a window seat.");
    expect(sceneNatural('I want aisle seat please')).toBe("I'd like an aisle seat please.");
    expect(sceneNatural('can i get receipt')).toBe('Could I get a receipt?');
    // to + 동사 뒤도 (웹에서 'I want check bag' → 바른 문장 'I want to check bag' → 전엔 'I'd like to check bag.')
    expect(sceneNatural('I want to check bag')).toBe("I'd like to check a bag.");
    expect(sceneNatural('I want to book room for tonight')).toBe("I'd like to book a room for tonight.");
    // 장면 표현에 관사가 붙어 나오면 그 관사로 (흔한 이름 목록에 없어도)
    expect(sceneNatural('I want early check-in', ['Can I have an early check-in?'])).toBe("I'd like an early check-in.");
  });
  it('관사를 모르면 붙이지 않아요 — 셀 수 없는 것 · 여럿 · 이미 있는 것', () => {
    expect(sceneNatural('I want water')).toBe("I'd like water.");
    expect(sceneNatural('I want two tickets')).toBe("I'd like two tickets.");
    expect(sceneNatural('I want the window seat')).toBe("I'd like the window seat.");
    expect(sceneNatural('I want to check in')).toBe("I'd like to check in.");
    expect(sceneNatural('I want to check my bag')).toBe("I'd like to check my bag.");
    expect(sceneNatural('I need tickets')).toBe("I'd like tickets.");
  });
  it('How much 만 → How much is it?', () => {
    expect(sceneNatural('how much')).toBe('How much is it?');
  });
  it('바꿀 게 없으면 null', () => {
    expect(sceneNatural('Could I have some water?')).toBeNull();
    expect(sceneNatural('The room is nice.')).toBeNull();
  });
});
