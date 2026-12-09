import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { FramedImage } from '@/components/ui/photo-frame';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { LG_PCAT } from '@/data/lounge';
import type { PhotoFraming } from '@/lib/photo-framing';

import { Pills } from './trip';

/** 첫 사진 작은 틀 — uri · 틀 비율 r · 사진 수 */
export type PostThumb = { uri: string; framing?: PhotoFraming; r: number; count: number };

/**
 * 커뮤니티 글 칸 묶음 — 첫 사진 작은 틀 + 안내 줄 · 글 칸 · (between) · '어떤 글인가요?'.
 * 글쓰기 2단계(app/(app)/compose)와 내 글 고치기(app/(app)/post/edit/[id])가 같이 써요.
 * cat 은 LG_PCAT 이름('일상' · '스터디' …).
 */
export function PostTextFields({
  thumb,
  note,
  text,
  onText,
  cat,
  onCat,
  between,
}: {
  thumb: PostThumb | null;
  note: string;
  text: string;
  onText: (t: string) => void;
  cat: string;
  onCat: (c: string) => void;
  /** 글 칸과 '어떤 글인가요?' 사이 (글쓰기의 '어느 지점에 올릴까요?') */
  between?: ReactNode;
}) {
  return (
    <>
      {thumb ? (
        <View style={styles.pthumb}>
          <View>
            <View style={[styles.pthumbImg, { aspectRatio: thumb.r }]}>
              <FramedImage uri={thumb.uri} framing={thumb.framing} />
            </View>
            {thumb.count > 1 ? (
              <View style={styles.pthumbN}>
                <PText style={styles.pthumbNText}>{thumb.count}</PText>
              </View>
            ) : null}
          </View>
          <PText style={styles.pthumbText}>
            {thumb.count > 1 ? `사진 ${thumb.count}장 · ` : ''}
            {note}
          </PText>
        </View>
      ) : (
        <PText style={styles.ds}>{note}</PText>
      )}
      <GrowInput
        value={text}
        onChangeText={onText}
        multiline
        placeholder="예) 오늘 세션에서 배운 표현, 카페에서 바로 써 봤어요!"
        placeholderTextColor="#8C8597"
        style={styles.ta}
        accessibilityLabel="글 내용"
      />
      {between}
      <PostField label="어떤 글인가요?">
        <Pills opts={LG_PCAT.map((x) => x[1])} on={[cat]} onPick={onCat} />
      </PostField>
    </>
  );
}

/** 글 칸 아래 이름 붙은 줄 ('어느 지점에 올릴까요?' · '어떤 글인가요?') */
export function PostField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.fl}>
      <PText style={styles.lb}>{label}</PText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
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
