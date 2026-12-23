// 일정 블록 색 10단계 (연한 하늘색 → 깊은 남색)
export const SWATCHES = ['#E3F4FF', '#C4E7FF', '#9ED6FA', '#6EC1F2', '#3FA9E6', '#1E8FD6', '#2F6BFF', '#2350C8', '#1D3C94', '#16325C'];

export const EVENT_CATS = ['관광', '이동', '식사', '숙소', '휴식', '기타'];
export const CAT_COLOR = { 관광: 6, 이동: 4, 식사: 2, 숙소: 8, 휴식: 1, 기타: 3 };

export const BOOKING_CATS = ['항공', '열차', '숙소', '입장권', '기타'];
export const BOOKING_COLOR = { 항공: '#2F6BFF', 열차: '#1FA7C4', 숙소: '#1D3C94', 입장권: '#3FA9E6', 기타: '#7B8DA8' };

export const RESERVATION = ['예약 필요', '예약 완료', '현장 구매', '무료', '선택'];

export const EXPENSE_CATS = ['숙소', '식비', '교통', '관광·입장', '항공·패스·보험', '기타'];

// 고를 수 있는 통화 (원화는 항상 포함)
export const ALL_CURRENCIES = [
  ['KRW', '한국 원'], ['USD', '미국 달러'], ['EUR', '유로'], ['JPY', '일본 엔'], ['CNY', '중국 위안'], ['GBP', '영국 파운드'],
  ['CHF', '스위스 프랑'], ['CZK', '체코 코루나'], ['HUF', '헝가리 포린트'], ['PLN', '폴란드 즐로티'], ['DKK', '덴마크 크로네'],
  ['SEK', '스웨덴 크로나'], ['NOK', '노르웨이 크로네'], ['TRY', '튀르키예 리라'], ['THB', '태국 바트'], ['VND', '베트남 동'],
  ['TWD', '대만 달러'], ['HKD', '홍콩 달러'], ['SGD', '싱가포르 달러'], ['PHP', '필리핀 페소'], ['IDR', '인도네시아 루피아'],
  ['MYR', '말레이시아 링깃'], ['AUD', '호주 달러'], ['NZD', '뉴질랜드 달러'], ['CAD', '캐나다 달러'], ['MXN', '멕시코 페소'], ['AED', 'UAE 디르함'],
];
export const currencyName = c => ALL_CURRENCIES.find(x => x[0] === c)?.[1] || c;

// 오늘 환율 불러오기 (1단위당 원). 무료 공개 API, 하루 한 번 갱신됨.
export async function fetchRates(codes) {
  const res = await fetch('https://open.er-api.com/v6/latest/KRW');
  const d = await res.json();
  if (d.result !== 'success') throw new Error('환율을 불러오지 못했어요');
  return Object.fromEntries(codes.filter(c => c !== 'KRW' && d.rates[c]).map(c => {
    const v = 1 / d.rates[c];
    return [c, v >= 100 ? Math.round(v) : v >= 1 ? Math.round(v * 100) / 100 : Math.round(v * 10000) / 10000];
  }));
}

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// 구글맵 검색어: 영문(현지) 이름 + 도시가 있으면 이름으로, 없으면 좌표로
const placeQuery = p => (p.name_en ? [p.name_en, p.addr_city].filter(Boolean).join(', ') : p.lat != null ? `${p.lat},${p.lng}` : p.name);
export const mapsLink = p => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(placeQuery(p))}`;
export const mapsSearch = p => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeQuery(p))}`;
