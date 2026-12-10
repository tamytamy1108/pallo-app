import { useLocalSearchParams, usePreventRemove, useNavigation } from 'expo-router';
import { router } from '@/lib/router';
import { Stack } from 'expo-router/js-stack';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, TextInput, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { SCREEN } from '@/lib/transitions';
import { BottomBar } from '@/components/bottom-bar';
import { KeyboardLiftView } from '@/components/ui/keyboard-lift';
import { AvatarStage, ItemArt, StageArt } from '@/components/character/avatar';
import { BodyArt } from '@/components/character/body-art';
import { CheckIcon } from '@/components/lesson/icons';
import { ColorPick } from '@/components/my/color-pick';
import { SparkIcon } from '@/components/my/icons';
import { Lift } from '@/components/my/lift';
import { SparkSheet } from '@/components/my/my-sheets';
import { PageTop } from '@/components/my/page-top';
import { PText } from '@/components/ui/text';
import { INSUFFICIENT_SPARKS, PRICE_CHANGED } from '@/api/avatar';
import { useSyncAvatarCatalog } from '@/api/use-avatar-catalog';
import { useAssetCatalog } from '@/api/use-onboarding';
import { useFreshMyAvatar, useSaveAvatar } from '@/api/use-my-avatar';
import { useMySparks } from '@/api/use-sparks';
import { apiErrorMessage, isApiError } from '@/api/errors';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import {
  AV_CATS,
  AV_RARE_C,
  DEFAULT_HAIR_COLOR,
  HAIR_SW,
  SAY_IDEAS,
  type AvCat,
  type Avatar,
  type AvItem,
  type AvRare,
  type AvTab,
} from '@/data/my';
import { sfx } from '@/lib/feedback';
import { avItem, useAvBgs, useAvItems } from '@/state/av-catalog';
import { avatarChanged, avatarCost, cloneAvatar, getMyAvatar, isOwned, randomLook, useMyAvatar, useOwned } from '@/state/avatar';
import { useRewardBook } from '@/api/use-rewards';
import { wearReward } from '@/components/my/reward-sheet';
import { seeAt, SEE } from '@/lib/see';
import { sayRuns } from '@/components/character/say-text';
import { clipChars, limitChars } from '@/lib/money-input';

/** 말풍선 글자 수 (이모지도 한 글자 · components/character/say-text) */
const SAY_MAX = 10;
/** 팔로로 몸 그림 원본 520 × 332 */
const BODY_RATIO = 332 / 520;
/** 그림 칸 높이 (styles.art) */
const ART_H = 64;

const pk = <T,>(L: readonly T[]) => L[Math.floor(Math.random() * L.length)];
type LeaveAction = Parameters<NonNullable<Parameters<typeof usePreventRemove>[1]>>[0]['data']['action'];

/**
 * 꾸미기 · 스파크 상점 (프로토타입 renderMyPush 'shop'): 위 줄 · 붙어 있는 미리보기(랜덤 · 원래대로 · 초기화 · 좌우 바꾸기는 뺐어요)
 * · 분류 탭(팔로로 · 헤어 …) → 타일 칸 → 아래 고정 [사고 저장하기]. 저장하기 전에는 아무 데도 반영되지 않아요.
 * 아이템 · 배경 · 배경 효과 목록과 그림은 서버 에셋 카탈로그(app-hub '에셋 관리' · 판매 중만 · 화면 순서)를 따르고,
 * 앱에 따로 둔 목록 · 그림은 없어요 — 서버가 비어 있으면(가짜 서버 포함) 칸마다 '등록된 … 이 없어요' (state/av-catalog). 화면을 열 때 카탈로그가 오래됐으면 다시 받아요.
 */
export default function CustomizeScreen() {
  const { width } = useWindowDimensions();
  // 스파크 잔액은 서버 값 (GET /me/sparks) — 아직 못 받았으면 undefined ('–')
  const sparks = useMySparks().data?.balance;
  const saved = useMyAvatar();
  const own = useOwned();
  // 화면을 처음 그릴 때 저장한 모습과 카탈로그(가진 것 owned 포함)를 서버에서 다시 받아 둬요
  useFreshMyAvatar();
  useSyncAvatarCatalog('always');
  // 고를 수 있는 팔로로 = 가입 때와 같은 목록 (GET /asset-catalog pallolos · 노출 · 무료 · 화면 순서) + 내가 가진 그 밖의 몸(숨김 · 유료가 된 지금 몸, 맨 뒤 — 서버가 붙여 줘요) — 바꿔도 스파크는 안 들어요
  const catalog = useAssetCatalog();
  const pallolos = catalog.data?.pallolos ?? [];
  const items = useAvItems();
  const bgs = useAvBgs();
  const hairs = items.filter((i) => i.hair);
  // ?try=santa: 받은 시즌 보상을 입힌 채로 열어요 (받은 창 · 알림의 '입어 보기'). 저장은 직접
  // ?tab=acc: 그 분류 탭으로 열어요 (PRO'S NOTE 프로 아이템 칸)
  const { try: tryReward, tab } = useLocalSearchParams<{ try?: string; tab?: string }>();
  const rewards = useRewardBook();
  const tried = tryReward ? rewards.byId[tryReward] : undefined;
  const [d, setD] = useState<Avatar>(() => (tried ? wearReward(getMyAvatar(), tried.items) : cloneAvatar(getMyAvatar())));
  // 처음 탭: ?tab= → 입어 보는 보상의 첫 아이템 분류 → 팔로로
  const [cat, setCat] = useState<AvTab>(() => {
    const first = tried?.items[0];
    const want = tab ?? (first?.startsWith('bg:') ? 'bg' : first && avItem(first)?.cat);
    return AV_CATS.find(([k]) => k === want)?.[0] ?? 'body';
  });
  const [gen, setGen] = useState(0); // 머리 색 막대를 다시 맞출 때 (원래대로 · 초기화 · 랜덤)
  const [earn, setEarn] = useState(false);
  const [ask, setAsk] = useState(false); // 사기 전 확인
  const navigation = useNavigation();
  const [leaveAction, setLeaveAction] = useState<LeaveAction | null>(null); // 저장 안 하고 나가려 할 때
  const tabs = useRef<ScrollViewInstance>(null);
  const tabX = useRef<Record<string, { x: number; w: number }>>({});
  const tabW = useRef(0);

  const W = Math.min(width, 520);
  const gridW = W - 32;
  const tileW = (gridW - 20) / 3;
  const artW = tileW - 12 - 4;

  const { cost, need } = avatarCost(d, own);
  const changed = avatarChanged(d, saved);

  // 바꾼 모습을 저장하지 않고 나가면 (뒤로 · 밀어서 닫기 · 안드로이드 뒤로) 한 번 물어요
  // [나가기]를 고르면 막기를 먼저 끈 뒤(다음 그리기) 미뤄 둔 이동을 그대로 해요
  const [leaving, setLeaving] = useState<LeaveAction | null>(null);
  usePreventRemove(changed && !leaving, ({ data }) => setLeaveAction(data.action));
  useEffect(() => {
    if (leaving) navigation.dispatch(leaving);
  }, [leaving, navigation]);
  const edit = (fn: (x: Avatar) => void) =>
    setD((cur) => {
      const x = cloneAvatar(cur);
      fn(x);
      return x;
    });

  // 고른 탭이 줄 밖에 있으면 가운데로 (프로토타입: 눌러도 줄 위치 유지 · 안 보이면 보이게)
  // ?tab= 으로 처음부터 줄 밖 탭이 골라져 있을 때도: 줄 폭 · 탭 자리를 다 잰 뒤 가운데로 (animated 없이)
  const centerTab = () => {
    const t = tabX.current[cat];
    if (t && tabW.current && tabs.current) tabs.current.scrollTo({ x: Math.max(0, t.x - (tabW.current - t.w) / 2), animated: false });
  };
  useEffect(() => {
    const t = tabX.current[cat];
    if (t && tabs.current) tabs.current.scrollTo({ x: Math.max(0, t.x - (tabW.current - t.w) / 2), animated: true });
  }, [cat]);

  const pickTile = (key: string, lock?: string) => {
    if (lock && !isOwned(own, key)) {
      // 시즌 보상이면 지금 진행도 같이 (예: 12월 출석 7일 보상 · 지금 2/7일)
      const r = rewards.ofItem(key) ?? rewards.ofItem('bg:' + key);
      // 조건 · 진행도 = 보상 장부(실서버 GET /me/rewards · 보상 관리가 단일 출처) · [보기] → 내 리워드 › 보상
      if (r) showToast(`잠긴 아이템 · ${r.rule} · 지금 ${rewards.progress[r.id] ?? 0}/${r.need}${r.unit}`, { label: '보기', onPress: () => router.push('/me/rewards?tab=rewards') });
      else showToast(`잠긴 아이템 · ${lock}`);
      return;
    }
    sfx('tap');
    edit((x) => {
      if (key.startsWith('bg:')) x.bg = key.slice(3);
      else if (key.startsWith('fx-')) x.eq.fx = x.eq.fx === key ? null : key;
      else if (cat !== 'say' && cat !== 'bg' && cat !== 'body') x.eq[cat] = x.eq[cat] === key ? null : key;
    });
  };

  const tool = (k: 'rand' | 'reset' | 'clear') => {
    sfx('tap');
    if (k === 'reset') {
      setD(cloneAvatar(saved));
      setGen((g) => g + 1);
      showToast('마지막으로 저장한 모습으로 돌아왔어요');
    }
    if (k === 'clear') {
      edit((x) => {
        (Object.keys(x.eq) as AvCat[]).forEach((c) => (x.eq[c] = null));
        Object.assign(x, { bg: 'cream', hc: DEFAULT_HAIR_COLOR, flip: false, say: '' });
      });
      setGen((g) => g + 1);
      showToast('아무것도 안 입은 모습이에요 · 저장하기를 누르면 바뀌어요');
    }
    if (k === 'rand') {
      // 지금 스파크 잔액으로 바로 살 수 있는 조합만 (state/avatar randomLook)
      setD((cur) => ({ ...randomLook(cur, { items, bgs, own, budget: sparks }), hc: pk(HAIR_SW) }));
      setGen((g) => g + 1);
    }
  };

  // 스파크가 모자랄 때: 경고 알림 + [모으는 방법] (스파크 시트)
  const warnShort = (msg: string) => showWarnToast(msg, { label: '모으는 방법', onPress: () => setEarn(true) });

  // 저장하기는 POST 하나 — 안 가진 것 중 살 수 있는 것만 스파크를 빼요 (api/avatar saveAvatar)
  const keep = useSaveAvatar({
    onSuccess: (r) => {
      sfx('save');
      showToast(r.bought.length ? `${r.bought.join(' · ')} 샀어요 · 남은 스파크 ${r.sparks.toLocaleString()}개` : '저장했어요', seeAt(SEE.myRoom));
    },
    onError: (e) => {
      if (isApiError(e) && e.code === INSUFFICIENT_SPARKS) warnShort(e.message);
      else if (isApiError(e) && e.code === PRICE_CHANGED) showWarnToast('필요한 스파크가 바뀌었어요 · 다시 확인해 주세요');
      else showWarnToast(apiErrorMessage(e));
    },
  });
  // 카탈로그(가진 것)를 아직 받는 중이어도 저장은 돼요 — 서버가 값을 다시 매겨, 확인받은 것보다 비싸면 409 price_changed 로 막아요(몰래 스파크가 빠지지 않아요).
  // 전엔 카탈로그를 받을 때까지(느린 서버에서 재시도까지 1분 넘게) 버튼이 아무 말 없이 안 눌려서 '저장하기가 안 돼요'였어요 (테스트 앱 2026-12-10)
  const busy = keep.isPending;

  // 새로 살 게 있으면 바로 저장하지 않고 한 번 물어요 (모자라면 묻지 않고 바로 알려요)
  // 잔액을 아직 못 받았으면 미리 막지 않고 서버 판정(409 insufficient_sparks)에 맡겨요
  const save = () => {
    if (busy) return;
    if (!cost) {
      keep.mutate({ look: d, expectedCost: 0 });
      return;
    }
    if (sparks != null && cost > sparks) {
      warnShort(`스파크가 ${(cost - sparks).toLocaleString()}개 모자라요`);
      return;
    }
    setAsk(true);
  };

  // ---- 타일 ----
  const tile = (key: string, name: string, price: number, rare: AvRare, on: boolean, art: ReactNode, lock?: string) => {
    const has = isOwned(own, key);
    const locked = !!lock && !has;
    const st = has ? (on ? '착용 중' : '보유') : locked ? '잠김' : `${rare} · ${price ? price + ' 스파크' : '무료'}`;
    return (
      <Pressable key={key} onPress={() => pickTile(key, lock)} accessibilityRole="button" accessibilityLabel={`${name} · ${st}`} accessibilityState={{ selected: on }} style={{ width: tileW }}>
        <Lift radius={16} color={Colors.purple} shadow={on}>
          <View style={[styles.tile, on && styles.tileOn]}>
            <View style={[styles.art, locked && styles.artLock]}>{art}</View>
            {on ? <OnMark /> : null}
            <PText style={styles.tileB} numberOfLines={1}>
              {name}
            </PText>
            <PText style={[styles.tileS, { color: AV_RARE_C[rare] }]} numberOfLines={1}>
              {st}
            </PText>
          </View>
        </Lift>
      </Pressable>
    );
  };
  const itemArt = (i: AvItem) => {
    if (i.cat === 'fx')
      return (
        <View style={styles.fxsw}>
          <StageArt it={i} width={64 * (300 / 220)} height={64} />
        </View>
      );
    return <ItemArt it={i} width={artW} height={64} hc={d.hc} />;
  };
  const sub = (t: string) => (
    <PText key={`s-${t}`} style={styles.sub}>
      {t}
    </PText>
  );

  // 서버 카탈로그에 그 칸 아이템이 하나도 없을 때
  const none = (title: string) => <EmptyState key={title} compact title={title} />;
  const fxs = items.filter((i) => i.cat === 'fx');

  let grid: ReactNode;
  if (cat === 'body') {
    // 팔로로는 칸 안에 온전히 (테두리 · 칸 끝에 잘리지 않게 위아래 4 · 2026-12-04) — 전에는 1.5배로 키워 얼굴 · 팔만 보이게 잘라서
    // 몸이 칸 아래 끝에 가로로 잘린 띠처럼 보였어요
    const imgW = Math.min(artW - 8, (ART_H - 8) / BODY_RATIO);
    grid = catalog.isPending ? (
      // 처음 받는 동안 회색 칸 (실제 칸과 같은 크기 두 줄 — 받은 뒤 높이가 튀지 않게)
      <SkeletonGroup testID="skeleton-customize" style={styles.tiles}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Bone key={i} style={[styles.skelTile, { width: tileW }]} />
        ))}
      </SkeletonGroup>
    ) : catalog.isError ? (
      <ErrorState onRetry={() => catalog.refetch()} />
    ) : pallolos.length ? (
      <>
        {sub('팔로로 · 무료')}
        <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="팔로로 고르기">
          {pallolos.map((p) => {
            const on = d.body === p.code;
            return (
              <Pressable
                key={p.code}
                onPress={() => {
                  sfx('pick');
                  edit((x) => void (x.body = p.code));
                }}
                accessibilityRole="radio"
                accessibilityLabel={`${p.name} 팔로로`}
                accessibilityState={{ checked: on }}
                style={{ width: tileW }}>
                <Lift radius={16} color={Colors.purple} shadow={on}>
                  <View style={[styles.tile, on && styles.tileOn]}>
                    <View style={styles.art}>
                      <View style={{ position: 'absolute', top: (ART_H - imgW * BODY_RATIO) / 2, left: (artW - imgW) / 2, width: imgW, height: imgW * BODY_RATIO }}>
                        <BodyArt code={p.code} />
                      </View>
                    </View>
                    {on ? <OnMark /> : null}
                    <PText style={styles.tileB} numberOfLines={1}>
                      {p.name}
                    </PText>
                    <PText style={[styles.tileS, { color: on ? Colors.purple : Colors.inkSub }]} numberOfLines={1}>
                      {on ? '고른 팔로로' : '무료'}
                    </PText>
                  </View>
                </Lift>
              </Pressable>
            );
          })}
        </View>
      </>
    ) : (
      <EmptyState title="고를 수 있는 팔로로가 없어요" />
    );
  } else if (cat === 'hair') {
    grid = (
      <>
        <ColorPick key={`h${gen}`} title="머리 색 · 무료" cur={d.hc} swatches={HAIR_SW} onPick={(hex) => edit((x) => void (x.hc = hex))} />
        {sub('헤어 스타일')}
        <View style={styles.tiles}>
          <Pressable onPress={() => edit((x) => void (x.eq.hair = null))} accessibilityRole="button" accessibilityLabel="머리 없음 · 원래 모습" accessibilityState={{ selected: !d.eq.hair }} style={{ width: tileW }}>
            <Lift radius={16} color={Colors.purple} shadow={!d.eq.hair}>
              <View style={[styles.tile, !d.eq.hair && styles.tileOn]}>
                <View style={styles.art}>
                  <View style={styles.none}>
                    <PText style={styles.noneT}>없음</PText>
                  </View>
                </View>
                {!d.eq.hair ? <OnMark /> : null}
                <PText style={styles.tileB}>머리 없음</PText>
                <PText style={[styles.tileS, { color: Colors.inkSub }]}>원래 모습</PText>
              </View>
            </Lift>
          </Pressable>
          {hairs.map((i) => tile(i.id, i.name, i.price, i.rare, d.eq.hair === i.id, itemArt(i), i.lock))}
        </View>
        {hairs.length ? null : none('등록된 헤어 스타일이 없어요')}
      </>
    );
  } else if (cat === 'bg') {
    grid = (
      <>
        {sub('배경')}
        {bgs.length ? null : none('등록된 배경이 없어요')}
        <View style={styles.tiles}>
          {bgs.map((b) =>
            tile(
              'bg:' + b.id,
              b.name,
              b.price,
              b.rare,
              d.bg === b.id,
              <View style={styles.bgsw}>
                <StageArt bgId={b.id} width={artW} height={64} />
              </View>,
              b.lock,
            ),
          )}
        </View>
        {sub('배경 효과')}
        {fxs.length ? (
          <View style={styles.tiles}>{fxs.map((i) => tile(i.id, i.name, i.price, i.rare, d.eq.fx === i.id, itemArt(i), i.lock))}</View>
        ) : (
          none('등록된 배경 효과가 없어요')
        )}
      </>
    );
  } else if (cat === 'say') {
    grid = (
      <View style={styles.sayf}>
        <PText style={styles.sayL}>팔로로 옆 말풍선 · 10자까지</PText>
        <TextInput
          value={d.say}
          // 10자 꽉 찬 말풍선 가운데에 넣으면 마지막 글자가 사라졌어요 → 넘치면 앞 글 그대로 · 끝에 붙인 글만 10자까지 (lib/money-input limitChars · 2026-12-07)
          onChangeText={(t) => edit((x) => void (x.say = limitChars(x.say ?? '', t, SAY_MAX)))}
          // 일본어 변환 중에 잠깐 넘긴 글은 칸을 떠날 때 10자까지
          onBlur={() => edit((x) => void (x.say = clipChars(x.say ?? '', SAY_MAX)))}
          placeholder="예) 같이 말해요"
          placeholderTextColor="#9A93A6"
          // 키보드 [완료]로 닫으면 아래 [저장하기]가 다시 보여요 (말풍선 칸이 위에 있어 버튼까지 올리면 고르는 칸이 너무 좁아져요 · 2026-12-10)
          returnKeyType="done"
          autoComplete="off"
          accessibilityLabel="팔로로 옆 말풍선"
          style={styles.sayIn}
        />
        <View style={styles.ideas}>
          {SAY_IDEAS.map((x) => (
            <Pressable key={x} onPress={() => edit((y) => void (y.say = x))} accessibilityRole="button" accessibilityState={{ selected: d.say === x }} style={[styles.idea, d.say === x && styles.ideaOn]}>
              <PText style={[styles.ideaT, d.say === x && styles.ideaTOn]}>{sayRuns(x)}</PText>
            </Pressable>
          ))}
        </View>
        <PText style={styles.sayP}>욕설 · 연락처 · 광고는 쓸 수 없어요. 신고되면 말풍선이 숨겨져요.</PText>
      </View>
    );
  } else {
    const c = cat;
    const L = items.filter((i) => i.cat === c);
    grid = L.length ? (
      <View style={styles.tiles}>{L.map((i) => tile(i.id, i.name, i.price, i.rare, d.eq[c] === i.id, itemArt(i), i.lock))}</View>
    ) : (
      <EmptyState title="등록된 아이템이 없어요" />
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={SCREEN.push} />
      <PageTop
        title="꾸미기"
        right={
          // 스파크 칸 → 내 리워드 › 스파크 (모자랄 때 경고의 [모으는 방법]은 그대로 시트)
          <Pressable
            onPress={() => {
              sfx('tap');
              router.push('/me/rewards?tab=sparks');
            }}
            accessibilityRole="button"
            accessibilityLabel={sparks == null ? '스파크 불러오는 중 · 내 리워드' : `스파크 ${sparks}개 · 내 리워드`}
            hitSlop={8}
            style={styles.spark}>
            <SparkIcon />
            <PText style={styles.sparkT}>{sparks == null ? '–' : sparks.toLocaleString()} 스파크</PText>
          </Pressable>
        }
      />
      {/* 붙어 있는 미리보기 · 분류 탭 (프로토타입 .av-sticky) */}
      <View style={styles.sticky}>
        <View style={styles.prev}>
          <AvatarStage av={d} width={(W - 32) * 0.8} border />
          <View style={styles.tools}>
            {(
              [
                ['rand', '랜덤'],
                ['reset', '원래대로'],
                ['clear', '초기화'],
              ] as const
            ).map(([k, l]) => (
              <Pressable key={k} onPress={() => tool(k)} accessibilityRole="button" accessibilityLabel={l} style={styles.toolBtn}>
                <PText style={styles.toolT}>{l}</PText>
              </Pressable>
            ))}
          </View>
        </View>
        <ScrollView
          ref={tabs}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cats}
          onLayout={(e) => {
            tabW.current = e.nativeEvent.layout.width;
            centerTab();
          }}
          accessibilityRole="tablist">
          {AV_CATS.map(([k, l]) => {
            const on = cat === k;
            return (
              <Pressable
                key={k}
                onLayout={(e) => {
                  tabX.current[k] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
                  if (on) centerTab();
                }}
                onPress={() => setCat(k)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.cat, on && styles.catOn]}>
                <PText style={[styles.catT, on && styles.catTOn]}>{l}</PText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* 키보드: 아이폰은 ScrollView 자동 여백, 안드로이드는 이 칸이 키보드만큼 줄여요 (앱 공통 KeyboardLiftView · 2026-12-08) */}
      <KeyboardLiftView iosScrollInsets>
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.grid, { paddingBottom: ScrollEnd }]} keyboardShouldPersistTaps="handled">
          {grid}
        </ScrollView>
      </KeyboardLiftView>

      <BottomBar>
        <View style={styles.foot}>
          {/* 새로 사야 하는 아이템이 있을 때만: 몇 개 · 스파크 합계 (아이템은 스파크로 사요) */}
          {cost ? (
            <View style={styles.fee}>
              <PText style={styles.feeS}>{`새 아이템 ${need.length}개`}</PText>
              <PText style={styles.feeB}>{`${cost.toLocaleString()} 스파크`}</PText>
            </View>
          ) : null}
          <Pressable onPress={save} disabled={!changed || busy} accessibilityRole="button" accessibilityState={{ disabled: !changed, busy }} style={styles.mainWrap}>
            {({ pressed }) => (
              <Lift radius={27} x={3} y={3} pressed={pressed && changed} shadow={changed} style={!changed && styles.dim}>
                <View style={[styles.main, !changed && styles.mainOff]}>
                  <PText style={[styles.mainT, !changed && styles.mainTOff]}>{busy ? '저장 중…' : cost ? '사고 저장하기' : '저장하기'}</PText>
                </View>
              </Lift>
            )}
          </Pressable>
        </View>
      </BottomBar>

      <SparkSheet open={earn} onClose={() => setEarn(false)} />
      <ConfirmDialog
        open={ask}
        title={`${cost.toLocaleString()} 스파크로 살까요?`}
        message={sparks == null ? need.join(' · ') : `${need.join(' · ')}\n사고 나면 ${(sparks - cost).toLocaleString()} 스파크가 남아요.`}
        confirmLabel="사고 저장하기"
        cancelLabel="취소"
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          setAsk(false);
          // 사는 중에 또 누르면 두 번 사지 않게
          if (keep.isPending) return;
          keep.mutate({ look: d, expectedCost: cost });
        }}
      />
      <ConfirmDialog
        open={!!leaveAction}
        title="저장하지 않고 나갈까요?"
        message="지금 고른 모습은 사라져요."
        confirmLabel="나가기"
        cancelLabel="계속 꾸미기"
        destructive
        onCancel={() => setLeaveAction(null)}
        onConfirm={() => {
          setLeaving(leaveAction);
          setLeaveAction(null);
        }}
      />
    </View>
  );
}

/** 고른 칸 오른쪽 위 보라 체크 — 지금 미리보기에 입혀진 것 (저장 전이어도) */
function OnMark() {
  return (
    <View pointerEvents="none" style={styles.onMark}>
      <CheckIcon size={11} color={Colors.white} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.cream },
  spark: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 2 },
  sparkT: { fontFamily: Font.display, fontSize: 13, lineHeight: 18 },
  sticky: { backgroundColor: Colors.cream, borderBottomWidth: 1.5, borderColor: Colors.line, zIndex: 2 },
  // 제목 줄 아래 16 (다른 마이 하위 화면과 같게 · 2026-12-07)
  prev: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 6, alignItems: 'center' },
  tools: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 8 },
  toolBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white },
  toolT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  cats: { gap: 6, paddingTop: 4, paddingHorizontal: 16, paddingBottom: 10 },
  cat: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  catOn: { backgroundColor: Colors.ink },
  catT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  catTOn: { color: Colors.white },
  grid: { paddingTop: 12, paddingHorizontal: 16, gap: 10 },
  sub: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.inkSub, marginTop: 6, marginHorizontal: 2, marginBottom: -2 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { alignItems: 'center', gap: 4, paddingTop: 8, paddingHorizontal: 6, paddingBottom: 10, borderWidth: 2, borderColor: Colors.line, borderRadius: 16, backgroundColor: Colors.white },
  // 칸 높이: 위 8 + 그림 64 + 4 + 이름 18 + 4 + 값 15 + 아래 10 + 테두리 4
  skelTile: { height: 127, borderRadius: 16 },
  tileOn: { borderWidth: 2.5, borderColor: Colors.purple, backgroundColor: Colors.lavender },
  onMark: { position: 'absolute', top: 5, right: 5, width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: Colors.white, backgroundColor: Colors.purple, alignItems: 'center', justifyContent: 'center' },
  art: { width: '100%', height: 64, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 10 },
  artLock: { opacity: 0.4 },
  tileB: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18 },
  tileS: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15 },
  none: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.line, borderRadius: 10, paddingVertical: 18, paddingHorizontal: 10 },
  noneT: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16, color: Colors.inkSub },
  fxsw: { width: '100%', height: '100%', backgroundColor: Colors.cream, borderRadius: 10, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bgsw: { width: '100%', height: '100%', borderRadius: 10, overflow: 'hidden', borderWidth: 1.5, borderColor: Colors.line },
  sayf: { gap: 8 },
  sayL: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  sayIn: { height: 48, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center', borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, paddingHorizontal: 14, fontFamily: Font.body800, fontSize: 15, backgroundColor: Colors.white, color: Colors.ink },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  idea: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white, justifyContent: 'center' },
  ideaOn: { borderColor: Colors.purple, backgroundColor: Colors.lavender },
  ideaT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
  ideaTOn: { color: Colors.purple },
  sayP: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fee: { flexShrink: 0, paddingHorizontal: 2, justifyContent: 'center' },
  feeS: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 14, color: Colors.inkSub },
  feeB: { fontFamily: Font.display, fontSize: 18, lineHeight: 22 },
  mainWrap: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.45 },
  main: { height: 54, borderRadius: 27, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  mainOff: { backgroundColor: '#E3DDD0' },
  mainT: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 21 },
  mainTOff: { color: '#8C8597' },
});
