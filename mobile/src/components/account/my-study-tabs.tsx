import type { StudyTab } from '@/api/my-page';

import { CardTabs, MyLeadCard, MyStudyCard } from './my-study-card';

/**
 * 마이 · 내 스터디 전체 보기의 카드 (탭이 둘 이상이면 카드 맨 위 탭): 리딩 팀(프로) · 내 스터디 · 지점마다 멤버십.
 * value · onChange 로 고른 탭을 바깥(전체 보기)도 알아요 — 아래 칸(맡은 세션 · 지난 신청 · 최근 출석)이 따라 바뀌어요.
 */
export function StudyTabs({ tabs, value, onChange }: { tabs: StudyTab[]; value: string; onChange: (key: string) => void }) {
  const cur = tabs.find((t) => t.key === value) ?? tabs[0];
  if (!cur) return null;
  const head = tabs.length > 1 ? <CardTabs tabs={tabs.map((t) => ({ key: t.key, label: t.label }))} value={cur.key} onChange={onChange} /> : null;
  return cur.kind === 'lead' ? <MyLeadCard leading={cur.lead} head={head} /> : <MyStudyCard key={cur.key} study={cur.study} title={false} head={head} />;
}
