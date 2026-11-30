import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { useBlockedNames } from '@/components/common/report-sheet';
import { guardMember } from '@/components/common/trial-guide';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import {
  cardOfSaved,
  CH_CATS,
  CH_GD,
  CH_PH,
  CH_PW,
  chPbgOf,
  CH_SRC,
  draftDaily,
  createExpression,
  DUR_OPTS,
  entriesOf,
  findSameExpr,
  leftText,
  normExpr,
  PICK_DAYS,
  planOf,
  START_MAX_DAYS,
  START_OPTS,
  WEEKDAYS,
  useChallengeState,
  XDUR_OPTS,
  type Challenge,
  type ChSrcKind,
  type DailyCatKey,
  type ExprCard,
  type StartOpt,
} from '@/data/challenge';
import { haptic, sfx } from '@/lib/feedback';
import { CHALLENGE_DESCRIPTION_MAX, CHALLENGE_TITLE_MAX, DAY_CODES, type ChallengeCreateBody } from '@/api/challenges';
import { apiErrorMessage } from '@/api/errors';
import { useChallengeCategories, useCreateChallenge } from '@/api/use-challenge-lounge';
import { useSavedExpressions } from '@/state/expressions';
import { ChipScroll } from '@/components/ui/chip-scroll';
import { CountStepper, MonthCalendar, PosterPicker } from '@/components/event/form-parts';
import { CardMaker } from '@/components/ui/card-maker';
import { HostRulesBox } from '@/components/common/host-rules-box';
import { challengeRuleLines } from '@/data/host-rules';
import { CountPicker } from '@/components/ui/count-picker';
import { fillWords, usedCard, type MadeCard } from '@/data/poster-colors';
import { seeAt } from '@/lib/see';

import { ChLoungePreview } from './cards';
import { ChIcon } from './icons';
import { Field, FieldLabel, LgBtn, Pills, SearchBox, SUB } from './parts';

/** 시작 칸의 넷째 고르기 — 누르면 달력이 열려요 */
const PICK_DATE = '날짜 고르기';
/** '2026-12-03' → '12월 3일 (목)' */
const dayText = (iso: string) => {
  const d = new Date(iso + 'T00:00');
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
};

/** 기간: 알약(자주 쓰는 날 수) 말고도 −/+ · 직접 적기로 1~100일 */
const DUR_MIN = 1;
const DUR_MAX = 100;
/** 표현 목록: 이보다 많으면 찾기 · 나온 곳 칩 · 'N개 더 보기' (CH_PAGE) */
const PAGE = 6;
const SRC_KEYS = Object.keys(CH_SRC) as ChSrcKind[];
/** 챌린지 소개: 줄마다 앞에 점(•)을 붙여요 (빈 줄은 그대로 — 적기 시작하면 붙어요) */
const bulletize = (t: string) =>
  t
    .split('\n')
    .map((l) => (!l.trim() || l.startsWith('• ') ? l : `• ${l.replace(/^\s*[•·\-*]\s*/, '')}`))
    .join('\n');
/** 만든 카드 → 미리보기(draftDaily) 값 (문구 · 카드 색) */
const cardOf = (c?: MadeCard) => ({ pw: c ? c.words.map((w) => w.trim()).filter(Boolean) : [], pbg: c?.color, pdes: c?.design });
/** 표현 챌린지 고르기 값 (서버 분류가 아니라 앱 안에서만 — 출시 뒤에 열어요) */
const STUDY = 'study';
const DAILY_KEYS: readonly DailyCatKey[] = ['habit', 'health', 'move', 'morning', 'free'];
/** 서버 분류 code → 예시 문구 · 카드 색을 고를 앱 분류 (같은 이름이 없으면 '자유') */
const lookOf = (code: string): DailyCatKey => DAILY_KEYS.find((k) => k === code.toLowerCase()) ?? 'free';
/** 기기 날짜 → 'YYYY-MM-DD' (UTC 로 바꾸지 않아요) */
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** 오늘부터 off 일 뒤 */
const dayAfter = (off: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + off);
  return d;
};
/** 카드 문구 칸: 영어 대문자 · 숫자 · 몇 가지 기호만 */
const cleanPw = (t: string) => t.toUpperCase().replace(/[^A-Z0-9 &:!'’.-]/g, '');

/**
 * 챌린지 열기 시트 (프로토타입 lgMkChal · chCatUp · chSumUp · lgChalList · chDupHTML · do-chal).
 * 일상 챌린지는 서버에 개설 신청해요(POST /challenges, 승인제) — 분류 칩은 서버 분류(GET /challenges/categories) 그대로이고,
 * 신청되면 onCreated(id) 로 상세(승인 대기 안내가 보여요)로 가요.
 * - 일상: 이름 · 시작 · 기간 · 인증 주기(매일 / 주 몇 회 + 요일) → '인증 N번이면 완주해요' · 인증 방법 · 안내 · 카드 문구
 * - 표현: 내 표현함에서 표현 하나 고르기(찾기 · 나온 곳 칩 · 더 보기, 고친 문장은 '내 문장') · 기간 · 내가 먼저 만든 문장.
 *   기간이 남은 같은 표현 챌린지가 있으면 그 챌린지로 안내하고 [표현 챌린지 열기]는 흐려져요.
 * preset: 내 표현함에서 고른 표현 id (?expr=)
 */
export function NewChallengeSheet({
  open,
  onClose,
  onClosed,
  preset = [],
  onGoChallenge,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onClosed?: () => void;
  preset?: string[];
  onGoChallenge: (p: Challenge) => void;
  onCreated: (id: string) => void;
}) {
  const s = useChallengeState();
  const saved = useSavedExpressions();
  const hide = useBlockedNames();
  const cards = useMemo(() => {
    const seen = new Set<string>();
    return saved.map(cardOfSaved).filter((c) => {
      const k = c.p.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [saved]);

  const categories = useChallengeCategories();
  const create = useCreateChallenge();
  // 분류 칩: 서버 분류 그대로 (+ 표현 챌린지를 열었으면 맨 끝에 '표현')
  const catOpts = useMemo(() => [...(categories.data ?? []).map((c) => c.code), ...(CH_CATS.some((c) => c.key === STUDY) ? [STUDY] : [])], [categories.data]);
  const catLabel = (code: string) => (code === STUDY ? (CH_CATS.find((c) => c.key === STUDY)?.label ?? '') : (categories.data?.find((c) => c.code === code)?.label ?? code));
  const [catPick, setCat] = useState<string | null>(null);
  const cat = catPick ?? catOpts[0] ?? '';
  const look = lookOf(cat);
  const [name, setName] = useState('');
  // 시작: 빠른 고르기 셋 + '날짜 고르기'(달력에서 아무 날이나)
  const [start, setStart] = useState<StartOpt | typeof PICK_DATE>('오늘');
  const [startDay, setStartDay] = useState('');
  // 운영 규칙 확인 (인증이 없으면 경고 뒤 지워질 수 있어요)
  const [rules, setRules] = useState(false);
  const [dur, setDur] = useState(7);
  const [weekly, setWeekly] = useState(false);
  const [n, setN] = useState(3);
  const [days, setDays] = useState<string[]>(['월', '수', '금']);
  const [photo, setPhoto] = useState(false);
  // 대표 사진 (선택): 순위 · 카드 · 상세의 네모 칸에 보여요. 없으면 카드 문구로
  const [covers, setCovers] = useState<string[]>([]);
  const [guide, setGuide] = useState('');
  // 카드: 색 고르기 + 영어 문구 두 줄. 사진이 없으면 꼭 (안 만지면 카테고리 문구) · 사진이 있으면 선택, 켜면 사진보다 앞(대표)
  const [card, setCard] = useState<MadeCard | null>(null);
  // 표현 챌린지는 한 번에 표현 하나 (프로토타입 LG.chs = [i])
  const [sel, setSel] = useState<string | null>(() => preset.find((id) => cards.some((c) => c.id === id)) ?? null);
  const [q, setQ] = useState('');
  const [chip, setChip] = useState<'all' | ChSrcKind>('all');
  const [more, setMore] = useState(false);
  const [xdur, setXdur] = useState(7);
  const [first, setFirst] = useState('');

  const study = cat === STUDY;
  // 카드 예시 글자 (안 적으면 이대로 올라가요)
  const pwDef = CH_PW[look].split('\n');
  const plan = planOf(start === PICK_DATE ? startDay || '오늘' : start, dur, weekly, n, days);
  const picked = cards.find((c) => c.id === sel) ?? null;
  const dup = picked ? findSameExpr(s, picked.p) : null;

  const changeN = (d: number) => {
    const next = Math.min(6, Math.max(1, n + d));
    sfx('tap');
    setN(next);
    setDays(PICK_DAYS.filter((w) => days.includes(w)).slice(0, next));
  };
  const full = days.length >= n;
  // 다 고른 뒤 다른 요일을 누르면: 안 된다고 알려요 (흔들림 · 경고 진동 · 안내) — 고른 요일을 먼저 빼야 해요
  const toggleDay = (w: string) => {
    if (!days.includes(w) && full) {
      haptic('warning');
      sfx('tap');
      showToast(`주 ${n}회라 ${n}개까지 골라요 · 바꾸려면 고른 요일을 먼저 빼 주세요`);
      return;
    }
    setDays((cur) => (cur.includes(w) ? cur.filter((x) => x !== w) : [...cur, w]));
  };
  const pick = (c: ExprCard) => {
    const on = sel !== c.id;
    sfx(on ? 'pick' : 'tap');
    haptic('select');
    setSel(on ? c.id : null);
  };

  const submit = () =>
    guardMember(() => {
      if (!rules) {
        showToast('운영 규칙을 확인해 주세요');
        return;
      }
      if (!study) {
        if (start === PICK_DATE && !startDay) {
          showToast('시작 날짜를 골라 주세요');
          return;
        }
        if (!plan.total) {
          showToast('인증할 요일을 하나 이상 골라 주세요');
          return;
        }
        if (!name.trim()) {
          showToast('챌린지 이름을 적어 주세요');
          return;
        }
        if (!guide.replace(/[•\s]/g, '')) {
          showToast('챌린지 소개를 적어 주세요');
          return;
        }
        if (!cat) {
          showToast('카테고리를 불러오는 중이에요 · 잠시 뒤 다시 눌러 주세요');
          return;
        }
        if (create.isPending) return;
        const made = fillWords(usedCard(card, covers.length > 0, chPbgOf(look)), pwDef);
        const body: Omit<ChallengeCreateBody, 'imagePath'> = {
          title: name.trim(),
          category: cat,
          description: guide.trim(),
          startDate: isoOf(dayAfter(plan.off)),
          endDate: isoOf(dayAfter(plan.off + plan.D - 1)),
          verifyDays: weekly ? DAY_CODES.filter((_, i) => days.includes(PICK_DAYS[i])) : [],
          verifyMethod: photo ? 'PHOTO_AND_TEXT' : 'TEXT_ONLY',
          card: made ? { color: made.color, words: made.words.map((w) => w.trim()), design: made.design ?? null } : null,
        };
        create.mutate(
          { body, cover: covers[0] ?? null },
          {
            onSuccess: (r) => {
              sfx('save');
              haptic('success');
              showToast('챌린지 열기를 신청했어요 · 승인되면 라운지에 보여요');
              onCreated(r.id);
            },
            onError: (e) => showToast(apiErrorMessage(e)),
          },
        );
        return;
      }
      if (dup) {
        showToast('이미 있는 표현이에요 · 그 챌린지에 참여해 주세요');
        return;
      }
      if (!picked) {
        showToast('불러올 표현을 1개 이상 골라 주세요');
        return;
      }
      const made = createExpression({ card: picked, D: xdur, first: first.trim() });
      sfx('save');
      haptic('success');
      onClose();
      showToast(`나만의 문장 완성하기를 열었어요 · ${xdur}일 동안 함께해요`, seeAt({ pathname: '/challenge/[id]', params: { id: made.id } }));
    }, '챌린지를 열려면');


  return (
    <Sheet
      open={open}
      onClose={onClose}
      onClosed={onClosed}
      gap={22}
      title="챌린지 열기"
      footer={<LgBtn label={study ? '표현 챌린지 열기' : create.isPending ? '신청하는 중…' : '챌린지 열기'} onPress={submit} off={(study && !!dup) || create.isPending} height={52} fontSize={15.5} wide />}>
      <View style={styles.fl}>
        <FieldLabel req>카테고리</FieldLabel>
        {catOpts.length ? (
          <Pills options={catOpts} value={cat} onChange={setCat} label={catLabel} />
        ) : (
          <PText style={styles.wayd}>{categories.isError ? '카테고리를 불러오지 못했어요 · 잠시 뒤 다시 열어 주세요' : '카테고리를 불러오는 중이에요'}</PText>
        )}
      </View>

      {study ? (
        <>
          <PText style={styles.xd}>
            {'표현 하나로 '}
            <PText style={styles.xdB}>나만의 문장 완성하기</PText>를 열어요.
          </PText>
          <View style={styles.fl}>
            <FieldLabel req>아래 표현에서 불러오세요</FieldLabel>
          </View>
          <ExprPicker cards={cards} sel={sel} onPick={pick} q={q} setQ={setQ} chip={chip} setChip={setChip} more={more} setMore={setMore} />
          {dup ? <DupBox p={dup} count={entriesOf(dup, s, hide).length} onGo={() => onGoChallenge(dup)} /> : null}
          <View style={styles.fl}>
            <FieldLabel req>기간</FieldLabel>
            <CountPicker value={xdur} presets={XDUR_OPTS} min={DUR_MIN} max={DUR_MAX} unit="일" typable onChange={setXdur} />
          </View>
          <View style={styles.fl}>
            <FieldLabel>내가 먼저 만든 문장 · 선택</FieldLabel>
            <Field multiline value={first} onChangeText={setFirst} placeholder={picked ? `예) ${picked.ex}` : '고른 표현으로 내 이야기를 한 문장 써 보세요'} accessibilityLabel="내가 먼저 만든 문장" />
          </View>
        </>
      ) : (
        <>
          <View style={styles.fl}>
            <FieldLabel req>챌린지 이름</FieldLabel>
            <Field value={name} onChangeText={setName} maxLength={CHALLENGE_TITLE_MAX} placeholder={CH_PH[look]} accessibilityLabel="챌린지 이름" />
          </View>
          <View style={styles.fl}>
            <FieldLabel req>시작</FieldLabel>
            <Pills
              options={[...START_OPTS, PICK_DATE]}
              value={start}
              onChange={setStart}
              label={(o) => (o === PICK_DATE && startDay ? dayText(startDay) : o)}
            />
            {start === PICK_DATE ? (
              <MonthCalendar value={startDay} onChange={setStartDay} minDays={0} maxDays={START_MAX_DAYS} hint="오늘부터 3달 안에서 골라요" pick={(d) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})에 시작해요`} />
            ) : null}
          </View>
          <View style={styles.fl}>
            <FieldLabel req>기간</FieldLabel>
            <CountPicker value={dur} presets={DUR_OPTS} min={DUR_MIN} max={DUR_MAX} unit="일" typable onChange={setDur} />
          </View>
          <View style={styles.fl}>
            <FieldLabel req>인증 주기</FieldLabel>
            <Pills options={['매일', '주 몇 회'] as const} value={weekly ? '주 몇 회' : '매일'} onChange={(v) => setWeekly(v === '주 몇 회')} />
            {weekly ? (
              <View style={styles.fx}>
                <CountStepper value={n} min={1} max={6} format={(v) => `주 ${v}회`} onChange={(v) => changeN(v - n)} less="한 번 줄이기" more="한 번 늘리기" />
                {full ? (
                  <View style={styles.fullTag}>
                    <PText style={styles.fullT}>{`인증 요일 ${n}개 다 골랐어요 · 바꾸려면 고른 요일을 먼저 빼요`}</PText>
                  </View>
                ) : (
                  <PText style={styles.fxl}>
                    {'인증 요일 '}
                    <PText style={styles.fxlB}>{`${days.length} / ${n}`}</PText>
                    개 골랐어요 · {n - days.length}개 더 골라요
                  </PText>
                )}
                <Pills options={PICK_DAYS} value={days} onChange={toggleDay} multi locked={(w) => full && !days.includes(w)} />
              </View>
            ) : null}
          </View>
          <PText style={styles.sum}>
            {plan.total ? (
              <>
                <PText style={styles.sumB}>{plan.off ? plan.md : '오늘'}</PText>
                {` 시작 · ${plan.D}일 동안 `}
                <PText style={styles.sumB}>{plan.freqT}</PText>
                {' · 인증 '}
                <PText style={styles.sumB}>{`${plan.total}번`}</PText>
                이면 완주해요
              </>
            ) : (
              `인증 요일을 ${n}개 골라 주세요`
            )}
          </PText>
          <View style={styles.fl}>
            <FieldLabel req>인증 방법</FieldLabel>
            <Pills options={['댓글로 인증', '사진 + 댓글'] as const} value={photo ? '사진 + 댓글' : '댓글로 인증'} onChange={(v) => setPhoto(v === '사진 + 댓글')} />
            <PText style={styles.wayd}>{photo ? '사진을 1장 이상 올려야 체크돼요. 댓글은 함께 남겨요.' : '그날 댓글 한 줄만 남기면 체크돼요.'}</PText>
          </View>
          <View style={styles.fl}>
            <FieldLabel req>챌린지 소개 · 한 줄에 하나씩</FieldLabel>
            <Field multiline value={guide} onChangeText={(t) => setGuide(bulletize(t).slice(0, CHALLENGE_DESCRIPTION_MAX))} placeholder={CH_GD[look]} accessibilityLabel="챌린지 소개" />
          </View>
          <View style={styles.fl}>
            <FieldLabel req>대표 이미지 · 사진 또는 카드</FieldLabel>
            <PosterPicker uris={covers} onChange={setCovers} emptyLabel="사진 넣기" max={1} />
            <CardMaker value={card} onChange={setCard} hasPhoto={covers.length > 0} defaultColor={chPbgOf(look)} example={pwDef} square clean={cleanPw} maxLength={9} onNote="사진을 넣어도 네모 칸에는 카드가 보여요."
              listPreview={{
                label: '라운지에서는 이렇게 보여요 · 누르기 전 모습',
                render: (c) => (
                  <ChLoungePreview
                    s={s}
                    p={{ ...draftDaily({ cat: look, name: name.trim() || '챌린지 이름', way: photo ? 'photo' : 'cmt', guide: '', ...cardOf(usedCard(card ? c : null, covers.length > 0, chPbgOf(look))), plan, cover: covers[0] }), id: 'preview', mine: false }}
                  />
                ),
              }}
            />
            <PText style={styles.wayd}>{covers.length && !card ? '순위 · 카드 · 상세의 네모 칸에 이 사진이 보여요.' : '순위 · 카드 · 상세의 네모 칸에 이 카드가 보여요.'}</PText>
          </View>
        </>
      )}
      <HostRulesBox title="챌린지 운영 규칙" lines={challengeRuleLines()} checked={rules} onChange={setRules} />
    </Sheet>
  );
}

/** 내 표현함 표현 고르기 (lgChalTools + lgChalList): 6개가 넘으면 찾기 · 나온 곳 칩 · 고른 건 맨 위 · 'N개 더 보기' */
function ExprPicker({
  cards,
  sel,
  onPick,
  q,
  setQ,
  chip,
  setChip,
  more,
  setMore,
}: {
  cards: ExprCard[];
  sel: string | null;
  onPick: (c: ExprCard) => void;
  q: string;
  setQ: (t: string) => void;
  chip: 'all' | ChSrcKind;
  setChip: (k: 'all' | ChSrcKind) => void;
  more: boolean;
  setMore: (v: boolean) => void;
}) {
  if (!cards.length) return <PText style={styles.empty}>{'아직 저장한 표현이 없어요.\n학습 중에 저장 버튼을 누르면\n여기서 불러올 수 있어요.'}</PText>;
  if (cards.length <= PAGE) {
    return (
      <View style={styles.list}>
        {cards.map((c) => (
          <PickCard key={c.id} c={c} on={sel === c.id} onPress={() => onPick(c)} from={false} />
        ))}
      </View>
    );
  }
  const k = normExpr(q);
  const kinds = SRC_KEYS.filter((x) => cards.some((c) => c.src.k === x));
  const hits = cards.filter((c) => c.id === sel || ((chip === 'all' || c.src.k === chip) && (!k || normExpr(`${c.p} ${c.ex}`).includes(k) || (!!q.trim() && c.m.includes(q.trim())))));
  const ord = [...hits.filter((c) => c.id === sel), ...hits.filter((c) => c.id !== sel)];
  const lim = more ? ord.length : PAGE;
  return (
    <>
      <SearchBox
        value={q}
        onChangeText={(t) => {
          setQ(t);
          setMore(false);
        }}
        placeholder="표현 · 뜻으로 찾기"
        label="내 표현함에서 찾기"
      />
      <ChipScroll horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {(['all', ...kinds] as const).map((x) => {
          const on = chip === x;
          const label = x === 'all' ? `전체 ${cards.length}` : `${CH_SRC[x].label} ${cards.filter((c) => c.src.k === x).length}`;
          return (
            <Pressable
              key={x}
              onPress={() => {
                sfx('tap');
                setChip(x);
                setMore(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.chip, on && styles.chipOn]}>
              <PText style={[styles.chipT, on && styles.chipTOn]}>{label}</PText>
            </Pressable>
          );
        })}
      </ChipScroll>
      {ord.length ? (
        <View>
          {/* .ch-list: 최대 300 높이 · 안쪽 스크롤 */}
          <ScrollView nestedScrollEnabled style={styles.listBox} contentContainerStyle={styles.list}>
            {ord.slice(0, lim).map((c) => (
              <PickCard key={c.id} c={c} on={sel === c.id} onPress={() => onPick(c)} />
            ))}
          </ScrollView>
          {ord.length > lim ? (
            <Pressable onPress={() => setMore(true)} accessibilityRole="button" style={styles.more}>
              <PText style={styles.moreT}>{`${ord.length - lim}개 더 보기`}</PText>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <PText style={styles.empty}>{`‘${q}’에 맞는 표현이 없어요.`}</PText>
      )}
    </>
  );
}

/** 표현 카드 한 장 (.ch-card): 체크 · 표현 · 뜻 · 나온 곳 · 예문(고친 문장이면 '내 문장') */
function PickCard({ c, on, onPress, from = true }: { c: ExprCard; on: boolean; onPress: () => void; from?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${c.p} ${c.m}`} style={[styles.card, on && styles.cardOn]}>
      <View style={[styles.ck, on && styles.ckOn]}>{on ? <ChIcon name="tick" size={14} width={3.4} /> : null}</View>
      <View style={styles.tx}>
        <PText style={styles.cardB}>{c.p}</PText>
        <PText style={styles.cardS}>{c.m}</PText>
        {from ? (
          <View style={styles.from}>
            <ChIcon name={CH_SRC[c.src.k].icon} size={12} color={SUB} />
            <PText numberOfLines={1} style={styles.fromT}>
              {c.srcLabel}
            </PText>
          </View>
        ) : null}
        <PText style={styles.cardEm}>{c.ex}</PText>
      </View>
      {c.mine ? <PText style={styles.mine}>내 문장</PText> : null}
    </Pressable>
  );
}

/** 같은 표현 챌린지 안내 (.ch-dup) */
function DupBox({ p, count, onGo }: { p: Challenge; count: number; onGo: () => void }) {
  return (
    <View>
      <View>
        <View style={styles.dupShadow} />
        <View style={styles.dup} accessibilityRole="alert">
          <View style={styles.dupIc}>
            <ChIcon name="cmt" size={16} />
          </View>
          <View style={styles.dupTx}>
            <PText style={styles.dupK}>이미 있는 챌린지예요</PText>
            <PText style={styles.dupB}>{`${p.host}의 ${p.hl}`}</PText>
            <PText style={styles.dupS}>{`${leftText(p)} · 댓글 ${count}개`}</PText>
          </View>
          <LgBtn label="댓글 달기" tone="purple" onPress={onGo} style={styles.dupBtn} />
        </View>
      </View>
      <PText style={styles.dupN}>같은 표현은 새로 열 수 없어요.</PText>
    </View>
  );
}

const styles = StyleSheet.create({
  fl: { gap: 8 },
  xd: { fontFamily: Font.body700, fontSize: 13, lineHeight: 20.15, color: Colors.purple },
  xdB: { fontFamily: Font.body900, fontSize: 13, color: Colors.purple },
  fx: { gap: 8, marginTop: 4 },
  fxl: { marginTop: 4, fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: SUB },
  fxlB: { fontFamily: Font.body900, fontSize: 12, color: SUB },
  fullTag: { marginTop: 4, alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#F3EEFB' },
  fullT: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17, color: Colors.purple },
  sum: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19.5, color: SUB },
  sumB: { fontFamily: Font.body900, fontSize: 13, color: Colors.purple },
  wayd: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: SUB },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.ink, borderColor: Colors.ink },
  chipT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  chipTOn: { color: Colors.white },
  listBox: { maxHeight: 300 },
  list: { gap: 8, paddingBottom: 3 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1.5, borderColor: '#E1D9C8', backgroundColor: Colors.white },
  cardOn: { backgroundColor: '#FFF9D6', borderWidth: 2, borderColor: Colors.ink, boxShadow: [{ offsetX: 0, offsetY: 3, blurRadius: 0, color: Colors.ink }] },
  ck: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: '#CFC7B6', alignItems: 'center', justifyContent: 'center' },
  ckOn: { backgroundColor: Colors.yellow, borderColor: Colors.ink },
  tx: { flex: 1, minWidth: 0, gap: 2, paddingRight: 58 },
  cardB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  cardS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: SUB },
  from: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fromT: { flexShrink: 1, fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: SUB },
  cardEm: { fontFamily: Font.body600, fontSize: 12.5, lineHeight: 19, color: '#8478B5' },
  mine: { position: 'absolute', right: 10, top: 10, paddingVertical: 2, paddingHorizontal: 7, borderRadius: 8, overflow: 'hidden', backgroundColor: '#E3F5EA', fontFamily: Font.body900, fontSize: 10.5, lineHeight: 15, color: '#2E8B57' },
  more: { height: 44, marginTop: 8, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.line, alignItems: 'center', justifyContent: 'center' },
  moreT: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19, color: SUB },
  empty: { textAlign: 'center', paddingVertical: 30, paddingHorizontal: 10, fontFamily: Font.body700, fontSize: 14, lineHeight: 22, color: SUB },
  dupShadow: { position: 'absolute', top: 3, left: 3, right: -3, bottom: -3, borderRadius: 16, backgroundColor: Colors.ink },
  dup: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  dupIc: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  dupTx: { flex: 1, minWidth: 0 },
  dupBtn: { alignSelf: 'center' },
  dupK: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16.1, color: Colors.purple },
  dupB: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 18.2 },
  dupS: { marginTop: 2, fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16.1, color: SUB },
  dupN: { marginTop: 10, marginHorizontal: 2, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75, color: SUB },
});
