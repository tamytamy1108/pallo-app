/**
 * 가이드 화면은 띄울 때만 불러요 (tutorial-host) — 이미 다 본 사람은 앱을 켤 때 가이드 그림 · 예시 화면을 읽지 않아요 (2026-12-09).
 * 띄울 차례가 되면 그때 불러서 예전과 똑같이 보여요.
 */
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { TutorialHost } from '../tutorial-host';

const mockState: { active: 'first' | 'member' | null } = { active: null };
const mockLoaded = { first: 0, member: 0 };

jest.mock('../state', () => ({
  useActiveTutorial: () => mockState.active,
  endReplay: jest.fn(),
  isReplaying: () => false,
  putOffMemberGuide: jest.fn(),
}));
jest.mock('@/api/use-tutorials', () => ({ useCompleteTutorial: () => ({ mutate: jest.fn() }), useTutorialsDue: () => ({ firstGuide: true, memberGuide: true }) }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('../first-guide', () => {
  mockLoaded.first += 1;
  const { Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
  return { FirstGuide: () => <T>처음 사용 가이드</T> };
});
jest.mock('../member-guide', () => {
  mockLoaded.member += 1;
  const { Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
  return { MemberGuide: () => <T>멤버 가이드</T> };
});

it('띄울 가이드가 없으면 가이드 화면을 불러오지 않아요', async () => {
  mockState.active = null;
  const r = await render(
    <>
      <Text>홈</Text>
      <TutorialHost />
    </>,
  );
  expect(r.getByText('홈')).toBeTruthy();
  expect(r.queryByText('처음 사용 가이드')).toBeNull();
  expect(mockLoaded).toEqual({ first: 0, member: 0 });
});

it('띄울 차례가 되면 그 가이드만 불러와서 보여요', async () => {
  mockState.active = 'first';
  const r = await render(<TutorialHost />);
  expect(r.getByText('처음 사용 가이드')).toBeTruthy();
  expect(mockLoaded).toEqual({ first: 1, member: 0 });

  mockState.active = 'member';
  await r.rerender(<TutorialHost />);
  expect(r.getByText('멤버 가이드')).toBeTruthy();
  expect(mockLoaded).toEqual({ first: 1, member: 1 });
});
