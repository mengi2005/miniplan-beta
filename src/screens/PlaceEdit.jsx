import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { Sheet, Field, Stars } from '../components/ui';
import { Icon } from '../components/Icons';
import MapView from '../components/MapView';
import PlaceSearch, { nearestCity } from '../components/PlaceSearch';
import { RESERVATION } from '../lib/constants';
import { coordsFromGoogleUrl, hasHangul } from '../lib/geo';
import { uid } from '../lib/time';

export default function PlaceEdit({ initial, onClose, onDeleted }) {
  const { data, trip, cities: tripCities, upsert, remove, notify } = useStore();
  const isNew = !initial.id;
  const [p, setP] = useState(() => ({
    name: '', name_en: '', kind: '', city: '', zone: '', importance: 2, description: '', duration_min: 60, hours: '', price: '',
    reservation: '', link: '', lat: null, lng: null, addr_city: '', memo: '', ...initial,
  }));
  const [gurl, setGurl] = useState('');
  const [rev, setRev] = useState(0); // 검색·링크로 위치가 바뀌면 지도 핀을 다시 그림
  const set = patch => setP(v => ({ ...v, ...patch }));
  const stays = trip?.stays || [];
  const cities = useMemo(() => [...new Set([...tripCities, ...data.places.map(x => x.city)].filter(Boolean))], [tripCities, data.places]);
  const zones = useMemo(() => [...new Set(data.places.filter(x => x.city === p.city).map(x => x.zone).filter(Boolean))].sort(), [data.places, p.city]);
  // 검색할 때 이 도시 근처를 먼저 보여줌
  const near = stays.find(s => s.city === p.city && s.lat != null) || stays.find(s => s.lat != null);

  function onPick(r) {
    set({
      name: isNew || !p.name ? r.name : p.name,
      name_en: r.name_local || (!hasHangul(r.name) ? r.name : p.name_en),
      kind: p.kind || r.type,
      lat: r.lat, lng: r.lng, addr_city: r.city,
      city: p.city || nearestCity(r.lat, r.lng, stays) || r.city,
    });
    setRev(n => n + 1);
  }

  function applyGoogleUrl(v) {
    setGurl(v);
    const c = coordsFromGoogleUrl(v);
    if (c) { set({ ...c, city: p.city || nearestCity(c.lat, c.lng, stays) || '' }); setRev(n => n + 1); notify('링크에서 위치를 가져왔어요'); }
    else if (/maps\.app\.goo\.gl|goo\.gl\/maps/.test(v)) notify('짧은 공유 링크는 위치를 읽을 수 없어요. 위에서 이름으로 검색해 주세요');
  }

  function save() {
    if (!p.name.trim() || !p.city.trim()) { notify('이름과 도시를 입력해 주세요'); return; }
    upsert('places', { ...p, id: p.id || uid(), name: p.name.trim(), city: p.city.trim(), duration_min: Number(p.duration_min) || 0 });
    onClose();
  }

  function del() {
    if (!confirm(`"${p.name}"을(를) 지울까요? 연결된 일정은 장소 연결만 풀려요.`)) return;
    data.events.filter(e => e.place_id === p.id).forEach(e => upsert('events', { ...e, place_id: null }));
    remove('places', p.id);
    onClose(); onDeleted?.();
  }

  const hasPos = p.lat != null && p.lng != null;
  return (
    <Sheet title={isNew ? '장소 추가' : '장소 수정'} onClose={onClose} onSave={save}
      footer={<div className="btns pad"><button className="btn p" onClick={save}><Icon.check />저장</button></div>}>
      <div className="box">
        <div className="row"><b>장소 찾기</b><span className="muted right">고르면 이름·위치가 채워져요</span></div>
        <div className="row"><PlaceSearch near={near} onPick={onPick} autoFocus={isNew && !hasPos} /></div>
        {hasPos ? (
          <>
            <MapView className="mini edit" fitKey={`pin-${rev}`}
              markers={[{ id: `me${rev}`, lat: p.lat, lng: p.lng, kind: 'stop', label: '★', draggable: true }]}
              onDrag={(_, ll) => set(ll)} onLongPress={ll => { set(ll); setRev(n => n + 1); }} />
            <div className="row muted small">위치가 조금 다르면 핀을 끌어서 옮기세요.</div>
          </>
        ) : <div className="row muted small">검색에 안 나오면 아래 "직접 입력"을 쓰거나, 지도 탭에서 그 자리를 길게 눌러 추가할 수 있어요.</div>}
      </div>
      <div className="box">
        <Field label="이름"><input value={p.name} onChange={e => set({ name: e.target.value })} placeholder="예: 루브르 박물관" /></Field>
        <Field label="현지 이름"><input value={p.name_en} onChange={e => set({ name_en: e.target.value })} placeholder="구글맵에서 찾을 이름 예: Louvre Museum" /></Field>
        <Field label="종류"><input value={p.kind} onChange={e => set({ kind: e.target.value })} placeholder="예: 미술관, 식당, 전망대" /></Field>
        <Field label="도시">
          <input list="city-list" value={p.city} onChange={e => set({ city: e.target.value })} placeholder="여행 설정의 도시" />
          <datalist id="city-list">{cities.map(c => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="구역">
          <input list="zone-list" value={p.zone} onChange={e => set({ zone: e.target.value })} placeholder="선택 · 예: 구시가지" />
          <datalist id="zone-list">{zones.map(z => <option key={z} value={z} />)}</datalist>
        </Field>
        <Field label="중요도"><Stars n={p.importance} onChange={i => set({ importance: i })} /><span className="muted">{['', '선택', '권장', '필수'][p.importance]}</span></Field>
      </div>
      <div className="box">
        <div className="row"><textarea rows={3} placeholder="설명" value={p.description} onChange={e => set({ description: e.target.value })} /></div>
      </div>
      <div className="box">
        <Field label="소요(분)"><input type="number" inputMode="numeric" value={p.duration_min} onChange={e => set({ duration_min: e.target.value })} /></Field>
        <Field label="운영"><input value={p.hours} onChange={e => set({ hours: e.target.value })} placeholder="09:00~18:00, 화 휴관" /></Field>
        <Field label="가격"><input value={p.price} onChange={e => set({ price: e.target.value })} placeholder="예: 20,000원" /></Field>
        <Field label="예약">
          <select value={p.reservation} onChange={e => set({ reservation: e.target.value })}>
            <option value="">-</option>{RESERVATION.map(r => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="링크"><input type="url" value={p.link} onChange={e => set({ link: e.target.value })} placeholder="https://" /></Field>
        <Field label="메모"><input value={p.memo} onChange={e => set({ memo: e.target.value })} /></Field>
      </div>
      <details className="box more">
        <summary>직접 입력 (구글맵 링크·좌표)</summary>
        <Field label="구글맵 링크"><input value={gurl} onChange={e => applyGoogleUrl(e.target.value)} placeholder="컴퓨터에서 복사한 구글맵 주소" /></Field>
        <Field label="위도"><input inputMode="decimal" value={p.lat ?? ''} onChange={e => { set({ lat: e.target.value === '' ? null : Number(e.target.value) }); setRev(n => n + 1); }} /></Field>
        <Field label="경도"><input inputMode="decimal" value={p.lng ?? ''} onChange={e => { set({ lng: e.target.value === '' ? null : Number(e.target.value) }); setRev(n => n + 1); }} /></Field>
      </details>
      {!isNew && <div className="btns"><button className="btn danger" onClick={del}><Icon.trash />장소 삭제</button></div>}
    </Sheet>
  );
}
