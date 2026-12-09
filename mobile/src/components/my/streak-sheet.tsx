import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { situationMapsQuery } from '@/api/queries';
import { setLib } from '@/components/library/library-state';
import { openLastStudy } from '@/components/library/open-step';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { SituationMap } from '@/data/library';
import { dayKey, myStudyStreak, studyDaySet, useStudyDays } from '@/state/progress';

const DOW = ['월', '화', '수', '목', '금', '토', '일'];
/** 불꽃 (마이 숫자 칸 '연속 학습'과 같은 모양) */
const FLAME = 'M12 3c2 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-6 1-9z';

/** 이번 주 월요일부터 거꾸로 2주: [지난주 월~일, 이번 주 월~일] */
function twoWeeks(now = new Date()) {
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return [0, 1].map((w) => Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - 7 + w * 7 + i)));
}

/**
 * [이어서 공부하기]: 마지막으로 공부한 곳 — 상황 맵 퀘스트면 라이브러리의 그 상황 맵 · 스터디 맵 과면 멈춘 단계 (open-step openLastStudy).
 * 공부한 적이 없으면 라이브러리 스터디 맵 (예전 그대로)
 */
function goStudy(maps: readonly SituationMap[] | undefined) {
  if (openLastStudy(maps)) return;
  setLib({ sitMode: false });
  router.push('/library' as Href);
}

/**
 * 마이 '연속 학습' 칸을 누르면: 며칠째 이어지는지 + 2주 달력(공부한 날 노랑 불꽃 · 오늘 테두리 · 앞날은 빈칸) + 2주 중 며칠 했는지.
 * 공부한 날 = 라이브러리 학습 단계를 1개 이상 끝낸 날 (state/progress studyStreak 과 같은 기준 · 지점 출석과는 따로).
 */
export function StreakSheet({ open, onClose, streakDays }: { open: boolean; onClose: () => void; streakDays?: number | null }) {
  const done = useStudyDays();
  // [이어서 공부하기] 가 상황 맵을 그 맵 언어로 열 때 써요
  const maps = useQuery(situationMapsQuery()).data?.maps;
  const days = studyDaySet(done);
  // 며칠째는 마이 숫자 칸과 같은 값(서버 GET /me/my-page stats.streakDays) — 없으면 기기 기록으로 세요
  const streak = streakDays ?? myStudyStreak(done);
  const today = new Date();
  const todayKey = dayKey(today.getTime());
  const weeks = twoWeeks(today);
  const count = weeks
    .flat()
    .filter((d) => d <= today)
    .filter((d) => days.has(dayKey(d.getTime()))).length;
  const doneToday = days.has(todayKey);

  return (
    <Sheet open={open} onClose={onClose} title="연속 학습" label="연속 학습">
      <View style={styles.top}>
        <View style={styles.flameBig}>
          <Svg width={30} height={30} viewBox="0 0 24 24">
            <Path d={FLAME} fill={Colors.yellow} stroke={Colors.ink} strokeWidth={1.8} strokeLinejoin="round" />
          </Svg>
        </View>
        <View style={styles.topTx}>
          <PText style={styles.big}>{streak ? `${streak}일째` : '0일'}</PText>
          <PText style={styles.sub}>{doneToday ? '오늘도 공부했어요' : streak ? '오늘 공부하면 이어져요' : '오늘부터 시작해요'}</PText>
        </View>
      </View>

      <View style={styles.cal}>
        <View style={styles.row}>
          {DOW.map((d) => (
            <PText key={d} style={styles.dow}>
              {d}
            </PText>
          ))}
        </View>
        {weeks.map((w, wi) => (
          <View key={wi} style={styles.row}>
            {w.map((d) => {
              const k = dayKey(d.getTime());
              const on = days.has(k);
              const isToday = k === todayKey;
              const future = d > today && !isToday;
              return (
                <View
                  key={k}
                  style={[styles.cell, on && styles.cellOn, isToday && styles.cellToday, future && styles.cellFuture]}
                  accessibilityLabel={`${d.getMonth() + 1}월 ${d.getDate()}일 ${on ? '공부함' : future ? '' : '안 함'}`}>
                  {on ? (
                    <Svg width={16} height={16} viewBox="0 0 24 24">
                      <Path d={FLAME} fill={Colors.ink} />
                    </Svg>
                  ) : (
                    <PText style={[styles.num, future && styles.numFuture]}>{d.getDate()}</PText>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <PText style={styles.sum}>
        최근 2주 중 <PText style={styles.sumB}>{`${count}일`}</PText> 공부했어요
      </PText>
      <PText style={styles.note}>라이브러리에서 학습 단계를 하루 1개 이상 끝내면 그날이 채워져요.</PText>
      <Button
        label="이어서 공부하기"
        wide
        onPress={() => {
          onClose();
          goStudy(maps);
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flameBig: { width: 52, height: 52, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.lavender, alignItems: 'center', justifyContent: 'center' },
  topTx: { flex: 1, gap: 2 },
  big: { fontFamily: Font.display, fontSize: 24, lineHeight: 30, color: Colors.ink },
  sub: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  cal: { gap: 6, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  row: { flexDirection: 'row', gap: 6 },
  dow: { flex: 1, textAlign: 'center', fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  cell: { flex: 1, aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3EFE4' },
  cellOn: { backgroundColor: Colors.yellow, borderWidth: 1.5, borderColor: Colors.ink },
  cellToday: { borderWidth: 2, borderColor: Colors.purple },
  cellFuture: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: Colors.line, borderStyle: 'dashed' },
  num: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17, color: Colors.inkSub },
  numFuture: { color: '#C9C1B0' },
  sum: { fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.ink },
  sumB: { fontFamily: Font.body900, color: Colors.purple },
  note: { marginTop: -4, fontFamily: Font.body600, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
});
