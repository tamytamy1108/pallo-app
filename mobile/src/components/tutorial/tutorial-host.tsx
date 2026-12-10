import { router } from '@/lib/router';

import { useCompleteTutorial, useTutorialsDue } from '@/api/use-tutorials';
import type { TutorialKind } from '@/api/tutorials';

import { endReplay, isReplaying, putOffMemberGuide, useActiveTutorial } from './state';

/*
 * 가이드 화면은 띄울 때만 불러요 — 이미 다 본 사람(거의 모두)은 앱을 켤 때 가이드 그림 · 예시 화면을 읽을 필요가 없어요.
 * 띄우는 순간 한 번 불러오고, 보이는 모습 · 순서는 같아요.
 */
const firstGuide = () => require('./first-guide') as typeof import('./first-guide');
const memberGuide = () => require('./member-guide') as typeof import('./member-guide');

/**
 * 튜토리얼을 띄우는 곳 — 맨 바깥 틀(app/_layout)에 한 번만, 가입까지 끝낸 사람에게만 있어요.
 * 어느 가이드를 띄울지는 ./state(useActiveTutorial: 서버 /me 의 tutorials + 이번 실행의 다시 보기 · [나중에]).
 * 끝내면(끝까지 봤거나 건너뜀) 서버에 알려요 — 설정에서 다시 본 거라면 서버 값은 그대로 두고 닫기만.
 */
export function TutorialHost() {
  const active = useActiveTutorial();
  const due = useTutorialsDue();
  const complete = useCompleteTutorial();

  const finish = (kind: TutorialKind) => {
    const wasDue = kind === 'FIRST_GUIDE' ? due.firstGuide : due.memberGuide;
    if (isReplaying()) endReplay();
    if (wasDue) complete.mutate(kind);
  };

  if (active === 'first') {
    const { FirstGuide } = firstGuide();
    return <FirstGuide key="first" onClose={() => finish('FIRST_GUIDE')} />;
  }
  if (active === 'member') {
    const { MemberGuide } = memberGuide();
    return (
      <MemberGuide
        key="member"
        onDone={(to) => {
          finish('MEMBER_GUIDE');
          if (to === 'my') router.navigate('/my');
        }}
        onLater={() => (isReplaying() ? endReplay() : putOffMemberGuide())}
      />
    );
  }
  return null;
}
