import type { Decorator, Meta, StoryObj } from '@storybook/react-native-web-vite';
import { View } from 'react-native';

import { EmptyIsland } from '@/components/library/empty-island';


/** 교재 · 상황 맵이 아직 없는 언어의 빈 섬 그림 — 이름표 글자만 바뀐다. */
/** 라이브러리 탭의 지도 칸과 같은 크기 · 테두리 (지도는 칸을 꽉 채워 그려요) */
const mapFrame: Decorator = (Story) => (
  <View style={{ padding: 20 }}>
    <View style={{ aspectRatio: 340 / 430, borderWidth: 2, borderColor: '#1E1A2B', borderRadius: 26, overflow: 'hidden', backgroundColor: '#BFE4EC' }}>
      <Story />
    </View>
  </View>
);

const meta = {
  title: 'Library/EmptyIsland',
  component: EmptyIsland,
  args: { tag: '중국어 섬 · 커밍순' },
  decorators: [mapFrame],
} satisfies Meta<typeof EmptyIsland>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 스터디 맵 (교재 없는 언어) */
export const StudyMap: Story = {};
/** 상황 맵 (맵 없는 언어) */
export const SituationMap: Story = { args: { tag: '중국어 맵 · 커밍순' } };
