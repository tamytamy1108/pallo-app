import { useEffect, useState } from 'react';

import { NameStage } from '@/components/onboarding/start-stage';
import { useMyBody } from '@/components/onboarding/start-palloro';
import { sfx } from '@/lib/feedback';
import { useMe } from '@/state/me';

/** 분홍 축하 한마디 (가입 무대의 'HELLO,' 자리) — 다 맞히면 PERFECT, 아니면 단계마다 하나 */
const CHEERS = ['NICE,', 'GREAT,', 'YAY,', 'BRAVO,', 'GOOD JOB,'] as const;
export function cheerOf(key: string, perfect: boolean) {
  if (perfect) return 'PERFECT,';
  const h = [...key].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 997, 7);
  return CHEERS[h % CHEERS.length];
}

/**
 * 단계 완료 무대: 가입 때 닉네임 · 팔로로 고르기 무대 카드 그대로 — 어두운 무대 · 흔들리는 조명 · 분홍 무대 · 내 팔로로.
 * 'HELLO,' 대신 축하 한마디 + 내 닉네임. 나타난 뒤 팔로로가 통 뛰고(팔로로 고를 때처럼) 닉네임에서 스파크가 터져요.
 */
export function StepStage({ greet }: { greet: string }) {
  const name = useMe((m) => m.name);
  const body = useMyBody();
  const [hop, setHop] = useState<string | undefined>(undefined);
  const [cheer, setCheer] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => {
      setHop('in');
      sfx('hop');
    }, 450);
    const b = setTimeout(() => setCheer(true), 900);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  return <NameStage kind="character" name={name} hero={body} greet={greet} swapKey={hop} cheer={cheer} label={`${greet} ${name}!`} />;
}
