import { useEffect, useState } from 'react';

// 오늘 환율 자동 불러오기: 앱을 열 때(1시간마다) 받아 두고, 새 지출의 기본 환율로 씀
// 지출에는 적는 순간의 환율이 고정되므로, 여기 값이 바뀌어도 이미 적은 지출은 그대로
const KEY = 'mpb-live-rates';
const TTL = 60 * 60 * 1000;
const subs = new Set();
let state = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } })();
let loading = null;

const round = v => (v >= 100 ? Math.round(v) : v >= 1 ? Math.round(v * 100) / 100 : Math.round(v * 10000) / 10000);

export async function refreshLiveRates(force = false) {
  if (!force && state && Date.now() - state.at < TTL) return state;
  if (!navigator.onLine) return state;
  if (loading) return loading;
  loading = (async () => {
    try {
      const d = await (await fetch('https://open.er-api.com/v6/latest/KRW')).json();
      if (d.result !== 'success') throw new Error('환율을 불러오지 못했어요');
      state = { at: Date.now(), updated: d.time_last_update_unix * 1000, perKrw: d.rates };
      localStorage.setItem(KEY, JSON.stringify(state));
      subs.forEach(f => f(state));
      return state;
    } finally { loading = null; }
  })();
  return loading;
}

// 1단위당 원 (없으면 0)
export const liveRate = (s, c) => (c && c !== 'KRW' && s?.perKrw?.[c] ? round(1 / s.perKrw[c]) : 0);

export function useLiveRates() {
  const [s, setS] = useState(state);
  useEffect(() => {
    subs.add(setS);
    refreshLiveRates().catch(() => {});
    const onOnline = () => refreshLiveRates().catch(() => {});
    window.addEventListener('online', onOnline);
    return () => { subs.delete(setS); window.removeEventListener('online', onOnline); };
  }, []);
  return s;
}

export const fmtUpdated = s => {
  if (!s?.updated) return '';
  const d = new Date(s.updated);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
