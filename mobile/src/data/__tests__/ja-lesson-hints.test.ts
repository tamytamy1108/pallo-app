import { getJaLesson } from '@/data/ja/levels';
import { jaTasks } from '@/data/ja/tasks';

/**
 * 일본어 레슨 힌트 (마지막 점검 2026-12-07 · 디자인 기준 '화면에 이미 보이는 건 힌트로 다시 주지 않아요'):
 * - 힌트가 화면 글(머리 패턴 · 뜻 · 문제 · 한국어)을 그대로 되풀이하지 않아요 — 읽기 힌트는 화면에 빠진 요미가나가 있을 때만
 * - 카드 · 따라 말하기 문제의 힌트가 정답 문장을 통째로 보여 주지 않아요
 */
const plain = (s: string) => s.replace(/《[^》]*》/g, '').replace(/[\s『』「」·、。！？!?,.\-+/]/g, '');
const rubies = (s: string) => (s.match(/《/g) ?? []).length;
const IDS = ['jpat', 'jdlg', 'jword', 'jex', 'jact', 'jtalk', 'jquiz', 'jextra', 'jvoc', 'jwarm', 'jjread', 'jdisc', 'jcheck', 'jsample'];

type T = { type: string; en?: string; ko?: string; hint?: string; hints?: { k: string; text: string }[]; head?: { pattern?: string; meaning?: string }; q?: { en?: string; ko?: string } };

describe('일본어 레슨 힌트', () => {
  it('화면에 보이는 걸 되풀이하거나 정답을 통째로 보여 주는 힌트가 없어요', () => {
    const bad: string[] = [];
    for (const lv of [10, 11, 12, 13, 14]) {
      for (let u = 1; u <= 40; u++) {
        const D = getJaLesson(lv, u);
        if (!D) continue;
        for (const id of IDS) {
          let tasks: T[];
          try {
            tasks = jaTasks(D, id, 'k') as unknown as T[];
          } catch {
            continue;
          }
          tasks.forEach((t, i) => {
            const shown = [t.head?.pattern, t.head?.meaning, t.q?.en, t.q?.ko, t.ko, t.head ? t.hint : undefined].filter((x): x is string => !!x).map(plain);
            const all = shown.join('');
            for (const h of t.hints ?? []) {
              const p = plain(h.text);
              if (h.k === '읽기' && t.q?.en && rubies(t.q.en) < rubies(h.text)) continue;
              // 카드 읽기: 카드(정답 문장 낱말)에 이미 같은 읽기가 보이면 겹쳐요
              if (h.k === '카드 읽기' && t.en && h.text.split(/\s{3}/).some((part) => t.en?.includes(part))) bad.push(`Lv${lv} ${u}과 ${id} #${i + 1} 카드 읽기가 카드와 겹쳐요`);
              if (h.k === '카드 읽기') continue;
              if (p && (shown.some((s) => s.includes(p)) || all.includes(p))) bad.push(`Lv${lv} ${u}과 ${id} #${i + 1} ${h.k}`);
              if (t.type !== 'pick' && t.en && plain(t.en).length > 3 && p === plain(t.en)) bad.push(`정답 노출 Lv${lv} ${u}과 ${id} #${i + 1} ${h.k}`);
            }
          });
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
