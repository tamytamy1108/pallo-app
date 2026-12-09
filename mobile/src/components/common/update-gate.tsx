import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ClientVersionCheck } from '@/api/client-version';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';

const CHARACTER = require('@/assets/characters/c-purple-standard-3d.png');

/** 스토어 열기 — 못 열면 스토어에서 직접 찾게 알려요 */
function openStore(url: string) {
  Linking.openURL(url).catch(() => showToast('스토어를 열 수 없어요 · 스토어에서 팔로를 찾아 업데이트해 주세요'));
}

/**
 * 앱 버전 안내 — 앱을 켤 때 서버가 준 판정(api/use-client-version)대로 그려요. 앱은 판정하지 않아요.
 * - REQUIRED: 앱 대신 업데이트 화면만 (닫을 수 없어요)
 * - OPTIONAL: '새 버전이 나왔어요' 확인 창 한 번 — [업데이트] · [나중에] (나중에 = 이번에 켠 동안은 다시 안 물어요)
 * - NONE · 확인 실패: 아무것도 안 그려요
 * 스토어 주소가 아직 없으면(서버 설정 전) REQUIRED 는 스토어에서 찾으라는 글만, OPTIONAL 은 묻지 않아요.
 */
export function UpdateAvailablePrompt({ check }: { check: ClientVersionCheck | null }) {
  const [later, setLater] = useState(false);
  const open = check?.status === 'OPTIONAL' && !!check.storeUrl && !later;
  return (
    <UpdateAvailableDialog
      open={open}
      latestVersion={check?.latestVersion ?? null}
      onUpdate={() => {
        setLater(true);
        if (check?.storeUrl) openStore(check.storeUrl);
      }}
      onLater={() => setLater(true)}
    />
  );
}

/** '새 버전이 나왔어요' — 나중에 해도 되는 업데이트 */
export function UpdateAvailableDialog({ open, latestVersion, onUpdate, onLater }: { open: boolean; latestVersion: string | null; onUpdate: () => void; onLater: () => void }) {
  return (
    <ConfirmDialog
      open={open}
      title="새 버전이 나왔어요"
      message={`${latestVersion ? `${latestVersion} 버전에 ` : ''}새 기능과 고친 점이 들어 있어요. 지금 업데이트할까요?`}
      confirmLabel="업데이트"
      cancelLabel="나중에"
      onConfirm={onUpdate}
      onCancel={onLater}
    />
  );
}

/** 업데이트해야 쓸 수 있을 때 앱 대신 보이는 화면 — 스토어에서 업데이트하고 다시 열면 사라져요 */
export function UpdateRequiredScreen({ check }: { check: ClientVersionCheck }) {
  const insets = useSafeAreaInsets();
  const url = check.storeUrl;
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]} accessibilityRole="alert">
      <Image source={CHARACTER} style={styles.img} contentFit="contain" accessible={false} />
      <PText variant="title" style={styles.title}>
        업데이트가 필요해요
      </PText>
      <PText variant="body" color={Colors.inkSub} style={styles.body}>
        {url
          ? '지금 버전으로는 팔로를 쓸 수 없어요.\n업데이트한 뒤 다시 열어 주세요.'
          : '지금 버전으로는 팔로를 쓸 수 없어요.\n스토어에서 팔로를 찾아 업데이트한 뒤 다시 열어 주세요.'}
      </PText>
      {check.latestVersion ? (
        <PText variant="small" color={Colors.inkSub} style={styles.version}>
          {`새 버전 ${check.latestVersion}`}
        </PText>
      ) : null}
      {url ? (
        <View style={styles.actions}>
          <Button label="업데이트하러 가기" wide onPress={() => openStore(url)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, backgroundColor: Colors.cream },
  img: { width: 140, height: 140, marginBottom: 20 },
  title: { textAlign: 'center' },
  body: { marginTop: 10, textAlign: 'center' },
  version: { marginTop: 8, textAlign: 'center' },
  actions: { alignSelf: 'stretch', marginTop: 28 },
});
