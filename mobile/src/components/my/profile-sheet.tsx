import type { Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { ProfileTap } from '@/components/common/profile-tap';
import { ReportSheet } from '@/components/common/report-sheet';
import { keepAll } from '@/components/common/sheet-parts';
import { AvatarChar, AvatarStage, MemberFace } from '@/components/character/avatar';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { LAUNCH } from '@/constants/launch';
import { Colors } from '@/constants/theme';
import { useBadgeColorIndex } from '@/api/use-badges';
import { apiErrorMessage } from '@/api/errors';
import { useFollowMutation, useFollowRecommendations } from '@/api/use-follows';
import { useMemberProfile, type MemberProfileView } from '@/api/use-member-profile';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { AccountPage } from '@/components/account/parts';
import { meQuery } from '@/api/queries';
import { queryClient } from '@/api/query-client';
import { MEMBERS, nameHash, type Avatar } from '@/data/my';
import { sfx } from '@/lib/feedback';
import { useMyAvatar } from '@/state/avatar';
import { getMe, useMe } from '@/state/me';

import { PfIcon } from './icons';
import { profileMeets, type MeetKind } from './profile-meets';
import { Lift } from './lift';
import { BadgeGrid } from './my-blocks';
import { FollowRow, FollowSheet } from './my-sheets';
import { RoleTag } from '@/components/common/role-tag';
import { useMemberRoleTags } from '@/components/meet/model';

const SUB_LV = ['EVERYDAY ENGLISH', 'REAL ENGLISH', 'TOPIC TALK'];

/** 누적 포인트 달리기 (프로토타입 .pf-race.t1: 육상 트랙 · 레인 1 상대 · 레인 2 나) — 이번 주 포인트에서 누적으로 바꿨어요 (2026-11-29) */
function Race({ name, av, theirs, mine, width }: { name: string; av: Avatar; theirs: number; mine: number; width: number }) {
  const myAv = useMyAvatar();
  const mx = Math.max(theirs, mine, 1) * 1.15;
  const rr = (v: number) => Math.max(0, Math.min(1, v / mx));
  const inner = width - 4;
  // 출발선(32) · 결승선(24) · 캐릭터 폭(64) 안쪽에서만
  const at = (r: number) => 32 + (inner - 32 - 24 - 64) * r;
  const tag = (r: number, top: number, txt: string) => (
    <View style={[styles.rTag, { top }, r > 0.55 ? { right: inner - at(r) + 4 } : { left: at(r) + 68 }]}>
      <PText style={styles.rTagT}>{txt}</PText>
    </View>
  );
  const a = rr(theirs);
  const b = rr(mine);
  return (
    <View style={[styles.race, { width }]}>
      <View style={styles.lane} />
      <PText style={[styles.laneNo, { top: 32 }]}>1</PText>
      <PText style={[styles.laneNo, { top: 112 }]}>2</PText>
      <View style={styles.start} />
      <View style={styles.fin}>
        <Svg width={18} height={158}>
          {Array.from({ length: 27 * 3 }, (_, i) => {
            const r = Math.floor(i / 3);
            const c = i % 3;
            return (r + c) % 2 ? null : <Rect key={i} x={c * 6} y={r * 6} width={6} height={6} fill={Colors.ink} />;
          })}
        </Svg>
      </View>
      <View style={[styles.rn, { left: at(a), top: 28 }]}>
        <AvatarChar av={av} width={64} flip={false} style={styles.rnChar} />
      </View>
      {tag(a, 40, `${name} ${theirs}P`)}
      <View style={[styles.rn, { left: at(b), top: 108 }]}>
        <AvatarChar av={myAv} width={64} flip={false} style={styles.rnChar} />
      </View>
      {tag(b, 120, `나 ${mine}P`)}
    </View>
  );
}

function H2({ title, right, big }: { title: string; right?: ReactNode; big?: boolean }) {
  return (
    <View style={styles.h2}>
      <PText style={[styles.h2T, big && styles.h2Big]}>{title}</PText>
      {right}
    </View>
  );
}

/**
 * 멤버 프로필 화면 (프로토타입 openProfile 시트 → 2026-11-29 전체 화면으로): 캐릭터 룸 · 이름 · 학습 언어 · 지점 · 가입 연도
 * · 팔로잉 · 팔로워 · 참여 중 · 함께 아는 멤버 · [팔로우] → 팔로우하면 추천 멤버 · 누적 포인트 달리기 · 학습 현황
 * · 참여 중인 동아리 · 챌린지 · 번개 목록 · 배지 · 신고 / 차단.
 * 라운지 · 랭킹에서 얼굴을 누르면 열려요 (/me/profile/[회원 code]).
 *
 * 서버(GET /members/{code}/profile)에서 받는 것: 캐릭터 · 이름 · 지점 · 가입 연도 · 한 줄 소개 · 언어 · 팔로잉 · 팔로워 수 · 참여 중 ·
 * 학습 현황 · 포인트 달리기(상대 쪽) · 받은 배지 · 내가 팔로우 중인지. 도메인이 없는 값은 서버가 기본값(0 · 빈 목록)으로 줘요.
 * [팔로우] 는 PUT · DELETE /members/{code}/follow (api/use-follows — 낙관적으로 바뀌고 실패하면 되돌려요), 팔로잉 · 팔로워 목록은
 * GET /members/{code}/following · followers (FollowSheet).
 * TODO(고도화) 아직 예시 값: 함께 아는 멤버 · 추천 멤버(추천 카드의 [팔로우하기]도 기기 안 상태) · 참여 중 목록 · 역할 표시 ·
 * 학습 레벨 — 서버 도메인이 생기면 응답에 채우고 여기서 바꿔요. 예시 멤버(이름으로 여는 모임 · 챌린지 화면)는 실제 서버에서 찾지 못해요(404).
 */
type ProfilePageProps = {
  /** 회원 code (가짜 서버는 멤버 이름) */
  id: string;
  /** 모임 줄을 누르면 그 상세로 */
  onGo: (href: Href) => void;
  /** 다른 멤버를 누르면 그 사람 프로필로 */
  onOpen: (id: string) => void;
  /** 차단하면 이 화면을 닫아요 */
  onLeave: () => void;
};

export function ProfilePage({ id, onGo, onOpen, onLeave }: ProfilePageProps) {
  const q = useMemberProfile(id);
  if (q.data) return <ProfileBody p={q.data} onGo={onGo} onOpen={onOpen} onLeave={onLeave} />;
  return <AccountPage title="프로필">{q.isError ? <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} /> : <LoadingState />}</AccountPage>;
}

/** 내 회원 code(GET /me) — 가짜 서버는 내 이름 */
const myCode = () => queryClient.getQueryData(meQuery().queryKey)?.code ?? getMe().name;

const MEET_KINDS: { k: MeetKind; label: string }[] = [
  { k: 'club', label: '동아리' },
  { k: 'challenge', label: '챌린지' },
  { k: 'meet', label: '번개' },
];

function ProfileBody({ p, onGo, onOpen, onLeave }: Omit<ProfilePageProps, 'id'> & { p: MemberProfileView }) {
  const name = p.name;
  const { width: winW } = useWindowDimensions();
  const me = useMe();
  const myProfile = useMemberProfile(myCode());
  const [justFollowed, setJustFollowed] = useState(false);
  const [recHide, setRecHide] = useState<Record<string, boolean>>({});
  const [list, setList] = useState<'fing' | 'fer' | null>(null);
  const [recAll, setRecAll] = useState(false);
  const [report, setReport] = useState<'report' | 'block' | null>(null);
  const meetList = profileMeets(name);
  // 참여 중 탭: 처음엔 뭔가 있는 첫 분야부터
  const [meetTab, setMeetTab] = useState<MeetKind>(() => MEET_KINDS.find(({ k }) => meetList[k].length > 0)?.k ?? 'club');
  const meetCur = meetList[meetTab];
  const meetLabel = MEET_KINDS.find(({ k }) => k === meetTab)?.label ?? '';
  // 숫자와 아래 목록이 같게 — 목록은 아직 예시 값(TODO(고도화) 멤버 프로필 모임 목록 API)이라 숫자도 목록에서 세요
  const meetN = meetList.club.length + meetList.meet.length + meetList.challenge.length;
  const tags = useMemberRoleTags(name);

  const W = Math.min(winW, 520) - 36;
  const h = nameHash(name);
  const br = p.branch;
  const langs = p.langs;
  const bio = p.bio;
  const lv = 1 + (h % 3);
  // 버튼은 서버 값(가짜 서버는 기기 안 팔로우 상태) — 누르면 낙관적으로 먼저 바뀌어요
  const fol = p.viewerFollowing;
  const self = p.code === myCode();
  const followM = useFollowMutation();
  const mut = MEMBERS.filter((m) => m.name !== name && m.name !== me.name).slice(h % 3, (h % 3) + 3);
  const badges = p.badges;
  // 칸 색은 배지 모두 보기와 같게 (모든 배지 목록 순서 — 누구에게나 같아요)
  const badgeColor = useBadgeColorIndex(badges.length > 0);
  const theirWk = p.stats.totalPoints;
  const myWk = myProfile.data?.stats.totalPoints ?? 0;
  const diff = Math.abs(theirWk - myWk);
  // 이런 멤버도 있어요 — 서버 추천(내 팔로잉이 팔로우하는 사람 중 임의). 팔로우했거나 [×]로 숨긴 사람은 빼요
  // TODO(고도화) 추천 기준이 임시예요 — 순위 · 숨김 서버 저장은 백엔드 MobileFollowListReadService.recommendations
  const recQ = useFollowRecommendations(fol && justFollowed);
  const recs = (recQ.data ?? []).filter((r) => !r.on && !recHide[r.code]).map((r) => ({ ...r, why: r.via ? `${r.via}님이\n팔로우 중` : '함께 아는\n멤버예요' }));

  const follow = () => {
    const on = !fol;
    followM.mutate({ code: p.code, on });
    setJustFollowed(on);
    sfx(on ? 'pick' : 'tap');
    showToast(on ? `${name}님을 팔로우했어요 · 출석 · 학습 소식을 알려 드려요` : `${name}님 팔로우를 끊었어요`);
  };
  // 다른 멤버를 누르면 그 사람 프로필로
  const openOther = (n: string) => {
    setList(null);
    setRecAll(false);
    setJustFollowed(false);
    onOpen(n);
  };

  return (
    <>
      <AccountPage title="프로필" bodyStyle={styles.page}>
        <AvatarStage av={p.av} width={W} border big />
        <View style={styles.id}>
          {/* 이름 옆: HOST · CO-HOST(운영 중인 동아리가 있을 때만) */}
          <View style={styles.nameRow}>
            <PText style={styles.name}>{name}</PText>
            {tags.meet ? <RoleTag kind={tags.meet} big /> : null}
          </View>
          {tags.meet ? <PText style={styles.runS}>{tags.meet === 'host' ? `동아리 ${tags.hostN}개 운영 중 · 호스트` : `동아리 ${tags.coN}개 함께 운영 중 · 코호스트`}</PText> : null}
          <PText style={styles.idS}>
            {[...langs, br, `${p.joinedYear}년 가입`].filter(Boolean).join(' · ')}
          </PText>
          {/* 한 줄 소개: 마이에서 남긴 글 그대로. 안 남긴 사람은 줄 없이 */}
          {bio ? <PText style={[styles.bio, keepAll]}>{bio}</PText> : null}
        </View>
        <View style={styles.cnt}>
          <Pressable onPress={() => setList('fing')} accessibilityRole="button" accessibilityLabel={`팔로잉 ${p.following}`} style={styles.cntC}>
            <PText style={styles.cntN}>{p.following}</PText>
            <PText style={styles.cntS}>팔로잉</PText>
          </Pressable>
          <Pressable onPress={() => setList('fer')} accessibilityRole="button" accessibilityLabel={`팔로워 ${p.followers}`} style={styles.cntC}>
            <PText style={styles.cntN}>{p.followers}</PText>
            <PText style={styles.cntS}>팔로워</PText>
          </Pressable>
          {/* 참여 중: 동아리 · 번개 · 챌린지 (호스트인 것 포함) — 목록은 아래 '참여 중' 칸에 */}
          <View accessible accessibilityLabel={`참여 중 ${meetN}`} style={styles.cntC}>
            <PText style={styles.cntN}>{meetN}</PText>
            <PText style={styles.cntS}>참여 중</PText>
          </View>
        </View>
        <View style={styles.mut}>
          <View style={styles.avs}>
            {mut.map((m, i) => (
              <ProfileTap key={m.name} name={m.name} onPress={() => openOther(m.name)} style={i > 0 ? styles.avOver : undefined}>
                <MemberFace name={m.name} size={26} bg={m.color} />
              </ProfileTap>
            ))}
          </View>
          <PText style={styles.mutT}>{mut.map((m) => m.name).join(' · ')}님도 팔로우해요</PText>
        </View>
        {/* 내 프로필이면 [팔로우] 를 안 그려요 (서버도 자기 자신은 400) */}
        {self ? null : (
          <Pressable onPress={follow} accessibilityRole="button" accessibilityLabel={fol ? `${name} 팔로잉 · 끊기` : `${name} 팔로우`}>
            {({ pressed }) => (
              <Lift radius={25} x={3} y={3} pressed={pressed}>
                <View style={[styles.fbtn, fol && styles.fbtnOn]}>
                  {fol && <PfIcon.chk color={Colors.purple} />}
                  <PText style={[styles.fbtnT, fol && styles.fbtnTOn]}>{fol ? '팔로잉' : '팔로우'}</PText>
                </View>
              </Lift>
            )}
          </Pressable>
        )}

        {fol && justFollowed && recs.length > 0 && (
          <>
            <H2
              big
              title="이런 멤버도 있어요"
              right={
                <Pressable onPress={() => setRecAll(true)} accessibilityRole="button" hitSlop={8}>
                  <PText style={styles.link}>모두 보기</PText>
                </Pressable>
              }
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.recWrap} contentContainerStyle={styles.rec}>
              {recs.map((r) => (
                <View key={r.code} style={styles.rc}>
                  <Pressable onPress={() => setRecHide((x) => ({ ...x, [r.code]: true }))} accessibilityRole="button" accessibilityLabel={`${r.name} 추천 숨기기`} style={styles.rcX} hitSlop={8}>
                    <PText style={styles.rcXT}>×</PText>
                  </Pressable>
                  <Pressable onPress={() => openOther(r.code)} accessibilityRole="button" accessibilityLabel={`${r.name} 프로필`}>
                    <MemberFace name={r.name} size={64} av={r.av} style={styles.rcAv} />
                  </Pressable>
                  <PText style={styles.rcB}>{r.name}</PText>
                  <PText style={styles.rcS}>{r.why}</PText>
                  <Pressable
                    onPress={() => {
                      followM.mutate({ code: r.code, on: true });
                      sfx('pick');
                      showToast(`${r.name}님을 팔로우했어요`);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${r.name} 팔로우하기`}>
                    {({ pressed }) => (
                      <Lift radius={19} x={0} y={3} pressed={pressed}>
                        <View style={styles.rcFb}>
                          <PText style={styles.rcFbT}>팔로우하기</PText>
                        </View>
                      </Lift>
                    )}
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </>
        )}

        {fol && (
          <>
            <H2 title="누적 포인트 달리기" right={<PText style={styles.h2B}>{diff === 0 ? `동점 · ${myWk}P` : `${diff}P 차이`}</PText>} />
            <Race name={name} av={p.av} theirs={theirWk} mine={myWk} width={W} />
            <PText style={styles.tip}>
              {diff === 0 ? (
                <>
                  나란히 달리는 중! 오늘 출석하면 <PText style={styles.tipB}>+50P</PText> 앞서요
                </>
              ) : theirWk > myWk ? (
                <>
                  오늘 출석 + 복습하면 <PText style={styles.tipB}>+50P</PText> 앞으로 달려요
                </>
              ) : (
                `내가 ${diff}P 앞서 있어요 · 오늘도 이어 가요`
              )}
            </PText>
            <H2 title="학습 현황" />
            <View style={styles.st}>
              <View style={styles.stC}>
                <PfIcon.fire />
                <View>
                  <PText style={styles.stB}>{p.stats.streakDays}일</PText>
                  <PText style={styles.stS}>연속 출석</PText>
                </View>
              </View>
              <View style={styles.stC}>
                <PfIcon.book />
                <View style={styles.stTx}>
                  {/* 언어마다 한 줄 — 언어 이름 칸 · 레벨 칸을 따로 세워 'Lv.' 가 늘 같은 자리에서 시작해요 (언어가 3~4개여도) */}
                  {/* TODO(고도화) 언어 · 레벨은 서버가 아직 빈 목록 — 고르는 곳이 생기면 채워져요 */}
                  {langs.length ? (
                    <View style={styles.lvRows}>
                      <View>
                        {langs.map((l) => (
                          <PText key={l} style={[styles.stB, langs.length > 2 && styles.stBSm]}>
                            {l}
                          </PText>
                        ))}
                      </View>
                      <View>
                        {langs.map((l, i) => (
                          <PText key={l} style={[styles.stB, langs.length > 2 && styles.stBSm]}>
                            {`Lv.${i ? 1 + ((h + i) % 2) : lv}`}
                          </PText>
                        ))}
                      </View>
                    </View>
                  ) : (
                    <PText style={styles.stB}>-</PText>
                  )}
                  <PText style={styles.stS}>{langs.length === 1 ? SUB_LV[lv - 1] : '학습 레벨'}</PText>
                </View>
              </View>
              <View style={styles.stC}>
                <PfIcon.cup />
                <View>
                  <PText style={styles.stB}>{p.stats.weekRank ? `주간 ${p.stats.weekRank}위` : '순위 없음'}</PText>
                  <PText style={styles.stS}>{String(br).split(' · ')[0]} 랭킹</PText>
                </View>
              </View>
              <View style={styles.stC}>
                <PfIcon.star />
                <View>
                  <PText style={styles.stB}>{p.stats.totalPoints.toLocaleString()}P</PText>
                  <PText style={styles.stS}>누적 포인트</PText>
                </View>
              </View>
            </View>
          </>
        )}

        {/* 참여 중: 동아리 · 챌린지 · 번개 탭(밑줄) + 고른 분야 목록 한 칸 (2026-11-29) */}
        <H2 title="참여 중" />
        <View style={styles.mTabs} accessibilityRole="tablist">
          {MEET_KINDS.map(({ k, label }) => {
            const on = meetTab === k;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  if (on) return;
                  sfx('tap');
                  setMeetTab(k);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${label} ${meetList[k].length}`}
                style={[styles.mTab, on && styles.mTabOn]}>
                <PText style={[styles.mTabT, on && styles.mTabTOn]}>
                  {label} <PText style={styles.mTabN}>{meetList[k].length}</PText>
                </PText>
              </Pressable>
            );
          })}
        </View>
        {meetCur.length ? (
          <View style={styles.mgBox}>
            {meetCur.map((r, i) => (
              <Pressable
                key={r.key}
                onPress={() => {
                  sfx('tap');
                  onGo(r.href);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${meetLabel} ${r.title}${r.host ? ' · 호스트' : ''}`}
                style={({ pressed }) => [styles.mr, i > 0 && styles.line, pressed && styles.mrPressed]}>
                <View style={styles.mrTx}>
                  <View style={styles.mrTitleRow}>
                    <PText style={styles.mrT} numberOfLines={1}>
                      {r.title}
                    </PText>
                    {r.host ? <RoleTag kind="host" /> : null}
                  </View>
                  <PText style={styles.mrS} numberOfLines={1}>
                    {r.sub}
                  </PText>
                </View>
                <PText style={styles.mrChev}>›</PText>
              </Pressable>
            ))}
          </View>
        ) : (
          <PText style={styles.mgEmpty}>{`참여 중인 ${meetLabel}가 없어요.`}</PText>
        )}

        {badges.length > 0 && (
          <>
            <H2 title="배지" />
            <BadgeGrid list={badges} iconSize={20} colorIndex={badgeColor} />
          </>
        )}
        <View style={styles.bad}>
          <Pressable onPress={() => setReport('report')} accessibilityRole="button" style={styles.badBtn}>
            <PfIcon.flag color="#9A93A6" />
            <PText style={styles.badT}>신고하기</PText>
          </Pressable>
          {LAUNCH.block ? (
            <Pressable onPress={() => setReport('block')} accessibilityRole="button" style={styles.badBtn}>
              <PfIcon.ban color="#9A93A6" />
              <PText style={styles.badT}>차단하기</PText>
            </Pressable>
          ) : null}
        </View>
      </AccountPage>

      <FollowSheet name={list ? name : null} code={p.code} counts={{ following: p.following, followers: p.followers }} tab={list ?? 'fer'} onTab={setList} onClose={() => setList(null)} onOpen={openOther} />
      <Sheet open={recAll} onClose={() => setRecAll(false)} title={`추천 멤버 ${recs.length}명`} label="추천 멤버">
        <PText style={styles.ds}>내가 팔로우하는 멤버가 팔로우하는 사람이에요</PText>
        {recs.length ? (
          recs.map((r, i) => (
            <View key={r.code} style={i > 0 && styles.line}>
              <FollowRow r={{ ...r, branch: r.why.replace('\n', ' ') }} onOpen={openOther} />
            </View>
          ))
        ) : (
          <PText style={styles.empty}>추천할 멤버가 없어요.</PText>
        )}
      </Sheet>
      {report && (
        <ReportSheet
          open
          start={report}
          onClose={() => setReport(null)}
          target={{ kind: 'member', name }}
          onBlocked={() => {
            setReport(null);
            onLeave();
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 12, gap: 10 },
  id: { gap: 8, marginTop: 6, marginBottom: 8 },
  // 팔로워 목록 시트(my-sheets FollowSheet)와 같은 밑줄 탭
  mTabs: { flexDirection: 'row', gap: 18, borderBottomWidth: 1.5, borderColor: Colors.line },
  mTab: { paddingTop: 4, paddingBottom: 9, marginBottom: -1.5, borderBottomWidth: 3, borderColor: 'transparent' },
  mTabOn: { borderColor: Colors.ink },
  mTabT: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20, color: Colors.inkSub },
  mTabTOn: { color: Colors.ink },
  mTabN: { fontFamily: Font.body800, fontSize: 12, color: Colors.inkSub },
  mgBox: { paddingHorizontal: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white },
  mr: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingVertical: 10 },
  mrPressed: { opacity: 0.6 },
  mrTx: { flex: 1, minWidth: 0 },
  mrTitleRow: { flexDirection: 'row', alignItems: 'center' },
  mrT: { flexShrink: 1, fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  mrS: { marginTop: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  mrChev: { fontFamily: Font.body900, fontSize: 18, lineHeight: 22, color: Colors.inkSub },
  mgEmpty: { paddingVertical: 14, textAlign: 'center', fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20, color: Colors.inkSub },
  name: { fontFamily: Font.display, fontSize: 22, lineHeight: 26 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', rowGap: 4 },
  runS: { marginTop: -4, fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  idS: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  bio: { fontFamily: Font.body600, fontSize: 14, lineHeight: 21, color: Colors.ink },
  cnt: { flexDirection: 'row', paddingVertical: 6 },
  cntC: { flex: 1, alignItems: 'center' },
  cntN: { fontFamily: Font.display, fontSize: 19, lineHeight: 23 },
  cntS: { marginTop: 3, fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  mut: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avs: { flexDirection: 'row' },
  avOver: { marginLeft: -8 },
  mutT: { flex: 1, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  fbtn: { height: 50, borderRadius: 25, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  fbtnOn: { backgroundColor: Colors.white },
  fbtnT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  fbtnTOn: { color: Colors.purple },
  h2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  h2T: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19, color: Colors.inkSub },
  h2Big: { color: Colors.ink, fontSize: 15.5, lineHeight: 21 },
  h2B: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  link: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.purple, paddingVertical: 6 },
  recWrap: { marginHorizontal: -18 },
  rec: { gap: 10, paddingHorizontal: 18, paddingTop: 2, paddingBottom: 8 },
  rc: { width: 146, paddingTop: 16, paddingHorizontal: 10, paddingBottom: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 20, backgroundColor: Colors.white, alignItems: 'center' },
  rcX: { position: 'absolute', right: 8, top: 4, zIndex: 2 },
  rcXT: { fontFamily: Font.body900, fontSize: 18, lineHeight: 24, color: '#9A93A6' },
  rcAv: { alignSelf: 'center' },
  rcB: { marginTop: 8, fontFamily: Font.body900, fontSize: 15.5, lineHeight: 21 },
  rcS: { minHeight: 32, marginTop: 2, fontFamily: Font.body700, fontSize: 11.5, lineHeight: 15.5, color: Colors.inkSub, textAlign: 'center' },
  rcFb: { width: 122, height: 38, marginTop: 8, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  rcFbT: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 18 },
  race: { height: 162, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: '#D9614C', overflow: 'hidden' },
  lane: { position: 'absolute', left: 0, right: 0, top: 79, height: 2, backgroundColor: 'rgba(255,255,255,0.85)' },
  laneNo: { position: 'absolute', left: 9, fontFamily: Font.display, fontSize: 13, lineHeight: 17, color: Colors.white },
  start: { position: 'absolute', left: 28, top: 0, bottom: 0, width: 3, backgroundColor: Colors.white },
  fin: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 20, borderLeftWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, overflow: 'hidden' },
  rn: { position: 'absolute', width: 64, height: 46 },
  rnChar: { position: 'absolute', left: 0, bottom: 0 },
  rTag: { position: 'absolute', backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink, borderRadius: 9, paddingVertical: 2, paddingHorizontal: 7 },
  rTagT: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 15 },
  tip: { marginTop: -4, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  tipB: { fontFamily: Font.body800, fontSize: 12.5, color: Colors.purple },
  st: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stC: { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white },
  stTx: { flex: 1 },
  stB: { fontFamily: Font.display, fontSize: 16, lineHeight: 18 },
  // 언어 3개 이상이면 한 단계 작게 (카드가 너무 길어지지 않게)
  stBSm: { fontSize: 14, lineHeight: 17 },
  lvRows: { flexDirection: 'row', gap: 6 },
  stS: { marginTop: 3, fontFamily: Font.body800, fontSize: 11, lineHeight: 15, color: Colors.inkSub },
  bad: { flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 10 },
  badBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  badT: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19, color: '#9A93A6' },
  ds: { fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.inkSub },
  empty: { textAlign: 'center', paddingVertical: 30, fontFamily: Font.body700, fontSize: 14, color: Colors.inkSub },
  line: { borderTopWidth: 1.5, borderColor: Colors.line },
});
