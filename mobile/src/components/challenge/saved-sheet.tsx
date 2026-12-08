import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useSetChallengeSaved } from '@/api/use-challenge-lounge';
import { useSavedChallenges } from '@/api/use-my-activity';
import { Pressable } from '@/components/ui/pressable';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { seeAt, SEE } from '@/lib/see';
import { findChallenge, isExpr, meaningOf, planText, useChallengeState, type Challenge, type ChView } from '@/data/challenge';

import { HeartButton, openChallenge } from './cards';
import { ChCover } from './cover';
import { SUB } from './parts';

/** 찜한 챌린지 (최근 찜한 게 위) — 없어진 챌린지는 빼요 */
export const savedChallenges = (s: ChView): Challenge[] =>
  Object.keys(s.saved)
    .reverse()
    .map((id) => findChallenge(s, id))
    .filter((p): p is Challenge => !!p);

export const useSavedChallengeCount = () => savedChallenges(useChallengeState()).length;

/** 저장함 화면 위 줄 제목: 받으면 개수까지 ('찜한 챌린지 3개') — 목록과 같은 쿼리라 한 번만 받아요 */
export function useSavedChallengesTitle() {
  const q = useSavedChallenges(true);
  return q.list ? `찜한 챌린지 ${q.list.length}개` : '찜한 챌린지';
}

/** 찜한 챌린지 목록 몸통: 챌린지 카드 · 표현 창의 하트로 모아요. 누르면 그 챌린지가 지금 화면 위에 쌓여요 (저장함 화면 /me/saved?box=challenges 의 몸통) */
export function SavedChallengesList() {
  // GET /me/saved-challenges (api/use-my-activity) — 하트(찜 · 찜 취소)는 PUT · DELETE /challenges/{id}/save
  const q = useSavedChallenges(true);
  const list = q.list ?? [];
  const go = (p: Challenge) => openChallenge(p);
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!list.length) return <PText style={styles.empty}>{'챌린지 카드의 하트를 누르면 여기 모여요.'}</PText>;
  return (
    <>
      {list.map((p, i) => (
        <View key={p.id} style={[styles.row, i > 0 && styles.line]}>
          <Pressable onPress={() => go(p)} accessibilityRole="button" accessibilityLabel={`${isExpr(p) ? p.hl : p.name} 열기`} style={styles.main}>
            <ChCover p={p} size={42} style={styles.cover} />
            <View style={styles.tx}>
              <PText numberOfLines={1} style={styles.t}>
                {isExpr(p) ? p.hl || p.name : p.name}
              </PText>
              <PText numberOfLines={1} style={styles.sub}>
                {isExpr(p) ? `표현 챌린지 · ${meaningOf(p)}` : planText(p)}
              </PText>
            </View>
          </Pressable>
          <SavedHeart id={p.id} />
        </View>
      ))}
    </>
  );
}

/**
 * 찜한 챌린지 줄의 하트 — 목록에 있으니 켜진 채로 시작해요. 누르면 바로 바뀌고 서버로 보내요(api/use-challenge-lounge — 끝나면 목록을 다시 받아
 * 찜을 푼 줄은 빠져요). 실패하면 원래대로 돌아가고 오류를 알려요. 같은 줄에서 다시 누르면 찜하기로 돌아가요.
 */
function SavedHeart({ id }: { id: string }) {
  const save = useSetChallengeSaved();
  const [on, setOn] = useState(true);
  const onPress = () => {
    const next = !on;
    sfx('tap');
    setOn(next);
    save.mutate(
      { id, on: next },
      {
        onSuccess: () => (next ? showToast('찜했어요 · 마이 › 찜한 챌린지', seeAt(SEE.savedChallenges)) : showToast('찜을 취소했어요')),
        onError: (e) => {
          setOn(!next);
          showToast(apiErrorMessage(e));
        },
      },
    );
  };
  return <HeartButton on={on} size={32} onPress={onPress} disabled={save.isPending} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  line: { borderTopWidth: 1.5, borderColor: Colors.line },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cover: { width: 42, height: 42, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  tx: { flex: 1, minWidth: 0, gap: 2 },
  t: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  sub: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: SUB },
  empty: { textAlign: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10, fontFamily: Font.body700, fontSize: 14, lineHeight: 22, color: Colors.inkSub },
});
