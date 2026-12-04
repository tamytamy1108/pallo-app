import { useEffect, useState } from 'react';

import { ENTER_LAND, NameStage } from '@/components/onboarding/start-stage';
import { useMyBody } from '@/components/onboarding/start-palloro';
import { useSayReaction } from '@/components/lesson/react-voice';
import { sfx } from '@/lib/feedback';
import { useMe } from '@/state/me';

/**
 * 분홍 축하 한마디 (가입 무대의 'HELLO,' 자리): 맞힌 비율 구간마다 다른 묶음에서 하나를 골라요 (구간끼리 겹치는 말 없이).
 * 한 줄에 들어가게 짧게 (Anton 글씨 폭 'TRY AGAIN,' · 'FLAWLESS,' 정도까지).
 * 문제 없는 단계는 마친 것만 축하해요.
 */
const CHEERS = {
  none: ['YAY,', 'NICE,', 'HOORAY,', 'DONE,', 'WOOHOO,'],
  /** 50% 이하: 힘 빠지지 않게 */
  low: ['NICE TRY,', 'HANG ON,', 'ALL GOOD,', 'TRY AGAIN,', 'STEP UP,'],
  /** 51 ~ 80% */
  mid: ['GOOD JOB,', 'NOT BAD,', 'ON TRACK,', 'ALMOST,', 'GOOD,'],
  /** 81 ~ 89% */
  good: ['GREAT,', 'NICE ONE,', 'NEAT,', 'SWEET,', 'COOL,'],
  /** 90 ~ 99% */
  high: ['AWESOME,', 'BRILLIANT,', 'SUPERB,', 'ON FIRE,', 'BRAVO,'],
  /** 다 맞힘 */
  perfect: ['PERFECT,', 'FLAWLESS,', 'AMAZING,', 'LEGEND,', 'WOW,'],
} as const;
export function cheerOf(correct: number, total: number) {
  const pct = total > 0 ? (correct / total) * 100 : -1;
  const set =
    pct < 0 ? CHEERS.none : pct >= 100 ? CHEERS.perfect : pct >= 90 ? CHEERS.high : pct > 80 ? CHEERS.good : pct > 50 ? CHEERS.mid : CHEERS.low;
  return set[Math.floor(Math.random() * set.length)];
}

/**
 * 단계 완료 무대: 가입 때 닉네임 · 팔로로 고르기 무대 카드 그대로 — 어두운 무대 · 흔들리는 조명 · 분홍 무대 · 내 팔로로.
 * 'HELLO,' 대신 축하 한마디 + 내 닉네임. 팔로로가 무대 바닥에서 뿅 튀어 올라 등장하고(닿으면 납작 · 통 · 한 번 더 깡충 · 몸 흔들기), 닉네임에서 스파크가 터져요.
 */
export function StepStage({ greet }: { greet: string }) {
  const name = useMe((m) => m.name);
  const body = useMyBody();
  const [cheer, setCheer] = useState(false);
  // 분홍 한마디만 소리로 ('NICE TRY,' → 'Nice try!' · 닉네임은 안 읽어요 · 축하 종소리 · '통' 뒤에 · 사용자 요청 2026-12-04)
  useSayReaction(greet, ENTER_LAND + 260);
  useEffect(() => {
    // 무대에 닿는 순간 '통' 소리 · 조금 뒤 닉네임에서 스파크
    const a = setTimeout(() => sfx('hop'), ENTER_LAND);
    const b = setTimeout(() => setCheer(true), ENTER_LAND + 260);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  return <NameStage kind="character" name={name} body={body} greet={greet} enter cheer={cheer} label={`${greet} ${name}!`} />;
}
