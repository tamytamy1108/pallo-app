import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useCreateClubMeeting, useUpdateClubMeeting } from '@/api/use-club-detail';

import { FieldLabel, SheetButton, SheetDesc, SheetPills } from '@/components/common/sheet-parts';
import { defaultEnd, MonthCalendar, MultiPills, TimeRange } from '@/components/event/form-parts';
import { PText } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { CountPicker } from '@/components/ui/count-picker';
import { TextField } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { showToast } from '@/components/ui/toast';
import { JumpField, useFieldJump } from '@/components/ui/field-jump';
import { catKey, SESSION_THEME, WEEK, type Club } from '@/data/meet';
import { haptic, sfx } from '@/lib/feedback';

import { addScheds, editSched, useMeetStore } from '../meet-store';
import { clubSpot, type Session } from '../model';
import { REPEAT_MAX_TOTAL, repeatDates, type RepeatKind } from './repeat-dates';

/** 달력으로 고를 수 있는 범위 (오늘부터 며칠 뒤까지) */
const MAX_DAYS = 90;
const CAP_MIN = 2;
const CAP_MAX = 50;
/** 참석 인원 처음 값 (지난 일정이 없을 때) */
const CAP_DEFAULT = 8;
/** 반복 · 몇 주 동안 */
const REPEATS = ['한 번만', '매주', '격주', '매월'] as const;
type Repeat = (typeof REPEATS)[number];
const KIND: Record<Exclude<Repeat, '한 번만'>, RepeatKind> = { 매주: 'weekly', 격주: 'biweekly', 매월: 'monthly' };
/** 몇 번 반복 — 당근 모임처럼 최대 6번 (매주 6주 · 격주 12주 · 매월 6달) */
const TIMES = ['2번', '3번', '4번', '6번'] as const;
/** 요일 알약 (월요일부터) ↔ 요일 번호 (0=일) */
const DAY_PILLS = ['월', '화', '수', '목', '금', '토', '일'];
const dayNo = (d: string) => '일월화수목금토'.indexOf(d);
const dayOf = (ymd: string) => '일월화수목금토'[new Date(ymd + 'T00:00').getDay()];
/** '12월 3일 (화)' */
const dateLine = (ymd: string) => {
  const d = new Date(ymd + 'T00:00');
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`;
};

/** 고칠 회차의 날짜 'YYYY-MM-DD' (오늘부터 며칠 뒤 k) */
function dateOfSession(q: Session) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + q.k);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 모이는 요일 중 오늘 이후 첫 날 'YYYY-MM-DD' (요일이 없으면 오늘) */
function nextMeetDay(c: Club) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  for (let k = 0; k < 7 && c.days.length && !c.days.includes(d.getDay()); k++) d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 정기 모임 일정 만들기 (호스트 · 코호스트): 날짜(달력) · 시간 · 반복(한 번만 · 매주 · 격주 · 매월, 2~6번 · 매주 · 격주는 요일 여러 개, 최대 18개) · 주제 · 인원 · 장소 · 한마디.
 * 올리면 동아리 홈 '일정'에 날짜순으로 보이고, 멤버는 회차마다 참석할 수 있어요. 동아리 멤버에게 '새 모임' 알림이 가요 (반복으로 여러 개여도 한 건).
 * 반복: 예) 매주 화 · 목 · 일 · 4번 → 12개, 격주 토 · 6번 → 12주 동안 6개, 매월 · 6번 → 6달 동안 6개를 한 번에 만들어요 (서버 repeatDates).
 * 요일 · 시간은 동아리에 정하지 않고 여기서 회차마다 정해요. 참석 인원은 동아리 정원과 따로예요 (정원 50명이어도 이번 모임은 10명처럼) —
 * 지난번 만든 일정 인원, 없으면 8명으로 미리 채워 둬요. 장소는 동아리에 적은 값으로 채워 둬요.
 * server(서버 동아리): POST /clubs/{id}/meetings — 장소가 꼭 있어야 해요. 끝 시간도 저장돼요.
 * edit: 만든 회차 한 개 고치기 — 같은 칸에 그 회차 값을 채우고 반복은 빼요. 서버 PUT /clubs/{id}/meetings/{meetingId}
 * (날짜 · 시간 · 장소가 바뀌면 참석자에게 알림). 참석 인원은 이미 참석한 수 아래로 못 줄여요.
 */
export function SessionNewSheet({
  c,
  open,
  onClose,
  onClosed,
  server = false,
  edit = null,
}: {
  c: Club;
  open: boolean;
  onClose: () => void;
  /** 닫히는 움직임이 끝난 뒤 */
  onClosed?: () => void;
  server?: boolean;
  /** 고칠 회차 (서버 회차면 meetingId 가 있어요) */
  edit?: (Session & { meetingId?: number }) | null;
}) {
  const create = useCreateClubMeeting(c.id);
  const update = useUpdateClubMeeting(c.id);
  const t0 = c.time?.[0] ?? (c.when.match(/\d{1,2}:\d{2}/) || ['20:00'])[0];
  const [date, setDate] = useState(() => (edit ? dateOfSession(edit) : nextMeetDay(c)));
  const [time, setTime] = useState(edit?.tm ?? t0);
  const [end, setEnd] = useState(edit ? (edit.end ?? defaultEnd(edit.tm)) : (c.time?.[1] ?? defaultEnd(t0)));
  const [title, setTitle] = useState(edit?.th ?? '');
  // 참석 인원: 이 기기에서 지난번 만든 일정 인원 · 없으면 8명 (동아리 정원과 따로)
  const lastCap = useMeetStore((s) => s.sched[c.id]?.slice(-1)[0]?.cap);
  const [cap, setCap] = useState(() => (edit ? edit.cap : Math.min(lastCap ?? CAP_DEFAULT, CAP_MAX)));
  // 고칠 때: 이미 참석한 수 아래로는 못 줄여요
  const capMin = Math.max(CAP_MIN, edit?.cur ?? 0);
  const [place, setPlace] = useState(() => edit?.place ?? clubSpot(c)[0]);
  const [memo, setMemo] = useState(edit?.memo ?? '');
  // 반복: 매주 · 격주는 고른 요일마다, 매월은 시작 날짜의 그 날마다 · 몇 번 (시작 날짜부터)
  const [repeat, setRepeat] = useState<Repeat>('한 번만');
  const [days, setDays] = useState<string[]>([]);
  const [times, setTimes] = useState<(typeof TIMES)[number]>('4번');
  const weekly = repeat === '매주' || repeat === '격주';
  const dates = repeat === '한 번만' ? (date ? [date] : []) : repeatDates(date, KIND[repeat], days.map(dayNo), parseInt(times, 10));
  const pickRepeat = (r: Repeat) => {
    setRepeat(r);
    // 처음 켜면 시작 날짜 요일을 골라 둬요
    if ((r === '매주' || r === '격주') && !days.length && date) setDays([dayOf(date)]);
  };
  const ex = (SESSION_THEME[catKey(c)] || SESSION_THEME.study)[0];

  const reset = () => {
    onClosed?.();
    if (edit) return;
    setDate(nextMeetDay(c));
    setTime(t0);
    setEnd(c.time?.[1] ?? defaultEnd(t0));
    setTitle('');
    setMemo('');
    setRepeat('한 번만');
    setDays([]);
    setTimes('4번');
  };
  // 빠진 칸이 있으면 그 칸으로 데려가요
  const jump = useFieldJump();
  const save = () => {
    if (!date) return jump.to('date', '날짜를 골라 주세요');
    if (weekly && !days.length) return jump.to('repeat', '반복할 요일을 골라 주세요');
    if (!dates.length) return jump.to('repeat', '날짜를 다시 골라 주세요');
    if (dates.length > REPEAT_MAX_TOTAL) return jump.to('repeat', `한 번에 ${REPEAT_MAX_TOTAL}개까지 만들 수 있어요`);
    if (!title.trim()) return jump.to('title', '이번 모임 주제를 적어 주세요');
    if (edit) return saveEdit(edit);
    const [first, ...rest] = dates;
    const done = () => {
      sfx('save');
      haptic('success');
      onClose();
      showToast(dates.length > 1 ? `일정 ${dates.length}개를 올렸어요 · 멤버에게 알렸어요` : `${dateLine(first)} 일정을 올렸어요 · 멤버에게 알렸어요`);
    };
    if (server) {
      if (!place.trim()) return jump.to('place', '모일 장소를 적어 주세요');
      if (create.isPending) return;
      create.mutate(
        {
          topic: title.trim(),
          meetDate: first,
          meetTime: time,
          meetEndTime: end,
          placeName: place.trim(),
          placeAddress: null,
          capacity: cap,
          memo: memo.trim() || null,
          repeatDates: rest.length ? rest : null,
        },
        { onSuccess: done, onError: (e) => showToast(apiErrorMessage(e)) },
      );
      return;
    }
    addScheds(
      c.id,
      dates.map((day) => ({ date: day, time, end, title: title.trim(), cap, place: place.trim() || undefined, memo: memo.trim() || undefined })),
    );
    done();
  };

  // 한 회차 고치기 — 서버 회차는 PUT, 기기 일정은 그 자리에서 바꿔요
  const saveEdit = (q: Session & { meetingId?: number }) => {
    const done = () => {
      sfx('save');
      haptic('success');
      onClose();
      showToast('일정을 고쳤어요');
    };
    if (server && q.meetingId != null) {
      if (!place.trim()) return jump.to('place', '모일 장소를 적어 주세요');
      if (update.isPending) return;
      update.mutate(
        {
          meetingId: q.meetingId,
          body: { topic: title.trim(), meetDate: date, meetTime: time, meetEndTime: end, placeName: place.trim(), placeAddress: null, capacity: cap, memo: memo.trim() || null },
        },
        { onSuccess: done, onError: (e) => showToast(apiErrorMessage(e)) },
      );
      return;
    }
    editSched(c.id, q.id, { date, time, end, title: title.trim(), cap, place: place.trim() || undefined, memo: memo.trim() || undefined });
    done();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onClosed={reset}
      title={edit ? '일정 고치기' : '일정 만들기'}
      label={edit ? '정기 모임 일정 고치기' : '정기 모임 일정 만들기'}
      tall
      footer={<SheetButton label={edit ? '고친 내용 저장' : '일정 올리기'} size="foot" onPress={save} />}>
      <SheetDesc>{edit ? '날짜 · 시간 · 장소를 바꾸면 참석하기로 한 멤버에게 알려요.' : '올리면 동아리 홈 일정에 보이고, 멤버 모두에게 알림이 가요. 멤버는 회차마다 참석을 눌러요.'}</SheetDesc>
      <JumpField name="date" jump={jump} style={styles.f}>
        <FieldLabel>{repeat === '한 번만' ? '날짜 *' : '시작 날짜 *'}</FieldLabel>
        <MonthCalendar value={date} onChange={setDate} minDays={0} maxDays={MAX_DAYS} hint="오늘부터 3달 안에서 골라요" pick={(d) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`} />
      </JumpField>
      <View style={styles.f}>
        <FieldLabel>시간 *</FieldLabel>
        <TimeRange
          start={time}
          end={end}
          onChange={(s, e) => {
            setTime(s);
            setEnd(e);
          }}
        />
      </View>
      {edit ? null : (
      <JumpField name="repeat" jump={jump} style={styles.f}>
        <FieldLabel>반복</FieldLabel>
        <SheetPills label="반복" options={REPEATS} value={repeat} onChange={pickRepeat} />
        {repeat !== '한 번만' ? (
          <>
            {weekly ? (
              <>
                <FieldLabel>요일 · 여러 개 골라요</FieldLabel>
                <MultiPills label="반복 요일" options={DAY_PILLS} value={days} onChange={setDays} />
              </>
            ) : null}
            <FieldLabel>몇 번</FieldLabel>
            <SheetPills label="몇 번 반복" options={TIMES} value={times} onChange={setTimes} />
            <PText style={styles.sum} color={dates.length > REPEAT_MAX_TOTAL ? Colors.matchBadInk : Colors.inkSub}>
              {dates.length ? `총 ${dates.length}개 · ${dateLine(dates[0])}부터 ${dateLine(dates[dates.length - 1])}까지` : '요일을 골라 주세요'}
            </PText>
          </>
        ) : null}
      </JumpField>
      )}
      <JumpField name="title" jump={jump}>
        <TextField label="이번 모임 주제 *" value={title} onChangeText={setTitle} placeholder={`예) ${ex}`} maxLength={30} />
      </JumpField>
      <View style={styles.f}>
        <FieldLabel>참석 인원 · 나 포함 *</FieldLabel>
        <CountPicker value={cap} presets={[6, 8, 10, 12].filter((n) => n >= capMin)} min={capMin} max={CAP_MAX} typable onChange={setCap} />
      </View>
      <JumpField name="place" jump={jump}>
        <TextField label={server ? '장소 *' : '장소'} value={place} onChangeText={setPlace} placeholder="예) 하남점 라운지 · 온라인" maxLength={40} />
      </JumpField>
      <TextField label="한마디 · 선택" multiline value={memo} onChangeText={setMemo} placeholder="예) 이번엔 2장까지 읽어 와요." maxLength={200} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  f: { gap: 6 },
  sum: { fontSize: 12.5, lineHeight: 19 },
});
