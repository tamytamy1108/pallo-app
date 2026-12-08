import { useTutorialsDue } from '@/api/use-tutorials';
import { createStore } from '@/lib/store';

/*
 * 지금 어느 튜토리얼을 띄울지 — 차례는 서버 /me 의 tutorials 하나로 정하고(api/use-tutorials), 기기에는 아무것도 남기지 않아요.
 * 앱이 따로 갖는 건 이번 실행 동안의 두 가지뿐:
 * - 다시 보기: 마이 › 설정 › 도움에서 연 가이드 (서버 값은 바꾸지 않아요)
 * - [나중에]: 자동으로 뜬 멤버 가이드를 이번 실행에서만 내려 둠 (다음에 앱을 켜면 다시 떠요)
 * 처음 사용 가이드가 먼저, 끝나면 멤버 가이드.
 */

export type Guide = 'first' | 'member';

const replayStore = createStore<Guide | null>(null);
const laterStore = createStore(false);

/** 지금 띄울 가이드 (없으면 null) */
export function useActiveTutorial(): Guide | null {
  const due = useTutorialsDue();
  const replay = replayStore.useStore();
  const later = laterStore.useStore();
  if (replay) return replay;
  if (due.firstGuide) return 'first';
  if (due.memberGuide && !later) return 'member';
  return null;
}

/** 튜토리얼이 떠 있거나 곧 뜰 차례 — 공지 팝업 · 반려 팝업 · 배지 시트가 겹치지 않게 기다려요 */
export const useTutorialShowing = () => useActiveTutorial() !== null;

/** 설정 › 도움 '앱 사용 가이드' · '멤버 가이드' — 끝내도 서버 값은 그대로 */
export const replayTutorial = (guide: Guide) => replayStore.set(guide);

/** 다시 보기를 닫았어요 */
export const endReplay = () => replayStore.set(null);
export const isReplaying = () => replayStore.get() !== null;

/** [나중에] — 자동으로 뜬 멤버 가이드를 이번 실행에서만 내려 둬요 */
export const putOffMemberGuide = () => laterStore.set(true);
