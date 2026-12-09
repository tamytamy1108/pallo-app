import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useCreateClubMeeting, useUpdateClubMeeting } from '@/api/use-club-detail';

import { FieldLabel, SheetButton, SheetDesc } from '@/components/common/sheet-parts';
import { defaultEnd, MonthCalendar, TimeRange } from '@/components/event/form-parts';
import { CountPicker } from '@/components/ui/count-picker';
import { TextField } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { showToast } from '@/components/ui/toast';
import { JumpField, useFieldJump } from '@/components/ui/field-jump';
import { useEdited, useLeaveGuard } from '@/components/ui/leave-guard';
import { catKey, SESSION_THEME, WEEK, type Club } from '@/data/meet';
import { haptic, sfx } from '@/lib/feedback';

import { addNewSched, editSched, useMeetStore } from '../meet-store';
import { clubSpot, type Session } from '../model';

/** 달력으로 고를 수 있는 범위 (오늘부터 며칠 뒤까지) */
const MAX_DAYS = 90;
const CAP_MIN = 2;
const CAP_MAX = 50;
/** 참석 인원 처음 값 (지난 일정이 없을 때) */
const CAP_DEFAULT = 8;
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
 * 정기 모임 일정 만들기 (호스트): 날짜(달력) · 시간 · 주제 · 인원 · 장소 · 한마디 — 한 번에 한 회차.
 * 올리면 동아리 홈 '일정'에 날짜순으로 보이고, 멤버는 회차마다 참석할 수 있어요. 동아리 멤버에게 '새 모임' 알림이 가요.
 * 요일 · 시간은 동아리에 정하지 않고 여기서 회차마다 정해요. 참석 인원은 동아리 정원과 따로예요 (정원 50명이어도 이번 모임은 10명처럼) —
 * 지난번 만든 일정 인원, 없으면 8명으로 미리 채워 둬요. 장소는 동아리에 적은 값으로 채워 둬요.
 * server(서버 동아리): POST /clubs/{id}/meetings — 장소가 꼭 있어야 해요. 끝 시간도 저장돼요.
 * edit: 만든 회차 한 개 고치기 — 같은 칸에 그 회차 값을 채워요. 서버 PUT /clubs/{id}/meetings/{meetingId}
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
  const ex = (SESSION_THEME[catKey(c)] || SESSION_THEME.study)[0];
  // 적거나 고른 게 있으면 닫기 전에 한 번 물어요 (바깥 누르기 · 끌어내리기 · 안드로이드 뒤로 — ui/leave-guard). 열 때 값이 처음 값
  const guard = useLeaveGuard(useEdited([date, time, end, title, cap, place, memo], open));

  const reset = () => {
    onClosed?.();
    if (edit) return;
    setDate(nextMeetDay(c));
    setTime(t0);
    setEnd(c.time?.[1] ?? defaultEnd(t0));
    setTitle('');
    setMemo('');
  };
  // 빠진 칸이 있으면 그 칸으로 데려가요
  const jump = useFieldJump();
  const save = () => {
    if (!date) return jump.to('date', '날짜를 골라 주세요');
    if (!title.trim()) return jump.to('title', '이번 모임 주제를 적어 주세요');
    if (edit) return saveEdit(edit);
    const done = () => {
      sfx('save');
      haptic('success');
      onClose();
      showToast(`${dateLine(date)} 일정을 올렸어요 · 멤버에게 알렸어요`);
    };
    if (server) {
      if (!place.trim()) return jump.to('place', '모일 장소를 적어 주세요');
      if (create.isPending) return;
      create.mutate(
        {
          topic: title.trim(),
          meetDate: date,
          meetTime: time,
          meetEndTime: end,
          placeName: place.trim(),
          placeAddress: null,
          capacity: cap,
          memo: memo.trim() || null,
        },
        { onSuccess: done, onError: (e) => showToast(apiErrorMessage(e)) },
      );
      return;
    }
    addNewSched(c.id, { date, time, end, title: title.trim(), cap, place: place.trim() || undefined, memo: memo.trim() || undefined });
    done();
  };

  // 한 회차 고치기 — 서버 회차는 PUT, 기기 일정은 그 자리에서 바꿔요
  const saveEdit = (q: Session & { meetingId?: number }) => {
    const done = () => {
      sfx('save');
      haptic('success');
      onClose();
      showToast('일정을 수정했어요');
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
    <>
    <Sheet
      open={open}
      onClose={onClose}
      onClosed={reset}
      beforeClose={() => guard.hold(onClose)}
      title={edit ? '일정 수정' : '일정 만들기'}
      label={edit ? '정기 모임 일정 수정' : '정기 모임 일정 만들기'}
      tall
      footer={<SheetButton label={edit ? (update.isPending ? '저장하는 중…' : '수정 내용 저장') : create.isPending ? '올리는 중…' : '일정 올리기'} size="foot" disabled={create.isPending || update.isPending} onPress={save} />}>
      <SheetDesc>{edit ? '날짜 · 시간 · 장소를 바꾸면 참석하기로 한 멤버에게 알려요.' : '올리면 동아리 홈 일정에 보이고, 멤버 모두에게 알림이 가요. 멤버는 회차마다 참석을 눌러요.'}</SheetDesc>
      <JumpField name="date" jump={jump} style={styles.f}>
        <FieldLabel>날짜 *</FieldLabel>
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
    {guard.dialog}
    </>
  );
}

const styles = StyleSheet.create({
  f: { gap: 6 },
});
