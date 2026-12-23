import { useState } from 'react';
import { useStore } from '../lib/store';
import { Field } from '../components/ui';
import { Icon } from '../components/Icons';
import PlaceSearch from '../components/PlaceSearch';
import { ALL_CURRENCIES, fetchRates } from '../lib/constants';
import { addDays, fmtShortW, nights, todayIso, uid } from '../lib/time';

// 여행 설정: 처음엔 단계별로, 나중에 고칠 땐 한 화면에 모두
export default function TripSetup({ first, onDone, onCancel }) {
  const { trip, setting, saveSetting, setMe, me, notify } = useStore();
  const budget = setting('budget') || {};
  const start0 = trip?.start || addDays(todayIso(), 30);
  const [t, setT] = useState(() => ({
    name: '', start: start0, end: addDays(start0, 4), people: ['', ''], stays: [], ...(trip || {}),
  }));
  const [myIdx, setMyIdx] = useState(() => Math.max(0, (trip?.people || []).indexOf(me)));
  const [currencies, setCurrencies] = useState(() => budget.currencies || ['KRW']);
  const [rates, setRates] = useState(() => ({ KRW: 1, ...(budget.rates || {}) }));
  const [total, setTotal] = useState(() => budget.total || 0);
  const [step, setStep] = useState(0);
  const [loadingRates, setLoadingRates] = useState(false);
  const set = p => setT(v => ({ ...v, ...p }));
  const EX = ['예: 지수', '예: 민호', '예: 서연', '예: 도윤', '예: 하은', '예: 준우'];
  const num = v => Number(String(v).replace(/[^\d]/g, '')) || 0;

  const steps = [
    { title: '어떤 여행인가요?', body: basics, ok: () => t.name.trim() && t.start && t.end && t.start <= t.end, why: '여행 이름과 날짜를 확인해 주세요' },
    { title: '누구와 가나요?', body: people, ok: () => t.people.every(p => p.trim()) && new Set(t.people.map(p => p.trim())).size === t.people.length, why: '이름을 모두, 서로 다르게 적어 주세요' },
    { title: '어느 도시에 머무나요?', body: stays, ok: () => staysOk(), why: '도시를 하나 이상 넣고, 날짜가 여행 기간 안인지 확인해 주세요' },
    { title: '어떤 돈을 쓰나요?', body: money, ok: () => currencies.every(c => c === 'KRW' || Number(rates[c]) > 0), why: '고른 통화의 환율을 넣어 주세요' },
  ];

  function staysOk() {
    if (!t.stays.length) return false;
    return t.stays.every(s => s.city.trim() && s.from && s.to && s.from < s.to && s.from >= t.start && s.to <= addDays(t.end, 1));
  }

  async function loadRates(list = currencies) {
    setLoadingRates(true);
    try { const got = await fetchRates(list); setRates(r => ({ ...r, ...got })); notify('최신 환율을 불러왔어요'); }
    catch { notify('환율을 불러오지 못했어요. 직접 입력해 주세요'); }
    setLoadingRates(false);
  }

  function toggleCur(c) {
    if (c === 'KRW') return;
    const next = currencies.includes(c) ? currencies.filter(x => x !== c) : [...currencies, c];
    setCurrencies(next);
    if (!currencies.includes(c) && !rates[c]) loadRates([c]);
  }

  function finish() {
    const bad = steps.find(s => !s.ok());
    if (bad) { notify(bad.why); return; }
    const people = t.people.map(p => p.trim());
    const stays = [...t.stays].sort((a, b) => (a.from < b.from ? -1 : 1)).map(s => ({ ...s, city: s.city.trim() }));
    saveSetting('trip', { ...t, name: t.name.trim(), people, stays });
    const r = Object.fromEntries(Object.entries(rates).filter(([k]) => currencies.includes(k)).map(([k, v]) => [k, Number(v) || 0]));
    saveSetting('budget', { ...budget, total: Number(total) || 0, currencies, rates: { ...r, KRW: 1 } });
    if (first || !people.includes(me)) setMe(people[myIdx] || people[0]);
    notify(first ? '여행을 만들었어요' : '여행 설정을 저장했어요');
    onDone?.();
  }

  // ---------- 각 부분 ----------
  function basics() {
    return (
      <div className="box">
        <Field label="여행 이름"><input value={t.name} onChange={e => set({ name: e.target.value })} placeholder="예: 우리 첫 일본 여행" /></Field>
        <Field label="출발일"><input type="date" value={t.start} onChange={e => set({ start: e.target.value, end: t.end < e.target.value ? e.target.value : t.end })} /></Field>
        <Field label="돌아오는 날"><input type="date" value={t.end} min={t.start} onChange={e => set({ end: e.target.value })} /></Field>
        <div className="row muted small">{t.start <= t.end ? `${nights(t.start, t.end)}박 ${nights(t.start, t.end) + 1}일` : '날짜를 확인해 주세요'}</div>
      </div>
    );
  }

  // 인원 수 바꾸기: 적어 둔 이름은 남기고 칸만 늘리거나 줄임
  function setCount(n) {
    const p = t.people.slice(0, n);
    while (p.length < n) p.push('');
    set({ people: p });
    if (myIdx >= n) setMyIdx(0);
  }

  function people() {
    return (
      <div className="box">
        <div className="row"><b>몇 명이 가나요?</b></div>
        <div className="row-inline pad-row wrap">
          {[1, 2, 3, 4, 5, 6].map(n => <button key={n} className={`chip ${t.people.length === n ? 'on' : ''}`} onClick={() => setCount(n)}>{n}명</button>)}
        </div>
        {t.people.map((name, i) => (
          <Field key={i} label={`${i + 1}번째`}>
            <input value={name} onChange={e => { const p = [...t.people]; p[i] = e.target.value; set({ people: p }); }} placeholder={EX[i]} />
          </Field>
        ))}
        {t.people.length > 1 && <>
          <div className="row"><b>이 폰을 쓰는 사람은?</b></div>
          <div className="row-inline pad-row wrap">
            {t.people.map((name, i) => <button key={i} className={`chip ${myIdx === i ? 'on' : ''}`} onClick={() => setMyIdx(i)}>{name || `${i + 1}번째`}</button>)}
          </div>
        </>}
        <div className="row muted small">수정 기록과 정산에 이름이 쓰여요. 나중에 여행 설정에서 사람을 더하거나 뺄 수 있어요.</div>
      </div>
    );
  }

  function stays() {
    const addStay = () => {
      const last = [...t.stays].sort((a, b) => (a.from < b.from ? -1 : 1)).at(-1);
      const from = last ? last.to : t.start;
      set({ stays: [...t.stays, { id: uid(), city: '', lodging: '', from, to: t.end > from ? t.end : addDays(from, 1), lat: null, lng: null }] });
    };
    const setStay = (id, p) => set({ stays: t.stays.map(s => (s.id === id ? { ...s, ...p } : s)) });
    return (
      <>
        <p className="muted pad small">머무는 도시(숙소)마다 하나씩 넣어 주세요. 한 도시만 가면 하나만 넣으면 돼요. 일정·지도·식비가 도시별로 나뉘어요.</p>
        {t.stays.map((s, i) => (
          <div key={s.id} className="box stay-edit">
            <div className="row"><b>{i + 1}. {s.city || '새 도시'}</b>
              <button className="chip right" onClick={() => set({ stays: t.stays.filter(x => x.id !== s.id) })}><Icon.trash />빼기</button></div>
            <div className="row"><PlaceSearch near={s.lat != null ? s : null} placeholder="도시나 숙소 이름 검색 (예: Osaka, 오사카)"
              onPick={r => setStay(s.id, { lat: r.lat, lng: r.lng, city: s.city || (r.type === '도시' || r.type === '마을' ? r.name : r.city || r.name), lodging: s.lodging || (r.type === '도시' || r.type === '마을' ? '' : r.name), address: r.address })} /></div>
            {s.lat != null && <div className="row muted small">📍 위치 저장됨 · {s.address || `${s.lat.toFixed(3)}, ${s.lng.toFixed(3)}`}</div>}
            <Field label="도시"><input value={s.city} onChange={e => setStay(s.id, { city: e.target.value })} placeholder="예: 오사카" /></Field>
            <Field label="숙소"><input value={s.lodging} onChange={e => setStay(s.id, { lodging: e.target.value })} placeholder="선택 · 예: 난바 호텔" /></Field>
            <Field label="체크인"><input type="date" value={s.from} min={t.start} max={t.end} onChange={e => setStay(s.id, { from: e.target.value })} /></Field>
            <Field label="체크아웃"><input type="date" value={s.to} min={s.from} max={addDays(t.end, 1)} onChange={e => setStay(s.id, { to: e.target.value })} /></Field>
            {s.from && s.to && <div className="row muted small">{s.from < s.to ? `${fmtShortW(s.from)} ~ ${fmtShortW(s.to)} · ${nights(s.from, s.to)}박` : '체크아웃이 체크인보다 뒤여야 해요'}</div>}
          </div>
        ))}
        <div className="btns"><button className="btn s" onClick={addStay}><Icon.plus />도시 추가</button></div>
      </>
    );
  }

  function money() {
    const others = currencies.filter(c => c !== 'KRW');
    return (
      <>
        <div className="box">
          <div className="row"><b>여행지에서 쓰는 통화</b><span className="muted right">여러 개 골라도 돼요</span></div>
          <div className="row wrap">
            {ALL_CURRENCIES.map(([c, n]) => (
              <button key={c} className={`chip ${currencies.includes(c) ? 'on' : ''}`} onClick={() => toggleCur(c)} disabled={c === 'KRW'}>{n} {c}</button>
            ))}
          </div>
        </div>
        {others.length > 0 && (
          <div className="box">
            <div className="row"><b>환율 (1단위 = 몇 원)</b><button className="chip right" onClick={() => loadRates()} disabled={loadingRates}>{loadingRates ? '불러오는 중…' : '최신 환율 불러오기'}</button></div>
            {others.map(c => (
              <Field key={c} label={c}><input inputMode="decimal" value={rates[c] ?? ''} onChange={e => setRates({ ...rates, [c]: e.target.value.replace(/[^\d.]/g, '') })} placeholder="예: 1450" /><span className="muted">원</span></Field>
            ))}
            <div className="row muted small">지출을 원화로 바꿔 합칠 때 써요. 나중에 예산 → 설정에서 바꿀 수 있어요.</div>
          </div>
        )}
        <div className="box">
          <Field label="총 예산"><input inputMode="numeric" value={total ? Number(total).toLocaleString('ko-KR') : ''} onChange={e => setTotal(num(e.target.value))} placeholder="선택 · 예: 3,000,000" /><span className="muted">원</span></Field>
          <div className="row muted small">모두의 합계. 분류별 예산은 나중에 예산 → 설정에서 나눌 수 있어요.</div>
        </div>
      </>
    );
  }

  // ---------- 화면 ----------
  if (first) {
    const s = steps[step];
    const last = step === steps.length - 1;
    return (
      <div className="setup">
        <div className="setup-top">
          <div className="dots">{steps.map((_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
          <small>{step + 1} / {steps.length}</small>
          <h2>{s.title}</h2>
        </div>
        <div className="setup-body">{s.body()}</div>
        <div className="setup-foot">
          {step > 0 && <button className="btn s" onClick={() => setStep(step - 1)}>이전</button>}
          <button className="btn p" onClick={() => { if (!s.ok()) { notify(s.why); return; } if (last) finish(); else setStep(step + 1); }}>{last ? '여행 만들기' : '다음'}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="setup edit">
      <div className="setup-top"><h2>여행 설정</h2></div>
      <div className="setup-body">
        {steps.map((s, i) => <section key={i}><h4 className="sec">{s.title}</h4>{s.body()}</section>)}
        <p className="muted pad small">날짜를 줄이면 기간 밖의 일정은 안 보이게 돼요(지워지지는 않아요).</p>
      </div>
      <div className="setup-foot">
        <button className="btn s" onClick={onCancel}>취소</button>
        <button className="btn p" onClick={finish}><Icon.check />저장</button>
      </div>
    </div>
  );
}
