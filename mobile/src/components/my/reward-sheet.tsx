import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { AvatarStage } from '@/components/character/avatar';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { type Avatar } from '@/data/my';
import { avBgs, avItem } from '@/state/av-catalog';
import { haptic, sfx } from '@/lib/feedback';
import { cloneAvatar, useMyAvatar } from '@/state/avatar';
import { useMarkRewardSeen, useRewardBook } from '@/api/use-rewards';
import { eul } from '@/state/rewards';
import { usePopups } from '@/state/popup-engine';

/** 보상 아이템을 입혀 본 모습 (배경은 'bg:' 키) */
export function wearReward(a: Avatar, keys: readonly string[]): Avatar {
  const x = cloneAvatar(a);
  keys.forEach((k) => {
    const it = avItem(k);
    if (k.startsWith('bg:')) x.bg = k.slice(3);
    else if (it) x.eq[it.cat] = k;
  });
  return x;
}

/**
 * 시즌 보상을 받았을 때 한 번 뜨는 창 — 팝업 엔진(state/popup-engine)에 맡겨요 (언제 · 차례 · 두 번 안 띄우기는 엔진).
 * 서버가 조건(예: 12월 출석 7일)을 채운 걸 보고 밤 정산에서 넣어 주면(인앱 알림 + 푸시 REWARD), 다음에 앱을 열 때 이 창이 떠요
 * (GET /me/rewards 에서 받았지만 seen=false 인 보상 · 닫으면 POST /me/rewards/seen).
 */
export function useRewardPopups() {
  const unseen = useRewardBook().unseen;
  const popups = usePopups();
  useEffect(() => {
    if (unseen) popups.request({ id: `reward:${unseen}`, kind: 'reward', payload: unseen });
  }, [unseen, popups]);
}

/**
 * 보상 한 장 (엔진이 그려요): 내 캐릭터가 받은 아이템을 입은 모습 · 무엇을 채워서 받았는지 · [나중에] [입어 보기](꾸미기에 입혀서 열려요 · 저장은 직접).
 * done: 다 닫힌 뒤
 */
export function RewardPopup({ payload: id, done }: { payload: string; done: () => void }) {
  const book = useRewardBook();
  const markRewardSeen = useMarkRewardSeen();
  const av = useMyAvatar();
  const [open, setOpen] = useState(true);
  const [go, setGo] = useState<Href | null>(null);
  const r = book.byId[id];
  // 장부에 없는 보상(그새 목록이 바뀜)이면 띄우지 않고 넘겨요
  useEffect(() => {
    if (!r) done();
  }, [r, done]);
  if (!r) return null;
  const close = (to?: Href) => {
    setGo(to ?? null);
    setOpen(false);
    markRewardSeen(id);
  };
  const names = r.items.map((k) => (k.startsWith('bg:') ? `${avBgs().find((b) => b.id === k.slice(3))?.name ?? ''} 배경` : (avItem(k)?.name ?? k))).join(' · ');
  return (
    <Sheet
      open={open}
      onClose={() => close()}
      onClosed={() => {
        done();
        if (go) router.push(go);
      }}
      label={`${r.name} 받음`}
      footer={
        <>
          <Button label="나중에" variant="secondary" wide onPress={() => close()} />
          <Button
            label="입어 보기"
            wide
            onPress={() => {
              sfx('pick');
              haptic('success');
              close(`/me/customize?try=${id}` as Href);
            }}
          />
        </>
      }>
      <AvatarStage av={wearReward(av, r.items)} width={260} border style={styles.stage} />
      <PText style={styles.kicker} color={Colors.purple}>
        SEASON REWARD
      </PText>
      <PText style={styles.title} accessibilityRole="header">
        {`${r.name}${eul(r.name)} 받았어요!`}
      </PText>
      <PText style={styles.body} color={Colors.inkSub}>
        {`${r.rule}${eul(r.rule)} 채워서 자동으로 들어왔어요.\n${names}`}
      </PText>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stage: { alignSelf: 'center' },
  kicker: { textAlign: 'center', fontFamily: Font.display, fontSize: 11, lineHeight: 15, letterSpacing: 1.4 },
  title: { textAlign: 'center', fontFamily: Font.body900, fontSize: 21, lineHeight: 28, letterSpacing: -0.5 },
  body: { textAlign: 'center', fontFamily: Font.body600, fontSize: 13.5, lineHeight: 21 },
});
