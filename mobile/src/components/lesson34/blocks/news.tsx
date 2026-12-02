import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import { PPL } from '@/components/lesson/lesson-ui';
import { Appear } from '@/components/ui/appear';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { useMe } from '@/state/me';

import { SUB } from '../ui';

/*
 * DEBATE 결과 · 오늘의 토론 신문 (사용자 결정 2026-12-02 · 캔버스 '신문 버전 디벨롭')
 * 한 장짜리 지면: 제호 THE PALLO DAILY → 색 띠 키커 → 큰 헤드라인 + 부제 → 망점 사진 칸 + 동그란 도장 + 캡션 → 인용 | SCORE 표
 * 결과는 점수 비율로 셋: 이긴 날(WINNER 초록) · 아깝게 진 날(REMATCH? 분홍) · 많이 진 날(ROOKIE 보라).
 * 헤드라인 · 부제 · 캡션은 지금은 정해 둔 문장 — 나중에 AI 가 판마다 써도 같은 자리에 들어가요.
 */

const CORAL = require('@/assets/characters/av/body-coral.png');
const MIC = require('@/assets/characters/av/d-mic.png');
const PAPER = '#FFFDF6';
const LINE_SOFT = '#E8E1D0';

export type NewsScore = {
  /** 받은 점수 · 만점 (15 또는 20) */
  tot: number;
  max: number;
  /** 항목별 점수 [이름, 1~5] */
  sc: [string, number][];
  /** 오늘 가장 설득력 있던 문장 */
  mvp?: string;
  /** 처음 낸 주장 (많이 진 날 인용) */
  first?: string;
  /** 토론 주제 (키커 띠) */
  q?: string;
};

type Kind = 'win' | 'close' | 'rookie';
const LOOK: Record<Kind, { ink: string; photo: string; kicker: string; stamp: string; quote: string }> = {
  win: { ink: '#2E8A42', photo: Colors.yellow, kicker: 'BREAKING', stamp: 'WINNER', quote: '오늘의 MVP 문장' },
  close: { ink: '#C2335F', photo: '#DCE6F7', kicker: 'LIVE', stamp: 'REMATCH?', quote: '오늘 가장 센 한 방' },
  rookie: { ink: '#493087', photo: '#F1ECFB', kicker: 'DEBUT', stamp: 'ROOKIE', quote: '오늘 처음 낸 내 주장' },
};
/** 가장 약한 칸마다 다음 판에 할 것 한 가지 */
const TIP: Record<string, string> = {
  논리: 'because로 이유를 하나 더 붙여 봐요.',
  근거: 'For example로 예시를 하나 더 들어 봐요.',
  표현: 'KEY 표현을 하나 넣어 봐요.',
  유창성: '조금 더 길게 이어서 말해 봐요.',
};

const kindOf = (pct: number): Kind => (pct >= 0.55 ? 'win' : pct >= 0.35 ? 'close' : 'rookie');

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
};

export function NewsPaper({ r }: { r: NewsScore }) {
  const raw = useMe((m) => m.name).trim();
  const name = raw || '팔로로';
  // 영문 헤드라인 글꼴(Unbounded)에는 한글이 없어요 — 영문 이름만 헤드라인에 · 아니면 YOU
  const latin = /^[A-Za-z][A-Za-z .'-]*$/.test(raw);
  const NM = latin ? raw.toUpperCase() : 'YOU';
  const kind = kindOf(r.tot / Math.max(1, r.max));
  const L = LOOK[kind];
  // Logan 점수: 이긴 날은 2점 아래 · 아깝게 진 날은 1점 위 (상대 AI 의 점수는 판 결과를 보여 주는 숫자예요)
  const logan = kind === 'win' ? Math.max(1, r.tot - 2) : kind === 'close' ? r.tot + 1 : undefined;
  const sorted = [...r.sc].sort((a, b) => b[1] - a[1]);
  const best = sorted[0]?.[0] ?? '표현';
  const weak = sorted[sorted.length - 1]?.[0] ?? '논리';
  const head = kind === 'win' ? `${NM} ${NM === 'YOU' ? 'WIN' : 'WINS'}\nTHE DEBATE!` : kind === 'close' ? 'LOGAN WINS\nBY A HAIR!' : 'A BRAVE\nFIRST DEBATE';
  const sub =
    kind === 'win'
      ? `${r.tot} 대 ${logan}, Logan을 꺾었어요. ${best} 점수가 결정타.`
      : kind === 'close'
        ? `${r.tot} 대 ${logan}, 딱 1점 차. ${best} 점수는 좋았어요.`
        : `첫 무대에서 끝까지 말했어요. 다음엔 ${TIP[weak] ?? TIP.논리}`;
  const caption = kind === 'win' ? `반박 세 번을 버틴 ${name}, 마지막 한마디까지 완주` : kind === 'close' ? `끝까지 받아친 ${name}, 다음 판 재대결을 예고` : `첫 마이크를 잡은 ${name}, 다음 무대가 더 기대돼요`;
  const quote = kind === 'rookie' ? (r.first ?? r.mvp) : r.mvp;

  return (
    <View style={s.paper} accessibilityLabel={`토론 신문 · ${head.replace('\n', ' ')} · ${r.tot}점 / ${r.max}점`}>
      {/* 제호 */}
      <View style={s.mast}>
        <PText style={s.mastT}>THE PALLO DAILY</PText>
        <View style={s.meta}>
          <PText style={s.metaT} color={SUB}>
            Lv.4 · DEBATE
          </PText>
          <PText style={s.metaT} color={SUB}>
            {today()}
          </PText>
          <PText style={s.metaT} color={SUB}>
            {kind === 'rookie' ? '데뷔전 소식' : '토론 특보'}
          </PText>
        </View>
      </View>
      <View style={[s.kick, { backgroundColor: L.ink }]}>
        <PText style={s.kickT} color={Colors.white} numberOfLines={1}>
          {r.q ? `${L.kicker} · ${r.q}` : L.kicker}
        </PText>
      </View>
      <PText style={s.head}>{head}</PText>
      <View style={[s.sub, { borderLeftColor: L.ink }]}>
        <PText style={s.subT}>{sub}</PText>
      </View>
      {/* 사진 칸 + 도장 */}
      <View style={s.photoWrap}>
        <View style={[s.photo, { backgroundColor: L.photo }]}>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <Pattern id="dots" x={0} y={0} width={7} height={7} patternUnits="userSpaceOnUse">
                <Circle cx={3.5} cy={3.5} r={1.2} fill="rgba(30,26,43,0.13)" />
              </Pattern>
            </Defs>
            <Rect x={0} y={0} width="100%" height="100%" fill="url(#dots)" />
          </Svg>
          {kind === 'win' ? (
            <>
              <Image source={PPL.Logan.img} style={[s.face, s.faceSmall]} contentFit="cover" />
              <Image source={CORAL} style={s.hero} contentFit="contain" />
            </>
          ) : kind === 'close' ? (
            <>
              <Image source={PPL.Logan.img} style={[s.face, s.faceBig]} contentFit="cover" />
              <Image source={CORAL} style={[s.hero, s.heroRight]} contentFit="contain" />
              <View style={s.drop}>
                <View style={s.dropShine} />
              </View>
            </>
          ) : (
            <>
              <Image source={CORAL} style={[s.hero, s.heroMid]} contentFit="contain" />
              <Image source={MIC} style={s.mic} contentFit="contain" />
            </>
          )}
        </View>
        <Appear kind="reactHop" delay={500} style={s.stampAt}>
          <View style={[s.stamp, { borderColor: L.ink }]}>
            <View style={[s.stampIn, { borderColor: L.ink }]}>
              <PText style={s.stampStar} color={L.ink}>
                ★ ★ ★
              </PText>
              <PText style={[s.stampT, L.stamp.length > 7 && s.stampTs]} color={L.ink}>
                {L.stamp}
              </PText>
              <PText style={s.stampSub} color={L.ink}>
                {logan != null ? `${r.tot} : ${logan}` : '첫 토론'}
              </PText>
            </View>
          </View>
        </Appear>
        <PText style={s.cap} color={SUB}>
          {`▲ ${caption}`}
        </PText>
      </View>
      {/* 인용 | 점수표 */}
      <View style={s.cols}>
        {quote ? (
          <View style={s.colQ}>
            <PText style={s.qK} color={L.ink}>
              {L.quote}
            </PText>
            <PText style={s.qMark} color={L.ink}>
              “
            </PText>
            <PText style={s.qT}>{quote}</PText>
          </View>
        ) : null}
        <View style={[s.colS, !quote && s.colSFull]}>
          <View style={s.scoreRow}>
            <PText style={s.qK} color={L.ink}>
              SCORE
            </PText>
            <PText style={s.scoreB}>
              {r.tot}
              <PText style={s.scoreOf} color={SUB}>{`/${r.max}`}</PText>
            </PText>
          </View>
          {r.sc.map(([l, v]) => (
            <View key={l} style={s.stat}>
              <View style={s.statTop}>
                <PText style={s.statL}>{l}</PText>
                <PText style={s.statV}>{`${v}/5`}</PText>
              </View>
              <View style={s.bars}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <View key={i} style={[s.bar, { backgroundColor: i < v ? L.ink : LINE_SOFT }]} />
                ))}
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  paper: { borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 18, backgroundColor: PAPER, boxShadow: `5px 5px 0px ${Colors.ink}`, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  mast: { alignItems: 'center', gap: 4, paddingBottom: 6, borderBottomWidth: 3, borderBottomColor: Colors.ink },
  mastT: { fontFamily: Font.display, fontSize: 20, lineHeight: 26, letterSpacing: 0.5 },
  meta: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1.5, borderTopColor: Colors.ink, paddingTop: 4 },
  metaT: { fontFamily: Font.body800, fontSize: 10, lineHeight: 14 },
  kick: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2 },
  kickT: { fontFamily: Font.body900, fontSize: 10.5, lineHeight: 15, letterSpacing: 0.5 },
  head: { fontFamily: Font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
  sub: { borderLeftWidth: 3, paddingLeft: 8 },
  subT: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19.5, color: '#3B3548' },
  photoWrap: { marginTop: 6 },
  photo: { height: 132, borderWidth: 2, borderColor: Colors.ink, borderRadius: 10, overflow: 'hidden' },
  // 캐릭터는 사진 칸 선 안쪽으로 (선에 잘리지 않게)
  hero: { position: 'absolute', left: 92, bottom: 10, width: 150, height: 96 },
  heroRight: { left: 100, width: 140, height: 90 },
  heroMid: { left: 66, width: 140, height: 90 },
  face: { position: 'absolute', borderWidth: 2, borderColor: Colors.ink },
  faceSmall: { left: 14, bottom: 14, width: 44, height: 44, borderRadius: 22, opacity: 0.85 },
  faceBig: { left: 16, bottom: 14, width: 64, height: 64, borderRadius: 32 },
  drop: { position: 'absolute', left: 146, top: 24, width: 16, height: 16, backgroundColor: '#8FA6DC', borderWidth: 2, borderColor: Colors.ink, borderTopLeftRadius: 0, borderTopRightRadius: 8, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, transform: [{ rotate: '45deg' }] },
  dropShine: { position: 'absolute', left: 2, top: 5, width: 4, height: 4, borderRadius: 2, backgroundColor: Colors.white },
  mic: { position: 'absolute', left: 210, bottom: 10, width: 30, height: 84 },
  stampAt: { position: 'absolute', right: 10, top: -18 },
  stamp: { width: 86, height: 86, borderRadius: 43, borderWidth: 3, backgroundColor: 'rgba(255,253,246,0.92)', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '12deg' }] },
  stampIn: { width: 74, height: 74, borderRadius: 37, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stampStar: { fontFamily: Font.body900, fontSize: 8, lineHeight: 11, letterSpacing: 1 },
  stampT: { fontFamily: Font.display, fontSize: 13, lineHeight: 17 },
  stampTs: { fontSize: 10.5, lineHeight: 15 },
  stampSub: { fontFamily: Font.body900, fontSize: 9, lineHeight: 12 },
  cap: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15, marginTop: 5 },
  cols: { flexDirection: 'row', gap: 12, borderTopWidth: 1.5, borderTopColor: Colors.ink, paddingTop: 10 },
  colQ: { flex: 1.15, gap: 2 },
  qK: { fontFamily: Font.body900, fontSize: 10.5, lineHeight: 15 },
  qMark: { fontFamily: Font.display, fontSize: 26, lineHeight: 24 },
  qT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19 },
  colS: { flex: 1, borderLeftWidth: 1.5, borderLeftColor: Colors.ink, paddingLeft: 10, gap: 6 },
  colSFull: { borderLeftWidth: 0, paddingLeft: 0 },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  scoreB: { fontFamily: Font.display, fontSize: 20, lineHeight: 26 },
  scoreOf: { fontFamily: Font.display, fontSize: 11, lineHeight: 15 },
  stat: { gap: 3 },
  statTop: { flexDirection: 'row', justifyContent: 'space-between' },
  statL: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16 },
  statV: { fontFamily: Font.display, fontSize: 11, lineHeight: 15 },
  bars: { flexDirection: 'row', gap: 3 },
  bar: { flex: 1, height: 6, borderRadius: 3 },
});
