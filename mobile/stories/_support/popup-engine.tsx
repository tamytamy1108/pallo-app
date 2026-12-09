import { useEffect, useLayoutEffect } from 'react';

import type { MyBadge } from '@/api/badges';
import type { RejectedLink } from '@/api/branch-summary';
import type { MyPopup } from '@/api/my-popups';
import { queryKeys } from '@/api/queries';
import { persistPopupDismiss, useMyPopupRequests } from '@/api/use-my-popups';
import { PopupHost } from '@/components/popups/popup-host';
import type { LaunchPopup } from '@/data/home';
import { popupHost, resetPopupEngine, usePopups } from '@/state/popup-engine';

/**
 * 알림 팝업 스토리 — 서버 응답(GET /me/popups)을 캐시에 채우면 앱과 같은 길(엔진 요청 → 엔진 자리 PopupHost)로 그려요.
 * 엔진은 탭 화면에서만 띄우니 주소를 탭으로 두고(route), 스토리마다 줄 · 숨김을 비워요(beforeEach).
 */
function ServerPopupsStory() {
  const requests = useMyPopupRequests();
  const popups = usePopups();
  useLayoutEffect(() => popupHost.setPersist(persistPopupDismiss), []);
  useEffect(() => {
    requests?.forEach(popups.request);
  }, [requests, popups]);
  return <PopupHost />;
}

export const engine = {
  component: ServerPopupsStory,
  parameters: { route: { pathname: '/(tabs)/home' } },
  beforeEach: () => {
    resetPopupEngine();
    return () => resetPopupEngine();
  },
};

/** 서버 팝업 한 장씩 — 서버가 주는 id · 숨김 그대로 */
const base = { rejectedLink: null, reward: null, badge: null, notices: null };
export const serverPopup = {
  rejected: (l: RejectedLink): MyPopup => ({ ...base, id: `linkRejected:${l.id}`, type: 'LINK_REJECTED', hide: 'FOREVER', rejectedLink: l }),
  badge: (b: MyBadge): MyPopup => ({ ...base, id: `badge:${b.code}`, type: 'BADGE', hide: 'FOREVER', badge: b }),
  notices: (list: LaunchPopup[]): MyPopup => ({ ...base, id: `notice:${list.map((n) => n.id).join(',')}`, type: 'NOTICE', hide: 'SESSION', notices: list }),
};

/** `parameters.queries` 한 줄 — 이 팝업들을 서버가 준 것처럼 */
export const withPopups = (rows: MyPopup[]) => [queryKeys.myPopups, rows] as const;
