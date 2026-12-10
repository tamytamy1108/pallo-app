import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, Spacing } from '@/constants/theme';
import { LANGS, type SituationMap, type SoonMap } from '@/data/library';
import { showToast } from '@/components/ui/toast';
import { haptic, sfx } from '@/lib/feedback';
import { ChipScroll } from '@/components/ui/chip-scroll';
import { useCenterChip } from '@/lib/center-chip';

const NEW_PINK = '#E0486E';

/** 언어 배지 (프로토타입 .g) */
export function LangBadge({ i, size = 22 }: { i: number; size?: number }) {
  const l = LANGS[i];
  return (
    <View style={[styles.g, { width: size, height: size, backgroundColor: l.color }]}>
      <PText style={[styles.gText, { color: l.ink }]}>{l.g}</PText>
    </View>
  );
}

/**
 * 제목 '라이브러리' + 공부하는 언어 고르기 (프로토타입 .st-head · .st-lang · .st-lmenu). 메뉴 밖을 누르면 닫히게 open 은 화면이 가져요
 * canPick(i) = 그 언어에 열린 맵이 있는지 — 없으면 메뉴에서 흐리게, 누르면 흔들리고 '곧 열려요'
 */
export function LibHead({ lang, onLang, open, setOpen, canPick }: { lang: number; onLang: (i: number) => void; open: boolean; setOpen: (o: boolean | ((x: boolean) => boolean)) => void; canPick: (i: number) => boolean }) {
  return (
    <View style={styles.head}>
      {/* 화면 제목은 영어 · 탭 버튼은 한국어 그대로 (2026-11-25) */}
      <PText variant="headline" accessibilityRole="header" accessibilityLabel="라이브러리" style={styles.title}>
        Library
      </PText>
      <View style={styles.lwrap}>
        <Pressable
          onPress={() => {
            sfx('tap');
            setOpen((o) => !o);
          }}
          accessibilityRole="button"
          accessibilityLabel={`공부하는 언어 ${LANGS[lang].ko}`}
          accessibilityState={{ expanded: open }}
          hitSlop={4}>
          {({ pressed }) => (
            <Raised radius={18} pressed={pressed}>
              <View style={styles.lang}>
                <LangBadge i={lang} />
                <PText style={styles.langText}>{LANGS[lang].ko}</PText>
                <Svg width={12} height={12} viewBox="0 0 12 12">
                  <Path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke={Colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </View>
            </Raised>
          )}
        </Pressable>
        {open && (
          <View style={styles.menu} accessibilityRole="menu">
            {LANGS.map((l, i) => (
              <LangItem
                key={l.ko}
                i={i}
                on={i === lang}
                locked={i !== lang && !canPick(i)}
                onPick={() => {
                  setOpen(false);
                  if (i === lang) return;
                  sfx('tap');
                  onLang(i);
                }}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

/** 언어 메뉴 한 줄. 맵이 없는 언어(locked)는 흐리게 — 누르면 좌우로 부르르 + '곧 열려요' 안내, 메뉴는 그대로 열려 있어요 */
function LangItem({ i, on, locked, onPick }: { i: number; on: boolean; locked: boolean; onPick: () => void }) {
  const x = useSharedValue(0);
  const still = useReducedMotion();
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const l = LANGS[i];
  return (
    <Animated.View style={shake}>
      <Pressable
        accessibilityRole="menuitem"
        accessibilityState={{ checked: on, disabled: locked }}
        accessibilityHint={locked ? '커밍순' : undefined}
        onPress={() => {
          if (!locked) return onPick();
          sfx('soft');
          haptic('warning');
          if (!still) x.set(withSequence(withTiming(-8, { duration: 60 }), withTiming(8, { duration: 80 }), withTiming(-6, { duration: 70 }), withTiming(4, { duration: 60 }), withTiming(0, { duration: 60 })));
          showToast(`${l.ko} 맵은 커밍순이에요`);
        }}
        style={({ pressed }) => [styles.mItem, on && styles.mOn, pressed && !locked && styles.mPressed]}>
        <View style={[styles.mRow, locked && styles.mOff]}>
          <LangBadge i={i} />
          <PText style={[styles.mText, on && { fontFamily: Font.body900 }]}>{l.ko}</PText>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * 언어 고르기 칩 — 상황 맵 칩 (SitChips) 모양 + 언어 배지. 홈 스터디 맵 레벨 시트 · 마이 전체 진도에서 써요.
 * langs = LANGS 번호들 (교재가 있는 언어만) · soon(i) = 아직 안 여는 언어 — 흐리게, 누르면 흔들리고 '곧 열려요' (라이브러리 언어 메뉴와 같아요)
 */
export function LangChips({ langs, current, onPick, soon }: { langs: readonly number[]; current: number; onPick: (i: number) => void; soon?: (i: number) => boolean }) {
  return (
    <View style={styles.langChips} accessibilityRole="tablist">
      {langs.map((i) => (
        <LangChip key={LANGS[i].ko} i={i} on={i === current} locked={i !== current && !!soon?.(i)} onPick={() => onPick(i)} />
      ))}
    </View>
  );
}

/** 언어 칩 하나. locked 면 흐리게 — 누르면 좌우로 부르르 + '곧 열려요' (LangItem 과 같아요) */
function LangChip({ i, on, locked, onPick }: { i: number; on: boolean; locked: boolean; onPick: () => void }) {
  const x = useSharedValue(0);
  const still = useReducedMotion();
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const l = LANGS[i];
  return (
    <Animated.View style={shake}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: on, disabled: locked }}
        accessibilityLabel={`${l.ko} 교재`}
        accessibilityHint={locked ? '커밍순' : undefined}
        onPress={() => {
          if (on) return;
          if (locked) {
            sfx('soft');
            haptic('warning');
            if (!still) x.set(withSequence(withTiming(-8, { duration: 60 }), withTiming(8, { duration: 80 }), withTiming(-6, { duration: 70 }), withTiming(4, { duration: 60 }), withTiming(0, { duration: 60 })));
            showToast(`${l.ko} 맵은 커밍순이에요`);
            return;
          }
          sfx('tap');
          onPick();
        }}
        style={({ pressed }) => [styles.chip, styles.langChip, on && styles.chipOn, pressed && !locked && styles.pressed]}>
        <View style={[styles.langChipIn, locked && styles.mOff]}>
          <LangBadge i={i} />
          <PText style={[styles.chipText, on && { color: Colors.white }]}>{l.ko}</PText>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** 스터디 맵 | 상황 맵 (프로토타입 .st-mtabs) */
export function MapTabs({ sitMode, sitNew, onMode }: { sitMode: boolean; sitNew: boolean; onMode: (sit: boolean) => void }) {
  const tab = (sit: boolean, label: string, isNew = false) => {
    const on = sit === sitMode;
    return (
      <Pressable
        key={label}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        onPress={() => {
          if (on) return;
          sfx('tap');
          onMode(sit);
        }}
        style={styles.mtab}>
        <PText style={[styles.mtabText, on && { color: Colors.ink }]}>{label}</PText>
        {isNew && (
          <PText style={styles.mtabNew} accessibilityLabel="새 맵">
            NEW
          </PText>
        )}
        {on && <View style={styles.mtabBar} />}
      </Pressable>
    );
  };
  return (
    <View style={styles.mtabs} accessibilityRole="tablist">
      {tab(false, '스터디 맵')}
      {tab(true, '상황 맵', sitNew)}
    </View>
  );
}

type SitChipsProps = {
  maps: SituationMap[];
  soons: SoonMap[];
  current: string;
  isNew: (m: SituationMap) => boolean;
  onPick: (id: string) => void;
  onSoon: () => void;
};

/** 상황 맵 고르기 칩 (프로토타입 .st-schips): 새 맵은 NEW, 곧 열릴 맵은 점선 — 라이브러리 상황 맵 탭에서 써요 */
/** 칩 줄이 접히고 펴지는 시간 — 아래 지도 판이 바뀌는 시간(LibraryWorld FADE 200)과 같이 움직여요 */
const CHIPS_SLIDE = { duration: 220, easing: Easing.out(Easing.cubic) };

/**
 * 상황 맵 칩 줄 자리: 스터디 맵 ↔ 상황 맵을 오갈 때 칩 줄이 툭 생기고 사라지면 지도 판이 한 번에 튀어요 — 줄 높이를 스르르 접고 펴서
 * 지도 판이 같이 미끄러지게 해요 (사용자 2026-12-11 "스터디 맵에는 칩이 없어서 넘어갈 때 어색해")
 * 접혀 있을 때도 칩은 그대로 두어(누를 수만 없게) 다시 펼 때 새로 그리지 않아요.
 */
export function ChipsSlot({ open, children }: { open: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const [rowH, setRowH] = useState(0);
  const t = useSharedValue(open ? 1 : 0);
  const first = useRef(true);
  useEffect(() => {
    // 처음 그릴 때는 움직이지 않아요 (탭을 처음 열 때 칩 줄이 펴지는 게 보이면 이상해요)
    t.set(first.current || still ? (open ? 1 : 0) : withTiming(open ? 1 : 0, CHIPS_SLIDE));
    first.current = false;
  }, [open, still, t]);
  // 펼친 높이 = 줄 높이 + 아래 간격 — 접히면 간격까지 0 이라 지도 판이 칩 줄 자리만큼 정확히 올라가요
  // 줄 높이를 재기 전(첫 그림)에는 높이를 정하지 않아요 — 0 으로 두면 펼친 채 열 때 한 번 잘렸다 툭 커졌어요 (리뷰 2026-12-11)
  const measured = rowH > 0;
  // 재기 전 펼친 칸은 아래 간격(14)을 안쪽으로 채워 둬요 — 안 그러면 첫 그림에서 지도 판이 14 위로 겹쳤다 내려가요.
  // 잰 뒤에는 꼭 0 으로 되돌려요: 움직임 스타일은 처음 값을 붙들고 있어, 빼기만 하면 14 가 남아 접어도 14 틈이 생겼어요 (리뷰 2026-12-11)
  const slot = useAnimatedStyle(() => (measured ? { height: (rowH + Spacing.stack) * t.value, opacity: t.value, paddingBottom: 0 } : { opacity: t.value, paddingBottom: open ? Spacing.stack : 0 }));
  // 접힌 칩은 웹 Tab 키로도 못 가요 (aria-hidden 만으로는 포커스가 들어가요)
  const webClosed = Platform.OS === 'web' && !open ? ({ inert: true } as object) : null;
  return (
    <Animated.View style={[styles.chipsSlot, !measured && !open && styles.chipsSlotShut, slot]} pointerEvents={open ? 'box-none' : 'none'} aria-hidden={!open} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} {...webClosed}>
      <View onLayout={(e) => setRowH(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

export function SitChips({ maps, soons, current, isNew, onPick, onSoon }: SitChipsProps) {
  // 고른 맵 칩이 줄 가운데에 보여요 — 처음엔 움직임 없이 바로, 다른 맵으로 바뀌면 스르르 (홈에서 '전체 보기'로 넘어올 때도 · 2026-12-04)
  const [rowRef, onRow, onChip, centerChip] = useCenterChip();
  const shown = useRef(false);
  useEffect(() => {
    if (!current) return;
    centerChip(current, shown.current);
    shown.current = true;
  }, [current, centerChip]);
  return (
    <ChipScroll ref={rowRef} onLayout={onRow} horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chips} accessibilityRole="tablist">
      {maps.map((m) => {
        const on = m.id === current;
        return (
          <Pressable
            key={m.id}
            onLayout={(e) => onChip(m.id, e)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              sfx('tap');
              onPick(m.id);
            }}
            style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}>
            <PText style={[styles.chipText, on && { color: Colors.white }]}>{m.title}</PText>
            {isNew(m) && <PText style={[styles.chipNew, on && { color: Colors.yellow }]}>NEW</PText>}
          </Pressable>
        );
      })}
      {soons.map((x) => (
        <Pressable key={x.id} accessibilityRole="button" onPress={onSoon} style={({ pressed }) => [styles.chip, styles.chipSoon, pressed && styles.pressed]}>
          <PText style={[styles.chipText, { color: '#8C8597' }]}>
            {x.title} · {x.when}
          </PText>
        </Pressable>
      ))}
    </ChipScroll>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, zIndex: 6, marginTop: Spacing.headDrop, marginBottom: -Spacing.headDrop },
  title: { letterSpacing: -0.6 },
  lwrap: { position: 'relative' },
  lang: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingLeft: 6, paddingRight: 10, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  langText: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 18 },
  g: { borderRadius: 7, borderWidth: 1.5, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  gText: { fontFamily: Font.body900, fontSize: 10, lineHeight: 13 },
  menu: { position: 'absolute', right: 0, top: 44, minWidth: 150, padding: 6, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, boxShadow: `3px 4px 0 ${Colors.ink}` },
  mItem: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 42, paddingHorizontal: 10, borderRadius: 11 },
  mOn: { backgroundColor: '#FFF4B8' },
  mPressed: { backgroundColor: '#F6F1E4' },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  mOff: { opacity: 0.35 },
  mText: { fontFamily: Font.body800, fontSize: 14, lineHeight: 19 },
  mtabs: { flexDirection: 'row', borderBottomWidth: 2, borderBottomColor: '#E2D9C7' },
  mtab: { flex: 1, height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  mtabText: { fontFamily: Font.body900, fontSize: 17, lineHeight: 22, color: '#A39C8E' },
  mtabNew: { fontFamily: Font.display, fontSize: 10, lineHeight: 12, letterSpacing: 0.2, color: NEW_PINK, alignSelf: 'flex-start', marginTop: 8 },
  mtabBar: { position: 'absolute', left: '18%', right: '18%', bottom: -2, height: 4, borderRadius: 2, backgroundColor: Colors.ink },
  // 탭 줄 → 칩 → 지도 간격은 화면 칸 사이(Spacing.stack 14) 그대로 — 다른 탭 · 칩 화면과 같게 (2026-12-07)
  chipsRow: { marginHorizontal: -16 },
  // 화면 줄 간격(Spacing.stack)은 펼친 높이에 넣어요 — 바깥 간격은 빼요 (marginBottom -stack 로 상쇄)
  chipsSlot: { overflow: 'hidden', marginBottom: -Spacing.stack },
  chipsSlotShut: { height: 0 },
  chips: { gap: 7, paddingHorizontal: 16 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipOn: { backgroundColor: Colors.ink },
  langChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  langChip: { paddingLeft: 6, gap: 6 },
  langChipIn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipSoon: { borderStyle: 'dashed', borderColor: '#9A93A6', backgroundColor: 'transparent' },
  chipText: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
  chipNew: { fontFamily: Font.display, fontSize: 9, lineHeight: 11, letterSpacing: 0.2, color: NEW_PINK },
  pressed: { transform: [{ scale: 0.96 }] },
});
