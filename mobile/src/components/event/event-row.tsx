import { router } from '@/lib/router';
import { joinDots } from '@/lib/join-dots';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePrefetchEvent } from '@/api/use-events';
import { Pressable } from '@/components/ui/pressable';
import { Poster, posterSlides } from '@/components/meet/poster';
import { useMeetStore } from '@/components/meet/meet-store';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { EventItem } from '@/data/events';
import { dday, isPast, monthDay } from '@/data/meet';

import { feeText } from './event-model';

/**
 * 이벤트 한 줄 = 초대장 (프로토타입 lgEvRow · .lg-evr): 왼쪽 포스터 썸네일 96px + 종류 · 지점 · D-day,
 * 제목(2줄), 날짜 · 장소, 금액, 남은 자리. 지난 이벤트는 흐리게.
 */
/** onOpen: 시트 안 등에서 열 때 (안 주면 바로 상세로) · feeLabel: 금액 대신 보일 글 (번개 '각자 계산') */
export function EventRow({ e, onOpen, feeLabel }: { e: EventItem; onOpen?: () => void; feeLabel?: string }) {
  // 서버 이벤트는 인원 · 내 신청 여부를 서버 값 그대로(applied 가 있음), 번개 · 예시 줄은 기기 안 참여로 +1
  const joinedDev = useMeetStore((s) => !!s.joined[e.id]);
  const server = e.applied !== undefined;
  const joined = server ? !!e.applied : joinedDev;
  const cur = server ? e.cur : e.cur + (joined ? 1 : 0);
  const left = e.max - cur;
  const past = isPast(e);
  // 제목이 두 줄이면 날짜 · 장소는 한 줄 — 글 칸이 썸네일(120)보다 길어져 썸네일 아래 흰 여백이 생기지 않게 (2026-12-09 사용자)
  const [titleTwo, setTitleTwo] = useState(false);
  // 서버 이벤트를 바로 상세로 열 때만: 누르기 시작하면 상세를 미리 받아요 (번개 · 예시 줄은 서버 이벤트가 아니에요)
  const prefetch = usePrefetchEvent();
  const onPressIn = !onOpen && server ? () => prefetch(e.id) : undefined;
  return (
    <Pressable onPress={onOpen ?? (() => router.push(`/events/${e.id}`))} onPressIn={onPressIn} accessibilityRole="button" accessibilityLabel={`${e.title} 자세히 보기`} style={({ pressed }) => [styles.row, past && styles.past, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={styles.th}>
        {/* 상세 맨 위와 같은 4:5 포스터(390 폭)를 썸네일 폭으로 줄여요 — 세로 포스터가 잘리지 않게 (2026-12-08 사용자) */}
        <View style={styles.thIn}>
          <Poster id={e.id} slide={posterSlides(e.id, false, e.posters, e.card)[0]} height={POSTER_W * 1.25} wordSize={54} wordStyle={styles.pw} />
        </View>
      </View>
      <View style={styles.tx}>
        <View style={styles.k}>
          <PText numberOfLines={1} style={styles.kT}>
            {e.kind} · {e.br || '전 지점'}
          </PText>
          <View style={styles.sp} />
          <PText style={styles.dd}>{past ? '끝남' : dday(e)}</PText>
        </View>
        <PText numberOfLines={2} style={styles.t} onLayout={(ev) => setTitleTwo(ev.nativeEvent.layout.height > TITLE_LH * 1.5)}>
          {e.title}
        </PText>
        {/* 장소가 길면 다음 줄로 (두 줄까지 · 2026-12-09 사용자) — 제목이 두 줄이면 한 줄 (썸네일 높이 안) */}
        <PText numberOfLines={titleTwo ? 1 : 2} style={styles.m}>
          {joinDots(`${monthDay(e)} ${e.wd}`, e.place)}
        </PText>
        <View style={styles.sp} />
        <View style={styles.f}>
          <PText style={feeLabel ? styles.feeLabel : styles.fee}>{feeLabel ?? feeText(e)}</PText>
          <View style={styles.sp} />
          <PText numberOfLines={1} style={styles.left}>{past ? `${cur}명 참여` : e.mine ? '내가 주최' : joined ? '참여 완료' : e.closed ? '신청 마감' : e.noCap ? '인원 무관' : left <= 0 ? '마감' : `${left}자리 남음`}</PText>
        </View>
      </View>
    </Pressable>
  );
}

/** 상세 포스터를 그리는 폭 (detail-frame · 4:5) — 썸네일은 이걸 줄여서 같은 모양으로 */
const POSTER_W = 390;
const TH_W = 96;
/** 제목 줄 높이 — 두 줄인지 잴 때도 써요 */
const TITLE_LH = 19.5;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, padding: 10, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, minHeight: 120 },
  past: { opacity: 0.6 },
  // 포스터 썸네일 4:5 (96 × 120) — 테두리 2 안쪽에 상세 포스터를 그대로 줄여 넣어요
  th: { width: TH_W, height: TH_W * 1.25, borderWidth: 2, borderColor: Colors.ink, borderRadius: 14, overflow: 'hidden' },
  thIn: { position: 'absolute', left: 0, top: 0, width: POSTER_W, height: POSTER_W * 1.25, transform: [{ scale: (TH_W - 4) / POSTER_W }], transformOrigin: 'left top' },
  pw: { left: 20, bottom: 22 },
  tx: { flex: 1, minWidth: 0, gap: 2 },
  k: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kT: { flexShrink: 1, fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  dd: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: '#D2477A' },
  sp: { flex: 1 },
  t: { fontFamily: Font.body900, fontSize: 15, lineHeight: TITLE_LH },
  m: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  f: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  fee: { fontFamily: Font.display, fontSize: 15, lineHeight: 21 },
  feeLabel: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 21, color: Colors.inkSub },
  left: { flexShrink: 0, fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
});
