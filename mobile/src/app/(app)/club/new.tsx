import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { SheetButton, SheetDesc, SheetLink, SheetPills } from '@/components/common/sheet-parts';
import { defaultEnd, MonthCalendar, MultiPills, PosterPicker, TimeRange } from '@/components/event/form-parts';
import { ClubRow } from '@/components/meet/club-list';
import { PosterPreview } from '@/components/meet/poster';
import { CardMaker } from '@/components/ui/card-maker';
import { HostRulesBox } from '@/components/common/host-rules-box';
import { clubRuleLines } from '@/data/host-rules';
import { fillWords, usedCard, type MadeCard } from '@/data/poster-colors';
import { SheetPage } from '@/components/event/sheet-page';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/field';
import { CountPicker } from '@/components/ui/count-picker';
import { useRevealOnFocus } from '@/components/ui/reveal-on-focus';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { JumpField, useFieldJump } from '@/components/ui/field-jump';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { ALL_REGIONS, branchOnly, CLUB_MEMBERS, NO_LIMIT, REGIONS, WEEK, type Club, type Region } from '@/data/meet';
import { sfx } from '@/lib/feedback';
import { useMe } from '@/state/me';
import { ANY_LANG, CLUB_LANGS as LANGS, clubWhenLine, langLine } from '@/api/club-plan';
import { apiErrorMessage } from '@/api/errors';
import type { ClubBranchScope } from '@/api/club-create';
import { useClubBranches, useClubCategories, useCreateClub, useEditClub, useEditClubApplication, useMyClubApplications } from '@/api/use-create-club';
import { useClubDetail } from '@/api/use-meet-lounge';
import { clubLive } from '@/components/meet/model';
import { sameBranch } from '@/api/use-lounge-branches';

/** 카드 예시 글자 — 안 적으면 이대로 올라가요 */
const CARD_EX = ['NEW', 'CLUB'];

/* '언어 무관'(ANY_LANG) 은 혼자만 골라져요 (고르면 다른 언어가 풀리고, 다른 언어를 고르면 '언어 무관' 이 풀려요) */
const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const MAX_MIN = 3;
/** 한 줄 소개 길이 (서버 clubs.tagline 컬럼과 같아요) */
const TAGLINE_MAX = 50;
/** 지점 칸 거르기 — 거르기는 서버가 해요 (GET /clubs/creatable-branches?scope=) */
const BR_SCOPES: [ClubBranchScope, string][] = [
  ['ALL', '전체 지점'],
  ['MINE', '내 멤버십 지점만'],
];
const MAX_MAX = 40;
/** 시작 날짜: 승인(1~3일) 뒤부터 · 석 달 안에서 골라요 */
const START_MIN = 1;
const START_MAX = 90;

/** 새로 고른 언어 목록 → '무관' 은 혼자만 */
const pickLangs = (prev: string[], next: string[]) => {
  const added = next.find((l) => !prev.includes(l));
  if (added === ANY_LANG) return [ANY_LANG];
  if (added) return next.filter((l) => l !== ANY_LANG);
  return next;
};

/**
 * 동아리 만들기 (docs/pages/04-lounge.md '동아리 만들기' — 프로토타입 lgMkClub).
 * 이름 · 한 줄 소개 · 소개 · 카테고리 · 언어(여러 개 · 무관) · 지점 · 지역 · 요일(여러 개) · 시간(몇 시부터 몇 시까지) · 최대 인원(무관 가능) · 가입 조건 · 채팅방 공지 · 포스터 → [승인 요청하기].
 * 올리면 매니저 승인 대기 — 서버: 포스터를 `/uploads/images/club-photo` 로 한 장씩 올린 뒤 v2 `POST /clubs` (api/use-create-club).
 * 카테고리는 서버 CLUB_CATEGORY 목록(`GET /clubs/categories`)을 그려요. 지점 칸은 기본 전체 지점이고 '내 멤버십 지점만'으로
 * 좁힐 수 있어요 — 거르기는 서버가 해요(`GET /clubs/creatable-branches?scope=`). 언어 · 요일 · 시간 · 시작 날짜 · 가입 조건 · 채팅방 공지 · 카드 ·
 * 포스터 여러 장 모두 서버에 저장돼요 (가짜 서버는 지금처럼 기기에 남겨요).
 * ?edit=<id>: 검토 중인 내 신청 고치기 (승인 전까지만) — 적어 보낸 값이 채워진 채 열리고(지점은 못 바꿔요), 고친 내용으로 검토해요.
 * 서버: `PUT /me/club-applications/{id}` (그대로 둔 사진은 다시 올리지 않아요).
 * ?manage=<id>: 운영 중인 내 동아리 고치기 (관리 › 소개 · 사진 · 장소 · 시간 수정하기) — 이름 · 카테고리 · 지점은 잠겨요(승인 심사 근거).
 * 서버: `PUT /clubs/{id}`. 이미 지난 시작 날짜는 그대로 둬요(달력 대신 글로 보여요). 멤버 알림은 없어요.
 */
export default function NewClub() {
  const { edit, manage } = useLocalSearchParams<{ edit?: string; manage?: string }>();
  return manage ? <EditLiveClub id={manage} /> : <NewOrEditApplication edit={edit} />;
}

/** 만들기 · 검토 중 신청 고치기(?edit=) */
function NewOrEditApplication({ edit }: { edit?: string }) {
  // 고칠 신청 (검토 중일 때만) — 받은 뒤 그 값으로 칸을 채워요
  const apps = useMyClubApplications();
  const old = edit ? apps.list.find((c) => c.id === edit && c.wait) : undefined;
  const closeBtn = <SheetButton label="닫기" tone="white" size="foot" onPress={() => router.back()} />;
  if (edit && apps.isPending)
    return (
      <SheetPage title="신청 고치기" label="신청 고치기" footer={closeBtn}>
        <LoadingState />
      </SheetPage>
    );
  if (edit && apps.isError)
    return (
      <SheetPage title="신청 고치기" label="신청 고치기" footer={closeBtn}>
        <ErrorState onRetry={apps.refetch} />
      </SheetPage>
    );
  // 그새 승인 · 거절돼서 고칠 수 없는 신청
  if (edit && !old)
    return (
      <SheetPage title="신청 고치기" label="신청 고치기" footer={closeBtn}>
        <EmptyState title="승인 전 신청만 고칠 수 있어요" />
      </SheetPage>
    );
  return <ClubForm old={old} />;
}

/** 운영 중인 내 동아리 고치기 — 서버 동아리 상세로 칸을 채워요. 내가 방장인 운영 중 동아리만 */
function EditLiveClub({ id }: { id: string }) {
  const d = useClubDetail(id);
  const closeBtn = <SheetButton label="닫기" tone="white" size="foot" onPress={() => router.back()} />;
  const c = d.club;
  if (!c)
    return (
      <SheetPage title="동아리 고치기" label="동아리 고치기" footer={closeBtn}>
        {d.isPending ? <LoadingState /> : d.notFound ? <EmptyState title="동아리를 찾을 수 없어요" /> : <ErrorState onRetry={d.refetch} />}
      </SheetPage>
    );
  if (!d.isServer || !c.mine || !clubLive(c))
    return (
      <SheetPage title="동아리 고치기" label="동아리 고치기" footer={closeBtn}>
        <EmptyState title="운영 중인 내 동아리만 고칠 수 있어요" />
      </SheetPage>
    );
  return <ClubForm old={c} live />;
}

/** 오늘 ('YYYY-MM-DD', 기기 날짜) — 지난 시작 날짜인지 볼 때 */
const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 만들기 · 고치기 폼 — old 가 있으면 그 값으로 칸을 채운 고치기. live = 운영 중인 동아리 고치기(이름 · 카테고리 · 지점 잠금) */
function ClubForm({ old, live = false }: { old?: Club; live?: boolean }) {
  const me = useMe();
  const [name, setName] = useState(old?.name ?? '');
  const [tagline, setTagline] = useState(old?.tagline ?? '');
  const [intro, setIntro] = useState(old?.intro ?? '');
  // 카테고리: 서버 목록(가짜 서버는 앱 예시)에서 code 로 골라요 · 안 골랐으면 첫 칸
  const cats = useClubCategories().data ?? [];
  const [catPick, setCatPick] = useState<string | null>(old?.cc ?? null);
  const cat = cats.find((c) => c.code === catPick) ?? cats[0];
  const create = useCreateClub();
  const save = useEditClubApplication();
  const saveLive = useEditClub();
  const busy = create.isPending || save.isPending || saveLive.isPending;
  // 운영 중 고치기: 이미 지난 시작 날짜는 그대로 둬요 (서버도 안 바꾸면 받아요 · 달력은 지난 날을 못 골라요)
  const startPassed = live && !!old?.start && old.start < todayYmd();
  const [langs, setLangs] = useState<string[]>(old?.langs ?? ['영어']);
  const [reg, setReg] = useState<Region | typeof ALL_REGIONS>(old?.reg ?? '서울');
  // 모이는 시간: 시작 ~ 끝
  const [time, setTime] = useState(old?.time?.[0] ?? '20:00');
  const [end, setEnd] = useState(() => old?.time?.[1] ?? defaultEnd('20:00'));
  const [max, setMax] = useState<number | null>(old ? (old.max === NO_LIMIT ? null : old.max) : 12);
  const [days, setDays] = useState<string[]>(() => (old ? old.days.map((d) => WEEK[d]) : ['수']));
  // 시작 날짜 ('YYYY-MM-DD') · 비우면 승인된 날부터
  const [start, setStart] = useState(old?.start ?? '');
  // 동아리 지점 — 만들 때 골라요 (서버 POST /clubs 의 branchCode). 선택지는 서버가 거른 목록 (기본 전체 지점), 처음 고른 칸은 내 지점
  const [brScope, setBrScope] = useState<ClubBranchScope>('ALL');
  const brList = useClubBranches(brScope);
  const branches = brList.list;
  const [br, setBr] = useState(old?.br || me.branch);
  // 고칠 때는 지점을 못 바꿔요 (서버도 지점은 그대로 둬요). 거른 목록에 고른 지점이 없으면 첫 칸
  const brOptions = old ? [br] : branches.map((b) => b.name);
  const brNow = old ? br : (brOptions.find((n) => sameBranch(n, br)) ?? brOptions[0] ?? '');
  // 가입 조건: 멤버만 · (고른 지점) 멤버만 — 지점 조건은 고른 지점을 따라가요
  const [cond, setCond] = useState<string>(old?.cond ?? CLUB_MEMBERS);
  const conds = brNow ? [CLUB_MEMBERS, branchOnly(brNow)] : [CLUB_MEMBERS];
  const condNow = cond === CLUB_MEMBERS || !brNow ? CLUB_MEMBERS : branchOnly(brNow);
  const [memo, setMemo] = useState(old?.memo ?? '');
  // 운영 규칙 확인 (경고 · 닫기 규칙을 알고 만들어요) — 고칠 때는 이미 확인했어요
  const [rules, setRules] = useState(!!old);
  const [pics, setPics] = useState<string[]>(old?.posters ?? []);
  // 카드: 포스터 사진이 없으면 꼭 (안 만지면 기본 색 · 기본 글자) · 사진이 있으면 선택. 카드가 있으면 대표, 사진은 그 뒤에
  const [card, setCard] = useState<MadeCard | null>(old?.card ?? null);
  // 글 칸을 누르면 키보드 위로 보이게 (ui/reveal-on-focus)
  const reveal = useRevealOnFocus();
  const nameBox = useRef<ViewInstance>(null);
  const taglineBox = useRef<ViewInstance>(null);
  const introBox = useRef<ViewInstance>(null);
  const memoBox = useRef<ViewInstance>(null);


  // 올릴 모양 (목록 미리보기도 같이 써요)
  const draft = (): Club => ({
    id: old?.id ?? 'u' + Date.now(),
    cc: cat?.code ?? '',
    catLabel: cat?.label,
    reg,
    name: name.trim(),
    lang: langLine(langs),
    langs,
    br: brNow,
    // 예) 매주 수 · 금 20:00 (요일을 안 고르면 시간만)
    when: clubWhenLine(days, time, end),
    time: [time, end],
    n: 1,
    max: max ?? NO_LIMIT,
    cond: condNow,
    host: me.name,
    days: days.map((d) => '일월화수목금토'.indexOf(d)),
    wait: true,
    mine: true,
    intro: intro.trim() || undefined,
    tagline: tagline.trim() || undefined,
    memo: memo.trim() || undefined,
    posters: pics.length ? pics : undefined,
    card: fillWords(usedCard(card, pics.length > 0), CARD_EX),
    start: start || undefined,
  });

  // 빠진 칸이 있으면 그 칸으로 데려가요
  const jump = useFieldJump();
  const ask = () => {
    if (!name.trim()) return jump.to('name', '동아리 이름을 적어 주세요');
    if (!tagline.trim()) return jump.to('tagline', '한 줄 소개를 적어 주세요');
    if (!intro.trim()) return jump.to('intro', '동아리 소개를 적어 주세요');
    if (!brNow) return jump.to('branch', '지점을 골라 주세요');
    if (!langs.length) return jump.to('langs', '언어를 골라 주세요');
    if (!days.length) return jump.to('days', '모이는 요일을 골라 주세요');
    if (!rules) return jump.to('rules', '운영 규칙을 확인해 주세요');
    if (busy) return;
    if (live && old) {
      saveLive.mutate(
        { id: old.id, club: draft(), photoUris: pics },
        {
          onSuccess: () => {
            sfx('save');
            router.back();
            showToast('동아리 정보를 고쳤어요');
          },
          onError: (e: unknown) => showToast(apiErrorMessage(e)),
        },
      );
      return;
    }
    if (!cat) return showToast('카테고리를 불러오지 못했어요 · 잠시 뒤 다시 해 주세요');
    if (old) {
      save.mutate(
        { id: old.id, club: draft(), category: cat.code, photoUris: pics },
        {
          onSuccess: () => {
            sfx('save');
            router.back();
            showToast('신청 내용을 고쳤어요 · 고친 내용으로 검토해요');
          },
          onError: (e: unknown) => showToast(apiErrorMessage(e)),
        },
      );
      return;
    }
    create.mutate(
      { club: draft(), category: cat.code, branches, photoUris: pics },
      {
        onSuccess: () => {
          sfx('save');
          router.back();
          showToast('승인을 요청했어요 · 매니저가 확인하면 알려 드려요');
        },
        onError: (e: unknown) => showToast(apiErrorMessage(e)),
      },
    );
  };

  return (
    <SheetPage
      title={live ? '동아리 고치기' : old ? '신청 고치기' : '동아리 만들기'}
      label={live ? '동아리 고치기' : old ? '동아리 신청 고치기' : '동아리 만들기'}
      footer={<SheetButton label={busy ? '보내는 중…' : live ? '고친 내용 저장' : old ? '고친 내용 보내기' : '승인 요청하기'} size="foot" disabled={busy} onPress={ask} />}>
      <SheetDesc>
        {live
          ? '이름 · 카테고리 · 지점은 바꿀 수 없어요. 고친 내용은 바로 보여요.'
          : old
          ? '승인 전까지 고칠 수 있어요. 지점은 바꿀 수 없고, 고친 내용으로 검토해요.'
          : '매니저가 승인하면 지도에 보이고 가입을 받을 수 있어요. 승인되면 나는 이 동아리의 호스트가 돼요.'}
      </SheetDesc>
      <JumpField name="name" jump={jump}>
        <View ref={nameBox} collapsable={false}>
          <TextField label={live ? '동아리 이름 · 바꿀 수 없어요' : '동아리 이름 *'} editable={!live} value={name} onChangeText={setName} onFocus={() => reveal(nameBox.current)} placeholder="예) 미드 쉐도잉 모임" />
        </View>
      </JumpField>
      <JumpField name="tagline" jump={jump}>
        <View ref={taglineBox} collapsable={false}>
          <TextField
            label="한 줄 소개 * · 라운지 목록에 보여요"
            value={tagline}
            onChangeText={setTagline}
            onFocus={() => reveal(taglineBox.current)}
            maxLength={TAGLINE_MAX}
            placeholder="예) 미드 한 장면씩 같이 따라 말해요"
          />
        </View>
      </JumpField>
      <JumpField name="intro" jump={jump}>
        <View ref={introBox} collapsable={false}>
          <TextField
            label="동아리 소개 *"
            multiline
            value={intro}
            onChangeText={setIntro}
            onFocus={() => reveal(introBox.current)}
            maxLength={500}
            placeholder="예) 매주 미드 한 장면을 같이 따라 말해요. 처음이어도 괜찮아요."
          />
        </View>
      </JumpField>
      {live ? (
        <Field label="어떤 동아리인가요? · 바꿀 수 없어요">
          <SheetPills options={[old?.catLabel ?? '']} value={old?.catLabel ?? null} onChange={() => undefined} />
        </Field>
      ) : (
        <Field label="어떤 동아리인가요?" req>
          <SheetPills options={cats.map((c) => c.label)} value={cat?.label ?? null} onChange={(label) => setCatPick(cats.find((c) => c.label === label)?.code ?? null)} />
        </Field>
      )}
      <JumpField name="langs" jump={jump}>
        <Field label="언어 · 여러 개 골라요" req>
          <MultiPills label="언어" options={LANGS} value={langs} onChange={(next) => setLangs(pickLangs(langs, next))} />
        </Field>
      </JumpField>
      <JumpField name="branch" jump={jump}>
        <Field label="지점" req>
          {old ? null : (
            <SheetPills
              label="지점 거르기"
              options={BR_SCOPES.map(([, l]) => l)}
              value={BR_SCOPES.find(([s]) => s === brScope)?.[1] ?? null}
              onChange={(l) => setBrScope(BR_SCOPES.find(([, x]) => x === l)?.[0] ?? 'ALL')}
            />
          )}
          {!old && brList.isPending ? (
            <PText style={styles.hint} color={Colors.inkSub}>지점을 불러오는 중…</PText>
          ) : !old && brList.isError ? (
            <SheetLink label="지점을 못 불러왔어요 · 다시 불러오기" onPress={brList.refetch} />
          ) : !old && !brOptions.length ? (
            <PText style={styles.hint} color={Colors.inkSub}>{brScope === 'MINE' ? '이용 중인 멤버십 지점이 없어요 · 전체 지점에서 골라 주세요' : '고를 수 있는 지점이 없어요'}</PText>
          ) : (
            <SheetPills label="지점" options={brOptions} value={brNow || null} onChange={setBr} />
          )}
        </Field>
      </JumpField>
      <Field label="지역" req>
        <SheetPills options={[ALL_REGIONS, ...REGIONS.map(([r]) => r)]} value={reg} onChange={setReg} />
      </Field>
      <JumpField name="days" jump={jump}>
        <Field label="모이는 요일 · 여러 개 골라요" req>
          <MultiPills options={DAYS} value={days} onChange={setDays} />
        </Field>
      </JumpField>
      <Field label="몇 시부터 몇 시까지 모여요?" req>
        <TimeRange start={time} end={end} onChange={(s, e) => { setTime(s); setEnd(e); }} />
      </Field>
      {startPassed && old?.start ? (
        <Field label="시작 날짜">
          <PText style={styles.hint} color={Colors.inkSub}>{`${Number(old.start.slice(5, 7))}월 ${Number(old.start.slice(8, 10))}일부터 모이고 있어요 · 이미 지난 날짜라 그대로 둬요`}</PText>
        </Field>
      ) : (
      <Field label="시작 날짜 · 안 고르면 승인된 날부터">
        <MonthCalendar
          value={start}
          onChange={setStart}
          minDays={START_MIN}
          maxDays={START_MAX}
          hint="승인된 날부터 모여요 · 날을 정하려면 골라 주세요"
          pick={(d) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})부터 모여요`}
        />
        {start ? <SheetLink label="승인된 날부터로 바꾸기" onPress={() => setStart('')} /> : null}
      </Field>
      )}
      <Field label="최대 인원 · 나 포함" req>
        <CountPicker value={max} presets={[6, 8, 10, 12]} min={MAX_MIN} max={MAX_MAX} typable anyLabel="무관" onChange={setMax} />
      </Field>
      <Field label="가입 조건" req>
        <SheetPills options={conds} value={condNow} onChange={setCond} />
      </Field>
      <View ref={memoBox} collapsable={false}>
        {/* 여러 줄: Enter 는 줄 바꿈 (보내기 · 닫기 아님). 길어지면 칸이 늘고, 쓰는 줄은 키보드 위로 따라 내려가요 (GrowInput) */}
        <TextField
          label="채팅방 공지 (가입하면 보여요) · 선택"
          multiline
          submitBehavior="newline"
          value={memo}
          onChangeText={setMemo}
          onFocus={() => reveal(memoBox.current)}
          placeholder="예) 첫 모임은 자기소개만 해도 충분해요."
        />
      </View>
      <Field label="대표 이미지 · 사진 여러 장 또는 카드" req>
        <PosterPicker uris={pics} onChange={setPics} coverTaken={!!usedCard(card, pics.length > 0)} />
        <CardMaker
          value={card}
          onChange={setCard}
          hasPhoto={pics.length > 0}
          example={CARD_EX}
          renderPreview={(c, words, w) => <PosterPreview card={c} words={words} width={w} />}
          listPreview={{
            label: '라운지 동아리 목록에서는 이렇게 보여요 · 누르기 전 모습 (카드는 첫 줄만)',
            render: () => (
              <View pointerEvents="none">
                <ClubRow c={{ ...draft(), id: 'preview', mine: false, wait: false, name: name.trim() || '동아리 이름', intro: tagline.trim() || undefined }} first />
              </View>
            ),
          }}
        />
      </Field>
      <JumpField name="rules" jump={jump}>
        <HostRulesBox title="동아리 운영 규칙" lines={clubRuleLines()} checked={rules} onChange={setRules} />
      </JumpField>
    </SheetPage>
  );
}

/** 칸 이름 · req 면 빨간 * (꼭 정해요) */
function Field({ label, req, children }: { label: string; req?: boolean; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <PText style={{ fontFamily: Font.body900, fontSize: 12.5, lineHeight: 19 }}>
        {label}
        {req ? <PText style={{ fontFamily: Font.body900, fontSize: 12.5, color: '#E5484D' }}> *</PText> : null}
      </PText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12.5, lineHeight: 19, paddingVertical: 6 },
});
