/**
 * 내 리워드 작은 메달 (맨 위 세 칸 라벨 앞 · 스파크 모으기 줄 왼쪽 · 2026-12-04).
 * 배지 모두 보기(app/(app)/me/badges.tsx)의 입체 동그라미(my-blocks RaisedCircle: 색 고리 · 잉크 선 · 밝은 안쪽 원 · 흰 반짝임)를
 * 그대로 쓰고, 가운데에 굵은 선 아이콘(2.2 · 잉크)을 얹어요 — 배지와 한 식구로 보이게.
 * 진행이 있으면 메달 둘레에 진행 고리(노랑), 다 받았으면 오른쪽 아래 작은 체크 도장.
 */
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { RaisedCircle } from '@/components/my/my-blocks';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

export type MedalGlyphName = 'flame' | 'cal' | 'users' | 'chat' | 'trophy' | 'gift' | 'target' | 'p' | 'home' | 'bolt' | 'book';

type MedalProps = {
  bg: string;
  size: number;
  glyph?: MedalGlyphName;
  /** 아이콘 대신 가운데 글자 ('3/7') */
  label?: string;
  /** 안쪽 원을 더 밝게 (아직 안 한 줄 · 부드럽게) */
  soft?: boolean;
  /** 다 받음 — 오른쪽 아래 체크 도장 */
  check?: boolean;
  /** 둘레 진행 고리 */
  progress?: { cur: number; need: number } | null;
};

/** 작은 크기에선 잉크 선을 조금 가늘게 (배지 칸 52 = 2pt) */
const lineFor = (size: number) => (size < 30 ? 1.5 : 1.8);

export function Medal({ bg, size, glyph, label, soft = false, check = false, progress = null }: MedalProps) {
  // 진행 고리가 있으면 그만큼 메달을 줄여요 (바깥 크기는 그대로)
  const ring = progress ? Math.max(4, Math.round(size * 0.11)) : 0;
  const inner = progress ? size - ring * 2 - 2 : size;
  const iconSize = Math.round(inner * 0.5);
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {progress ? <ProgressRing size={size} stroke={ring} cur={progress.cur} need={progress.need} /> : null}
      <View style={[styles.medal, { width: inner, height: inner, left: (size - inner) / 2, top: (size - inner) / 2 }]}>
        <RaisedCircle bg={bg} size={inner} lineW={lineFor(inner)} inner={soft ? 0.72 : 0.5} />
        <View style={styles.center}>
          {label ? (
            <PText style={[styles.label, { fontSize: inner * 0.29, lineHeight: inner * 0.38 }]}>{label}</PText>
          ) : glyph ? (
            <MedalGlyph name={glyph} size={iconSize} />
          ) : null}
        </View>
      </View>
      {check ? <CheckSeal size={Math.max(14, Math.round(size * 0.42))} /> : null}
    </View>
  );
}

/** 메달 둘레 진행 고리 — 빈 자리 · 노랑 채움 · 잉크 테 두 줄 (전에 쓰던 진행 고리와 같은 결) */
function ProgressRing({ size, stroke, cur, need }: { size: number; stroke: number; cur: number; need: number }) {
  const c = size / 2;
  const r = (size - stroke) / 2 - 1;
  const len = 2 * Math.PI * r;
  const p = need > 0 ? Math.min(1, cur / need) : 0;
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Circle cx={c} cy={c} r={r} fill="none" stroke={Colors.track} strokeWidth={stroke} />
      {p > 0 ? <Circle cx={c} cy={c} r={r} fill="none" stroke={Colors.yellow} strokeWidth={stroke} strokeDasharray={`${len * p} ${len}`} strokeLinecap="round" transform={`rotate(-90 ${c} ${c})`} /> : null}
      <Circle cx={c} cy={c} r={r + stroke / 2} fill="none" stroke={Colors.ink} strokeWidth={1.5} />
    </Svg>
  );
}

/** 다 받음 도장 — 노랑 동그라미 · 잉크 테 · 굵은 체크 */
function CheckSeal({ size }: { size: number }) {
  return (
    <View style={[styles.seal, { width: size, height: size, borderRadius: size / 2 }]}>
      <Svg width={size * 0.7} height={size * 0.7} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M5 12.5l4.5 4.5L19 7.5" />
      </Svg>
    </View>
  );
}

/** 메달 가운데 굵은 선 아이콘 (24 상자 · 배지 아이콘과 같은 2.2 굵기 · 속은 한 가지 색만) */
export function MedalGlyph({ name, size }: { name: MedalGlyphName; size: number }) {
  if (name === 'p') {
    return <PText style={[styles.p, { fontSize: size * 0.95, lineHeight: size * 1.1 }]}>P</PText>;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      {GLYPH[name]}
    </Svg>
  );
}

const GLYPH: Record<Exclude<MedalGlyphName, 'p'>, ReactNode> = {
  flame: <Path d="M12 2.5c2 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-6 1-9z" fill={Colors.yellow} />,
  cal: (
    <>
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} fill={Colors.white} />
      <Path d="M3.5 10h17M8.5 3v4M15.5 3v4" />
      <Path d="M9 14.8l2 2 4-4" />
    </>
  ),
  users: (
    <>
      <Circle cx={9} cy={8} r={3.6} fill={Colors.white} />
      <Path d="M2.5 20.5a6.5 6.5 0 0 1 13 0z" fill={Colors.white} />
      <Path d="M15.5 4.6a3.6 3.6 0 0 1 0 6.8M18 14a5.8 5.8 0 0 1 3.5 6.5" />
    </>
  ),
  chat: (
    <>
      <Path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.2-4.6A8.5 8.5 0 1 1 20.5 12z" fill={Colors.white} />
      <Path d="M8.3 12h.01M12 12h.01M15.7 12h.01" strokeWidth={3} />
    </>
  ),
  trophy: (
    <>
      <Path d="M7 3.5h10v6a5 5 0 0 1-10 0z" fill={Colors.yellow} />
      <Path d="M7 5.5H3.8c0 3.4 1.4 5 3.6 5.3M17 5.5h3.2c0 3.4-1.4 5-3.6 5.3M12 14.5v3.5M8 21h8" />
    </>
  ),
  gift: (
    <>
      <Path d="M4.5 11h15v9.5h-15zM3 7.5h18V11H3z" fill={Colors.yellow} />
      <Path d="M12 7.5v13M12 7.5C10.5 4.5 7 4.5 7 6.3S10 7.5 12 7.5zm0 0c1.5-3 5-3 5-1.2s-3 1.2-5 1.2z" />
    </>
  ),
  target: (
    <>
      <Circle cx={12} cy={12} r={8.5} fill={Colors.white} />
      <Circle cx={12} cy={12} r={4.5} />
      <Circle cx={12} cy={12} r={1} fill={Colors.ink} />
    </>
  ),
  home: (
    <>
      <Path d="M4.5 20V10l7.5-6 7.5 6v10z" fill={Colors.white} />
      <Path d="M10 20v-5h4v5" />
    </>
  ),
  bolt: <Path d="M13.5 2.5 5 13.5h6.5L10 21.5l9-12h-6.5z" fill={Colors.yellow} />,
  // 펼친 책 — 포인트 칸 '학습' 칩 (사용자 요청 2026-12-05 · 홈 집 모양은 학습으로 안 읽혀요)
  book: (
    <>
      <Path d="M12 6.5C10 4.8 7 4.3 3 4.8v13.5c4-.5 7 0 9 1.7 2-1.7 5-2.2 9-1.7V4.8c-4-.5-7 0-9 1.7z" fill={Colors.white} />
      <Path d="M12 6.5V20" />
    </>
  ),
};

const styles = StyleSheet.create({
  medal: { position: 'absolute' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: Font.display, letterSpacing: -0.4, color: Colors.ink },
  p: { fontFamily: Font.display, color: Colors.ink, textAlign: 'center' },
  seal: { position: 'absolute', right: -3, bottom: -3, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.yellow },
});
