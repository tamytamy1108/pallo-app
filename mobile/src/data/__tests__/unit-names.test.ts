import { lessonName, noLabel, nowStepIndex, stepKick, stepTitleAt, unitChip, unitChipAt } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { isFreeLesson } from '@/state/access';
import { josa } from '@/lib/josa';

const lv = (n: number) => STUDY_LEVELS.find((L) => L.lv === n)!;

describe('과 이름 규칙 (홈 맵 · 라이브러리 · 완료 화면 · 잠금 안내 공통)', () => {
  it('과로 세는 교재는 과 번호 그대로', () => {
    expect(unitChip(lv(1), 3)).toBe('3과');
    expect(lessonName(lv(1), lv(1).lessons[0])).toBe('1과 Cafe Complaint');
    expect(noLabel(lv(1), 3)).toBe('03');
  });
  it('회차로 세는 Lv.3 · 4 는 과 번호(101 …)가 아니라 목록 순서로', () => {
    expect(unitChipAt(3, 101)).toBe('1회');
    expect(unitChipAt(4, 102)).toBe('2회');
    expect(noLabel(lv(3), 101)).toBe('101');
    expect(lessonName(lv(4), lv(4).lessons[0])).toBe('1회 The Present');
  });
});

describe('비회원 무료 과 — 목록 첫 과(회)', () => {
  it('Lv.1 1과 · Lv.3 첫 회(101)는 열리고 둘째부터 잠겨요', () => {
    expect(isFreeLesson(1, 1)).toBe(true);
    expect(isFreeLesson(1, 2)).toBe(false);
    expect(isFreeLesson(3, 101)).toBe(true);
    expect(isFreeLesson(4, 102)).toBe(false);
  });
});

describe('단계 이름 · 번호 · 지금 할 단계', () => {
  it('Lv.1 Bank 는 교재 Bank 이름, 상황 활동은 교재 활동 이름 (홈 맵도 같아요)', () => {
    expect(stepTitleAt(1, 1, { id: 'bank', t: 'Bank 퀴즈' })).not.toBe('Bank 퀴즈');
    expect(stepTitleAt(1, 1, { id: 'sit', t: '상황 활동' })).not.toBe('상황 활동');
  });
  it('시작 창 머리 글자는 과 전체 단계 번호', () => {
    expect(stepKick('main', 4)).toBe('본학습 · 4단계');
  });
  it('마지막으로 연 단계가 안 끝났으면 그 단계 · 끝났으면 앞에서 첫 안 한 단계 · 다 끝나면 -1', () => {
    const ids = ['a', 'b', 'c'];
    expect(nowStepIndex(ids, (id) => id === 'a', 'c')).toBe(2);
    expect(nowStepIndex(ids, (id) => id === 'a' || id === 'c', 'c')).toBe(1);
    expect(nowStepIndex(ids, () => true, 'b')).toBe(-1);
  });
});

describe('조사', () => {
  it.each([
    ['2과', '를'],
    ['1회', '를'],
    ['퀘스트 3', '을'],
    ['퀘스트 2', '를'],
  ])('%s + 을/를 → %s', (w, j) => expect(josa(w, '을', '를')).toBe(j));
});
