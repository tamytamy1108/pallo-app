import { Fragment, useEffect, useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';

import { apiErrorMessage } from '@/api/errors';
import { useClubChatServer, useSendClubChat } from '@/api/use-club-detail';
import { showToast } from '@/components/ui/toast';
import { meetRoleKind, RoleTag } from '@/components/common/role-tag';
import { StyleSheet, View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { ProfileTap } from '@/components/common/profile-tap';
import { keepAll } from '@/components/common/sheet-parts';
import { SkeletonLine } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { NOTE, type Club } from '@/data/meet';

import { Icon } from '../icons';
import { useDetailScrollTo, useDetailScrollToEnd } from '../detail/detail-frame';
import { CrownFace } from '../member-face';
import { setChat, useMeetStore, type ChatMsg } from '../meet-store';
import { clubContent } from '../model';
import { clubChatReadAt, isUnread, markClubChatRead, unreadCount, useClubChatReadAt } from './chat-read';
import { Peek } from './club-parts';

/** 메시지 한 개 최대 글자 (서버 ClubChatMessage.MAX_LENGTH) — 넘기면 서버가 400 으로 막아요 */
const CHAT_MAX = 1000;
/** '여기까지 읽었어요' 줄로 내려가기 전에 기다리는 시간 (탭을 바꿀 때 상세 틀의 스크롤이 끝나게) */
const READ_LINE_SCROLL_DELAY = 350;

// 예시 메시지 시각 (프로토타입 lgChat)
const TM = ['오후 8:12', '오후 8:20', '오후 8:21', '오후 8:40', '오후 8:41', '오후 9:02', '오후 9:05', '오후 10:11', '오후 10:15', '오전 6:41', '오전 6:43', '오전 6:44', '오전 6:50', '오전 6:52', '오전 6:58', '오전 7:01', '오전 7:03', '오전 7:10'];

function seedChat(c: Club): ChatMsg[] {
  const { chat, name, fill } = clubContent(c);
  let i = 0;
  return chat.map((row): ChatMsg => {
    if (row.length === 1) return { day: row[0] };
    const [k, x] = row;
    if (k === 'sys') return { sys: x.replace(/^([A-D])님/, (_, w: string) => name(w) + '님') };
    return { n: name(k), host: k === 'H', x: fill(x), t: TM[i++ % TM.length] };
  });
}

/** 채팅 줄들 (가입 인사 · 입장 알림 포함) */
export function useClubChat(c: Club, joinedOnce: boolean, myName: string) {
  const saved = useMeetStore((s) => s.chat[c.id]);
  let L = saved ?? seedChat(c);
  // 가입하면 채팅 맨 아래 'Tammy님이 들어왔어요' (한 번만)
  if (joinedOnce && !L.some((m) => m.sys === `${myName}님이 들어왔어요`)) L = [...L, { sys: `${myName}님이 들어왔어요` }];
  return L;
}

/**
 * 채팅 탭 (위 호스트 안내 고정 · 날짜 구분 · 입장 알림 · 내 말 노랑 말풍선). 가입 안 한 사람만 최근 4줄 흐리게 + 잠금
 * (inC = 잠금 없이 보기 · model clubOpen). joined: 멤버로 가입했을 때만 '○○님이 들어왔어요' (호스트 · 스텝은 안 붙어요).
 * 실시간 연결은 백엔드와 정해요 (Q-T6) — 지금은 이 기기 안에서만 쌓여요.
 * docked: 입력 줄을 여기 말고 화면 맨 아래(동아리 상세 틀의 dock)에 ClubChatInput 으로 따로 붙여요 — 키보드를 바로 위로 따라가요.
 * server(서버 동아리): GET · POST /clubs/{id}/chat-messages — 멤버 · 호스트만 읽어요(가입 전엔 서버가 안 줘서 잠금 칸만).
 *   실시간 연결은 아직 없어서 live(채팅 탭이 열려 있을 때) 동안 몇 초마다 다시 받아요 (api/use-club-detail CHAT_POLL_MS).
 * 안 읽은 메시지: 지난번에 본 뒤 다른 멤버가 보낸 첫 메시지 위에 '여기까지 읽었어요' 줄 · 열면 그 줄이 보이게 내려가요 (chat-read · 2026-12-08).
 */
export function ClubChat({ c, inC, joined = inC, myName, docked = false, server = false, live = false }: { c: Club; inC: boolean; joined?: boolean; myName: string; docked?: boolean; server?: boolean; live?: boolean }) {
  const device = useClubChat(c, joined, myName);
  const srv = useClubChatServer(c.id, server && inC, live);
  const M = server ? srv.msgs : device;
  const scrollTo = useDetailScrollTo();
  const scrollToEnd = useDetailScrollToEnd();
  // 채팅 탭을 연 때 마지막으로 본 시각 — 보는 동안엔 그대로 둬서 '여기까지 읽었어요' 줄이 바로 사라지지 않아요
  const [readAt0] = useState(() => clubChatReadAt(c.id));
  // 보고 있는 동안 받은 메시지는 읽은 걸로 (다음에 열 때 줄 · 채팅 탭 옆 숫자의 기준) — 다른 화면(프로필 등)이 위에 열려 있으면 세지 않아요
  const focused = useIsFocused();
  useEffect(() => {
    if (inC && live && focused) markClubChatRead(c.id, M);
  }, [c.id, inC, live, focused, M]);
  const firstNew = inC && readAt0 != null ? M.findIndex((m) => isUnread(m, readAt0)) : -1;
  const lineRef = useRef<ViewInstance>(null);
  const lineShown = useRef(false);
  // 안 읽은 줄이 없으면(처음 · 다 읽음) 맨 아래 새 메시지부터 보여요 — 맨 위 옛 메시지에서 열리지 않게 (2026-12-09)
  const endShown = useRef(false);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    },
    [],
  );
  // 안 읽은 줄이 없으면 메시지가 처음 그려진 뒤 한 번 맨 아래로 (칸을 따로 두면 채팅 줄 사이 간격이 하나 더 생겨요)
  const opensAtEnd = inC && firstNew < 0 && M.length > 0;
  useEffect(() => {
    if (!opensAtEnd || endShown.current || lineShown.current) return;
    endShown.current = true;
    scrollTimer.current = setTimeout(scrollToEnd, READ_LINE_SCROLL_DELAY);
  }, [opensAtEnd, scrollToEnd]);
  const readLine = (
    <View
      ref={lineRef}
      collapsable={false}
      onLayout={() => {
        // 맨 아래로 연 뒤 보는 중에 새 메시지가 와서 생긴 줄로는 다시 올라가지 않아요
        if (lineShown.current || endShown.current) return;
        lineShown.current = true;
        // 탭을 바꾸면 상세 틀이 탭 줄을 위에 붙이며 스크롤해요 — 그게 끝난 뒤 이 줄이 붙은 탭 줄 바로 아래 오게
        scrollTimer.current = setTimeout(() => scrollTo(lineRef.current), READ_LINE_SCROLL_DELAY);
      }}
      accessibilityLabel="여기까지 읽었어요"
      style={styles.readLine}>
      <View style={styles.readRule} />
      <PText style={styles.readT}>여기까지 읽었어요</PText>
      <View style={styles.readRule} />
    </View>
  );
  const role = (h?: boolean) => (h ? '호스트' : '');
  const msg = (m: ChatMsg, i: number, peek = false) => {
    if (m.day) {
      // 아래가 다른 멤버 말(이름 줄)이면 이름 글자 위 줄 간격만큼 4 당겨요 — 날짜 알약 위 · 아래가 같아 보이게 (2026-12-09 사용자)
      const next = M[i + 1];
      const nameNext = !peek && i + 1 !== firstNew && !!next && !next.day && !next.sys && !next.me;
      return <PText key={i} style={[styles.day, nameNext && styles.dayToName]}>{m.day}</PText>;
    }
    if (m.sys) return <PText key={i} style={styles.sys}>{m.sys}</PText>;
    if (m.me)
      return (
        <View key={i} style={[styles.msg, styles.me]}>
          <View style={[styles.bb, { justifyContent: 'flex-end' }]}>
            <PText style={styles.time}>{m.t}</PText>
            <PText style={[styles.p, styles.pMe, keepAll]}>{m.x}</PText>
          </View>
        </View>
      );
    const r = peek ? (m.host ? '호스트' : '') : role(m.host);
    const kind = meetRoleKind(r);
    return (
      <View key={i} style={styles.msg}>
        <ProfileTap name={m.n ?? ''} code={m.code} me={m.me || undefined}>
          <CrownFace name={m.n ?? ''} size={32} role={peek ? '' : r} />
        </ProfileTap>
        <View style={{ flexShrink: 1 }}>
          <View style={styles.who}>
            <PText style={styles.b}>{m.n}</PText>
            {kind ? <RoleTag kind={kind} /> : null}
          </View>
          <View style={styles.bb}>
            <PText style={[styles.p, keepAll]}>{m.x}</PText>
            <PText style={styles.time}>{m.t}</PText>
          </View>
        </View>
      </View>
    );
  };
  if (!inC && server)
    return (
      <Peek icon="cmt" title="멤버끼리 대화하는 곳이에요" desc="가입하면 정기 모임 공지 · 지각 연락 · 수다를 같이 나눠요." />
    );
  if (!inC) {
    const peekMsgs = M.filter((m) => !m.day && !m.sys && !m.me).slice(-4);
    return (
      <Peek icon="cmt" title={`오늘도 대화 중이에요 · 메시지 ${M.filter((m) => !m.day).length}개`} desc="가입하면 정기 모임 공지 · 지각 연락 · 수다를 같이 나눠요.">
        {peekMsgs.length ? <View style={styles.chat}>{peekMsgs.map((m, i) => msg(m, i, true))}</View> : null}
      </Peek>
    );
  }
  return (
    <View style={{ marginTop: 14 }}>
      <View style={styles.chat}>
        <View style={styles.pinned}>
          <View style={{ marginTop: 2 }}>
            <Icon name="tack" size={14} color={Colors.purple} strokeWidth={2.6} />
          </View>
          <PText style={styles.pinT}>
            <PText style={styles.pinB}>공지 </PText>
            {c.memo || NOTE[c.id] || '처음엔 듣기만 해도 괜찮아요. 모임 시간 10분 전에 와 주세요.'}
          </PText>
        </View>
        {server && srv.hasOlder ? (
          srv.loadingOlder ? (
            <View style={styles.older} accessibilityLabel="이전 메시지 불러오는 중">
              <SkeletonLine width={110} />
            </View>
          ) : (
            <Pressable onPress={srv.loadOlder} accessibilityRole="button" style={styles.older} hitSlop={6}>
              <PText style={styles.sys}>이전 메시지 더 보기</PText>
            </Pressable>
          )
        ) : null}
        {server && srv.isPending ? <PText style={styles.sys}>메시지를 불러오고 있어요</PText> : null}
        {/* 못 받았을 때 빈 채팅 인사가 뜨지 않게 — 받은 메시지가 있으면(다시 받기만 실패) 그대로 보여요 */}
        {server && !srv.isPending && !M.length ? srv.isError ? <ErrorState message="메시지를 불러오지 못했어요" onRetry={srv.refetch} /> : <PText style={styles.sys}>아직 메시지가 없어요 · 먼저 인사해 보세요</PText> : null}
        {M.map((m, i) =>
          i === firstNew ? (
            <Fragment key={i}>
              {readLine}
              {msg(m, i)}
            </Fragment>
          ) : (
            msg(m, i)
          ),
        )}
      </View>
      {docked ? null : <ClubChatInput c={c} joined={joined} myName={myName} server={server} style={{ marginTop: 14 }} />}
    </View>
  );
}

/**
 * 동아리 탭 줄 '채팅' 옆 숫자 — 지난번에 본 뒤 다른 멤버가 보낸 메시지 수 (라운지 탭 새 글 배지와 같은 모양: 글자 오른쪽 위 작은 노랑 동그라미).
 * 서버 동아리를 멤버 · 호스트로 보고, 채팅 탭이 아닐 때만 그려요 (동아리 상세 탭 줄).
 */
export function ChatUnreadBadge({ clubId }: { clubId: string }) {
  const { msgs } = useClubChatServer(clubId, true, false);
  const n = unreadCount(msgs, useClubChatReadAt(clubId));
  if (!n) return null;
  return (
    <View pointerEvents="none" style={styles.badge} accessibilityLabel={`안 읽은 메시지 ${n}개`}>
      <PText style={styles.badgeT}>{n > 9 ? '9+' : String(n)}</PText>
    </View>
  );
}

/** 채팅 입력 줄 (글 칸 + 보내기). 동아리 상세에서는 화면 맨 아래에 붙어 키보드 바로 위로 따라 올라가요 */
export function ClubChatInput({ c, joined, myName, onSent, style, server = false }: { c: Club; joined: boolean; myName: string; onSent?: () => void; style?: StyleProp<ViewStyle>; server?: boolean }) {
  const M = useClubChat(c, joined, myName);
  const sendChat = useSendClubChat(c.id);
  const [v, setV] = useState('');
  const send = () => {
    const t = v.trim();
    if (!t) return;
    if (server) {
      if (sendChat.isPending) return;
      // 내 말풍선이 바로 채팅에 들어가요(훅이 임시 줄로) — 칸은 바로 비우고, 못 보내면 적은 글을 돌려놔요
      setV('');
      sendChat.mutate(t, {
        onSuccess: () => onSent?.(),
        onError: (e) => {
          setV((now) => now || v);
          showToast(apiErrorMessage(e));
        },
      });
      return;
    }
    const d = new Date();
    setChat(c.id, [...M, { n: myName, me: true, x: t, t: `${d.getHours() < 12 ? '오전' : '오후'} ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}` }]);
    setV('');
    onSent?.();
  };
  return (
    <View style={[styles.in, style]}>
      <GrowInput value={v} onChangeText={setV} onSubmitEditing={send} submitBehavior="submit" maxLines={6} maxLength={CHAT_MAX} placeholder="멤버들에게 메시지 보내기" placeholderTextColor="#8C8597" style={styles.input} accessibilityLabel="채팅 메시지" returnKeyType="send" />
      <Pressable onPress={send} disabled={server && sendChat.isPending} accessibilityRole="button" accessibilityLabel="보내기" accessibilityState={{ disabled: server && sendChat.isPending }} style={[styles.send, server && sendChat.isPending && styles.sendBusy]}>
        <Icon name="send" size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  chat: { gap: 10 },
  pinned: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: Colors.lavender, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  pinT: { flex: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75 },
  pinB: { fontFamily: Font.body900, fontSize: 12.5, color: Colors.purple },
  day: { alignSelf: 'center', fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub, backgroundColor: Colors.line, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 10, overflow: 'hidden' },
  // 이름 줄(12 · 줄 17)은 글자 위에 빈 줄 간격이 있어서 채팅 줄 사이 10 에서 4 를 빼요
  dayToName: { marginBottom: -4 },
  sys: { alignSelf: 'center', fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  msg: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '86%' },
  me: { alignSelf: 'flex-end' },
  who: { flexDirection: 'row', alignItems: 'center' },
  b: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  bb: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 3 },
  p: { flexShrink: 1, fontFamily: Font.body600, fontSize: 14, lineHeight: 20.3, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: Colors.line, borderRadius: 16, borderTopLeftRadius: 4, backgroundColor: Colors.white, overflow: 'hidden' },
  pMe: { backgroundColor: Colors.yellow, borderColor: Colors.ink, borderTopLeftRadius: 16, borderTopRightRadius: 4 },
  time: { flexShrink: 0, fontFamily: Font.body700, fontSize: 10.5, lineHeight: 15, color: Colors.inkSub },
  // 길게 쓰면 칸이 위로 늘고 보내기는 아래 줄에 맞춰요 · 안드로이드 글자 잘림 없게 includeFontPadding 끔
  in: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 46, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 23, paddingHorizontal: 16, paddingVertical: 11, includeFontPadding: false, fontFamily: Font.body700, fontSize: 14, lineHeight: 20, backgroundColor: Colors.white, color: Colors.ink },
  older: { alignSelf: 'center', paddingVertical: 4 },
  // 안 읽은 메시지 위 줄: 양옆 보라 선 + 가운데 작은 글 (링크 · 새 소식과 같은 보라)
  readLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // 라운지 탭 새 글 배지와 같아요 ((tabs)/lounge styles.badge)
  badge: { position: 'absolute', top: -3, left: '100%', marginLeft: 2, minWidth: 14, height: 14, borderRadius: 7, paddingHorizontal: 3, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontFamily: Font.body900, fontSize: 8.5, lineHeight: 10.5, color: Colors.ink, fontVariant: ['tabular-nums'] },
  readRule: { flex: 1, height: 1.5, backgroundColor: Colors.purple },
  readT: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  sendBusy: { opacity: 0.5 },
  send: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
});
