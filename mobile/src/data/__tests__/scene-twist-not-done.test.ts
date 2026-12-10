/**
 * 돌발 상황이 내가 앞에서 이미 한 일을 다시 시키면 안 돼요.
 * 고급 '입국 심사'에서 여권이랑 돌아가는 표를 줬는데, 돌발 미션이 돌아가는 표를 또 보여 달라고 했어요 (테스터 신고 2026-12-10).
 * 돌발 상황이 무언가를 보여 달라고 하면, 그 물건은 도착 · 미션 문장(모든 난이도)에 미리 나오면 안 돼요.
 */
import { SCENE_CONTENT } from '@/data/situation-content';

/** 보여 달라 · 달라고 하는 물건: 돌발 직원 말에 이 말이 있으면, 앞 문장에 같은 말이 나오면 안 돼요 */
const ASKED_ITEMS = [
  'return ticket', 'passport', 'boarding pass', 'receipt', 'ticket', 'booking', 'id', 'card', 'student card',
  '帰りの 航空券', 'パスポート', '搭乗券', '学生証', '名刺', 'レシート',
];
/** 상대 물건을 받는 말(名刺を 頂戴します)은 내가 준 게 아니에요 */
const RECEIVES = /頂戴|いただきます|Thank you for your/i;
const ASKS = /\b(show|see|have|need)\b|見せて|いただけますか|ありますか/i;

test('돌발 상황은 앞에서 이미 준 물건을 다시 달라고 하지 않아요', () => {
  const bad: string[] = [];
  for (const [id, c] of Object.entries(SCENE_CONTENT)) {
    const f = c.flow;
    if (!f?.twist) continue;
    const ask = f.twist.staff[0];
    if (!ASKS.test(ask)) continue;
    const items = ASKED_ITEMS.filter((it) => new RegExp(`(^|[^a-z])${it}([^a-z]|$)`, 'i').test(ask));
    for (const m of [f.arrive, ...f.mis]) {
      if (!m) continue;
      m.lv.forEach((line, lv) => {
        if (RECEIVES.test(line)) return;
        for (const it of items) if (new RegExp(`(^|[^a-z])${it}([^a-z]|$)`, 'i').test(line)) bad.push(`${id} Lv.${lv} "${line}" ← 돌발 "${ask}"`);
      });
    }
  }
  expect(bad).toEqual([]);
});
