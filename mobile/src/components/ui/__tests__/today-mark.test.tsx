/**
 * 달력 '오늘' 표시 (2026-12-08 APK 사진: 번개 열기 · 동아리 일정 달력에 오늘 밑줄이 안 보이고, 보여도 숫자에 딱 붙음).
 * 글자 밑줄 대신 따로 그린 막대 하나를 모든 달력이 같이 써요.
 */
import { render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import { StyleSheet, Text } from 'react-native';

import { Colors } from '@/constants/theme';

import { TODAY_BAR, TODAY_MARK_ROOM, TodayMark } from '../today-mark';

const barStyle = () => StyleSheet.flatten(screen.getByTestId('today-mark').props.style);

describe('TodayMark', () => {
  it('오늘 칸에만 막대 — 폭 14 · 두께 2 · 잉크', async () => {
    await render(
      <TodayMark show>
        <Text>8</Text>
      </TodayMark>,
    );
    expect(barStyle()).toMatchObject({ width: TODAY_BAR.width, height: TODAY_BAR.height, bottom: 0, backgroundColor: Colors.ink });
  });

  it('고른 날(꽉 찬 칸)이 오늘이면 흰 막대', async () => {
    await render(
      <TodayMark show on>
        <Text>8</Text>
      </TodayMark>,
    );
    expect(barStyle().backgroundColor).toBe(Colors.white);
  });

  it('오늘이 아닌 칸엔 막대가 없고, 감싸는 상자는 숫자 자리를 바꾸지 않아요 (아래 여백 = 음수 바깥 여백)', async () => {
    await render(
      <TodayMark show={false}>
        <Text>9</Text>
      </TodayMark>,
    );
    expect(screen.queryByTestId('today-mark')).toBeNull();
    const root = screen.toJSON();
    const wrap = StyleSheet.flatten(root && !Array.isArray(root) ? root.props.style : undefined) ?? {};
    expect(wrap.paddingBottom).toBe(TODAY_MARK_ROOM);
    expect(wrap.marginBottom).toBe(-TODAY_MARK_ROOM);
  });
});

/** src 아래 .tsx 파일 전부 */
const SRC = path.join(__dirname, '../../..');
const tsxFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return name === '__tests__' || name === 'node_modules' ? [] : tsxFiles(p);
    return p.endsWith('.tsx') ? [p] : [];
  });

it('공용 달력(ui/calendar)을 쓰는 화면은 모두 TodayMark 로 오늘을 그려요', () => {
  const calendars = tsxFiles(SRC).filter((f) => readFileSync(f, 'utf8').includes("from '@/components/ui/calendar'"));
  expect(calendars.length).toBeGreaterThanOrEqual(5);
  for (const f of calendars) {
    const src = readFileSync(f, 'utf8');
    expect({ file: path.relative(SRC, f), usesTodayMark: src.includes('<TodayMark') }).toEqual({ file: path.relative(SRC, f), usesTodayMark: true });
  }
});
