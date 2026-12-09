import { useSegments } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, type ComponentType } from 'react';

import { persistPopupDismiss, useMyPopupRequests, useRefreshPopupSources } from '@/api/use-my-popups';
import { LinkRejectedPopup } from '@/components/home/link-rejected-popup';
import { NoticePopup } from '@/components/home/launch-popup';
import { BadgePopup } from '@/components/my/badge-celebrate';
import { RewardPopup } from '@/components/my/reward-sheet';
import { useTutorialShowing } from '@/components/tutorial/state';
import { useOpenLayerCount } from '@/components/ui/sheet-stack';
import { useMe } from '@/state/me';
import { popupHost, usePopups, type PopupHide, type PopupKind, type PopupPayloads } from '@/state/popup-engine';

/*
 * 앱이 알아서 띄우는 알림 팝업을 한 곳에서 (app/_layout · 로그인 · 가입을 마친 뒤).
 * 사용자가 눌러서 여는 시트 · 팝업은 여기를 거치지 않아요 — 그 화면이 바로 열어요.
 *
 * 무엇을 띄울지는 서버가 GET /me/popups 하나로 정해요 (종류별 판정 = 백엔드 MyPopupProvider). 앱은 받은 대로 엔진에 넣어요.
 * 새 알림 팝업을 더하려면: 서버에 provider 하나 → 앱은
 *   1) state/popup-engine 의 PopupPayloads · POPUP_ORDER 에 종류를 넣고
 *   2) api/use-my-popups 의 종류 이름 · toPopupRequest 에 한 줄
 *   3) 그리기 부품({ payload, done })을 RENDERERS 에 넣어요.
 * 다시 안 띄우기도 엔진이 해요 — 서버가 준 hide(FOREVER 면 띄우는 순간 서버에도 남김), '오늘은 그만 보기'처럼 닫을 때 고르면 done('today').
 */

/** 그리기 부품이 받는 것 — done: 다 닫힌 뒤 불러요 (다음 차례로). hide 를 넘기면 요청의 기본 숨김 대신 그걸로 */
export type PopupViewProps<K extends PopupKind> = { payload: PopupPayloads[K]; done: (hide?: PopupHide) => void };

/** 종류 → 그리기 부품 */
const RENDERERS: { [K in PopupKind]: ComponentType<PopupViewProps<K>> } = {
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
  useLayoutEffect(() => {
    popupHost.setOwner(userId);
    popupHost.setPersist(persistPopupDismiss);
  }, [userId]);
  useServerPopups();
  useRefreshOnTabSwitch();
  return <PopupHost />;
}

/** 서버가 준 알림 팝업을 엔진에 맡겨요 — 이미 띄웠거나 숨긴 것은 엔진이 걸러요 */
function useServerPopups() {
  const requests = useMyPopupRequests();
  const popups = usePopups();
  useEffect(() => {
    requests?.forEach(popups.request);
  }, [requests, popups]);
}

/** 지금 탭 이름 ((tabs) 바로 아래 · 그룹 첫 화면이면 home) — 탭이 아닌 화면(쌓인 화면 · 레슨 등)이면 null */
export function tabOf(segments: readonly string[]): string | null {
  const i = segments.indexOf('(tabs)');
  return i < 0 ? null : (segments[i + 1] ?? 'home');
}

/**
 * 탭을 옮기면 팝업 원천을 다시 받아요 — 푸시를 꺼 둔 사용자도 쓰는 중에 새 알림을 보게.
 * 탭 위에 화면이 쌓였다 돌아온 것(같은 탭)은 안 받아요. 처음 탭에 들어올 때도 안 받아요 (앱을 켤 때 이미 받았어요).
 */
function useRefreshOnTabSwitch() {
  const tab = tabOf(useSegments() as string[]);
  const refresh = useRefreshPopupSources();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!tab) return;
    if (last.current && last.current !== tab) refresh();
    last.current = tab;
  }, [tab, refresh]);
}

/**
 * 엔진 줄에서 하나씩 꺼내 그려요.
 * - 띄우기 시작: 탭 화면이 맨 앞 · 튜토리얼 없음 · 다른 창(사용자가 연 시트 · 팝업)이 하나도 없을 때
 * - 떠 있는 동안 탭이 아닌 화면이 위로 열리면(알림 · 링크로 레슨에 바로 들어감) 내려 두고, 탭으로 돌아오면 다시 그려요
 */
export function PopupHost() {
  const { current, queue } = popupHost.useQueue();
  const onTab = (useSegments() as string[]).includes('(tabs)');
  const tutorial = useTutorialShowing();
  const layers = useOpenLayerCount();
  const front = onTab && !tutorial;

  useEffect(() => {
    if (current || !queue.length || !front || layers > 0) return;
    const t = setTimeout(popupHost.take, POPUP_SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [current, queue.length, front, layers]);

  if (!current || !front) return null;
  const Render = RENDERERS[current.kind] as ComponentType<{ payload: unknown; done: (hide?: PopupHide) => void }>;
  return <Render key={current.id} payload={current.payload} done={(hide) => popupHost.finish(current.id, hide)} />;
}
