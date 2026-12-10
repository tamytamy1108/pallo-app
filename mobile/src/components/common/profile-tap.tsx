import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { runAfterSheetClose } from '@/components/ui/sheet';
import { Pressable } from '@/components/ui/pressable';
import { sfx } from '@/lib/feedback';
import { getMe } from '@/state/me';

/**
 * 누구의 프로필인지 — 실서버 프로필(GET /members/{code}/profile)은 회원 code 로만 찾아요. 닉네임은 겹칠 수 있어서 이름으로 열면 못 불러와요.
 * code: 회원 code (서버 값 · 없으면 이름으로 — 가짜 서버 · 예시 화면은 이름으로 찾아요) · me: 나인지 (서버 판정 · 모르면 이름으로)
 */
export type ProfileWho = { name: string; code?: string | null; me?: boolean };

/** 프로필 주소: 나면 마이, 아니면 /me/profile/[code (없으면 이름)] — 앱의 얼굴 · 이름 누르기는 모두 이 한 곳으로 정해요 */
export function profileHref({ name, code, me }: ProfileWho): Href {
  if (me ?? (!code && name === getMe().name)) return '/my';
  return `/me/profile/${encodeURIComponent(code || name)}` as Href;
}

/**
 * 멤버 프로필 열기 (이름만 넘기면 예전처럼 이름으로 — 내 이름이면 마이).
 * 앱 어디서든 얼굴 · 이름을 누르면 이걸로 열어요.
 */
export function openProfile(who: string | ProfileWho) {
  const w = typeof who === 'string' ? { name: who } : who;
  // 나면 이름 · code 가 없어도 마이로 (예: 12-07 전 서버의 챌린지 목록은 연 사람 code · 이름이 없어요)
  if (!w.me && !w.code && !w.name) return;
  sfx('tap');
  router.push(profileHref(w));
}

/** 시트 안에서 누를 때: 시트를 먼저 닫고 다 내려간 뒤에 프로필을 열어요 (시트 위에 화면이 겹치지 않게) */
export function openProfileFromSheet(who: string | ProfileWho, closeSheet: () => void) {
  const w = typeof who === 'string' ? { name: who } : who;
  if (!w.me && !w.code && !w.name) return;
  runAfterSheetClose(() => openProfile(w));
  closeSheet();
}

/** 얼굴 · 이름을 감싸서 누르면 프로필이 열리게 해요 (code · me 를 주면 그걸로) */
export function ProfileTap({ name, code, me, children, style, onPress }: { name: string; code?: string | null; me?: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress ?? (() => openProfile({ name, code, me }))} disabled={!name && !code && !me} accessibilityRole="button" accessibilityLabel={`${name} 프로필`} hitSlop={4} style={style}>
      {children}
    </Pressable>
  );
}
