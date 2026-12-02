/** Lv.0 · 1 · 2 점검 고치기 (2026-12-02) — 퍼즐 보기 · 문장 나누기 · 스피킹 퀴즈 뽑기 · 패턴 글자 · 미션 글자 */
import { LESSONS0_ALL, puzzleTasks } from '@/data/lesson-lv0';
import { LV1_01 } from '@/data/lesson-lv1';
import { LV2_01 } from '@/data/lesson-lv2';
import { patRe, speakItems, speakQuizTasks, splitSentences, type PickTask } from '@/data/lessons';

const same = (a: string, b: string) => a.replace(/’/g, "'").toLowerCase() === b.replace(/’/g, "'").toLowerCase();

describe('Lv.0 퍼즐 빈칸 보기', () => {
  it('정답 하나 + 대소문자만 다른 같은 말 없이 4개 · 문법상 맞는 다른 시제가 섞이지 않아요', () => {
    for (let n = 0; n < 30; n += 1) {
      for (const D of LESSONS0_ALL) {
        const picks = puzzleTasks(D).filter((t): t is PickTask => t.type === 'pick');
        for (const t of picks) {
          expect(t.opts).toHaveLength(4);
          const ans = t.opts[t.ans];
          expect(t.opts.filter((o) => same(o, ans))).toHaveLength(1);
          if (t.q?.en?.startsWith('She ___')) {
            // She ___ happy. 에 was · will be (She ___ English. 에 studied) 가 오지 않아요
            expect(t.opts.filter((o) => ['was', 'will be', 'studied', 'drank'].includes(o))).toHaveLength(0);
          }
          // 기본 문장이 문제 아래 작은 줄에 보여요
          expect(t.q?.ko).toContain('기본 문장');
        }
      }
    }
  });
});

describe('My Story 문장 나누기', () => {
  it('따옴표 안 문장에서 자르지 않고, 닫는 따옴표 뒤에서 잘라요', () => {
    const para = 'I was at home last Friday. I said, "I’d like to order chicken." I asked, "Do you have extra sauce?" I said, "There is a problem. It doesn’t come on time." So I called the store. In the end, they sent a new one.';
    expect(splitSentences(para)).toEqual([
      'I was at home last Friday.',
      'I said, "I’d like to order chicken."',
      'I asked, "Do you have extra sauce?"',
      'I said, "There is a problem. It doesn’t come on time."',
      'So I called the store.',
      'In the end, they sent a new one.',
    ]);
  });
});

describe('스피킹 퀴즈 뽑기', () => {
  it('8문제에 패턴 세 개와 Bank 가 모두 나와요', () => {
    const items = speakItems(LV1_01);
    for (let n = 0; n < 40; n += 1) {
      const qs = speakQuizTasks(items).map((t) => t.en);
      expect(qs).toHaveLength(8);
      expect(new Set(qs).size).toBe(8);
      for (const g of ['p1', 'p2', 'p3', 'bank']) expect(items.some((it) => it.group === g && qs.includes(it.en))).toBe(true);
    }
  });
});

describe('오늘의 패턴 글자', () => {
  const p3 = LV1_01.patterns[2];
  it("Lv.1 It doesn't / isn't: It's not · 주어가 다른 꼴도 찾아요", () => {
    for (const s of ["It's not hot.", 'It’s not iced.', "My soup isn't hot enough.", "The remote doesn't work.", "It doesn't fit."]) expect(patRe(p3).test(s)).toBe(true);
    expect(patRe(p3).test("I don't like it.")).toBe(false);
  });
  it('Lv.2 not in the mood · not … until 은 not 이 있어야 해요', () => {
    const [p1, , p3b] = LV2_01.patterns;
    expect(patRe(p1).test('I’m not in the mood for coffee.')).toBe(true);
    expect(patRe(p1).test('I’m in the mood for coffee.')).toBe(false);
    expect(patRe(p3b).test('I didn’t sleep until 2 a.m.')).toBe(true);
    expect(patRe(p3b).test("I won't leave till it stops.")).toBe(true);
    expect(patRe(p3b).test('I worked until 9.')).toBe(false);
  });
});

describe('Lv.2 상황 역할극 미션', () => {
  const hit = (k: number, v: string) => new RegExp(LV2_01.act?.turns[k].re ?? '$^', 'i').test(v.replace(/’/g, "'"));
  it('추천 답은 모두 그 차례 미션을 통과해요 (대문자 · 둥근 따옴표 포함)', () => {
    LV2_01.act?.replies.forEach((rs, k) => rs.forEach((r) => expect(hit(k, r)).toBe(true)));
  });
  it("'안 돼' 쪽 말은 통과시키지 않아요", () => {
    expect(hit(0, "I'm not sure.")).toBe(false);
    expect(hit(0, "I don't understand.")).toBe(false);
    expect(hit(2, 'Look at that book.')).toBe(false);
  });
  it('미션 수 = 차례 수 · 마지막 다음 줄은 마무리 인사', () => {
    const A = LV2_01.act;
    expect(A?.replies).toHaveLength(A?.turns.length ?? 0);
    expect(A?.lines[A.turns.length]?.[0]).toMatch(/Deal!/);
  });
});

describe('Lv.0 한글 발음 표기', () => {
  it('같은 낱말은 어느 문장에서나 같은 발음 표기 (밋 · 미트처럼 갈리지 않게)', () => {
    const seen = new Map<string, Set<string>>();
    for (const D of LESSONS0_ALL) {
      const lines: [string, string][] = [
        ...Object.values(D.words).flatMap((ws) => ws.map((w) => [w[0], w[1]] as [string, string])),
        ...D.puzzles.map((p) => [p.base[0], p.base[1]] as [string, string]),
        ...D.drill.map((d) => [d[0], d[1]] as [string, string]),
        ...D.free.map((d) => [d[0], d[1]] as [string, string]),
      ];
      for (const [en, pron] of lines) {
        const ew = en.match(/[A-Za-z’']+/g) ?? [];
        const pw = pron.replace(/\?/g, '').split(/\s+/).filter(Boolean);
        if (ew.length !== pw.length) continue;
        ew.forEach((w, k) => seen.set(w.toLowerCase(), new Set([...(seen.get(w.toLowerCase()) ?? []), pw[k]])));
      }
    }
    const split = [...seen].filter(([, v]) => v.size > 1).map(([w, v]) => `${w}: ${[...v].join(' / ')}`);
    expect(split).toEqual([]);
  });
});
