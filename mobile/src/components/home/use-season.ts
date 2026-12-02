/**
 * 홈 스터디 맵 계절 — 휴대폰 날짜로 정하고(constants/season seasonOf), 날짜가 바뀌면 저절로 바꿔요.
 * 앱을 켜 둔 채 자정을 넘기거나(12월 31일 → 1월 1일 새해 맵), 다음 날 앱으로 돌아오면 다시 확인해요.
 * 개발용 ?season= 이 있으면 그 계절 그대로 (components/home/dev).
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { seasonOf, type Season } from '@/constants/season';

import { devSeason } from './dev';

/** 다음 자정까지 남은 시간 (자정 직후 1초 여유) */
const msToMidnight = (now = new Date()) => {
  const next = new Date(now);
  next.setHours(24, 0, 1, 0);
  return next.getTime() - now.getTime();
};

export function useSeason(): Season {
  const [season, setSeason] = useState<Season>(() => devSeason() ?? seasonOf());
  useEffect(() => {
    if (devSeason()) return;
    const check = () => setSeason(seasonOf());
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(() => {
        check();
        arm();
      }, msToMidnight());
    };
    arm();
    // 앱으로 돌아오면 날짜를 다시 봐요 (백그라운드에서는 타이머가 멈출 수 있어요)
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      check();
      clearTimeout(timer);
      arm();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return season;
}
