import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { calendar } from '@/components/ui/calendar';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { TODAY_MARK_ROOM, TodayMark } from '@/components/ui/today-mark';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { WEEK, type Meet } from '@/data/meet';
import { ChipScroll } from '@/components/ui/chip-scroll';

import { Bolt, Icon } from './icons';
import { LgLink } from './parts';
import { meetN } from './model';

const DAYS = 7; // 전체 · 오늘부터 7일 (프로토타입 LG.mdays)

/** 날짜 줄 (프로토타입 .lg-dstrip): 전체 · 오늘 · 다음 6일 + 더보기(점선) → 5주 달력 */
export function DateStrip({ meets, day, onDay, region }: { meets: Meet[]; day: number | null; onDay: (d: number | null) => void; region: string | null }) {
  const [cal, setCal] = useState(false);
  const t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  const count = (k: number) => meets.filter((m) => meetN(m) === k).length;
  return (
    <>
      <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripIn} accessibilityRole="tablist" accessibilityLabel="날짜로 보기">
        <DayBtn on={day == null} onPress={() => onDay(null)} first label="전체" small={`${meets.length}개`} a11y={`전체 번개 ${meets.length}개`} />
        {Array.from({ length: DAYS }, (_, k) => {
          const d = new Date(t0);
          d.setDate(d.getDate() + k);
          const c = count(k);
          return <DayBtn key={k} on={day === k} no={!c} today={k === 0} onPress={() => onDay(k)} label={String(d.getDate())} small={k ? WEEK[d.getDay()] : '오늘'} a11y={`${d.getMonth() + 1}월 ${d.getDate()}일${k ? '' : ' · 오늘'} 번개 ${c}개`} />;
        })}
        <Pressable onPress={() => setCal(true)} accessibilityRole="button" accessibilityLabel="더 많은 날짜 보기" style={[styles.btn, styles.more]}>
          <Icon name="cal" size={18} />
          <PText style={styles.small}>더보기</PText>
        </Pressable>
      </ChipScroll>
      <MeetCalendar
        open={cal}
        onClose={() => setCal(false)}
        meets={meets}
        region={region}
        day={day}
        onDay={(k) => {
          onDay(k);
          setCal(false);
        }}
      />
    </>
  );
}

function DayBtn({ on, no, first, today, label, small, onPress, a11y }: { on: boolean; no?: boolean; first?: boolean; today?: boolean; label: string; small: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={a11y} style={[styles.btn, no && !on && styles.no, on && styles.on]}>
      <TodayMark show={!!today} on={on}>
        <PText style={[first ? styles.bFirst : styles.b, no && !on && { color: '#A39C8E' }, on && { color: '#fff' }]}>{label}</PText>
      </TodayMark>
      <PText style={[styles.small, styles.smallUnderMark, on && { color: '#E3DCCB' }]}>{small}</PText>
    </Pressable>
  );
}

/** 번개 일정 (프로토타입 lgMeetCal): 오늘이 있는 주부터 5주. 번개 있는 날엔 개수, 누르면 그날 번개만 */
function MeetCalendar({ open, onClose, meets, region, day, onDay }: { open: boolean; onClose: () => void; meets: Meet[]; region: string | null; day: number | null; onDay: (k: number | null) => void }) {
  const t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  const st = new Date(t0);
  st.setDate(st.getDate() - st.getDay());
  const cells = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(st);
    d.setDate(d.getDate() + i);
    const k = Math.round((d.getTime() - t0.getTime()) / 864e5);
    const n = k >= 0 ? meets.filter((m) => meetN(m) === k).length : 0;
    return { d, k, n, i };
  });
  return (
    <Sheet open={open} onClose={onClose} title="번개 일정">
      <PText style={styles.ds}>
        {region ? `${region} · ` : ''}다가오는 번개 {meets.length}개 · 날짜를 누르면 그날 번개만 보여요.
      </PText>
      {/* 앱 달력과 같은 모양 (이벤트 제안 · 동아리 일정 · 챌린지 열기 event/form-parts MonthCalendar · 변경 신청 ChangeCalendar): 흰 카드 · 요일 색 · 둥근 날짜 칸 · 오늘은 숫자 밑줄만.
          글자가 숫자 위에 겹치지 않게 달 바뀜은 1일만 '1/1'처럼 숫자에, 번개 있는 날은 연노랑 칸 + 숫자 아래 노랑 번개 · 개수 — 이 달력만의 표시 (시안 D · 사용자 결정 2026-12-07) */}
      <View style={calendar.card}>
        <View style={calendar.week}>
          {[...WEEK].map((w, i) => (
            <PText key={w} style={[calendar.weekDay, i === 0 && calendar.sun, i === 6 && calendar.sat]}>
              {w}
            </PText>
          ))}
        </View>
        <View style={calendar.grid}>
          {cells.map(({ d, k, n, i }) => {
            const on = day === k;
            const past = k < 0;
            // 첫 칸('12/28'처럼 다섯 글자)은 칸보다 넓어서 1일만 'M/D'
            const month = d.getDate() === 1;
            const wd = d.getDay();
            return (
              <View key={i} style={calendar.cell}>
                <Pressable
                  disabled={past}
                  onPress={() => onDay(k)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: past }}
                  accessibilityLabel={`${d.getMonth() + 1}월 ${d.getDate()}일${k === 0 ? ' · 오늘' : ''}${n ? ` 번개 ${n}개` : ''}`}
                  style={[calendar.day, styles.dayGap, past && calendar.dayOff, n > 0 && styles.dayHas, on && calendar.dayOn]}>
                  <TodayMark show={k === 0} on={on}>
                    <PText numberOfLines={1} style={[calendar.num, month && styles.numMonth, !past && wd === 0 && calendar.sun, !past && wd === 6 && calendar.sat, past && calendar.numOff, on && calendar.numOn]}>
                      {month ? `${d.getMonth() + 1}/${d.getDate()}` : d.getDate()}
                    </PText>
                  </TodayMark>
                  {/* 번개 · 개수 자리는 늘 비워 둬요 — 번개 있는 날 · 없는 날 숫자 높이가 같게. 오늘 막대 자리만큼 모든 칸에서 띄워요 */}
                  <View style={[styles.cnSlot, styles.cnUnderMark]}>
                    {n ? (
                      <View style={styles.cn}>
                        <Bolt size={11} />
                        <PText style={[styles.cnT, on && { color: '#fff' }]}>{n}</PText>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
      <View style={{ alignItems: 'center', paddingVertical: 10 }}>
        <LgLink label="전체 일정 보기" onPress={() => onDay(null)} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  strip: { marginHorizontal: -16, marginTop: 18, marginBottom: 4, flexGrow: 0 },
  stripIn: { gap: 8, paddingTop: 4, paddingBottom: 6, paddingHorizontal: 16 },
  btn: { minWidth: 50, height: 58, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 10 },
  no: { borderColor: Colors.line },
  on: { backgroundColor: Colors.ink, borderColor: Colors.ink },
  more: { borderStyle: 'dashed', gap: 2 },
  b: { fontFamily: Font.display, fontSize: 17, lineHeight: 18.7 },
  bFirst: { fontFamily: Font.body900, fontSize: 14, lineHeight: 15.4 },
  small: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16, color: Colors.inkSub },
  // 날짜 ↔ 요일 사이에 오늘 막대(today-mark) 자리 — 모든 날짜 버튼이 같은 높이에 숫자를 둬요
  smallUnderMark: { marginTop: TODAY_MARK_ROOM },
  // 설명 → 달력 카드는 시트 칸 사이 12 만 (전엔 아래 12 를 더해 24 — 간격 점검 2026-12-07)
  ds: { fontFamily: Font.body600, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  // 달력 카드 · 요일 · 칸 · 숫자는 공용 components/ui/calendar (모든 달력 같은 규칙) — 여기는 숫자 ↔ 번개 사이 · 번개 있는 날 칸 · '1/1' 작은 숫자 · 번개 · 개수만
  dayGap: { gap: 2 },
  // 번개 있는 날: 연노랑 칸 (번개 = 노랑 · 지도 범례와 같은 결)
  dayHas: { backgroundColor: '#FFF1A8' },
  numMonth: { fontSize: 12.5 },
  cnSlot: { height: 14, justifyContent: 'center' },
  // 숫자 ↔ 번개 사이에 오늘 막대(today-mark) 자리
  cnUnderMark: { marginTop: TODAY_MARK_ROOM },
  cn: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  cnT: { fontFamily: Font.display, fontSize: 10, lineHeight: 12, color: Colors.ink },
});
