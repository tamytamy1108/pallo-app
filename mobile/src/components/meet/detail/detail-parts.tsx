import { router } from 'expo-router';
import { meetRoleKind, RoleTag } from '@/components/common/role-tag';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { CopyButton } from '@/components/ui/contact-buttons';
import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { keepAll } from '@/components/common/sheet-parts';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { HeartPop } from '@/components/ui/heart-pop';

import { Icon, type IconName } from '../icons';
import { CrownFace } from '../member-face';
import type { Member } from '../model';
import { LgButton } from '../parts';

/*
 * 상세 화면 조각들 (프로토타입 .lg-drows · .lg-drow · .dsec · .ddesc · .lg-mlist · .lg-mrow · .lg-hiform · .dnote · .lg-dcta).
 */

/** 정보 줄 묶음 (흰 칸 · 잉크 2px · 둥글기 18) */
export function InfoRows({ children }: { children: ReactNode }) {
  return <View style={styles.rows}>{children}</View>;
}

/** 정보 한 줄: 베이지 아이콘 칸 · 글 · 작은 글 · 오른쪽 버튼 */
export function InfoRow({ icon, main, sub, end, first }: { icon: IconName; main: ReactNode; sub?: ReactNode; end?: ReactNode; first?: boolean }) {
  return (
    <View style={[styles.row, !first && styles.rowLine]}>
      <View style={styles.ic}>
        <Icon name={icon} size={17} />
      </View>
      <View style={styles.rowTx}>
        {typeof main === 'string' ? <PText style={styles.main}>{main}</PText> : main}
        {typeof sub === 'string' ? <PText style={[styles.sub, keepAll]}>{sub}</PText> : sub}
      </View>
      {end}
    </View>
  );
}
/**
 * 호스트 줄 (정보 줄 안): 아이콘 자리에 호스트 얼굴(왕관) · 이름 · 지점(또는 sub) · [프로필 ›]. 누르면 그 사람 프로필.
 * 내가 호스트면 누르지 않아요.
 */
export function HostRow({ name, code, branch, sub, me = false, uri }: { name: string; /** 호스트 회원 code (서버) — 없으면 이름으로 (기기 예시) */ code?: string; branch: string; sub?: string; me?: boolean; /** 서버 합성 얼굴 이미지 주소 */ uri?: string | null }) {
  return (
    <Pressable
      disabled={me}
      onPress={() => router.push(`/me/profile/${encodeURIComponent(code ?? name)}`)}
      accessibilityRole={me ? undefined : 'button'}
      accessibilityLabel={me ? `호스트 ${name} · 나` : `호스트 ${name} 프로필 보기`}
      style={({ pressed }) => [styles.row, styles.rowLine, styles.hostRow, pressed && styles.hostPressed]}>
      <CrownFace name={name} uri={uri} size={32} me={me} role={me ? '호스트 · 나' : '호스트'} />
      <View style={styles.rowTx}>
        <View style={styles.hostName}>
          <PText style={styles.main}>{name}</PText>
          <RoleTag kind="host" />
          {me ? <PText style={styles.hostTag}> · 나</PText> : null}
        </View>
        <PText style={[styles.sub, keepAll]}>{sub ?? branch}</PText>
      </View>
      {me ? null : <PText style={styles.hostGo}>프로필 ›</PText>}
    </Pressable>
  );
}

export const infoStyles = StyleSheet.create({
  main: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20.3 },
  sub: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17.4, color: Colors.inkSub },
});

/** 주소 복사 — 앱 공통 복사 버튼 (ui/contact-buttons) */
export function CopyBtn({ text, msg = '주소를 복사했어요', label = '주소 복사' }: { text: string; msg?: string; label?: string }) {
  return <CopyButton text={text} msg={msg} label={label} />;
}

/** 섹션 제목 (.dsec — 15 · 900, 위 20 아래 8) */
export function DSec({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.dsecRow}>
      <PText style={styles.dsec}>{children}</PText>
      {right}
    </View>
  );
}

/**
 * 소개 (길면 더보기 / 접기). 접혀 있을 땐 첫 문단까지만 보여요
 * — 줄 수로 자르면 '[이렇게 진행돼요]' 같은 제목만 덩그러니 남아서요.
 */
export function Desc({ text }: { text: string }) {
  const [more, setMore] = useState(false);
  const long = text.length > 220;
  const cut = text.indexOf('\n\n');
  const firstPara = cut > 0 && cut <= 400 ? text.slice(0, cut).trimEnd() : null;
  const shown = long && !more && firstPara ? firstPara : text;
  return (
    <View>
      <PText numberOfLines={long && !more && !firstPara ? 8 : undefined} style={[styles.desc, keepAll]}>
        {shown}
      </PText>
      {long ? (
        <Pressable onPress={() => setMore(!more)} accessibilityRole="button" style={styles.dmore} hitSlop={6}>
          <PText style={styles.dmoreT}>{more ? '접기' : '더보기'}</PText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 멤버 한 줄 (얼굴 · 이름 · 역할 · 지점 · 인사말) */
export function MemberRow({ m, first, tail }: { m: Member; first?: boolean; tail?: ReactNode }) {
  const kind = meetRoleKind(m.t);
  // '호스트 · 나' → HOST 태그 + '나'
  const rest = kind ? (m.t?.includes('나') ? '나' : '') : m.t;
  const profile = {
    disabled: m.me,
    onPress: () => router.push(`/me/profile/${encodeURIComponent(m.code ?? m.n)}`),
    accessibilityRole: m.me ? undefined : ('button' as const),
    accessibilityLabel: m.me ? undefined : `${m.n} 프로필`,
  };
  const face = <CrownFace name={m.n} uri={m.uri} me={m.me} role={m.t} />;
  const head = (
    <View style={styles.mh}>
      <PText style={styles.mb}>{m.n}</PText>
      {kind ? <RoleTag kind={kind} /> : null}
      {rest ? <PText style={styles.mem}>{rest}</PText> : null}
      <PText style={styles.ms}>{m.b}</PText>
    </View>
  );
  // 아래 칸(tail)에 누르는 것(수락 · 거절 · 인사 칸)이 있으면 프로필 누르는 곳을 얼굴 · 이름 줄로 나눠요 — 버튼 안에 버튼이면 웹 HTML 오류 · 누르는 곳이 헷갈려요
  if (tail)
    return (
      <View style={[styles.mrow, !first && styles.rowLine]}>
        <Pressable {...profile}>{face}</Pressable>
        <View style={styles.mi}>
          <Pressable {...profile}>{head}</Pressable>
          {tail}
        </View>
      </View>
    );
  return (
    <Pressable {...profile} style={[styles.mrow, !first && styles.rowLine]}>
      {face}
      <View style={styles.mi}>
        {head}
        {m.hi ? <PText style={[styles.mp, keepAll]}>{m.hi}</PText> : m.me ? <PText style={[styles.mp, styles.nohi]}>아직 인사를 안 남겼어요</PText> : null}
      </View>
    </Pressable>
  );
}

/** 인사 남기기 칸 (.lg-hiform) */
export function HiForm({ initial = '', placeholder, button, onSave, onCancel }: { initial?: string; placeholder?: string; button: string; onSave: (t: string) => void; onCancel?: () => void }) {
  const [v, setV] = useState(initial);
  return (
    <View style={styles.hiform}>
      <GrowInput value={v} onChangeText={setV} placeholder={placeholder} placeholderTextColor="#9B94A6" maxLength={60} style={styles.hiIn} accessibilityLabel={placeholder ?? '인사 수정하기'} />
      <LgButton
        label={button}
        height={46}
        paddingH={16}
        onPress={() => {
          if (!v.trim()) return;
          sfx('save');
          onSave(v.trim());
        }}
      />
      {onCancel ? (
        <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={8} style={styles.hia}>
          <PText style={styles.hiaT}>취소</PText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 멤버 목록 + 내 인사 (프로토타입 lgMemSec) */
/** ended: 끝난 모임 — 인사 남기기 칸 · '참여하면 인사를…' 안내를 숨겨요 */
/** onHi 를 안 주면 인사 남기기 칸 없이 멤버만 보여요 (서버 동아리 — 가입 인사는 게시판 '가입 인사' 글로, 2026-12-02) */
export function MemberSection({ title, members, club, ended, onHi, onHiDel }: { title: string; members: Member[]; club?: boolean; ended?: boolean; onHi?: (t: string) => void; onHiDel?: () => void }) {
  const [all, setAll] = useState(false);
  const [edit, setEdit] = useState(false);
  const mine = members.find((m) => m.me);
  const row = (m: Member, i: number) => {
    if (!m.me || !onHi) return <MemberRow key={m.n + i} m={m} first={i === 0} />;
    const tail = edit ? (
      <HiForm
        initial={m.hi}
        button="저장"
        onSave={(t) => {
          onHi(t);
          setEdit(false);
        }}
        onCancel={() => setEdit(false)}
      />
    ) : m.hi ? (
      <>
        <PText style={[styles.mp, keepAll]}>{m.hi}</PText>
        <View style={styles.hiact}>
          <Pressable onPress={() => setEdit(true)} accessibilityRole="button" hitSlop={6}>
            <PText style={styles.hiactT}>수정</PText>
          </Pressable>
          <Pressable onPress={onHiDel} accessibilityRole="button" hitSlop={6}>
            <PText style={styles.hiactT}>삭제</PText>
          </Pressable>
        </View>
      </>
    ) : undefined;
    return <MemberRow key="me" m={m} first={i === 0} tail={tail} />;
  };
  return (
    <>
      <DSec>
        {title} {members.length}명
      </DSec>
      <View>{members.slice(0, 5).map(row)}</View>
      {members.length > 5 ? (
        <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={styles.mall}>
          <PText style={styles.mallT}>멤버 {members.length}명 모두 보기 ›</PText>
        </Pressable>
      ) : null}
      {ended || !onHi ? null : mine ? (
        mine.hi ? null : (
          <View style={{ marginTop: 8 }}>
            <HiForm placeholder={club ? '동아리 멤버들에게 인사 남기기' : '함께할 멤버들에게 인사 남기기'} button="남기기" onSave={onHi} />
          </View>
        )
      ) : (
        <PText style={styles.hi0}>{club ? '가입하면' : '참여하면'} 멤버들에게 인사를 남길 수 있어요.</PText>
      )}
      <Sheet open={all} onClose={() => setAll(false)} title={`${title} ${members.length}명`} tall>
        <View>{members.map((m, i) => <MemberRow key={m.n + i} m={m} first={i === 0} />)}</View>
      </Sheet>
    </>
  );
}

/**
 * 참여 신청 (번개 호스트만 · 승인제). 한 줄 = 신청한 사람 + [수락][거절].
 * 수락하면 '함께하는 멤버'로 들어가고 그 사람에게 장소 · 주소가 보여요. 맞는 API: GET · POST /hangouts/{id}/join-requests
 * onDecide 는 그 줄(Member)을 넘겨요 — 서버 신청은 rid(신청 id)로 답해요 (닉네임은 겹칠 수 있어서 이름으로 찾지 않아요)
 */
export function JoinRequestSection({ members, onDecide, title = true, onManage }: { members: Member[]; onDecide: (r: Member, ok: boolean) => void; title?: boolean; onManage?: () => void }) {
  if (!members.length) return null;
  return (
    <>
      {title ? <DSec>참여 신청 {members.length}명</DSec> : null}
      <PText style={styles.hi0}>수락하면 이 사람에게 장소와 주소가 보여요. 24시간 안에(모임 3시간 전까지) 답하지 않으면 신청이 자동으로 끝나요. 거절할 땐 사유를 고르고 이유를 적어요.</PText>
      {onManage ? (
        <Pressable onPress={onManage} accessibilityRole="link" hitSlop={6} style={styles.reqMore}>
          <PText style={styles.reqMoreT}>참여 신청 관리 페이지에서 보기 ›</PText>
        </Pressable>
      ) : null}
      <View>
        {members.map((m, i) => (
          <MemberRow
            key={m.rid ?? m.n}
            m={m}
            first={i === 0}
            tail={
              <View style={styles.reqAct}>
                <LgButton label="수락" height={34} fontSize={13} onPress={() => onDecide(m, true)} accessibilityLabel={`${m.n}님 수락`} />
                <LgButton label="거절" variant="wh" height={34} fontSize={13} onPress={() => onDecide(m, false)} accessibilityLabel={`${m.n}님 거절`} />
              </View>
            }
          />
        ))}
      </View>
    </>
  );
}

/** 안전 안내 (번개만) — 맨 아래 작게 가운데 한 줄 (2026-12-08 사용자: 짧게 · 눈에 덜 띄게 · 가운데 · 더 아래로) */
export function SafetyNote() {
  return (
    <View style={styles.dnote}>
      <Icon name="shield" size={12} color={Colors.inkSub} />
      <PText style={[styles.dnoteT, keepAll]}>연락처는 천천히 나눠요 · 불편하면 신고해 주세요</PText>
    </View>
  );
}

/** 찜 (하트 · 54 × 54) */
export function SaveBtn({ on, onPress }: { on: boolean; onPress: () => void }) {
  return <LgButton variant={on ? 'on' : 'wh'} height={54} width={57} paddingH={0} shadow={3} icon={<HeartPop on={on}><Icon name="heart" size={22} fill={on ? Colors.rosePink : 'none'} /></HeartPop>} accessibilityLabel="찜하기" pressedState={on} onPress={onPress} radius={20} />;
}

/** 참가비 (아래 고정 바: 작은 '참가비' + 큰 금액) */
export function FeeBlock({ fee }: { fee?: number }) {
  return (
    <View style={styles.fee}>
      <PText style={styles.feeS}>참가비</PText>
      <PText style={styles.feeB}>{fee ? `${String(fee).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}원` : '무료'}</PText>
    </View>
  );
}

export type MainVariant = 'y' | 'pu' | 'done' | 'wh' | 'off' | 'on';
/** 큰 행동 버튼 (참여하기 · 가입하기 · 후기 보기 — 54 · 다른 큰 버튼처럼 알약) */
export function MainBtn({ label, variant = 'y', onPress, grow = true }: { label: string; variant?: MainVariant; onPress?: () => void; grow?: boolean }) {
  const btn = <LgButton label={label} variant={variant} height={54} fontSize={15.5} paddingH={6} grow={grow} onPress={onPress} />;
  // 늘어나지 않는 버튼(후기 보기 · 모집 닫기 · 신청 중)은 아래 바 오른쪽 끝에 붙여요
  return grow ? btn : <View style={styles.right}>{btn}</View>;
}

const styles = StyleSheet.create({
  reqMore: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginTop: 2 },
  reqMoreT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.purple },
  reqAct: { flexDirection: 'row', gap: 6, marginTop: 8 },
  rows: { marginTop: 14, paddingVertical: 2, paddingHorizontal: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 11 },
  rowLine: { borderTopWidth: 1, borderColor: Colors.line },
  hostRow: { alignItems: 'center' },
  hostPressed: { opacity: 0.7 },
  hostName: { flexDirection: 'row', alignItems: 'center' },
  hostTag: { fontFamily: Font.body900, fontSize: 11.5, color: Colors.purple },
  hostGo: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  // 아이콘 칸: 연한 베이지 + 검정 선 (2026-11-28 — 연보라에서 바꿨어요, 복사 · 전화 버튼과 같은 바탕)
  ic: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#F3EEE2', alignItems: 'center', justifyContent: 'center' },
  rowTx: { flex: 1, minWidth: 0, paddingTop: 0 },
  main: infoStyles.main,
  sub: infoStyles.sub,
  copy: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, borderColor: Colors.line, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  dsecRow: { flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 8 },
  dsec: { flex: 1, fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  desc: { fontFamily: Font.body600, fontSize: 14.5, lineHeight: 24.65 },
  dmore: { alignSelf: 'flex-start', marginTop: 4, paddingVertical: 6, paddingHorizontal: 2 },
  dmoreT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.purple },
  mrow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10 },
  mi: { flex: 1, minWidth: 0 },
  mh: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mb: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  mem: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  ms: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  mp: { fontFamily: Font.body600, fontSize: 13, lineHeight: 19.5, marginTop: 3 },
  nohi: { color: Colors.inkSub },
  hiact: { flexDirection: 'row', gap: 12, marginTop: 4 },
  hiactT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  mall: { height: 44, marginTop: 2, borderTopWidth: 1, borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  mallT: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19, color: Colors.inkSub },
  hi0: { marginTop: 8, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  hiform: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 6 },
  hiIn: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, lineHeight: 20, includeFontPadding: false, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, fontFamily: Font.body700, fontSize: 14, color: Colors.ink },
  hia: { paddingHorizontal: 4, height: 44, justifyContent: 'center' },
  hiaT: { fontFamily: Font.body800, fontSize: 12.5, color: Colors.inkSub },
  // 위 칸에서 20 · 아래 맨 끝 여백(40)도 20 만큼 당겨서 위아래 20 (2026-12-09 사용자: 위아래 간격이 너무 커)
  dnote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 20, marginBottom: -20, opacity: 0.7 },
  dnoteT: { flexShrink: 1, fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub, textAlign: 'center' },
  right: { marginLeft: 'auto' },
  fee: { justifyContent: 'center', paddingHorizontal: 2, flexShrink: 0 },
  feeS: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 13.8, color: Colors.inkSub },
  feeB: { fontFamily: Font.display, fontSize: 18, lineHeight: 21.6 },
});
