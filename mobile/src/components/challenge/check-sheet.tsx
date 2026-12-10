import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FramedImage } from '@/components/ui/photo-frame';
import { Pressable } from '@/components/ui/pressable';
import { useEdited, useLeaveGuard } from '@/components/ui/leave-guard';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { CHALLENGE_VERIFY_MAX_LEN, CHALLENGE_VERIFY_MAX_PHOTOS, type ChallengeDetail } from '@/api/challenges';
import { apiErrorMessage } from '@/api/errors';
import { useVerifyChallenge } from '@/api/use-challenge-detail';
import { haptic, sfx } from '@/lib/feedback';
import { plainFraming, type PhotoFraming } from '@/lib/photo-framing';
import { pickPhotos, UPLOAD_PICK_OPTIONS, useRecoverPendingPhotos } from '@/lib/photo-pick';

import { ChIcon } from './icons';
import { Field, FieldLabel, LgBtn, SUB } from './parts';

/** 사진 인증 한 번에 넣을 수 있는 장 수 (1장) */
const MAX_PHOTOS = CHALLENGE_VERIFY_MAX_PHOTOS;

/** 인증할 챌린지 — 상세 BFF 의 챌린지에서 필요한 것만 */
export type CheckTarget = Pick<ChallengeDetail, 'id' | 'title' | 'verifyMethod' | 'guideText'>;

/** 고른 사진 — framing 은 늘 처음 모양(가운데 · 확대 없음)이고 원본 비율(framing.aspect)로 원본 비율 틀을 정해요 */
type Draft = { uri: string; framing: PhotoFraming };

/**
 * 오늘 인증 시트 (프로토타입 lgChkSheet · lgPostStep1 · lgChkStep2).
 * - 댓글 방식: 한 줄 소감 → [인증하기]
 * - 사진 + 댓글 방식: ① 앨범 · 촬영으로 사진 1장 고르기(원본 비율 ↔ 1:1 · 바꾸려면 [사진 빼기]) → [다음] ② 한 줄 소감(선택) → [인증하기]
 *   사진 없이는 다음으로 못 가요.
 * challenge 가 있으면 열려요. 하루 한 번만 — 이미 인증했으면 부르는 쪽에서 막아요(서버도 409).
 * [인증하기] 를 누르면 사진을 서버에 올린 뒤 인증 글을 보내요(POST /challenges/{id}/verifications). 미리 보기는 틀 가운데로 꽉 채워 보여요
 * (비율 바꾸기 1:1 ↔ 원본도 미리보기용) — 서버에는 원본이 올라가요.
 * TODO(고도화) 두 손가락 확대 · 한 손가락 이동으로 보일 곳 고르기 — 서버에 확대 · 위치 칸이 생기면 미리 보기를 components/ui/photo-frame 의
 * PhotoFrame 으로 바꿔요 (글쓰기 app/(app)/compose.tsx 와 같이).
 * onPosted: 올린 뒤 (상세 화면이 인증 탭으로 옮겨 줘요)
 */
export function CheckSheet({ challenge, onClose, onPosted }: { challenge: CheckTarget | null; onClose: () => void; onPosted?: () => void }) {
  // 닫히는 동안에도 내용이 남아 있게 마지막 챌린지를 들고 있어요
  const [held, setHeld] = useState<CheckTarget | null>(challenge);
  if (challenge && challenge !== held) setHeld(challenge);
  const p = challenge ?? held;
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [square, setSquare] = useState(true);
  const [step, setStep] = useState<1 | 2>(1);
  const verify = useVerifyChallenge();
  // 사진 · 글을 넣었으면 닫기 전에 한 번 물어요 (바깥 누르기 · 끌어내리기 · 안드로이드 뒤로 — ui/leave-guard). 열 때 값이 처음 값
  const guard = useLeaveGuard(useEdited([text.trim(), drafts.length], !!challenge));
  const hold = () => guard.hold(onClose);
  // 찍는 동안 안드로이드가 앱을 껐다 켰으면(메모리가 적은 폰) 시트를 다시 열 때 찍은 사진을 되찾아 넣어요 (lib/photo-pick)
  const open = !!challenge;
  const opened = useRef(false);
  useRecoverPendingPhotos(
    'challenge-check',
    (got) => {
      setDrafts((now) => [...now, ...got.map((a) => ({ uri: a.uri, framing: plainFraming(a.width, a.height) }))].slice(0, MAX_PHOTOS));
      showToast('찍어 둔 사진을 다시 넣었어요');
    },
    open,
  );

  const reset = () => {
    setText('');
    setDrafts([]);
    setSquare(true);
    setStep(1);
  };
  if (!p) return null;
  // TEXT_ONLY 가 아니면(사진 + 글 · 사진만) 사진이 1장 이상 있어야 해요
  const photo = p.verifyMethod !== 'TEXT_ONLY';
  const ratio = square || !drafts[0] ? 1 : drafts[0].framing.aspect;

  const add = (assets: ImagePicker.ImagePickerAsset[]) => {
    const next = [...drafts, ...assets.map((a) => ({ uri: a.uri, framing: plainFraming(a.width, a.height) }))].slice(0, MAX_PHOTOS);
    if (!next.length) return;
    sfx('pick');
    setDrafts(next);
  };
  const pickAlbum = async () => {
    const got = await pickPhotos(() => ImagePicker.launchImageLibraryAsync({ ...UPLOAD_PICK_OPTIONS, mediaTypes: ['images'], allowsMultipleSelection: false, quality: 0.85 }), showToast);
    if (got.length) add(got);
  };
  const shoot = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
    if (!perm?.granted) {
      showToast('카메라를 쓰려면 권한을 허용해 주세요');
      return;
    }
    const got = await pickPhotos(() => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 }), showToast, 'challenge-check');
    if (got.length) add(got);
  };
  const unPick = () => {
    setDrafts([]);
    sfx('tap');
  };

  const done = () => {
    const v = text.trim();
    if (photo && !drafts.length) {
      showToast('인증 사진을 1장 이상 올려 주세요');
      return;
    }
    if (!photo && !v) {
      showToast('댓글 한 줄을 남겨 주세요');
      return;
    }
    if (verify.isPending) return;
    verify.mutate(
      { id: p.id, content: v, photos: drafts.map((d) => d.uri) },
      {
        onSuccess: (post) => {
          onPosted?.();
          sfx('save');
          haptic('success');
          onClose();
          showToast(`오늘 체크했어요 · ${post.day}일째`);
        },
        onError: (e) => showToast(apiErrorMessage(e)),
      },
    );
  };

  const footBtn = (label: string, onPress: () => void) => (
    <LgBtn label={verify.isPending ? '올리는 중…' : label} off={verify.isPending} onPress={onPress} height={52} fontSize={15.5} wide />
  );

  // 사진 방식 2단계: 고른 사진 + 한 줄 소감
  if (photo && step === 2) {
    return (
      <>
      <Sheet open={!!challenge} onClose={onClose} onClosed={reset} beforeClose={hold} label="오늘 인증 · 소감" footer={footBtn('인증하기', done)}>
        <View style={styles.shd}>
          <Pressable onPress={() => setStep(1)} accessibilityRole="button" accessibilityLabel="사진 다시 고르기" hitSlop={8} style={styles.back}>
            <ChIcon name="back" size={22} width={2.6} />
          </Pressable>
          <PText variant="title">오늘 인증하기</PText>
        </View>
        <View style={styles.pthumb}>
          <View style={[styles.thumb, { aspectRatio: ratio }]}>
            {drafts[0] ? <FramedImage uri={drafts[0].uri} framing={drafts[0].framing} accessibilityLabel="인증 사진" /> : null}
          </View>
          <PText style={styles.pthumbT}>{`${p.title}\n인증 탭에 사진이 먼저, 그 아래 소감이 보여요`}</PText>
        </View>
        <Field multiline value={text} onChangeText={setText} maxLength={CHALLENGE_VERIFY_MAX_LEN} placeholder="한 줄 소감 (선택) · 예) 오늘은 오트밀이랑 바나나!" accessibilityLabel="한 줄 소감" />
      </Sheet>
      {guard.dialog}
      </>
    );
  }

  if (photo) {
    const d = drafts[0];
    return (
      <>
      <Sheet
        open={!!challenge}
        onClose={onClose}
        onClosed={reset}
        beforeClose={hold}
        title="오늘 인증하기"
        label="오늘 인증 · 사진"
        footer={footBtn(drafts.length ? '다음' : '인증 사진을 골라 주세요', () => (drafts.length ? setStep(2) : showToast('인증 사진을 골라 주세요')))}>
        <PText style={styles.ds}>{`${p.title}\n${p.guideText || ''}`}</PText>
        {d ? (
          // 사진 칸은 늘 같은 크기 — 사진 비율 · 비율 바꾸기에 따라 틀만 칸 가운데서 바뀌고 시트 높이는 그대로예요
          <View style={styles.stage}>
            <View key={d.uri} style={[styles.prev, frameSize(ratio)]}>
              <FramedImage uri={d.uri} framing={d.framing} accessibilityLabel="올릴 사진 미리 보기" />
              <Pressable onPress={() => setSquare((v) => !v)} accessibilityRole="button" accessibilityLabel="비율 바꾸기 · 원본 비율 ↔ 1:1 정사각형" style={styles.ratioTg}>
                <ChIcon name="ratio" size={16} color={Colors.white} width={2.6} />
              </Pressable>
              <View style={styles.unPick}>
                <LgBtn label="사진 빼기" tone="white" height={34} fontSize={12.5} onPress={unPick} />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.photos}>
            <Pressable onPress={pickAlbum} accessibilityRole="button" style={({ pressed }) => [styles.photo, pressed && styles.photoOn]}>
              <ChIcon name="image" size={26} />
              <PText style={styles.photoT}>앨범에서 고르기</PText>
            </Pressable>
            <Pressable onPress={shoot} accessibilityRole="button" style={({ pressed }) => [styles.photo, pressed && styles.photoOn]}>
              <ChIcon name="cam" size={26} />
              <PText style={styles.photoT}>사진 찍기</PText>
            </Pressable>
          </View>
        )}
      </Sheet>
      {guard.dialog}
      </>
    );
  }

  return (
    <>
    <Sheet open={!!challenge} onClose={onClose} onClosed={reset} beforeClose={hold} title="오늘 인증하기" label="오늘 인증" footer={footBtn('인증하기', done)}>
      <PText style={styles.ds}>{`${p.title}\n${p.guideText || ''}`}</PText>
      <View style={styles.fl}>
        <FieldLabel>댓글로 인증</FieldLabel>
        <Field multiline value={text} onChangeText={setText} maxLength={CHALLENGE_VERIFY_MAX_LEN} placeholder="예) 오늘은 오트밀이랑 바나나!" accessibilityLabel="인증 댓글" />
      </View>
    </Sheet>
    {guard.dialog}
    </>
  );
}

/** 인증 사진 칸 (테두리 포함) — 세로 사진은 높이 340, 정사각 · 가로 사진은 폭 260 에 맞춰요 */
const STAGE_W = 260;
const STAGE_H = 340;
const frameSize = (ratio: number) => {
  const w = Math.min(STAGE_W, STAGE_H * ratio);
  return { width: w, height: w / ratio };
};

const styles = StyleSheet.create({
  ds: { fontFamily: Font.body600, fontSize: 14, lineHeight: 22.4, color: SUB },
  fl: { gap: 6 },
  photos: { flexDirection: 'row', gap: 10 },
  photo: { flex: 1, height: 100, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', gap: 6 },
  photoOn: { transform: [{ scale: 0.97 }] },
  photoT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19 },
  stage: { width: STAGE_W, height: STAGE_H, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  prev: { borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.ink, overflow: 'hidden' },
  ratioTg: { position: 'absolute', left: 10, bottom: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(30,26,43,0.72)', alignItems: 'center', justifyContent: 'center' },
  unPick: { position: 'absolute', right: 7, bottom: 7 },
  shd: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: -6 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  pthumb: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, borderRadius: 10, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.ink, overflow: 'hidden' },
  pthumbT: { flex: 1, fontFamily: Font.body700, fontSize: 13, lineHeight: 19.5, color: SUB },
});
