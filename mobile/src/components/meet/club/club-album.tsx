import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useClubAlbum } from '@/api/use-club-detail';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { C, hashId, type Club } from '@/data/meet';
import { PhotoViewer } from '@/components/ui/photo-viewer';

import { AlbumThumb } from '../album-art';
import { Icon } from '../icons';
import { clubContent } from '../model';
import { Peek } from './club-parts';

/**
 * 사진첩 탭 (3칸 격자 · 누르면 크게). 가입 안 한 사람만 6장 흐리게 (inC = 잠금 없이 보기 · model clubOpen, 프로토타입 .lg-album · lgAlbumView)
 * server(서버 동아리): 게시판 글에 올린 사진을 모아 보여 줘요 (GET /clubs/{id}/photos — 가입 전엔 서버가 6장만 줘요).
 */
export function ClubAlbum({ c, inC, server = false }: { c: Club; inC: boolean; server?: boolean }) {
  const [w, setW] = useState(0);
  const [view, setView] = useState<number | null>(null);
  if (server) return <ServerAlbum c={c} inC={inC} />;
  const { album, name } = clubContent(c);
  const h = hashId(c.id);
  // 소수점 폭이면 세 칸 합이 줄 폭을 살짝 넘어 셋째 칸이 다음 줄로 밀려요 → 내림
  const cell = w ? Math.floor((w - 8) / 3) : 0;
  const grid = (L: typeof album, tap: boolean) => (
    <View style={styles.grid} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {cell
        ? L.map(([k, cap], i) => (
            <Pressable key={i} disabled={!tap} onPress={() => setView(i)} accessibilityRole={tap ? 'button' : undefined} accessibilityLabel={`${cap} 사진 크게 보기`} style={styles.ap}>
              <AlbumThumb k={k} size={cell - 2} />
              {tap ? (
                <View style={styles.lk}>
                  <Icon name="heart" size={11} fill={C.pk} strokeWidth={2} />
                  <PText style={styles.lkT}>{2 + ((h + i) % 7)}</PText>
                </View>
              ) : null}
            </Pressable>
          ))
        : null}
    </View>
  );
  if (!inC)
    return (
      <Peek icon="image" title={album.length > 6 ? `사진 ${album.length}장 중 6장만 보여요` : '멤버끼리 보는 사진첩이에요'} desc={ALBUM_LOCK_DESC}>
        {album.length ? grid(album.slice(0, 6), false) : null}
      </Peek>
    );
  return (
    <View style={{ marginTop: 14 }}>
      {grid(album, true)}
      <PText style={styles.hint}>멤버끼리만 보여요</PText>
      <AlbumViewer list={album} who={(i) => name(['H', 'A', 'B', 'C', 'D'][i % 5])} start={view} onClose={() => setView(null)} />
    </View>
  );
}

/** 서버 사진첩 — 게시판 사진 모음 (사진을 누르면 크게 · 올린 사람 · 글 제목) */
function ServerAlbum({ c, inC }: { c: Club; inC: boolean }) {
  const { album, isPending, isError, refetch } = useClubAlbum(c.id, true);
  const [w, setW] = useState(0);
  const [view, setView] = useState<number | null>(null);
  if (isPending) return <LoadingState />;
  if (isError || !album) return <ErrorState onRetry={refetch} />;
  const L = album.photos;
  const cell = w ? Math.floor((w - 8) / 3) : 0;
  const grid = (tap: boolean) => (
    <View style={styles.grid} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {cell
        ? L.map((p, i) => (
            <Pressable key={p.path + i} disabled={!tap} onPress={() => setView(i)} accessibilityRole={tap ? 'button' : undefined} accessibilityLabel={`${p.postTitle} 사진 크게 보기`} style={styles.ap}>
              <Image source={{ uri: p.path }} style={{ width: cell - 2, height: cell - 2 }} contentFit="cover" cachePolicy="memory-disk" transition={120} />
            </Pressable>
          ))
        : null}
    </View>
  );
  if (!inC)
    return (
      <Peek icon="image" title={album.total > L.length ? `사진 ${album.total}장 중 ${L.length}장만 보여요` : '멤버끼리 보는 사진첩이에요'} desc={ALBUM_LOCK_DESC}>
        {L.length ? grid(false) : null}
      </Peek>
    );
  // 탭 전체가 빈 상태라 compact 아닌 기본 자리 (게시판 '아직 글이 없어요'와 같은 EMPTY_PAD)
  if (!L.length) return <EmptyState title="아직 사진이 없어요 · 게시판에 사진을 올리면 여기 모여요" />;
  return (
    <View style={{ marginTop: 14 }}>
      {grid(true)}
      <PText style={styles.hint}>멤버끼리만 보여요 · 게시판에 올린 사진이 모여요</PText>
      <PhotoViewer
        count={L.length}
        start={view}
        onClose={() => setView(null)}
        renderPhoto={(j, box) => {
          const size = Math.max(0, Math.min(box.width, box.height - CAP_H));
          return (
            <View style={{ width: size, gap: 12 }}>
              <Image source={{ uri: L[j].path }} style={[styles.big, { width: size, height: size }]} contentFit="cover" cachePolicy="memory-disk" transition={120} />
              <PText style={styles.cap}>
                <PText style={styles.capB}>{L[j].authorName}</PText> {L[j].postTitle}
              </PText>
            </View>
          );
        }}
      />
    </View>
  );
}

/** 크게 보기: 올린 사람 · 캡션 · 옆으로 넘기기 (공용 PhotoViewer — 바깥 어두운 곳을 누르면 닫혀요) */
function AlbumViewer({ list, who, start, onClose }: { list: ReturnType<typeof clubContent>['album']; who: (i: number) => string; start: number | null; onClose: () => void }) {
  return (
    <PhotoViewer
      count={list.length}
      start={start}
      onClose={onClose}
      renderPhoto={(j, box) => {
        const [k, cap] = list[j];
        const size = Math.max(0, Math.min(box.width, box.height - CAP_H));
        return (
          <View style={{ width: size, gap: 12 }}>
            <AlbumThumb k={k} size={size} style={styles.big} />
            <PText style={styles.cap}>
              <PText style={styles.capB}>{who(j)}</PText> {cap}
            </PText>
          </View>
        );
      }}
    />
  );
}

/** 가입 전 잠금 칸 설명 (제목과 다른 말 — 제목은 '사진 n장 중 6장만 보여요' · '멤버끼리 보는 사진첩이에요') */
const ALBUM_LOCK_DESC = '가입하면 멤버들이 올린 사진을 모두 크게 볼 수 있어요.';

/** 사진 아래 캡션 자리 (두 줄 + 간격) */
const CAP_H = 56;

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  ap: { borderWidth: 1, borderColor: Colors.ink, borderRadius: 8, overflow: 'hidden' },
  lk: { position: 'absolute', left: 6, bottom: 5, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.9)' },
  lkT: { fontFamily: Font.body900, fontSize: 11, lineHeight: 14 },
  hint: { marginTop: 6, textAlign: 'center', fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  big: { borderRadius: 18, borderWidth: 2, borderColor: '#fff' },
  cap: { fontFamily: Font.body700, fontSize: 14, lineHeight: 20, color: '#fff' },
  capB: { fontFamily: Font.body900, fontSize: 14, color: Colors.yellow },
});
