import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { useRef, useState } from 'react';

import { NewChallengeSheet } from '@/components/challenge/new-challenge';

/**
 * 챌린지 열기 (`/challenge/new`, ?expr=<id,id> 이면 내 표현함에서 고른 표현을 골라 둔 채로).
 * 프로토타입처럼 앞 화면 위에 키 큰 시트로 떠요(투명 화면 옵션은 (app)/_layout.tsx). 닫으면 앞 화면으로.
 * - 일상 챌린지를 신청하면(승인 대기) 그 챌린지 상세로 — 만든 사람에게는 '매니저의 개설 승인을 기다리고 있어요' 안내가 보여요
 * - 같은 표현 챌린지로 가면 그 챌린지 창의 문장 입력칸부터(?write=1)
 */
export default function NewChallengeScreen() {
  const { expr } = useLocalSearchParams<{ expr?: string }>();
  const [open, setOpen] = useState(true);
  const next = useRef<{ id: string; write: boolean } | null>(null);
  const preset = String(expr ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const leave = () => {
    const p = next.current;
    if (p) router.replace({ pathname: '/challenge/[id]', params: p.write ? { id: p.id, write: '1' } : { id: p.id } });
    else if (router.canGoBack()) router.back();
    else router.replace('/lounge');
  };
  const go = (id: string, write: boolean) => {
    next.current = { id, write };
    setOpen(false);
  };
  return (
    <NewChallengeSheet
      open={open}
      preset={preset}
      onClose={() => setOpen(false)}
      onClosed={leave}
      onGoChallenge={(p) => go(p.id, true)}
      onCreated={(id) => go(id, false)}
    />
  );
}
