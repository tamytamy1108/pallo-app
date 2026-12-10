/**
 * 낱말 카드 글: 앞뒤 문장부호를 떼요 — 'friend?' 를 그대로 읽으면 낱말 하나를 묻는 말투로 올려 읽어서 발음이 이상하게 들렸어요
 * (중급 미션 익히기 'Can I bring a friend?' · 테스터 신고 2026-12-10). 낱말 안의 ' 는 그대로 (friend's).
 */
export const cardSpoken = (text: string) => text.trim().replace(/^[\s"“”‘'(\[「『]+|[\s.,!?;:…—–"“”’)\]」』。、？！]+$/g, '');
