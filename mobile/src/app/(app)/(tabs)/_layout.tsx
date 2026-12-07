import { BadgeCelebrateHost } from '@/components/my/badge-celebrate';
import { FirstGuideHost } from '@/components/common/first-guide';
import { MemberGuideHost } from '@/components/my/member-guide';
import TabBar from '@/components/tab-bar';

/**
 * 아래 탭 5개. 로그인 · 가입을 마친 사람만 여기에 와요 — 판정과 화면 이동은 app/_layout.tsx (Stack.Protected) 가 해요.
 * 새 배지 축하 시트는 탭 화면 위에서만 떠요 (레슨 · 글쓰기 같은 겹친 화면 도중에는 끼어들지 않게).
 */
/**
 * 탭 묶음의 기본 탭 = 홈. 학습 화면처럼 탭 위에 겹친 화면으로 바로 들어왔다가(새로고침 · 알림 · 링크) 닫으면
 * 아래 깔린 탭 묶음으로 돌아가는데, 이 값이 없으면 마지막 탭(마이)이 열렸어요.
 */
export const unstable_settings = { initialRouteName: 'home' };

export default function TabsLayout() {
  return (
    <>
      <TabBar />
      <BadgeCelebrateHost />
      <FirstGuideHost />
      <MemberGuideHost />
    </>
  );
}
