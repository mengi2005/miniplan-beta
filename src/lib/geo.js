// 장소 검색 (해외). 무료 OpenStreetMap 기반.
// - 영어·현지어: Photon (입력하는 동안 자동완성)
// - 한국어: Nominatim (검색 버튼을 누를 때만. 1초에 1번 제한이 있어 자동완성에는 못 씀)

export const hasHangul = s => /[가-힣ㄱ-ㅎ]/.test(s);

const TYPE_KO = {
  restaurant: '식당', cafe: '카페', fast_food: '패스트푸드', bar: '바', pub: '펍', bakery: '빵집', ice_cream: '아이스크림',
  confectionery: '디저트', biergarten: '비어가든', museum: '박물관', gallery: '미술관', attraction: '명소', viewpoint: '전망대',
  monument: '기념물', memorial: '기념물', castle: '성', palace: '궁전', church: '교회', cathedral: '대성당', place_of_worship: '종교 시설',
  park: '공원', garden: '정원', square: '광장', bridge: '다리', tower: '탑', theatre: '극장', zoo: '동물원', aquarium: '수족관',
  hotel: '호텔', hostel: '호스텔', guest_house: '게스트하우스', apartment: '숙소', station: '역', halt: '역', stop: '정류장',
  aerodrome: '공항', airport: '공항', bus_station: '버스터미널', ferry_terminal: '선착장', marketplace: '시장', mall: '쇼핑몰',
  department_store: '백화점', supermarket: '마트', city: '도시', town: '마을', village: '마을', island: '섬', beach: '해변',
  peak: '산', lake: '호수', historic: '유적', ruins: '유적', artwork: '예술 작품', information: '안내소',
};
const typeKo = v => TYPE_KO[v] || '';

export async function searchPhoton(q, near, signal) {
  const p = new URLSearchParams({ q, limit: '8' });
  if (near?.lat != null) { p.set('lat', near.lat); p.set('lon', near.lng); }
  const res = await fetch(`https://photon.komoot.io/api/?${p}`, { signal });
  const d = await res.json();
  return (d.features || []).map(f => {
    const x = f.properties; const [lng, lat] = f.geometry.coordinates;
    const city = x.city || x.town || x.village || (x.type === 'city' ? x.name : '') || x.county || '';
    return {
      name: x.name || x.street || '', lat, lng, city, country: x.country || '', type: typeKo(x.osm_value),
      address: [x.street && `${x.street}${x.housenumber ? ' ' + x.housenumber : ''}`, city, x.country].filter(Boolean).join(', '),
    };
  }).filter(r => r.name);
}

export async function searchNominatim(q, near) {
  const p = new URLSearchParams({ q, format: 'jsonv2', limit: '8', 'accept-language': 'ko', addressdetails: '1', namedetails: '1' });
  if (near?.lat != null) { const d = 1.5; p.set('viewbox', `${near.lng - d},${near.lat + d},${near.lng + d},${near.lat - d}`); }
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${p}`);
  return (await res.json()).map(toResult);
}

export async function reverse(lat, lng) {
  const p = new URLSearchParams({ lat, lon: lng, format: 'jsonv2', 'accept-language': 'ko', addressdetails: '1', namedetails: '1', zoom: '18' });
  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${p}`);
  const x = await res.json();
  return x && !x.error ? toResult(x) : null;
}

function toResult(x) {
  const a = x.address || {}; const n = x.namedetails || {};
  const city = a.city || a.town || a.village || a.municipality || a.county || '';
  return {
    name: x.name || n.name || x.display_name.split(',')[0],
    name_local: n.name || '', // 현지 이름 (구글맵 검색용)
    lat: Number(x.lat), lng: Number(x.lon), city, country: a.country || '', type: typeKo(x.type),
    address: x.display_name.split(',').slice(1, 4).join(',').trim(),
  };
}

// 구글맵 주소(컴퓨터에서 복사한 긴 링크)에서 좌표 꺼내기
export function coordsFromGoogleUrl(url) {
  const m = String(url).match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || String(url).match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || String(url).match(/[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}
