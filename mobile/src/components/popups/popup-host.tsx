import { useSegments } from 'expo-router';
import { useEffect, useLayoutEffect, type ComponentType } from 'react';

import { LinkRejectedPopup, useLinkRejectedPopups } from '@/components/home/link-rejected-popup';
import { NoticePopup, useNoticePopups } from '@/components/home/launch-popup';
import { BadgePopup, useBadgePopups } from '@/components/my/badge-celebrate';
import { RewardPopup, useRewardPopups } from '@/components/my/reward-sheet';
import { useTutorialShowing } from '@/components/tutorial/state';
import { useOpenLayerCount } from '@/components/ui/sheet-stack';
import { useMe } from '@/state/me';
import { finishPopup, setPopupOwner, takeNextPopup, usePopupEngine, type PopupKind, type PopupPayloads } from '@/state/popup-engine';

/*
 * 앱이 알아서 띄우는 알림 팝업을 한 곳에서 (app/_layout · 로그인 · 가입을 마친 뒤).
 * 사용자가 눌러서 여는 시트 · 팝업은 여기를 거치지 않아요 — 그 화면이 바로 열어요.
 *
 * 새 알림 팝업을 더하려면:
 *   1) state/popup-engine 의 PopupPayloads · POPUP_ORDER 에 종류를 넣고
 *   2) 런처 훅(데이터를 보고 requestPopup)을 아래 InfoPopups 에서 부르고
 *   3) 그리기 부품({ payload, done })을 RENDERERS 에 넣어요.
 */

/** 종류 → 그리기 부품. done 은 다 닫힌 뒤 불러요 (다음 차례로) */
const RENDERERS: { [K in PopupKind]: ComponentType<{ payload: PopupPayloads[K]; done: () => void }> } = {
  linkRejected: LinkRejectedPopup,
  reward: RewardPopup,
  badge: BadgePopup,
  notice: NoticePopup,
};

/** 탭 화면이 올라오는 움직임이 끝난 뒤 띄워요 */
export const POPUP_SHOW_DELAY_MS = 600;

export function InfoPopups() {
  // 처리됨은 사용자별로 적어요 — 런처(useEffect)보다 먼저 정해요
  const userId = useMe().id;
  useLayoutEffect(() => setPopupOwner(userId), [userId]);
  useLinkRejectedPopups();
  useRewardPopups();
  useBadgePopups();
  useNoticePopups();
  return <PopupHost />;
}

/**
 * 엔진 줄에서 하나씩 꺼내 그려요.
 * - 띄우기 시작: 탭 화면이 맨 앞 · 튜토리얼 없음 · 다른 창(사용자가 연 시트 · 팝업)이 하나도 없을 때
 * - 떠 있는 동안 탭이 아닌 화면이 위로 열리면(알림 · 링크로 레슨에 바로 들어감) 내려 두고, 탭으로 돌아오면 다시 그려요
 */
export function PopupHost() {
  const { current, queue } = usePopupEngine();
  const onTab = (useSegments() as string[]).includes('(tabs)');
  const tutorial = useTutorialShowing();
  const layers = useOpenLayerCount();
  const front = onTab && !tutorial;

  useEffect(() => {
    if (current || !queue.length || !front || layers > 0) return;
    const t = setTimeout(takeNextPopup, POPUP_SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [current, queue.length, front, layers]);

  if (!current || !front) return null;
  const Render = RENDERERS[current.kind] as ComponentType<{ payload: unknown; done: () => void }>;
  return <Render key={current.id} payload={current.payload} done={() => finishPopup(current.id)} />;
}
