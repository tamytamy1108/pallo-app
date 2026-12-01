import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

import { Appear } from '@/components/ui/appear';
import { BodyArt } from '@/components/character/body-art';
import { useMyAvatar } from '@/state/avatar';
import { useOnboarding } from '@/state/onboarding';

import { Bob } from './fx-motion';

/*
 * 내 팔로로: 캐릭터 고르기에서 고른 팔로로가 다음 화면부터 같이 다녀요. 그림은 서버 팔로로 그림(components/character/body-art).
 * 큰 캐릭터 자리에만 둬요: 연동 확인 중(link-wait) · 예약 확정 무대(done-stage). 양식 화면 · 진행 바에는 두지 않아요.
 */

/** 몸 그림 원본 520 × 332 */
export const BODY_RATIO = 332 / 520;

/** 내 팔로로 code — 가입 중엔 캐릭터 고르기에서 고른 것, 가입을 마친 뒤엔 마이 캐릭터(서버 GET /me/avatar)의 몸 */
export function useMyBody() {
  const done = useOnboarding((o) => o.done);
  const picked = useOnboarding((o) => o.body);
  const mine = useMyAvatar().body;
  return done ? mine : picked;
}

/**
 * 내 팔로로 한 장 (폭 width · 높이는 그림 비율대로).
 * bob: 둥실 떠 있기 · hop: 나타날 때 아래에서 통 (delay 뒤). 움직임 줄이기면 가만히.
 */
export function MyPalloro({ width, bob, hop, delay = 0, style }: { width: number; bob?: boolean; hop?: boolean; delay?: number; style?: StyleProp<ViewStyle> }) {
  const code = useMyBody();
  const box = { width, height: Math.round(width * BODY_RATIO) };
  const img = <BodyArt code={code} />;
  const body = bob ? (
    <Bob amp={Math.max(3, width * 0.05)} ms={2600} tilt={2} style={box}>
      {img}
    </Bob>
  ) : (
    <View style={box}>{img}</View>
  );
  return hop ? (
    <Appear kind="reactHop" delay={delay} style={[box, style]}>
      {body}
    </Appear>
  ) : (
    <View style={[box, style]}>{body}</View>
  );
}
