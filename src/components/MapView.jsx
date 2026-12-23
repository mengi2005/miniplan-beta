import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-leaflet';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const KO = ['coalesce', ['get', 'name:ko'], ['get', 'name']];
// 지도를 처음 불러올 때 한 번: 글자는 한국어 이름 우선, 색은 앱에 맞게
function koLabels(ml) {
  for (const l of ml.getStyle()?.layers || []) {
    // 앱 색에 맞추기: 물은 하늘색, 공원은 연한 초록, 도로 번호판은 숨김
    if (l.type === 'fill' && /water/.test(l.id)) ml.setPaintProperty(l.id, 'fill-color', '#CFE8FA');
    if (l.type === 'fill' && /park|wood|grass/.test(l.id)) ml.setPaintProperty(l.id, 'fill-color', '#E3F1DF');
    if (/shield/.test(l.id)) { ml.setLayoutProperty(l.id, 'visibility', 'none'); continue; }
    if (l.type !== 'symbol') continue;
    const tf = ml.getLayoutProperty(l.id, 'text-field');
    if (tf && JSON.stringify(tf).includes('name')) ml.setLayoutProperty(l.id, 'text-field', KO);
  }
}

// markers: [{ id, lat, lng, kind: 'stop'|'place'|'stay', label, level, planned }]
// onLongPress(latlng): 지도를 길게 누르면 호출 · 마커에 draggable: true 이면 끌어서 옮기고 onDrag(p, {lat,lng})
export default function MapView({ markers, route, onMarker, onDrag, onLongPress, focusId, fitKey, padBottom = 40, className = '' }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const refs = useRef({});
  const longPress = useRef(onLongPress);
  longPress.current = onLongPress;
  const drag = useRef(onDrag);
  drag.current = onDrag;

  useEffect(() => {
    map.current = L.map(box.current, { zoomControl: false, attributionControl: true, tapHold: true }).setView([30, 10], 2);
    // OpenFreeMap: 키·사용량 제한 없는 무료 지도. 지명은 한국어 이름이 있으면 한국어로.
    const gl = L.maplibreGL({ style: MAP_STYLE, attribution: '© OpenFreeMap © OpenStreetMap' }).addTo(map.current);
    const ml = gl.getMaplibreMap();
    ml.once('load', () => koLabels(ml));
    map.current.on('contextmenu', e => longPress.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    layer.current = L.layerGroup().addTo(map.current);
    const ro = new ResizeObserver(() => map.current?.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); map.current.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current; if (!m) return;
    layer.current.clearLayers();
    refs.current = {};
    const pts = markers.filter(p => p.lat != null && p.lng != null);
    if (route?.length > 1) {
      L.polyline(route, { color: '#2F6BFF', weight: 3, dashArray: '7 7', opacity: 0.9 }).addTo(layer.current);
    }
    for (const p of pts) {
      const html = p.kind === 'stay'
        ? '<div class="pin stay"><svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 12v7h5v-5h4v5h5v-7l-7-6z" fill="#fff"/></svg></div>'
        : `<div class="pin ${p.kind} lv${p.level || 2} ${p.planned ? 'planned' : ''}">${p.label ?? ''}</div>`;
      const size = p.kind === 'place' ? 22 : 30;
      const mk = L.marker([p.lat, p.lng], {
        icon: L.divIcon({ html, className: 'pin-wrap', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
        zIndexOffset: p.kind === 'stop' ? 1000 : p.kind === 'stay' ? 500 : 0,
        draggable: !!p.draggable,
      }).addTo(layer.current);
      if (p.draggable) mk.on('dragend', () => { const ll = mk.getLatLng(); drag.current?.(p, { lat: ll.lat, lng: ll.lng }); });
      if (onMarker) mk.on('click', () => onMarker(p));
      refs.current[p.id] = mk;
    }
    if (pts.length === 1) m.setView([pts[0].lat, pts[0].lng], 15);
    else if (pts.length) m.fitBounds(L.latLngBounds(pts.map(p => [p.lat, p.lng])), { paddingTopLeft: [30, 80], paddingBottomRight: [30, padBottom], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, padBottom, markers.length, JSON.stringify(markers.map(m => [m.id, m.label, m.planned, m.draggable ? 0 : m.lat, m.draggable ? 0 : m.lng]))]);

  useEffect(() => {
    const mk = refs.current[focusId];
    if (mk && map.current) map.current.flyTo(mk.getLatLng(), Math.max(map.current.getZoom(), 15), { duration: 0.5 });
  }, [focusId]);

  return <div ref={box} className={`mapview ${className}`} />;
}
