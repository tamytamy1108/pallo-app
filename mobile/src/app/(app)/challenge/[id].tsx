import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';

import { SCREEN } from '@/lib/transitions';
import { ChxSheet } from '@/components/challenge/chx-sheet';
import { DailyDetail } from '@/components/challenge/daily-detail';
import { findChallenge, isExpr, useChallengeState, type Challenge } from '@/data/challenge';

const back = () => (router.canGoBack() ? router.back() : router.replace('/lounge'));

/**
 * 챌린지 상세 (`/challenge/:id`, ?write=1 이면 일상 챌린지는 오늘 인증 시트부터 · 표현 챌린지는 문장 입력칸부터).
 * - 일상 챌린지: 상세 화면 — 서버(GET /challenges/{id}). 없는 id · 볼 수 없는 챌린지는 상세가 안내해요
 * - 표현 챌린지(예시 데이터, 삭제 예정): 나만의 문장 완성하기 창 (chxSheet) — 앞 화면 위에 시트로 떠요
 */
export default function ChallengeScreen() {
  const { id, write } = useLocalSearchParams<{ id: string; write?: string }>();
  const s = useChallengeState();
  const p = findChallenge(s, String(id));

  if (p && isExpr(p)) return <ExprWindow p={p} write={write === '1'} />;
  return (
    <>
      <Stack.Screen options={SCREEN.push} />
      <DailyDetail id={String(id)} autoVerify={write === '1'} />
    </>
  );
}

/** 표현 챌린지: 투명한 화면 위에 창만 — 닫으면 앞 화면으로 */
function ExprWindow({ p, write }: { p: Challenge; write: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Stack.Screen options={SCREEN.overlay} />
      <ChxSheet p={p} open={open} write={write} onClose={() => setOpen(false)} onClosed={back} />
    </>
  );
}
