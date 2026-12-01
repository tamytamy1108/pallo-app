import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import type { PlaceSearchPage } from '@/api/places';
import { queryKeys } from '@/api/queries';
import { MonthCalendar, MultiPills, PlacePicker, PosterPicker, TimeChips, type Place } from '@/components/event/form-parts';
import { PLACE_SPOTS } from '@/data/events';
import { WEEK } from '@/data/meet';

import { padded } from '../_support/padded';
import { sampleImage } from './_fixtures';

/*
 * 만들기 · 제안 폼 조각 — 상태를 들고 그려서 눌러 볼 수 있다.
 */

function Posters({ initial, max }: { initial: string[]; max?: number }) {
  const [u, setU] = useState(initial);
  return <PosterPicker uris={u} onChange={setU} max={max} />;
}

const PICS = [sampleImage('#FFE200', 'ONE'), sampleImage('#8FA6DC', 'TWO'), sampleImage('#D0798E', 'THREE')];

/** 포스터 여러 장 — 첫 장이 대표 · 누르면 대표로 · × 빼기 · 다 차면 + 칸이 사라진다 */
const meta = {
  title: 'Event/FormParts',
  component: Posters,
  args: { initial: [] },
  decorators: [padded],
} satisfies Meta<typeof Posters>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PostersEmpty: Story = {};
export const PostersSome: Story = { args: { initial: PICS } };
/** 최대 장수 다 참 (+ 칸 없음) */
export const PostersFull: Story = { args: { initial: PICS, max: 3 } };
/** 사진 한 장만 (max 1 · 대표 표시 없음) */
export const PhotoSingle: Story = { args: { initial: PICS.slice(0, 1), max: 1 } };

function Places({ region, initial }: { region: string; initial: Place | null }) {
  const [p, setP] = useState(initial);
  return <PlacePicker region={region} value={p} onChange={setP} />;
}
const SEOUL0 = PLACE_SPOTS['서울'][0];

/** 장소 · 닫힘 (아직 안 고름) */
export const PlaceEmpty: Story = { render: () => <Places region="서울" initial={null} /> };
/** 장소 · 닫힘 (고름 → '바꾸기') */
export const PlaceChosen: Story = { render: () => <Places region="서울" initial={{ name: SEOUL0[0], addr: SEOUL0[2] }} /> };
/** 검색 결과 (카카오 장소 검색 모양 — 서버 PlaceSearchResponse) */
const HITS: PlaceSearchPage = {
  places: [
    { id: 'k1', name: '카페 온도 연신내점', address: '서울 은평구 통일로 855', category: '커피전문점', latitude: 37.619, longitude: 126.9209 },
    { id: 'k2', name: '홉스 브루펍', address: '서울 은평구 연서로 210', category: '호프,요리주점', latitude: 37.6185, longitude: 126.9195 },
    { id: 'k3', name: '아주 긴 이름의 카페 — 연신내역 3번 출구 앞 2층 루프탑 브런치 & 와인', address: '서울 은평구 연서로29길 8-12 2층 (대조동, 아주 긴 건물 이름)', category: null, latitude: 37.6178, longitude: 126.9201 },
  ],
  last: false,
};
const seeded = (q: string, page: PlaceSearchPage) => [[queryKeys.places(q), { pages: [page], pageParams: [1] }]];
const search = async (canvasElement: HTMLElement, q: string) => {
  const c = within(canvasElement);
  await userEvent.click(await c.findByText('장소 검색해서 고르기'));
  await userEvent.type(await c.findByLabelText('장소 검색어'), q);
  await userEvent.click(c.getByLabelText('장소 찾기'));
};

/** 장소 · 검색 열림 (아직 안 찾음) — 눌러서 연다 */
export const PlaceSearchOpen: Story = {
  render: () => <Places region="서울" initial={null} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByText('장소 검색해서 고르기'));
    await expect(await within(canvasElement).findByText('장소 찾기')).toBeTruthy();
  },
};
/** 장소 · 검색 결과 (긴 이름 · 긴 주소 · 분류 없음 · 더 보기) */
export const PlaceSearchResults: Story = {
  parameters: { queries: seeded('연신내', HITS) },
  render: () => <Places region="서울" initial={null} />,
  play: async ({ canvasElement }) => {
    await search(canvasElement, '연신내');
    await expect(await within(canvasElement).findByText('홉스 브루펍')).toBeTruthy();
  },
};
/** 장소 · 검색 결과 없음 */
export const PlaceSearchEmpty: Story = {
  parameters: { queries: seeded('없는곳', { places: [], last: true }) },
  render: () => <Places region="서울" initial={null} />,
  play: async ({ canvasElement }) => {
    await search(canvasElement, '없는곳');
  },
};

function Calendar({ initial }: { initial: string }) {
  const [d, setD] = useState(initial);
  return <MonthCalendar value={d} onChange={setD} minDays={7} maxDays={90} hint="1주 뒤부터 3달 안에서 골라요" pick={(x) => `${x.getMonth() + 1}월 ${x.getDate()}일 (${WEEK[x.getDay()]}) 희망`} />;
}
const iso = (days: number) => {
  const t = new Date();
  t.setDate(t.getDate() + days);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

/** 달력 · 안 고름 (고를 수 있는 첫날이 있는 달부터 · ‹ 로 오늘이 있는 달까지 넘겨 볼 수 있음 · 오늘은 숫자 밑줄 · 1주 안 날짜는 흐림) */
export const CalendarEmpty: Story = { render: () => <Calendar initial="" /> };
/** 달력 · 고름 */
export const CalendarPicked: Story = { render: () => <Calendar initial={iso(10)} /> };

function Pills({ initial }: { initial: string[] }) {
  const [v, setV] = useState(initial);
  return <MultiPills options={['영어', '일본어', '중국어', '스페인어', '프랑스어', '독일어']} value={v} onChange={setV} label="언어" />;
}
/** 여러 개 고르는 알약 · 없음 / 몇 개 */
export const MultiPillsNone: Story = { render: () => <Pills initial={[]} /> };
export const MultiPillsSome: Story = { render: () => <Pills initial={['영어', '중국어']} /> };

function Times({ initial }: { initial: string }) {
  const [t, setT] = useState(initial);
  return <TimeChips times={['10:00', '11:30', '13:00', '14:30', '17:00', '19:00', '19:30', '21:00']} value={t} onChange={setT} />;
}
/** 시간 칩 · 안 고름 / 고름 (가운데로) */
export const TimesNone: Story = { render: () => <Times initial="" /> };
export const TimesPicked: Story = { render: () => <Times initial="19:30" /> };
