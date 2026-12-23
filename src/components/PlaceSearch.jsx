import { useEffect, useRef, useState } from 'react';
import { hasHangul, searchNominatim, searchPhoton } from '../lib/geo';

// 장소 이름을 치면 후보 목록이 뜨고, 하나를 고르면 onPick(result)
export default function PlaceSearch({ near, onPick, placeholder = '장소 이름 검색 (예: Louvre, 에펠탑)', autoFocus }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const timer = useRef(null);
  const ctrl = useRef(null);
  const ko = hasHangul(q);

  // 영어·현지어는 치는 동안 자동완성
  useEffect(() => {
    clearTimeout(timer.current);
    if (ko || q.trim().length < 2) { if (!ko) setList(null); return; }
    timer.current = setTimeout(async () => {
      ctrl.current?.abort(); ctrl.current = new AbortController();
      setBusy(true); setErr('');
      try { setList(await searchPhoton(q.trim(), near, ctrl.current.signal)); }
      catch (e) { if (e.name !== 'AbortError') setErr('인터넷 연결을 확인해 주세요'); }
      setBusy(false);
    }, 350);
    return () => clearTimeout(timer.current);
  }, [q, ko, near?.lat, near?.lng]);

  // 한국어는 검색 버튼을 눌렀을 때
  async function searchKo() {
    if (!q.trim()) return;
    setBusy(true); setErr('');
    try {
      const s = q.trim();
      let r = await searchNominatim(s, near);
      // 한국어 이름은 띄어쓰기가 달라도 못 찾음 → "도쿄타워"면 "도쿄 타워", "도쿄타 워"…처럼 몇 번 더 (1초에 1번 제한 지킴)
      if (!r.length && !/\s/.test(s) && s.length >= 4) {
        for (const i of [2, 3]) {
          await new Promise(ok => setTimeout(ok, 1100));
          r = await searchNominatim(`${s.slice(0, i)} ${s.slice(i)}`, near);
          if (r.length) break;
        }
      }
      setList(r);
      if (!r.length) setErr('한국어로는 못 찾았어요. 띄어쓰기를 바꾸거나 영어·현지 이름으로 쳐 보세요.');
    } catch { setErr('인터넷 연결을 확인해 주세요'); }
    setBusy(false);
  }

  function pick(r) { onPick(r); setList(null); setQ(''); }

  return (
    <div className="psearch">
      <div className="psearch-in">
        <input value={q} autoFocus={autoFocus} placeholder={placeholder} enterKeyHint="search"
          onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (ko) searchKo(); } }} />
        {ko && <button className="chip on" onClick={searchKo} disabled={busy}>{busy ? '찾는 중…' : '검색'}</button>}
      </div>
      {!ko && busy && <div className="psearch-hint">찾는 중…</div>}
      {err && <div className="psearch-hint warn">{err}</div>}
      {list && list.length === 0 && !busy && !err && <div className="psearch-hint">결과가 없어요. 철자를 바꾸거나 도시 이름을 붙여 보세요.</div>}
      {list && list.length > 0 && (
        <div className="psearch-list">
          {list.map((r, i) => (
            <button key={i} className="psearch-item" onClick={() => pick(r)}>
              <b>{r.name}{r.type && <em>{r.type}</em>}</b>
              <small>{r.address}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// 가장 가까운 여행 도시 (50km 안)
export function nearestCity(lat, lng, stays) {
  let best = null, bd = 50;
  for (const s of stays || []) {
    if (s.lat == null) continue;
    const d = Math.hypot(s.lat - lat, (s.lng - lng) * Math.cos((lat * Math.PI) / 180)) * 111;
    if (d < bd) { bd = d; best = s.city; }
  }
  return best;
}
