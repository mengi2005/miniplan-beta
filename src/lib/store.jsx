import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getKey, headSha, readJson, writeJson } from './github';
import { POLL_SECONDS } from '../config';
import { dateRange, nights } from './time';
import { prefetchFiles } from './files';

// 데이터 저장소 구조: data/<table>.json (각각 배열)
export const TABLES = ['events', 'places', 'bookings', 'expenses', 'settings'];
// 같은 주소(github.io)의 다른 앱과 겹치지 않게 mpb- 로 시작
const CACHE_KEY = 'mpb-data';
const QUEUE_KEY = 'mpb-queue';
const ME_KEY = 'mpb-me';
const HEAD_KEY = 'mpb-head';

const empty = () => ({ events: [], places: [], bookings: [], expenses: [], settings: [] });
function load(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 저장 공간 부족 */ } }

export const getMe = () => localStorage.getItem(ME_KEY) || '';

function applyOps(list, ops) {
  const map = new Map(list.map(r => [r.id, r]));
  for (const { op, row } of ops) {
    if (op === 'delete') map.delete(row.id);
    else map.set(row.id, row);
  }
  return [...map.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

const StoreCtx = createContext(null);
export const useStore = () => useContext(StoreCtx);

export function StoreProvider({ children }) {
  const remote = Boolean(getKey());
  const cached = load(CACHE_KEY, null);
  const [data, setData] = useState(() => cached || empty());
  // 원격 모드에서 캐시가 없으면 첫 동기화가 끝날 때까지 "불러오는 중"
  const [loaded, setLoaded] = useState(() => !remote || Boolean(cached));
  const [loadError, setLoadError] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(() => load(QUEUE_KEY, []).length);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState(null);
  const [meState, setMeState] = useState(getMe);
  const queue = useRef(load(QUEUE_KEY, []));
  const head = useRef(localStorage.getItem(HEAD_KEY));
  const busy = useRef(false);
  const flushTimer = useRef(null);
  const me = meState || '나';

  useEffect(() => { save(CACHE_KEY, data); }, [data]);

  const notify = useCallback(msg => { setToast(msg); setTimeout(() => setToast(t => (t === msg ? null : t)), 2600); }, []);
  const persistQueue = () => { save(QUEUE_KEY, queue.current); setPending(queue.current.length); };
  const setMe = useCallback(n => { localStorage.setItem(ME_KEY, n); setMeState(n); }, []);

  const applyLocal = useCallback((table, op, row) => {
    setData(d => ({ ...d, [table]: applyOps(d[table], [{ op, row }]) }));
  }, []);

  // 보낼 수정 → 받을 수정 순서로 한 번 동기화
  const sync = useCallback(async () => {
    if (!remote || !navigator.onLine || busy.current) return;
    busy.current = true; setSyncing(true);
    try {
      // 1) 보내기: 테이블마다 최신 파일을 읽고, 내 수정만 얹어서 저장 (충돌하면 다시 시도)
      const batch = queue.current.slice();
      if (batch.length) {
        for (const t of TABLES) {
          const ops = batch.filter(q => q.table === t);
          if (!ops.length) continue;
          for (let attempt = 0; ; attempt++) {
            const { data: cur, sha } = await readJson(`data/${t}.json`);
            try {
              await writeJson(`data/${t}.json`, applyOps(cur || [], ops), sha, `${me}: ${t} ${ops.length}건 수정`);
              break;
            } catch (e) {
              if ((e.status === 409 || e.status === 422) && attempt < 4) continue;
              throw e;
            }
          }
        }
        queue.current = queue.current.slice(batch.length);
        persistQueue();
      }
      // 2) 받기: 저장소가 바뀌었을 때만 전부 다시 읽음
      const h = await headSha();
      if (h !== head.current) {
        const files = h === 'empty' ? TABLES.map(() => ({ data: [] })) : await Promise.all(TABLES.map(t => readJson(`data/${t}.json`)));
        const next = empty();
        TABLES.forEach((t, i) => { next[t] = applyOps(files[i].data || [], queue.current.filter(q => q.table === t)); });
        setData(next);
        head.current = h;
        localStorage.setItem(HEAD_KEY, h);
        prefetchFiles(next.bookings);
      }
      setLoaded(true); setLoadError('');
    } catch (e) {
      const msg = e.status === 401 || e.status === 403 || e.status === 404 ? '링크(열쇠)가 만료됐거나 잘못됐어요' : e.status ? `동기화 실패: ${e.message}` : '인터넷 연결을 확인해 주세요';
      setLoadError(msg);
      if (e.status) notify(msg);
    } finally {
      busy.current = false; setSyncing(false);
    }
  }, [remote, me, notify]);

  useEffect(() => {
    if (!remote) return;
    sync();
    const tick = setInterval(() => { if (document.visibilityState === 'visible') sync(); }, POLL_SECONDS * 1000);
    const wake = () => { if (document.visibilityState === 'visible') sync(); };
    const on = () => { setOnline(true); sync(); };
    const off = () => setOnline(false);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [remote, sync]);

  // 연달아 고치면 1.5초 모아서 한 번에 보냄
  const scheduleFlush = useCallback(() => {
    clearTimeout(flushTimer.current);
    flushTimer.current = setTimeout(sync, 1500);
  }, [sync]);

  const upsert = useCallback((table, row) => {
    const full = { ...row, updated_by: me, updated_at: new Date().toISOString() };
    applyLocal(table, 'upsert', full);
    if (remote) { queue.current.push({ table, op: 'upsert', row: full }); persistQueue(); scheduleFlush(); }
    return full;
  }, [me, remote, applyLocal, scheduleFlush]);

  const remove = useCallback((table, id) => {
    applyLocal(table, 'delete', { id });
    if (remote) { queue.current.push({ table, op: 'delete', row: { id } }); persistQueue(); scheduleFlush(); }
  }, [remote, applyLocal, scheduleFlush]);

  const value = useMemo(() => {
    const setting = id => data.settings.find(s => s.id === id)?.value;
    const trip = setting('trip') || null;
    const stays = trip?.stays || [];
    const days = trip ? dateRange(trip.start, trip.end) : [];
    const stayFor = d => stays.find(s => s.from <= d && d < s.to) || (trip && d === trip.end ? stays.at(-1) : null);
    // 도시 목록·도시별 일수는 여행 설정(숙소)에서 자동으로 만듦
    const cities = [...new Set(stays.map(s => s.city).filter(Boolean))];
    const cityNights = Object.fromEntries(cities.map(c => [c, stays.filter(s => s.city === c).reduce((n, s) => n + nights(s.from, s.to), 0)]));
    const people = trip?.people?.length === 2 ? trip.people : ['나', '짝꿍'];
    return {
      data, upsert, remove, online, pending, syncing, sync, me, setMe, notify, toast, remote, loaded, loadError,
      setting, trip, days, stayFor, cities, cityNights, people,
      nameOf: n => n || '',
      place: id => data.places.find(p => p.id === id),
      booking: id => data.bookings.find(b => b.id === id),
      saveSetting: (id, v) => upsert('settings', { id, value: v }),
    };
  }, [data, upsert, remove, online, pending, syncing, sync, me, setMe, notify, toast, remote, loaded, loadError]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
