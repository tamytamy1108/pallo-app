import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiErrorMessage } from '@/api/errors';
import { useCommunityWriteForm, useWriteCommunityPost } from '@/api/use-community';
import { GrowInput } from '@/components/ui/grow-input';
import { FramedImage } from '@/components/ui/photo-frame';
import { PhotoReorderRow } from '@/components/ui/photo-reorder-row';
import { Pressable } from '@/components/ui/pressable';
import { LgIcon } from '@/components/lounge/icons';
import { LgButton } from '@/components/lounge/lg-button';
import { RouteSheetScreen, useRouteSheet } from '@/components/lounge/route-sheet';
import { Pills } from '@/components/lounge/trip';
import { Sheet } from '@/components/ui/sheet';
import { useEdited, useLeaveGuard } from '@/components/ui/leave-guard';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { LG_PCAT } from '@/data/lounge';
import { getLounge, setLoungeTab } from '@/data/lounge-store';
import { clampPostRatio, plainFraming, type PhotoFraming } from '@/lib/photo-framing';
import { useMe } from '@/state/me';
import { seeSparks } from '@/lib/see';
import { sparkNote } from '@/state/sparks';
import { talkSparkOf } from '@/lib/talk-spark';

/*
 * 글쓰기 2단계 (프로토타입 lgPostNew · lgPostStep1 · lgPostStep2).
 * ① 새 게시물: 앨범(한 번에 최대 10장) · 사진 찍기 → 인스타그램처럼 틀 가로는 칸 폭 그대로, 세로는 첫 장 비율 따라 (3:4 ~ 1.91:1 안으로 맞춤).
 *    여러 장이면 모든 장이 첫 장과 같은 틀 — 사진은 틀 가운데로 꽉 채워 보여요 (넘친 쪽은 잘려요).
 *    아래 줄에서 사진 바꾸기 · 꾹 눌러 끌어 순서 바꾸기(첫 장이 바뀌면 틀 비율도 새 첫 장 따라) · + · 사진 빼기.
 *    틀 비율은 글의 ratio 로 남아 피드 · 상세 · 저장함이 똑같이 그려요.
 *    TODO(고도화) 장마다 두 손가락 확대 · 한 손가락 이동으로 보일 곳 고르기 — 서버에 장마다 확대 · 위치(frames) 칸이 생기면
 *    미리 보기를 components/ui/photo-frame 의 PhotoFrame 으로 바꾸고 frames 를 함께 보내요 (그리는 쪽 FramedImage 는 이미 frames 를 받아요).
 * ② 글쓰기: 글 칸 → '어떤 글인가요?'. ‹ 로 돌아가도 사진 · 카테고리 · 글이 남아요.
 * 올리기: 사진을 한 장씩 `/uploads/images/community-post-image` 로 올린 뒤 `POST /community/posts` (api/use-community useWriteCommunityPost).
 *   가짜 서버는 예전처럼 기기 안 주소 그대로 예시 글에 붙여요. 사진은 다른 올리기 화면처럼 quality 0.8 로 줄여 올려요(긴 변 줄이기는 아직 안 해요).
 */
const MAX_N = 10;
/** 서버 한도 (ImageValidation 5MB) — 넘는 사진은 서버가 거절해요 */
const MAX_MB = 5;
const NO_BRANCH_TEXT = '이용 중인 멤버십이 있는 지점에서만 글을 올릴 수 있어요';

/** 고른 사진 — framing 은 늘 처음 모양(가운데 · 확대 없음)이고 원본 비율(framing.aspect)로 틀 비율을 정해요 */
type Draft = { uri: string; framing: PhotoFraming };

export default function ComposeScreen() {
  const me = useMe();
  const write = useWriteCommunityPost();
  // 올릴 지점: 내 활성 멤버십 지점만. 기본은 내 지점(같은 이름) → 없으면 첫 지점. 2곳 이상일 때만 고르는 칸이 보여요
  const form = useCommunityWriteForm(me.branch);
  const [branchCode, setBranchCode] = useState<string | null>(null);
  const pickedCode = branchCode ?? form.defaultBranchCode;
  const pickedName = form.branches.find((b) => b.code === pickedCode)?.name ?? me.branch;
  const { sheetProps, close } = useRouteSheet();
  const [step, setStep] = useState<1 | 2>(1);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [di, setDi] = useState(0);
  const [cat, setCat] = useState('일상');
  const [text, setText] = useState('');
  // 사진 · 글을 넣었으면 닫기 전에 한 번 물어요 (바깥 누르기 · 끌어내리기 · 안드로이드 뒤로 — ui/leave-guard)
  const guard = useLeaveGuard(useEdited([drafts, cat, text, branchCode]));

  const addAssets = (assets: ImagePicker.ImagePickerAsset[]) => {
    const room = MAX_N - drafts.length;
    const okAll = assets.filter((a) => !a.fileSize || a.fileSize <= MAX_MB * 1024 * 1024);
    const notes: string[] = [];
    if (okAll.length < assets.length) notes.push(`${assets.length - okAll.length}장은 빼고 넣었어요 (사진 파일 · ${MAX_MB}MB 이하만)`);
    if (okAll.length > room) notes.push(`최대 ${MAX_N}장까지라 ${okAll.length - room}장은 빼고 넣었어요`);
    const got = okAll.slice(0, Math.max(0, room)).map((a): Draft => ({ uri: a.uri, framing: plainFraming(a.width, a.height) }));
    if (!got.length) return showToast(notes[0] ?? `사진은 ${MAX_N}장까지 넣을 수 있어요`);
    // 새로 넣은 첫 장을 바로 크게 보여 줘요
    setDi(drafts.length);
    setDrafts([...drafts, ...got]);
    if (notes.length) showToast(notes.join(' · '));
  };
  const pickAlbum = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_N - drafts.length,
      quality: 0.8,
    });
    if (!res.canceled) addAssets(res.assets);
  };
  const pickCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return showToast('카메라를 쓸 수 있게 허용해 주세요');
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!res.canceled) addAssets(res.assets);
  };
  const removeCur = () => {
    const L = drafts.filter((_, k) => k !== di);
    setDrafts(L);
    setDi(Math.min(di, Math.max(0, L.length - 1)));
  };
  // 틀 비율 = 첫 장 원본 비율 (한계 밖이면 한계로)
  const r = clampPostRatio(drafts[0]?.framing.aspect);
  // 순서를 바꿔도 지금 보던 사진은 그대로 골라져 있어요
  const reorder = (next: Draft[]) => {
    const now = drafts[di];
    setDrafts(next);
    if (now) setDi(Math.max(0, next.indexOf(now)));
  };

  const post = () => {
    if (write.isPending) return;
    const t = text.trim();
    if (!drafts.length) {
      setStep(1);
      return showWarnToast('사진을 1장 이상 골라 주세요');
    }
    if (!t) return showWarnToast('내용을 적어 주세요');
    if (form.branchesPending) return showToast('지점 정보를 불러오는 중이에요 · 잠시 뒤 다시 눌러 주세요');
    if (form.branchesError) {
      form.refetchBranches();
      return showToast('지점 정보를 못 불러왔어요 · 다시 불러오는 중이에요');
    }
    if (form.noBranch || !pickedCode) return showWarnToast(NO_BRANCH_TEXT);
    const pc = LG_PCAT.find((x) => x[1] === cat) ?? LG_PCAT[0];
    write.mutate(
      { cat: pc[0], text: t, photos: drafts, ratio: r, branchCode: pickedCode, who: me.name },
      {
        onSuccess: () => {
          // 올린 글이 안 보이는 탭이면 커뮤니티로
          const tab = getLounge().tab;
          if (tab !== 'all' && tab !== 'com') setLoungeTab('com');
          close();
          // 이달의 소통: 가짜 서버만 앱 장부로 — 실서버는 서버가 커밋 뒤 주고 알림(푸시 SPARK)으로 알려요 (2026-12-07)
          const got = talkSparkOf();
          showToast('커뮤니티에 올렸어요' + sparkNote(got), seeSparks(got));
        },
        onError: (e: unknown) => showToast(apiErrorMessage(e)),
      },
    );
  };

  const cur = drafts[di];
  return (
    <>
      <RouteSheetScreen />
      <Sheet
        {...sheetProps}
        beforeClose={() => guard.hold(sheetProps.onClose)}
        title={step === 1 ? '새 게시물' : undefined}
        label={step === 1 ? '새 게시물 · 사진' : '새 게시물 · 글쓰기'}
        scrollKey={step}
        footer={
          step === 1 ? (
            // 사진이 꼭 있어야 올려요 — 고르기 전엔 아래 버튼이 없고, 고르면 '다음'이 나와요
            drafts.length ? <LgButton label="다음" wide height={52} fontSize={15.5} onPress={() => setStep(2)} /> : undefined
          ) : (
            <LgButton label={write.isPending ? '올리는 중…' : '올리기'} wide height={52} fontSize={15.5} disabled={write.isPending || form.noBranch} onPress={post} />
          )
        }>
        {step === 1 ? (
          cur ? (
            <View>
              <PreviewFrame key={cur.uri} d={cur} r={r} onRemove={removeCur} />
              {/* 아래 사진 줄: 누르면 그 사진 크게 보기 · 꾹 눌러 끌면 순서 바꾸기 (첫 장이 게시물 첫 사진) */}
              <PhotoReorderRow
                items={drafts}
                keyOf={(d) => d.uri}
                itemWidth={58 * r}
                itemHeight={58}
                onReorder={reorder}
                contentContainerStyle={styles.strip}
                renderItem={(d, i, a11y) => (
                  <Pressable
                    onPress={() => setDi(i)}
                    accessibilityRole="button"
                    accessibilityLabel={`${i + 1}번째 사진 보기`}
                    accessibilityState={{ selected: i === di }}
                    {...a11y}
                    style={[styles.sth, { width: 58 * r }, i === di && styles.sthOn]}>
                    <FramedImage uri={d.uri} framing={d.framing} />
                    <PText style={styles.sthNo}>{i + 1}</PText>
                  </Pressable>
                )}
                trailing={
                  <>
                    {drafts.length < MAX_N ? (
                      <Pressable onPress={pickAlbum} accessibilityRole="button" accessibilityLabel="사진 더 넣기" style={[styles.sth, styles.sthAdd, { width: 58 * r }]}>
                        <LgIcon name="plus" size={20} sw={2.8} />
                      </Pressable>
                    ) : null}
                    <PText style={styles.stn}>
                      {drafts.length}/{MAX_N}
                    </PText>
                  </>
                }
              />
            </View>
          ) : (
            <View style={styles.photos}>
              <Pressable onPress={pickAlbum} accessibilityRole="button" style={({ pressed }) => [styles.photo, pressed && { transform: [{ scale: 0.97 }] }]}>
                <LgIcon name="image" size={26} />
                <PText style={styles.photoText}>앨범에서 고르기</PText>
              </Pressable>
              <Pressable onPress={pickCamera} accessibilityRole="button" style={({ pressed }) => [styles.photo, pressed && { transform: [{ scale: 0.97 }] }]}>
                <LgIcon name="cam" size={26} />
                <PText style={styles.photoText}>사진 찍기</PText>
              </Pressable>
            </View>
          )
        ) : (
          <>
            <View style={styles.shd}>
              <Pressable onPress={() => setStep(1)} accessibilityRole="button" accessibilityLabel="사진 다시 고르기" style={styles.ib}>
                <LgIcon name="back" size={22} sw={2.6} />
              </Pressable>
              <PText variant="title" accessibilityRole="header">
                글쓰기
              </PText>
            </View>
            {drafts.length ? (
              <View style={styles.pthumb}>
                <View>
                  <View style={[styles.pthumbImg, { aspectRatio: r }]}>
                    <FramedImage uri={drafts[0].uri} framing={drafts[0].framing} />
                  </View>
                  {drafts.length > 1 ? (
                    <View style={styles.pthumbN}>
                      <PText style={styles.pthumbNText}>{drafts.length}</PText>
                    </View>
                  ) : null}
                </View>
                <PText style={styles.pthumbText}>
                  {drafts.length > 1 ? `사진 ${drafts.length}장 · ` : ''}
                  {form.noBranch ? NO_BRANCH_TEXT : `${pickedName} 이름으로 커뮤니티 탭에 보여요`}
                </PText>
              </View>
            ) : (
              <PText style={styles.ds}>{form.noBranch ? NO_BRANCH_TEXT : `${pickedName} 이름으로 커뮤니티 탭에 보여요.`}</PText>
            )}
            <GrowInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder="예) 오늘 세션에서 배운 표현, 카페에서 바로 써 봤어요!"
              placeholderTextColor="#8C8597"
              style={styles.ta}
              accessibilityLabel="글 내용"
            />
            {form.pickBranch ? (
              <View style={styles.fl}>
                <PText style={styles.lb}>어느 지점에 올릴까요?</PText>
                <Pills opts={form.branches.map((b) => b.name)} on={[pickedName]} onPick={(n) => setBranchCode(form.branches.find((b) => b.name === n)?.code ?? null)} />
              </View>
            ) : null}
            <View style={styles.fl}>
              <PText style={styles.lb}>어떤 글인가요?</PText>
              <Pills opts={LG_PCAT.map((x) => x[1])} on={[cat]} onPick={setCat} />
            </View>
          </>
        )}
      </Sheet>
      {guard.dialog}
    </>
  );
}

/**
 * 세로로 긴 사진: 시트는 이미 화면 위 끝(바깥 눌러 닫을 자리 72)까지 커져 있어서, 틀이 폭 그대로면 시트 안을 위아래로 스크롤해야 했어요.
 * 사진 맞추기 화면이 스크롤 없이 한눈에 들어오게 — 틀 높이를 남는 높이까지로 줄이고 (비율 그대로 · 가운데) 폭을 그만큼 좁혀요 (2026-12-04).
 * CHROME = 시트 손잡이 · 제목 · 아래 사진 줄 · 안내 줄 · 다음 버튼 칸 높이를 더한 값.
 */
const CHROME = 330;
function usePreviewFit(r: number) {
  const { height: winH, width: winW } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const maxH = winH - insets.top - 72 - insets.bottom - CHROME;
  const full = winW - 36;
  if (maxH <= 0 || full / r <= maxH) return null;
  return { width: Math.max(160, maxH * r), alignSelf: 'center' as const };
}

/**
 * 올릴 사진 미리 보기 틀 (게시물 틀 비율 r = 첫 장 비율, 3:4 ~ 1.91:1) — 틀 가운데로 꽉 채워 보여요.
 * 피드 카드 사진 칸과 같은 모양 — 가로는 칸 폭 그대로(넘치지 않아요), 세로는 폭 / r. 사진이 틀보다 길면 넘친 쪽이 잘려 보여요.
 */
function PreviewFrame({ d, r, onRemove }: { d: Draft; r: number; onRemove: () => void }) {
    const fit = usePreviewFit(r);

    return (
    <View style={[styles.prev, { aspectRatio: r }, fit]}>
      <FramedImage uri={d.uri} framing={d.framing} accessibilityLabel="올릴 사진 미리 보기" />
      <LgButton label="사진 빼기" tone="white" height={34} fontSize={12.5} onPress={onRemove} style={styles.unimg} />
    </View>
  );
}

const styles = StyleSheet.create({
  photos: { flexDirection: 'row', gap: 10 },
  photo: {
    flex: 1,
    height: 96,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.ink,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  // 피드 카드 사진 칸(post-card styles.pic)과 같은 테두리 · 모서리 — 미리 보기 = 올린 모양
  prev: {
    width: '100%',
    borderWidth: 2,
    borderColor: Colors.ink,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: Colors.ink,
  },
  unimg: { position: 'absolute', right: 10, bottom: 10 },
  strip: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 12,
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
  sth: {
    height: 58,
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Colors.ink,
  },
  sthOn: {
    borderColor: Colors.ink,
    boxShadow: `0px 0px 0px 2px ${Colors.yellow}`,
  },
  sthNo: {
    position: 'absolute',
    left: 4,
    top: 4,
    fontFamily: Font.display,
    fontSize: 10,
    lineHeight: 10,
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sthAdd: {
    borderStyle: 'dashed',
    borderColor: Colors.ink,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stn: {
    marginLeft: 2,
    fontFamily: Font.body800,
    fontSize: 12,
    lineHeight: 17,
    color: Colors.inkSub,
  },
  shd: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: -8 },
  ib: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pthumb: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pthumbImg: {
    width: 64,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderRadius: 10,
    backgroundColor: Colors.ink,
    overflow: 'hidden',
  },
  pthumbN: {
    position: 'absolute',
    right: -6,
    top: -6,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.ink,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pthumbNText: {
    fontFamily: Font.display,
    fontSize: 11,
    lineHeight: 14,
    color: '#fff',
  },
  pthumbText: {
    flex: 1,
    fontFamily: Font.body700,
    fontSize: 13,
    lineHeight: 19.5,
    color: Colors.inkSub,
  },
  ds: {
    fontFamily: Font.body600,
    fontSize: 14,
    lineHeight: 22.4,
    color: Colors.inkSub,
  },
  ta: {
    minHeight: 110,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: Colors.ink,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontFamily: Font.body600,
    fontSize: 14,
    lineHeight: 22.4,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  fl: { gap: 6 },
  lb: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 17 },
});
