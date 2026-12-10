/** 낱말 카드는 문장부호 없이 읽어요 — 'friend?' 를 묻는 말투로 읽던 것 (2026-12-10) */
import { cardSpoken } from '@/lib/card-spoken';

test.each([
  ['friend?', 'friend'],
  ['friend.', 'friend'],
  ['friends,', 'friends'],
  ["friend's", "friend's"],
  ['“Hi!”', 'Hi'],
  ['seat—', 'seat'],
  ['ください。', 'ください'],
  ['何ですか？', '何ですか'],
  ['Mr.', 'Mr'],
])('%s → %s', (card, spoken) => {
  expect(cardSpoken(card)).toBe(spoken);
});
