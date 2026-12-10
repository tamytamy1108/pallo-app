import Constants from 'expo-constants';
import { ImeTextInput } from '@/components/ui/ime-text-input';
import { useLocalSearchParams, type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';

import { SkeletonLine, SkeletonRows } from '@/components/ui/skeleton';

import { apiErrorMessage } from '@/api/errors';
import { usePatchMe } from '@/api/session';
import { useSaveNotificationSettings, useSyncNotificationSettings } from '@/api/use-notification-settings';
import { usePreferencesStatus } from '@/api/use-preferences';
import { usePushPermission } from '@/api/use-push-registration';
import type { NotificationToggles } from '@/api/notification-settings';
import { useMyLinkRequests } from '@/api/use-link-requests';
import { useBlockList, useBlockMutation } from '@/api/use-blocks';
import { MemberFace } from '@/components/character/avatar';
import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { AccountPage, Box, Toggle } from '@/components/account/parts';
import { useSettings } from '@/components/account/store';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { checkNickname } from '@/components/onboarding/start-nickname';
import { replayTutorial } from '@/components/tutorial/state';
import { Font } from '@/constants/fonts';
import { LAUNCH } from '@/constants/launch';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { OSS_LICENSES } from '@/data/account';
import { BGM_CREDITS, setBgmOn, useBgmOn } from '@/lib/bgm';
import { setSfxOn, sfx, useSfxOn } from '@/lib/feedback';
import { isMember } from '@/state/access';
import { useMe } from '@/state/me';

/**
 * 설정 — 꼭 필요한 것만 (2026-11-25 줄임): 계정(닉네임 · 내 지점 · 로그인) · 알림 2개(푸시 받기 · 마케팅) · 효과음 · 안전(퀘스트 공유 · 차단) · 도움(자주 묻는 질문 · 약관 · 개인정보 처리방침) · 맨 아래 버전 한 줄(오픈소스 라이선스).
 * 자주 묻는 질문은 마이 아래 메뉴에서 빠져서(2026-11-26) 여기서 들어가요.
 * 누구나 열어요 (비회원도 알림 · 차단).
 * 알림은 '푸시 받기' 하나예요 (2026-12-07) — 종류별 알림 6개(스터디 세션 · 번개 · 라운지 · 팔로우 · 댓글 · 랭킹)를 없앴어요. 끄면 모든 알림이 알림함에만 남아요.
 * 내 지점(지점 연동 요청 내역 · 상태)은 2026-11-27 다시 넣었어요 — 누구나, 확인 중인 요청이 있으면 '확인 중 N'.
 * 약관 · 개인정보 처리방침은 2026-11-30 다시 넣었어요 — 가입 뒤에도 늘 볼 수 있어야 해요.
 * 회원 탈퇴는 2026-12-03 맨 아래 버전 줄 밑 링크로 다시 넣었어요 — 스토어 심사 요건(앱 안에서 계정 삭제) · 화면은 /me/delete.
 * 뺀 것: 학습 언어 · 레벨(전산 웹 · 프로가 정해요) · 말하기 어려움 · 소리 끄기(레슨 안에 있어요) · 하루 목표 · 공개 범위 · 신고 내역 · 이용권 · 공지사항 · 앱 버전 화면(맨 아래 한 줄로) · 결제 내역(화면째 없앴어요 2026-11-30).
 * 뺀 설정 값은 기본값 그대로 서버에 남아요. 효과음은 @/lib/feedback 이 가져요.
 * 알림 · 안전 토글: GET · PUT /me/notification-settings (api/use-notification-settings) — 받기 전엔 '불러오는 중' 한 줄 (실서버는 기기에 안 남겨서 처음 값이 잠깐 보이면 틀려요)
 * 효과음: GET · PATCH /me/preferences (api/use-preferences · 로그인 뒤 루트가 받아요) — 받기 전엔 '불러오는 중' 한 줄
 * 폰 알림 권한이 꺼져 있으면 알림 칸 맨 위에 '켜기' 줄 (api/use-push-registration 의 usePushPermission · 2026-12-01).
 */
export default function SettingsScreen() {
  const me = useMe();
  const member = isMember(me);
  const set = useSettings();
  // 알림 · 안전 토글 = GET · PUT /me/notification-settings. 받은 값 · 저장한 값은 기기 설정(set)에 들어와요
  // 루트는 10분 안엔 다시 받지 않아요 — 이 화면은 열 때마다 새로 받아요 (다른 기기에서 바꾼 값)
  const noti = useSyncNotificationSettings(true, { fresh: true });
  const notiOk = !!noti.data;
  const prefs = usePreferencesStatus();
  const saveNoti = useSaveNotificationSettings();
  const toggle = (patch: Partial<NotificationToggles>, done?: () => void) =>
    saveNoti.mutate(patch, { onSuccess: done, onError: (e) => showWarnToast(apiErrorMessage(e)) });
  // 폰 알림 권한이 꺼져 있으면 알림 칸 맨 위에 '켜기' 줄 (웹 미리보기엔 없어요)
  const push = usePushPermission();
  const sound = useSfxOn();
  const bgm = useBgmOn();
  // 알림함의 '알림 설정'처럼 ?section=noti 로 오면 그 칸까지 내려가요 · 마이 '한 줄 소개를 남겨 보세요'는 ?sheet=nick 으로 소개 창부터
  const { section, sheet: openSheet } = useLocalSearchParams<{ section?: string; sheet?: string }>();
  const [sheet, setSheet] = useState<null | 'nick' | 'block' | 'oss' | 'music'>(openSheet === 'nick' ? 'nick' : null);
  const links = useMyLinkRequests();
  // 설정 › 차단한 멤버 숫자 (GET /me/blocks — 출시 때 차단을 켰을 때만 받아요)
  const blocks = useBlockList(LAUNCH.block);
  const pendingLinks = links.data?.pendingCount ?? 0;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const onNotiLayout = (e: LayoutChangeEvent) => {
    if (section === 'noti') scrollRef.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 12), animated: true });
  };

  return (
    <AccountPage title="설정" bodyStyle={styles.body} scrollRef={scrollRef}>
      <Sec title="계정" first>
        <GoRow title="닉네임 · 한 줄 소개" value={me.name} onPress={() => setSheet('nick')} />
        {/* 연동됨은 마이 카드가 아니라 여기서 봐요 (2026-11-28) — 확인 중인 요청이 있으면 그게 먼저 */}
        <GoRow title="내 지점" value={pendingLinks ? `확인 중 ${pendingLinks}` : member ? '연동됨' : ''} onPress={() => go('/me/settings/branch')} />
      </Sec>
      <Sec title="알림" onLayout={onNotiLayout}>
        {/* 폰 알림 권한이 없으면 아래 토글을 켜 둬도 폰에 안 떠요 — 다시 물어보거나, 막혀 있으면 설정 앱으로 (2026-12-01) */}
        {push.off && (
          <PushOffRow
            onPress={() => {
              sfx('tap');
              void push.turnOn().then((r) => {
                if (r === 'granted') showToast('알림을 켰어요');
              });
            }}
          />
        )}
        {!notiOk && <LoadRow title="알림 설정" failed={noti.isError} onRetry={() => void noti.refetch()} />}
        {/* 푸시 받기 하나 (2026-12-07) — 끄면 폰에 안 뜨고 알림함에만 남아요. 누구나 */}
        {notiOk && <ToggleRow title="푸시 받기" sub="끄면 알림함에만 남아요" value={set.nPush} onPress={() => toggle({ nPush: !set.nPush })} />}
        {notiOk && (
          <ToggleRow
            title="마케팅 정보 수신"
            value={set.nMkt}
            onPress={() => {
              const on = !set.nMkt;
              toggle({ nMkt: on }, () => showToast(on ? '마케팅 정보 수신에 동의했어요' : '마케팅 정보 수신 동의를 철회했어요'));
            }}
          />
        )}
      </Sec>
      <Sec title="소리">
        {/* 끄면 앱 안 효과음이 모두 꺼져요 — 버튼 누를 때 '톡' · 정답 · 오답 · 축하 (@/lib/feedback). 문장 읽어 주기는 따로 (레슨 · 듣기 버튼) */}
        {prefs.ready ? (
          <ToggleRow title="효과음" sub="버튼 누를 때 소리 · 정답 · 오답 소리" value={sound} onPress={() => setSfxOn(!sound)} silent />
        ) : (
          <LoadRow title="효과음" failed={prefs.failed} onRetry={prefs.retry} />
        )}
        {/* 라이브러리 지도를 보는 동안 맵마다 작은 음악 (lib/bgm · 이 기기에만 남아요) */}
        <ToggleRow title="배경 음악" sub="라이브러리 지도에서 맵마다 음악" value={bgm} onPress={() => setBgmOn(!bgm)} silent />
      </Sec>
      {/* 퀘스트 성공을 팔로워에게 알리기 줄은 추후 업데이트로 보류 (코드 삭제 2026-12-07) */}
      {LAUNCH.block ? (
      <Sec title="안전">
        <GoRow title="차단한 멤버" value={blocks.data ? `${blocks.data.total}명` : ''} onPress={() => setSheet('block')} />
      </Sec>
      ) : null}
      <Sec title="도움">
        <GoRow title="자주 묻는 질문" onPress={() => go('/me/support')} />
        <GoRow
          title="앱 사용 가이드"
          onPress={() => {
            replayTutorial('first');
            router.navigate('/home');
          }}
        />
        {member ? (
          <GoRow
            title="멤버 가이드"
            onPress={() => {
              replayTutorial('member');
              router.navigate('/home');
            }}
          />
        ) : null}
        {/* 비회원 · 연동 전: 마이 아래 메뉴가 없어서 상담 신청 내역 · 버그 보고는 여기서 (회원은 마이 아래 메뉴) */}
        {member ? null : <GoRow title="상담 신청 내역" onPress={() => go('/me/consultations')} />}
        {member ? null : <GoRow title="버그 보고" onPress={() => go('/me/support?view=bug')} />}
        {/* 가입 뒤에도 약관 · 개인정보 처리방침을 늘 볼 수 있어야 해요 (2026-11-30 정책 문서) */}
        <GoRow title="약관 · 개인정보 처리방침" onPress={() => go('/me/settings/terms')} />
      </Sec>
      {/* 앱 버전은 따로 화면 없이 맨 아래 한 줄 (2026-11-30) — 다른 앱들처럼. 오픈소스 라이선스는 고지 의무라 여기서 열어요 */}
      <View style={styles.ver}>
        <PText style={styles.verText}>{`버전 ${APP_VERSION}`}</PText>
        <Pressable onPress={() => setSheet('oss')} accessibilityRole="button" hitSlop={8}>
          <PText style={styles.verLink}>오픈소스 라이선스</PText>
        </Pressable>
        {/* 배경 음악 곡 출처 — CC BY 곡은 앱 안에 표기해야 해요 */}
        <Pressable onPress={() => setSheet('music')} accessibilityRole="button" hitSlop={8}>
          <PText style={styles.verLink}>음악 출처</PText>
        </Pressable>
        {/* 회원 탈퇴 — 스토어 심사 요건(앱 안에서 계정 삭제 · 2026-12-03 다시 넣음). 프로토타입처럼 설정 맨 아래 흐린 글자 링크 */}
        <Pressable onPress={() => go('/me/delete')} accessibilityRole="button" hitSlop={8}>
          <PText style={styles.verLink}>회원 탈퇴</PText>
        </Pressable>
      </View>

      <NickSheet open={sheet === 'nick'} onClose={() => setSheet(null)} name={me.name} bio={me.bio || set.bio} />
      <Sheet open={sheet === 'oss'} onClose={() => setSheet(null)} title="오픈소스 라이선스">
        {OSS_LICENSES.map(([n, l]) => (
          <View key={n} style={styles.oss}>
            <PText style={styles.ossB}>{n}</PText>
            <PText style={styles.ossS}>{l}</PText>
          </View>
        ))}
      </Sheet>
      <Sheet open={sheet === 'music'} onClose={() => setSheet(null)} title="음악 출처">
        {BGM_CREDITS.map((c) => (
          <View key={c.map} style={styles.oss}>
            <PText style={styles.ossB}>{`"${c.title}" ${c.by}`}</PText>
            <PText style={styles.ossS}>{`${c.map} · 36초로 잘라 반복되게 편집 · ${c.license} · ${c.url}`}</PText>
          </View>
        ))}
      </Sheet>
      <BlockedSheet open={sheet === 'block'} onClose={() => setSheet(null)} />
    </AccountPage>
  );
}

/** 설정 › 차단한 멤버 — 서버 목록(GET /me/blocks) · 줄마다 [차단 해제] (DELETE /members/{code}/block) */
function BlockedSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const q = useBlockList(open);
  const unblock = useBlockMutation();
  const items = q.data?.items ?? [];
  return (
    <Sheet open={open} onClose={onClose} title={q.data ? `차단한 멤버 ${q.data.total}명` : '차단한 멤버'}>
      {q.isError ? (
        <>
          <PText style={styles.empty}>차단한 멤버를 불러오지 못했어요.</PText>
          <Button label="다시 불러오기" wide onPress={() => q.refetch()} />
        </>
      ) : q.isPending ? (
        <SkeletonRows rows={3} />
      ) : items.length ? (
        items.map((m) => (
          <View key={m.code} style={styles.brow}>
            <MemberFace name={m.displayName} uri={m.avatarPath} size={36} />
            <PText style={styles.brName} numberOfLines={1}>
              {m.displayName}
            </PText>
            <Pressable
              onPress={() =>
                unblock.mutate(
                  { code: m.code, name: m.displayName, on: false },
                  { onSuccess: () => showToast(`${m.displayName}님 차단을 풀었어요`), onError: (e) => showWarnToast(apiErrorMessage(e)) },
                )
              }
              disabled={unblock.isPending}
              accessibilityRole="button"
              accessibilityLabel={`${m.displayName} 차단 해제`}
              hitSlop={6}
              style={({ pressed }) => [styles.unblock, pressed && styles.pressed]}>
              <PText style={styles.unblockT}>차단 해제</PText>
            </Pressable>
          </View>
        ))
      ) : (
        <PText style={styles.empty}>차단한 멤버가 없어요.</PText>
      )}
    </Sheet>
  );
}

/** 앱 버전 — app.json 의 version (스토어 버전과 같아요) */
const APP_VERSION = Constants.expoConfig?.version ?? '';

function go(href: Href) {
  sfx('tap');
  router.push(href);
}

function Sec({ title, children, onLayout, first }: { title: string; children: ReactNode; onLayout?: (e: LayoutChangeEvent) => void; first?: boolean }) {
  const rows = Array.isArray(children) ? children.flat().filter(Boolean) : [children];
  return (
    <>
      <PText style={[styles.h, first && styles.hFirst]} accessibilityRole="header" onLayout={onLayout}>
        {title}
      </PText>
      <Box style={styles.card}>
        {rows.map((r, i) => (
          <View key={i} style={i ? styles.line : undefined}>
            {r}
          </View>
        ))}
      </Box>
    </>
  );
}

function GoRow({ title, value, onPress }: { title: string; value?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value}` : title} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <PText style={styles.rowB}>{title}</PText>
      {value ? (
        <PText style={styles.rowV} numberOfLines={1}>
          {value}
        </PText>
      ) : null}
      <PText style={styles.chev}>›</PText>
    </Pressable>
  );
}

/** 서버 설정을 받기 전 한 줄 — 받는 중이면 '불러오는 중', 못 받았으면 눌러서 다시 받기 */
function LoadRow({ title, failed, onRetry }: { title: string; failed: boolean; onRetry: () => void }) {
  if (!failed) {
    return (
      <View style={styles.row} accessibilityLabel={`${title} 불러오는 중`}>
        <PText style={styles.rowB}>{title}</PText>
        <SkeletonLine width={64} />
      </View>
    );
  }
  return (
    <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={`${title}을 불러오지 못했어요, 다시 불러오기`} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <PText style={styles.rowB}>{title}</PText>
      <PText style={styles.rowV}>못 불러왔어요 · 다시</PText>
      <PText style={styles.chev}>›</PText>
    </Pressable>
  );
}

/** 폰 알림이 꺼져 있을 때 알림 칸 맨 위 줄 — 누르면 다시 묻거나 설정 앱을 열어요 */
function PushOffRow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="휴대폰 알림이 꺼져 있어요, 켜기" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowTx}>
        <PText style={styles.rowT}>휴대폰 알림이 꺼져 있어요</PText>
        <PText style={styles.rowS}>켜야 아래 알림이 폰에 떠요</PText>
      </View>
      <PText style={styles.rowOn}>켜기</PText>
      <PText style={styles.chev}>›</PText>
    </Pressable>
  );
}

/** silent: 효과음 줄 —누른 뒤의 켜짐 · 꺼짐에 맞춰 소리를 내요 (켜면 '띵', 끄면 조용히) */
function ToggleRow({ title, sub, value, onPress, silent }: { title: string; sub?: string; value: boolean; onPress: () => void; silent?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        if (!silent) sfx('toggle');
        onPress();
        if (silent && !value) sfx('toggle');
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {/* 설명이 없는 줄(알림)은 이동 줄(GoRow)과 같은 모양 — 글자를 감싸지 않아야 토글과 같은 높이 가운데에 와요 (2026-11-26) */}
      {sub ? (
        <View style={styles.rowTx}>
          <PText style={styles.rowT}>{title}</PText>
          <PText style={styles.rowS}>{sub}</PText>
        </View>
      ) : (
        <PText style={styles.rowB}>{title}</PText>
      )}
      <Toggle value={value} />
    </Pressable>
  );
}

/** 닉네임 · 한 줄 소개 (프로토타입 set-nick: 2~10자) */
function NickSheet({ open, onClose, name, bio }: { open: boolean; onClose: () => void; name: string; bio: string }) {
  const [nick, setNick] = useState(name);
  const [line, setLine] = useState(bio);
  // 열 때마다 지금 닉네임 · 소개에서 시작해요 — 적다 닫은 글이 남아 저장된 것처럼 보이지 않게 (한 줄 소개 시트 BioSheet 와 같게)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setNick(name);
      setLine(bio);
    }
  }
  // 저장 = PATCH /me (닉네임 · 한 줄 소개). 받은 값이 곧바로 마이 카드 · 내 프로필에 보여요
  const save = usePatchMe();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="닉네임 · 한 줄 소개"
      footer={
        <View>
          <Button
            label={save.isPending ? '저장하는 중…' : '저장하기'}
            wide
            disabled={save.isPending}
            onPress={() => {
              if (save.isPending) return;
              const v = nick.trim();
              // 가입 때와 같은 규칙 (2~10자 한글 · 영문 · 숫자) — 서버도 같은 규칙으로 막아요
              const problem = checkNickname(v);
              if (problem) {
                showToast(problem.text);
                return;
              }
              save.mutate(
                { name: v, bio: line.replace(/\s+/g, ' ').trim() },
                {
                  onSuccess: () => {
                    onClose();
                    showToast('저장했어요');
                  },
                  onError: (e) => showWarnToast(apiErrorMessage(e)),
                },
              );
            }}
          />
        </View>
      }>
      <View style={styles.fields}>
        <Field label="닉네임" value={nick} onChange={setNick} placeholder="2~10자" max={10} />
        <Field label="한 줄 소개 (프로필에 보여요)" value={line} onChange={setLine} placeholder="예) 주말마다 번개 나가요!" max={40} grow />
      </View>
    </Sheet>
  );
}

/** grow: 길게 쓰면 줄이 바뀌고 칸이 늘어나요 (소개). 닉네임은 한 줄 */
function Field({ label, value, onChange, placeholder, max, grow }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number; grow?: boolean }) {
  const Input = grow ? GrowInput : ImeTextInput;
  return (
    <View style={styles.field}>
      <PText style={styles.fieldLabel}>{label}</PText>
      <Input value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#9B94A6" maxLength={max} accessibilityLabel={label} style={[styles.input, grow && styles.inputGrow]} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: 6 },
  // 맨 위 머리(계정)는 제목 줄 아래 16 (AccountPage) 에 바로 — 위 14 는 두 번째 머리부터 (2026-12-07)
  hFirst: { marginTop: 0 },
  h: { marginTop: 14, marginBottom: 2, marginHorizontal: 4, fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  card: { paddingVertical: 2, paddingHorizontal: 14 },
  line: { borderTopWidth: 1.5, borderColor: Colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8 },
  pressed: { opacity: 0.7 },
  // 설명이 있는 줄: 제목 · 설명 묶음을 줄 가운데에 (제목에 flex 를 주면 세로 칸 안에서 위로 치우쳐요)
  rowTx: { flex: 1, minWidth: 0, justifyContent: 'center' },
  rowT: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 21 },
  rowB: { flex: 1, fontFamily: Font.body800, fontSize: 14.5, lineHeight: 21 },
  rowS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  rowV: { maxWidth: '50%', fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  rowOn: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.ink },
  chev: { fontFamily: Font.body900, fontSize: 15, color: Colors.inkSub },
  ver: { alignItems: 'center', gap: 2, marginTop: 14 },
  verText: { fontFamily: Font.body700, fontSize: 12, lineHeight: 18, color: Colors.inkSub },
  verLink: { paddingVertical: 4, fontFamily: Font.body700, fontSize: 12, lineHeight: 18, color: Colors.inkSub, textDecorationLine: 'underline' },
  oss: { paddingVertical: 10, borderBottomWidth: 1.5, borderColor: Colors.line },
  ossB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  ossS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  brow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  brName: { flex: 1, minWidth: 0, fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  unblock: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  unblockT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  empty: { paddingVertical: EMPTY_PAD, textAlign: 'center', fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.inkSub },
  fields: { gap: 14 },
  field: { gap: 6 },
  fieldLabel: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19 },
  inputGrow: { paddingVertical: 13, lineHeight: 22 },
  input: { minHeight: 52, paddingHorizontal: 16, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, fontFamily: Font.body600, fontSize: 15, color: Colors.ink },
});
