import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { Sheet } from '@/components/ui/sheet';
import { Colors } from '@/constants/theme';
import { createStore } from '@/lib/store';

import { CLOSE_PATH, LineIcon } from './icons';

/** 열린 홈 시트 수 — 출석 카드가 시트 뒤에서 '출석 완료 → 자리 이동'을 세지 않게 (session-card AttendedPill) */
const openSheets = createStore(0);
export const useHomeSheetOpen = () => openSheets.useStore((n) => n > 0);

/**
 * 홈 출석 · 건너뛰기 시트 — 공통 Sheet(ui/sheet) 그대로 (손잡이 · 움직임 · 끌어내려 닫기 같아요).
 * 머리(제목 · 오른쪽 위 닫기 SheetClose)는 본문이 그려요. 칸 사이 간격은 본문이 정해서 gap 0.
 */
export function HomeSheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    openSheets.set((n) => n + 1);
    return () => openSheets.set((n) => n - 1);
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} label={label} gap={0}>
      {children}
    </Sheet>
  );
}

/** 시트 오른쪽 위 닫기 (프로토타입 .icon-btn.press · 44px · 하드 그림자) */
export function SheetClose({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="닫기">
      {({ pressed }) => (
        <Raised radius={14} pressed={pressed}>
          <View style={styles.close}>
            <LineIcon d={CLOSE_PATH} size={18} width={2.6} />
          </View>
        </Raised>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
});
