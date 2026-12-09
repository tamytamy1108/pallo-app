import { PopupHost } from '@/components/popups/popup-host';
import { resetPopupEngine } from '@/state/popup-engine';

/**
 * 알림 팝업 스토리 — 런처 훅(데이터 → 엔진에 요청)과 팝업 엔진 자리(PopupHost)를 함께 그려요.
 * 엔진은 탭 화면에서만 띄우니 주소를 탭으로 두고(route), 스토리마다 줄 · 처리됨을 비워요(beforeEach).
 */
export function engineStory(useLauncher: () => void) {
  function LauncherStory() {
    useLauncher();
    return <PopupHost />;
  }
  return {
    component: LauncherStory,
    parameters: { route: { pathname: '/(tabs)/home' } },
    beforeEach: () => {
      resetPopupEngine();
      return () => resetPopupEngine();
    },
  };
}
