import { StyleSheet } from 'react-native';

import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/**
 * 앱 달력 한 모양 (디자인 기준 '달력은 한 모양'): 이벤트 · 동아리 · 챌린지 열기 MonthCalendar(event/form-parts) ·
 * 변경 신청 ChangeCalendar(account/change-calendar) · 번개 열기 1주 달력(app/(app)/meet/new) · 번개 일정(meet/date-strip) 이 같이 써요.
 * 흰 카드 · 일 빨강 · 토 파랑 · 고를 수 있는 날은 베이지 칸 · 못 고르는 날은 칸 없이 흐린 숫자 · 고른 날은 꽉 찬 보라 + 잉크 그림자.
 * 오늘은 today-mark 의 TodayMark (숫자 아래 막대 · 글자 밑줄은 안드로이드에서 안 보여서 안 써요). 달력마다 다른 것(달 머리줄 · '오늘/내일' 글자 · 번개 개수 알약 · 쉬는 기간 칠하기)은 그 파일에 둬요.
 */
export const calendar = StyleSheet.create({
  card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingTop: 12, paddingHorizontal: 10, paddingBottom: 10 },
  week: { flexDirection: 'row' },
  weekDay: { flex: 1, textAlign: 'center', fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub, paddingBottom: 4 },
  sun: { color: '#D2477A' },
  sat: { color: '#2F6FD0' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  // 한 칸 = 1/7. 줄 나눔은 14%(7칸 = 98%)로 해서 폭이 소수점이어도 7번째 칸이 다음 줄로 밀리지 않고, 남는 폭은 1/7 까지 늘려 채워요
  cell: { flexGrow: 1, flexBasis: '14%', maxWidth: `${100 / 7}%`, paddingHorizontal: 2 },
  day: { height: 46, borderRadius: 14, backgroundColor: '#F6F1E6', alignItems: 'center', justifyContent: 'center' },
  dayOff: { backgroundColor: 'transparent' },
  dayOn: { backgroundColor: Colors.purple, transform: [{ translateY: -1 }], boxShadow: '2px 2px 0px #1E1A2B' },
  num: { fontFamily: Font.display, fontSize: 15, lineHeight: 17, color: Colors.ink },
  numOff: { color: '#CFC8BA' },
  numOn: { color: Colors.white },
  // 더 갈 수 없는 ‹ › 달 넘김 버튼 (이벤트 · 변경 신청 · 전체 진도 달력 같은 흐림)
  navOff: { opacity: 0.35 },
});
