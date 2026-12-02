import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { StyleSheet, View } from 'react-native';

import { ChapterGate } from '@/components/common/member-lock';
import { PText } from '@/components/ui/text';
import { Colors, Spacing } from '@/constants/theme';
import { resetLockHits } from '@/state/lock-hits';

function Chapter({ label }: { label: string }) {
  return (
    <View style={styles.real}>
      <PText variant="headline">{label}</PText>
      <PText color={Colors.inkSub}>과 · 퀘스트 내용이 그대로 보여요.</PText>
    </View>
  );
}

/** 과 · 퀘스트 화면 틀 — 비회원은 교재마다 첫 과(회) · 상황 맵마다 첫 퀘스트만. 그 밖은 위 줄 + '○○는 지점 회원이 되면 열려요'. */
const meta = {
  title: 'Common/ChapterGate',
  component: ChapterGate,
  args: { free: false, label: '2과', children: <Chapter label="2과" /> },
  beforeEach: () => {
    resetLockHits();
    return resetLockHits;
  },
} satisfies Meta<typeof ChapterGate>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 비회원 · 첫 과 — 열려 있어요 */
export const GuestFreeChapter: Story = { globals: { userKind: 'guest' }, args: { free: true, label: '1과', children: <Chapter label="1과" /> } };
/** 비회원 · 둘째 과 — 잠겨요 */
export const GuestLocked: Story = { globals: { userKind: 'guest' } };
/** 연동 대기 · 둘째 과 */
export const PendingLocked: Story = { globals: { userKind: 'pending' } };
/** 체험 예약 · 둘째 과 */
export const TrialLocked: Story = { globals: { userKind: 'trial' } };
/** 상황 맵 퀘스트 */
export const SceneLocked: Story = { globals: { userKind: 'guest' }, args: { free: false, label: '퀘스트 2', children: <Chapter label="퀘스트 2" /> } };
/** Lv.3 회차 — 과 번호 101 이어도 첫 회는 열려요 (목록 순서) */
export const GuestFirstSession: Story = { globals: { userKind: 'guest' }, args: { free: true, label: '1회', children: <Chapter label="1회" /> } };
/** 회원 — 모두 열려요 */
export const Member: Story = { globals: { userKind: 'member' } };

const styles = StyleSheet.create({ real: { flex: 1, padding: Spacing.gutter, gap: Spacing.tight } });
