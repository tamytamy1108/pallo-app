import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { Box, Icon, Lift } from '@/components/account/parts';
import { CHECK_PATH, LineIcon } from '@/components/home/icons';
import { SampleStudyCard } from '@/components/home/session-card';
import { SparkIcon } from '@/components/my/icons';
import { Button } from '@/components/ui/button';
import { PText } from '@/components/ui/text';
import { TopBar } from '@/components/ui/top-bar';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { PN_TAG_COLOR } from '@/data/account';
import { ATTEND_POINTS } from '@/data/home';
import { AV_RARE_C } from '@/data/my';

import { BODY, BODY_RATIO, HAND, OUTFIT, SAMPLE, SAMPLE_NAME, STAGE_BG, type Who } from './member-guide-samples';

/*
 * 멤버 가이드(./member-guide) 예시 화면 6장의 '원본' — 앱은 이걸 그리지 않고, 여기서 찍은 캡처(assets/tutorial/member-guide/*.webp)를 보여 줘요.
 * 예시를 그 자리에서 그리면 기기에 따라(안드로이드 APK · 아이폰) 빈 칸으로 남는 일이 되풀이돼서(2026-12-08 · 12-09),
 * 예시는 고정 샘플(Tammy · 서현 …)이라 그림 한 장으로 바꿨어요 (2026-12-09 사용자: 캡처를 올리자 · 화질은 그대로).
 * 실제 화면(홈 카드 · 같이 갈래요 시트 · 프로필 · 꾸미기 · 노트 · 내 스터디)이 바뀌면 여기를 같이 고치고 다시 찍어요:
 *   Storybook(Tutorial/MemberGuideSamples) 을 띄운 뒤 `node scripts/capture-member-guide.mjs`
 */

/** 캡처 한 장의 크기 (pt) — 폭 390 폰에서 예시 칸 안쪽(테두리 2 · 여백 16 뺀) 크기. 4배로 찍어요 */
export const SHOT_W = 274;
export const SHOT_H = 300;

/* ───────── 예시 화면 (가짜 데이터 · 누를 수 없어요) ───────── */

function Label({ children }: { children: string }) {
  return <PText style={styles.mLabel}>{children}</PText>;
}

/**
 * 1 · 홈 출석 카드 — 실제 홈 카드(components/home/session-card SampleStudyCard)를 그대로 그려서 칸 폭에 맞게 줄여요 + 출석 알림.
 * 홈 카드는 화면 폭(양옆 16)으로 그려지는 크기라, 그 폭으로 그린 뒤 비율대로 작게 보여요.
 */
function AttendMock({ w }: { w: number }) {
  return (
    <View style={styles.mFill}>
      <Label>홈 · 오늘 스터디</Label>
      <Scaled w={w}>
        <SampleStudyCard name={SAMPLE.study.name} left={SAMPLE.study.left} date={SAMPLE.study.date} />
      </Scaled>
      {/* 출석하면 뜨는 '출석 완료!' 의 보상 줄 (components/home/attend-sheet DoneView 와 같은 모양) */}
      <View style={styles.doneBox}>
        <PText style={styles.doneTitle}>출석 완료!</PText>
        <View style={styles.reward}>
          <PText style={styles.rewardText}>
            출석 포인트 <PText style={styles.rewardNum}>{`+${ATTEND_POINTS}P`}</PText>
          </PText>
          <View style={styles.rewardLine} />
          <PText style={styles.rewardText}>
            이번 주 <PText style={styles.rewardNum}>1</PText>번째 출석
          </PText>
        </View>
      </View>
    </View>
  );
}

/**
 * 실제 화면 크기(화면 폭 − 32)로 그린 뒤 칸 폭에 맞게 줄여 보여 줘요 — 예시가 실제 화면과 같은 비율 · 같은 글자로 보이게.
 * 첫 그림부터 칸 폭에 맞춘 크기로 보여요. 잰 높이(h)는 '남은 높이보다 길면 조금 더 줄이기'에만 써요 —
 * 전에는 잴 때까지 높이 0 인 상자(overflow hidden)에 숨겨 두고 잰 뒤 다시 그려 열었는데, 안드로이드 APK 에선 그 상자가 열리지 않아
 * 이 틀을 쓰는 예시(1 · 2 · 3 · 5장)가 빈 칸으로 남았어요 (2026-12-08). 이제 다시 그리기가 늦거나 빠져도 예시는 보여요.
 */
function Scaled({ w, full = false, children }: { w: number; full?: boolean; children: ReactNode }) {
  const { width } = useWindowDimensions();
  // full: 화면 끝까지 차는 시트 · 페이지 · 아니면 양옆 16 여백 안 카드
  const realW = Math.min(width, 480) - (full ? 0 : 32);
  const [h, setH] = useState(0);
  const [room, setRoom] = useState(0);
  // 칸 폭에 맞추되, 남은 높이(room)보다 길면 높이에 맞춰 조금 더 줄여요 — 예시 화면 칸 높이가 장마다 같게
  const k = Math.min(w / realW, h && room ? room / h : w / realW);
  return (
    <View style={styles.scaledRoom} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
      {/* 실제 폭으로 칸 가운데에 두고(양옆으로 넘쳐요) 위 가운데를 기준으로 줄여요 — 줄인 모습은 칸 위쪽 가운데 */}
      <View style={[styles.scaledReal, { width: realW, transform: [{ scale: k }] }]} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </View>
  );
}

/** 고르기 네모 (invite-sheet Check 와 같아요: 잉크 테두리 · 고르면 노랑 + 체크) */
function Check({ on }: { on: boolean }) {
  return <View style={[styles.box, on && styles.boxOn]}>{on ? <LineIcon d={CHECK_PATH} size={14} width={3.2} /> : null}</View>;
}

/** 2 · '함께 가자고 할까요?' 시트 — 사전 출석하면 뜨는 실제 시트(components/home/invite-sheet)와 같은 모양 */
function InviteMock({ w }: { w: number }) {
  const rows = SAMPLE.invitees;
  const picked = rows.filter((r) => r.on).length;
  return (
    <View style={styles.mFill}>
      <Label>사전 출석체크 뒤</Label>
      <Scaled w={w} full>
        <View style={styles.isheet}>
          <View style={styles.igrab} />
          <View style={styles.ibody}>
            <PText variant="title">함께 가자고 할까요?</PText>
            <PText style={styles.isub} color={Colors.inkSub}>
              {`${SAMPLE.study.name} 세션에 간다고 팔로우한 멤버에게 알려요.`}
            </PText>
            <View style={styles.icard}>
              <View style={styles.iall}>
                <Check on={false} />
                <PText style={styles.iallT}>모두 선택</PText>
                <PText style={styles.icount} color={Colors.inkSub}>
                  {`${picked}/${rows.length}`}
                </PText>
              </View>
              {rows.map((r) => (
                <View key={r.name} style={styles.irow}>
                  <Face who={r.name} size={38} />
                  <View style={styles.flex}>
                    <PText style={styles.iname}>{r.name}</PText>
                    <PText style={styles.ibranch} color={Colors.inkSub}>
                      {SAMPLE.branch}
                    </PText>
                  </View>
                  <Check on={r.on} />
                </View>
              ))}
            </View>
          </View>
          <View style={styles.ifoot}>
            <View style={styles.flex}>
              <Button label="다음에" variant="secondary" wide onPress={() => undefined} />
            </View>
            <View style={styles.flex}>
              <Button label={`${picked}명에게 보내기`} wide onPress={() => undefined} />
            </View>
          </View>
        </View>
      </Scaled>
    </View>
  );
}

/** 3 · 팔로우한 멤버 프로필의 누적 포인트 달리기 (profile-sheet Race 그대로) */
function RaceMock({ w }: { w: number }) {
  const { width } = useWindowDimensions();
  const realW = Math.min(width, 480) - 32;
  const { rival, rivalMeta, theirs, mine } = SAMPLE.race;
  return (
    <View style={styles.mFill}>
      <Label>{`${rival}님 프로필`}</Label>
      {/* 실제 프로필 화면(components/my/profile-sheet) 이름 아래부터: 이름 · 언어 · 지점 · 가입 연도 · [팔로잉] · 누적 포인트 달리기 */}
      <Scaled w={w}>
        <View style={styles.pf}>
          <PText style={styles.pfName}>{rival}</PText>
          <PText style={styles.pfS}>{rivalMeta}</PText>
          <Lift radius={25} dx={3} dy={3}>
            <View style={styles.pfBtn}>
              <LineIcon d={CHECK_PATH} size={16} width={3} color={Colors.purple} />
              <PText style={styles.pfBtnT}>팔로잉</PText>
            </View>
          </Lift>
          <View style={styles.pfH2}>
            <PText style={styles.pfH2T}>누적 포인트 달리기</PText>
            <PText style={styles.pfH2B}>{`${mine - theirs}P 차이`}</PText>
          </View>
          <SampleRace rival={rival} theirs={theirs} mine={mine} width={realW} />
          <PText style={styles.pfTip}>{`내가 ${mine - theirs}P 앞서 있어요 · 오늘도 이어 가요`}</PText>
        </View>
      </Scaled>
    </View>
  );
}

/** 4 · 꾸미기 무대 + 아이템 값 */
function DressMock({ w }: { w: number }) {
  const items = SAMPLE.shop;
  return (
    <View style={styles.mFill}>
      <View style={styles.dressHead}>
        <Label>마이 › 꾸미기</Label>
        {/* 꾸미기 화면 위 줄 오른쪽 스파크 칸과 같은 모양 */}
        <View style={styles.sparkRow}>
          <SparkIcon />
          <PText style={styles.sparkT}>{`${SAMPLE.sparks} 스파크`}</PText>
        </View>
      </View>
      <View style={[styles.stage, { height: Math.min(w * 0.54, 150) }]}>
        <Image cachePolicy="memory-disk" source={STAGE_BG} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <Dressed who="Tammy" width={w * 0.44} flag style={styles.stageBody} />
        <View style={styles.stageName}>
          <PText style={styles.stageNameT}>{SAMPLE_NAME}</PText>
        </View>
      </View>
      <View style={styles.shop}>
        {items.map(([name, price, rare, art], i) => (
          <View key={name} style={[styles.item, i === 0 && styles.itemOn]}>
            <Image cachePolicy="memory-disk" source={art} style={styles.itemArt} contentFit="contain" accessible={false} />
            <PText style={styles.itemN} numberOfLines={1}>
              {name}
            </PText>
            {/* 꾸미기 타일과 같이: 등급 · 값 (등급 색) */}
            <PText style={[styles.itemP, { color: AV_RARE_C[rare] }]} numberOfLines={1}>{`${rare} · ${price} 스파크`}</PText>
          </View>
        ))}
      </View>
    </View>
  );
}

/** 5 · 받은 PRO'S NOTE 한 장 — 실제 노트 화면(app/(app)/me/notes/[id])을 그대로: 제목 줄 · 날짜 · 항목 카드 · 아래 줄 [고마워요] [감사 인사 보내기] · 내용은 앱 예시 노트(data/account) */
function NoteMock({ w }: { w: number }) {
  const { items } = SAMPLE.note;
  return (
    <View style={styles.mFill}>
      <Scaled w={w} full>
        <View style={styles.pg}>
          <TopBar title={SAMPLE.note.title} />
          <View style={styles.nBody}>
            <View style={styles.dh}>
              <PText style={styles.dhB}>{SAMPLE.note.date}</PText>
              <PText style={styles.dhS}>{SAMPLE.note.meta}</PText>
            </View>
            {items.map((it, i) => (
              <Box key={it.title} style={styles.nit}>
                <View style={styles.nno}>
                  <PText style={styles.nnoT}>{i + 1}</PText>
                </View>
                <View style={styles.nitB}>
                  <PText style={[styles.nTag, { color: PN_TAG_COLOR[it.tag] }]}>{it.tag}</PText>
                  <PText style={styles.nTitle}>{it.title}</PText>
                  <PText style={styles.nP}>{it.body}</PText>
                  <View style={styles.nul}>
                    {it.ex.map((e) => (
                      <PText key={e} style={styles.nli}>
                        {e}
                      </PText>
                    ))}
                  </View>
                </View>
                <View style={[styles.nmk, it.saved && styles.nmkOn]}>
                  <Icon name="save" size={18} color={it.saved ? Colors.white : Colors.inkSub} />
                </View>
              </Box>
            ))}
          </View>
          {/* 아래 고정 줄 (account/parts Bar 와 같은 모양) */}
          <View style={styles.nbar}>
            <View style={styles.ntyWrap}>
              <Lift radius={30}>
                <View style={styles.nty}>
                  <Icon name="heart" size={18} color={Colors.ink} fill="none" />
                  <PText style={styles.ntyT}>고마워요</PText>
                </View>
              </Lift>
            </View>
            <View style={styles.flex}>
              <Button label="감사 인사 보내기" wide onPress={() => undefined} />
            </View>
          </View>
        </View>
      </Scaled>
    </View>
  );
}

/** 6 · 마이 › 내 스터디 카드의 [연기 · 팀 · 지점 변경] */
function TeamMock() {
  return (
    <View style={styles.mFill}>
      <Label>마이 › 내 스터디</Label>
      <View style={styles.study}>
        <View style={styles.studyTop}>
          <View style={styles.studyProf}>
            {/* 내 스터디 카드처럼 동그란 얼굴 (components/account/my-study-card Profile · MemberFace) */}
            <Face who="Tammy" size={72} />
            <PText style={styles.mName}>{SAMPLE_NAME}</PText>
          </View>
          <View style={styles.flex}>
            <PText style={styles.plan}>{SAMPLE.team.plan}</PText>
            <Kv k="연기 · 변경" v={SAMPLE.team.changes} />
            <Kv k="팀" v={SAMPLE.team.team} />
          </View>
        </View>
        {/* 팀 시간표 — 내 스터디 카드(components/account/my-study-card Timeline)와 같은 줄: 언어 점 · 시각 · 요일 · 팀 · 지점 */}
        <View style={styles.tl}>
          <View style={styles.tlRow}>
            <View style={styles.tlDot} />
            <View style={styles.tlTm}>
              <PText style={styles.tlTime}>{SAMPLE.study.time}</PText>
              <PText style={styles.tlSub}>{SAMPLE.study.days}</PText>
            </View>
            <View style={styles.flex}>
              <PText style={styles.tlTeam}>{SAMPLE.study.name}</PText>
              <PText style={styles.tlSub}>{SAMPLE.branch}</PText>
            </View>
          </View>
        </View>
        <View style={styles.changeRing}>
          <View style={styles.change}>
            <PText style={styles.changeT}>연기 · 팀 · 지점 변경</PText>
          </View>
        </View>
      </View>
    </View>
  );
}

/** 동그란 얼굴 — 몸 그림을 크게 넣어 눈 쪽만 보여요 (얼굴 동그라미는 잘라 보이는 게 맞아요) */
function Face({ who, size }: { who: Who; size: number }) {
  // 실제 프사(components/character/avatar DrawnFace)와 같은 자리: 크림 바탕 · 캐릭터 폭 1.16배 · 왼쪽 −8% · 아래로 22%
  const inner = size - 4;
  return (
    <View style={[styles.face, { width: size, height: size, borderRadius: size / 2 }]}>
      <Dressed who={who} width={inner * 1.16} style={{ position: 'absolute', left: -inner * 0.08, top: inner * 0.22 }} />
    </View>
  );
}

/**
 * 옷 입은 팔로로 — 상자 크기는 몸 그림(너비 × 비율)이고, 모자 · 깃발은 상자 위 · 옆으로 나가요 (자리를 둘 때 HAT_RISE 만큼 위를 비워요).
 */
function Dressed({ who, width, flag = false, style }: { who: Who; width: number; flag?: boolean; style?: object }) {
  const h = width * BODY_RATIO;
  const layers = flag ? [...OUTFIT[who], HAND] : OUTFIT[who];
  return (
    <View style={[{ width, height: h }, style]} pointerEvents="none">
      <Image cachePolicy="memory-disk" source={BODY[who]} style={{ position: 'absolute', left: 0, top: 0, width, height: h }} contentFit="contain" accessible={false} />
      {layers.map((l, i) => (
        <Image
          key={i}
          source={l.src}
          style={{ position: 'absolute', left: l.r[0] * width, top: l.r[1] * h, width: l.r[2] * width, height: l.r[3] * h }}
          contentFit="fill"
          accessible={false}
        />
      ))}
    </View>
  );
}

/**
 * 누적 포인트 달리기 예시 — 마이 프로필 시트(components/my/profile-sheet Race)와 같은 트랙 · 같은 자리 계산.
 * 달리는 팔로로만 앱에 들어 있는 그림으로 (Race 는 서버 꾸미기 그림을 써요).
 */
function SampleRace({ rival, theirs, mine, width }: { rival: Who; theirs: number; mine: number; width: number }) {
  const mx = Math.max(theirs, mine, 1) * 1.15;
  const rr = (v: number) => Math.max(0, Math.min(1, v / mx));
  const inner = width - 4;
  const at = (r: number) => 32 + (inner - 32 - 24 - 64) * r;
  const lane = (who: Who, v: number, top: number, label: string) => {
    const r = rr(v);
    return (
      <>
        <Dressed who={who} width={64} style={[styles.runner, { left: at(r), top: top + 6 }]} />
        <View style={[styles.rTag, { top: top + 12 }, r > 0.55 ? { right: inner - at(r) + 4 } : { left: at(r) + 68 }]}>
          <PText style={styles.rTagT}>{label}</PText>
        </View>
      </>
    );
  };
  return (
    <View style={[styles.race, { width }]}>
      <View style={styles.lane} />
      <PText style={[styles.laneNo, { top: 32 }]}>1</PText>
      <PText style={[styles.laneNo, { top: 112 }]}>2</PText>
      <View style={styles.start} />
      <View style={styles.fin}>
        <Svg width={18} height={158}>
          {Array.from({ length: 27 * 3 }, (_, i) => {
            const row = Math.floor(i / 3);
            const col = i % 3;
            return (row + col) % 2 ? null : <Rect key={i} x={col * 6} y={row * 6} width={6} height={6} fill={Colors.ink} />;
          })}
        </Svg>
      </View>
      {lane(rival, theirs, 24, `${rival} ${theirs}P`)}
      {lane(SAMPLE_NAME, mine, 104, `나 ${mine}P`)}
    </View>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kv}>
      <PText style={styles.kvK}>{k}</PText>
      <PText style={styles.kvV}>{v}</PText>
    </View>
  );
}

/** 장 이름 → 예시 화면 (Storybook 에서 찍을 때만 써요) */
export const SAMPLE_MOCKS = {
  attend: AttendMock,
  invite: InviteMock,
  race: RaceMock,
  dress: DressMock,
  note: NoteMock,
  team: TeamMock,
} as const satisfies Record<string, (p: { w: number }) => ReactNode>;

/** 예시 화면 장 이름 (member-guide SLIDES · 캡처 그림 파일 이름) */
export type SampleKey = keyof typeof SAMPLE_MOCKS;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // 예시 화면 공통
  mFill: { flex: 1, gap: 10 },
  // 남은 높이를 다 쓰고, 예시 조각은 그 위쪽에
  scaledRoom: { flex: 1, minHeight: 0, overflow: 'hidden' },
  scaledReal: { alignSelf: 'center', transformOrigin: 'center top' },
  mLabel: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16, color: Colors.inkSub },
  mName: { fontFamily: Font.body900, fontSize: 14, lineHeight: 19, color: Colors.ink },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: Colors.yellow },


  // 2 같이 갈래요

  // 3 달리기
  race: { height: 162, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: '#D9614C', overflow: 'hidden' },
  lane: { position: 'absolute', left: 0, right: 0, top: 79, height: 2, backgroundColor: 'rgba(255,255,255,0.85)' },
  laneNo: { position: 'absolute', left: 9, fontFamily: Font.display, fontSize: 13, lineHeight: 17, color: Colors.white },
  start: { position: 'absolute', left: 28, top: 0, bottom: 0, width: 3, backgroundColor: Colors.white },
  fin: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 20, borderLeftWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, overflow: 'hidden' },
  runner: { position: 'absolute' },
  rTag: { position: 'absolute', backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink, borderRadius: 9, paddingVertical: 2, paddingHorizontal: 7 },
  rTagT: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 15, color: Colors.ink },

  // 4 꾸미기
  stage: { borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  stageBody: { marginBottom: 12, marginRight: 14 },
  itemArt: { width: 40, height: 30, marginBottom: 2 },
  face: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.cream, overflow: 'hidden' },
  dressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sparkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sparkT: { fontFamily: Font.display, fontSize: 12, lineHeight: 16, color: Colors.ink },
  doneBox: { alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 16, borderWidth: 2, borderColor: Colors.line, backgroundColor: Colors.cream },
  doneTitle: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, color: Colors.ink },
  reward: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rewardText: { paddingHorizontal: 10, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.ink },
  rewardNum: { fontFamily: Font.display, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  rewardLine: { width: 2, alignSelf: 'stretch', backgroundColor: Colors.line },
  stageName: { position: 'absolute', top: 8, left: 8, height: 22, paddingHorizontal: 8, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  stageNameT: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 14, color: Colors.ink },
  shop: { flexDirection: 'row', gap: 6 },
  item: { flex: 1, minWidth: 0, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 14, borderWidth: 2, borderColor: Colors.line, backgroundColor: Colors.white, alignItems: 'center', gap: 2 },
  itemOn: { borderWidth: 2.5, borderColor: Colors.purple, backgroundColor: Colors.lavender },
  itemN: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.ink },
  itemP: { fontFamily: Font.body800, fontSize: 10.5, lineHeight: 14, color: Colors.inkSub },

  // 5 노트

  // 2 같이 갈래요 시트 (invite-sheet 와 같은 값)
  isheet: { backgroundColor: Colors.cream, borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  igrab: { alignSelf: 'center', marginTop: 12, width: 44, height: 5, borderRadius: 3, backgroundColor: '#CFC6B4' },
  ibody: { gap: 14, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14 },
  isub: { marginTop: -4, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20 },
  icard: { borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, paddingHorizontal: 12 },
  iall: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderBottomWidth: 1.5, borderColor: Colors.line },
  iallT: { flex: 1, fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  icount: { fontFamily: Font.display, fontSize: 11, lineHeight: 14 },
  irow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingVertical: 8 },
  iname: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  ibranch: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  ifoot: { flexDirection: 'row', gap: 10, paddingTop: 12, paddingBottom: 14, paddingHorizontal: 18, borderTopWidth: 1.5, borderColor: Colors.line },

  // 3 프로필 (profile-sheet 와 같은 값)
  pf: { gap: 8 },
  pfName: { fontFamily: Font.display, fontSize: 22, lineHeight: 26, color: Colors.ink },
  pfS: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: Colors.inkSub, marginBottom: 6 },
  pfBtn: { height: 50, borderRadius: 25, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pfBtnT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.purple },
  pfH2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  pfH2T: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19, color: Colors.inkSub },
  pfH2B: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.ink },
  pfTip: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  pg: { backgroundColor: Colors.cream, borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },

  // 5 노트 (notes/[id] 와 같은 값)
  nBody: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16, gap: 12 },
  dh: { gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
  dhB: { fontFamily: Font.display, fontSize: 22, lineHeight: 28, color: Colors.ink },
  dhS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
  nit: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, paddingLeft: 14, paddingRight: 12 },
  nno: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  nnoT: { fontFamily: Font.display, fontSize: 13, lineHeight: 16, color: Colors.white },
  nitB: { flex: 1, minWidth: 0, gap: 3 },
  nTag: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  nTitle: { fontFamily: Font.body900, fontSize: 16, lineHeight: 21.6, color: Colors.ink },
  nP: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 21, color: Colors.ink },
  nul: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 12, gap: 4, borderRadius: 12, backgroundColor: Colors.cream },
  nli: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19.6, color: Colors.ink },
  nmk: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  nmkOn: { backgroundColor: Colors.purple, borderColor: Colors.purple },
  nbar: { flexDirection: 'row', gap: 10, paddingTop: 12, paddingBottom: 18, paddingHorizontal: 16, backgroundColor: Colors.cream, borderTopWidth: 2, borderColor: Colors.ink },
  ntyWrap: { width: 136 },
  nty: { height: 60, borderRadius: 30, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ntyT: { fontFamily: Font.body900, fontSize: 17, lineHeight: 22, color: Colors.ink },

  // 6 팀 변경
  study: { flexGrow: 1, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, gap: 10 },
  studyTop: { flexDirection: 'row', gap: 14 },
  studyProf: { width: 84, alignItems: 'center', gap: 4 },
  plan: { fontFamily: Font.body900, fontSize: 17, lineHeight: 24, color: Colors.ink, marginBottom: 4 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderTopWidth: 1.5, borderColor: Colors.line },
  kvK: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  kvV: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.ink },
  tl: { paddingTop: 4, paddingLeft: 22, borderTopWidth: 1.5, borderColor: Colors.line },
  tlRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  tlDot: { position: 'absolute', left: -22, top: '50%', marginTop: -7, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.langEn },
  tlTm: { width: 62, gap: 2 },
  tlTime: { fontFamily: Font.display, fontSize: 14, lineHeight: 16, color: Colors.ink },
  tlSub: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  tlTeam: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, color: Colors.ink },
  changeRing: { marginTop: 2, padding: 3, borderRadius: 27, borderWidth: 2.5, borderColor: Colors.yellow },
  change: { height: 42, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  changeT: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20, color: Colors.ink },
});
