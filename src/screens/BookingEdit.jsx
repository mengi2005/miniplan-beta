import { useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { Sheet, Field } from '../components/ui';
import { Icon } from '../components/Icons';
import { BOOKING_CATS } from '../lib/constants';
import { uploadFile, deleteFile } from '../lib/files';
import { fmtShortW, uid, todayIso, won } from '../lib/time';
import { useBudget } from './Budget';

// 예약 종류 → 지출 분류
const EXP_CAT = { 항공: '항공·패스·보험', 열차: '교통', 숙소: '숙소', 입장권: '관광·입장', 기타: '기타' };
// 예전에 글자로 적은 금액("94,538원")도 숫자로
export const amountNum = v => Number(String(v ?? '').replace(/[^\d.]/g, '')) || 0;

export default function BookingEdit({ initial, onClose, onDeleted }) {
  const { data, days, upsert, remove, notify, me, people, stayFor, place } = useStore();
  const B = useBudget();
  const curs = B.cfg.currencies;
  const { file: initFile, ...rest } = initial;
  const isNew = !initial.id;
  const [b, setB] = useState(() => {
    const v = { category: '기타', title: '', date: null, detail: '', ref_no: '', amount: '', currency: '', payer: people.includes(me) ? me : '', to_expense: true, memo: '', place_id: null, ...rest };
    const old = v.expense_id && data.expenses.find(e => e.id === v.expense_id);
    return { ...v, amount: v.amount === '' ? '' : amountNum(v.amount) || '', currency: v.currency || old?.currency || curs.find(c => c !== 'KRW') || 'KRW' };
  });
  const [file, setFile] = useState(initFile || null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const set = patch => setB(v => ({ ...v, ...patch }));
  const places = useMemo(() => [...data.places].sort((x, y) => x.city.localeCompare(y.city, 'ko') || x.name.localeCompare(y.name, 'ko')), [data.places]);

  async function save() {
    if (!b.title.trim()) { notify('제목을 입력해 주세요'); return; }
    setBusy(true);
    try {
      let fileInfo = {};
      if (file) {
        fileInfo = await uploadFile(file, me);
        if (b.file_path) await deleteFile(b.file_path, me).catch(() => {});
      }
      const id = b.id || uid();
      const amount = amountNum(b.amount);
      let expense_id = b.expense_id || null;
      const old = expense_id && data.expenses.find(e => e.id === expense_id);
      if (amount && b.to_expense) {
        // 지출 기록에 자동으로 (정산 여부·메모 등 지출에서 고친 건 그대로 둠)
        expense_id = expense_id || uid();
        const city = stayFor(b.date)?.city || place(b.place_id)?.city || old?.city || '공통';
        upsert('expenses', { settled: false, memo: '', ...(old || {}), id: expense_id, booking_id: id, item: b.title.trim(), category: EXP_CAT[b.category] || '기타', currency: b.currency, amount, rate: b.currency === 'KRW' ? null : (old && old.currency === b.currency && Number(old.rate)) || B.nowRate(b.currency), payer: b.payer, city, spent_on: old?.spent_on || b.date || todayIso() });
      } else if (old) { remove('expenses', old.id); expense_id = null; }
      upsert('bookings', { ...b, ...fileInfo, id, title: b.title.trim(), amount: amount || '', expense_id });
      onClose();
    } catch (e) {
      notify(`파일을 올리지 못했어요: ${e.message || e}`);
    }
    setBusy(false);
  }

  async function del() {
    if (!confirm(b.expense_id ? '이 예약과 파일, 자동으로 만든 지출 기록을 지울까요?' : '이 예약과 파일을 지울까요?')) return;
    if (b.expense_id) remove('expenses', b.expense_id);
    if (b.file_path) await deleteFile(b.file_path, me).catch(() => {});
    data.events.filter(e => e.booking_id === b.id).forEach(e => upsert('events', { ...e, booking_id: null }));
    remove('bookings', b.id);
    onClose(); onDeleted?.();
  }

  return (
    <Sheet title={isNew ? '예약 올리기' : '예약 수정'} onClose={onClose} onSave={save} saving={busy}
      footer={<div className="btns pad"><button className="btn p" disabled={busy} onClick={save}><Icon.check />{busy ? '올리는 중…' : '저장'}</button></div>}>
      <div className="box">
        <Field label="파일">
          <span className="fname">{file ? file.name : b.file_name || '없음'}</span>
          <button className="chip" onClick={() => input.current.click()}>{file || b.file_path ? '바꾸기' : '고르기'}</button>
        </Field>
        <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) setFile(f); }} />
      </div>
      <div className="box">
        <div className="row wrap">
          {BOOKING_CATS.map(c => <button key={c} className={`chip ${b.category === c ? 'on' : ''}`} onClick={() => set({ category: c })}>{c}</button>)}
        </div>
      </div>
      <div className="box">
        <Field label="제목"><input value={b.title} onChange={e => set({ title: e.target.value })} placeholder="예: 파리 리옹역 → 바젤" /></Field>
        <Field label="날짜">
          <select value={b.date || ''} onChange={e => set({ date: e.target.value || null })}>
            <option value="">날짜 미정</option>
            {days.map((d, i) => <option key={d} value={d}>Day {i + 1} · {fmtShortW(d)}</option>)}
          </select>
        </Field>
        <Field label="내용"><input value={b.detail} onChange={e => set({ detail: e.target.value })} placeholder="12:22 출발 · 좌석 예약 완료" /></Field>
        <Field label="예약번호"><input value={b.ref_no} onChange={e => set({ ref_no: e.target.value })} /></Field>
        <Field label="장소">
          <select value={b.place_id || ''} onChange={e => set({ place_id: e.target.value || null })}>
            <option value="">연결 안 함</option>
            {places.map(p => <option key={p.id} value={p.id}>{p.city} · {p.name}</option>)}
          </select>
        </Field>
        <Field label="메모"><input value={b.memo} onChange={e => set({ memo: e.target.value })} /></Field>
      </div>
      <div className="box">
        <Field label="금액">
          <input inputMode="decimal" value={b.amount === '' ? '' : Number(b.amount).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + (String(b.amount).endsWith('.') ? '.' : '')}
            onChange={e => set({ amount: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" />
          <select value={b.currency} onChange={e => set({ currency: e.target.value })}>{[...new Set([...curs, b.currency])].map(c => <option key={c}>{c}</option>)}</select>
        </Field>
        {amountNum(b.amount) > 0 && b.currency !== 'KRW' && <div className="row muted small">원화 약 {won(amountNum(b.amount) * B.nowRate(b.currency))}원 (오늘 환율 {B.nowRate(b.currency)} · 저장하면 지출에 고정)</div>}
        <Field label="결제">
          <span className="row-inline wrap">{people.map(p => <button key={p} className={`chip ${b.payer === p ? 'on' : ''}`} onClick={() => set({ payer: b.payer === p ? '' : p })}>{p}</button>)}</span>
        </Field>
        <Field label="지출에 기록"><input type="checkbox" checked={!!b.to_expense} onChange={e => set({ to_expense: e.target.checked })} /></Field>
        <div className="row muted small">{b.to_expense ? '저장하면 예산 → 지출 기록에 자동으로 들어가요. 예약을 고치거나 지우면 지출도 같이 바뀌어요.' : '지출 기록에 넣지 않아요.'}</div>
      </div>
      {!isNew && <div className="btns"><button className="btn danger" onClick={del}><Icon.trash />예약 삭제</button></div>}
    </Sheet>
  );
}
