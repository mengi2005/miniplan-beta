# 미니플랜 (베타)

1~6명이 함께 쓰는 여행 계획 PWA. 5분 단위 타임테이블 · 지도 · 장소 · 예약 파일 · 예산.

- **사용 가이드**: https://mengi2005.github.io/miniplan-beta/guide.html
- React + Vite, Leaflet + OpenFreeMap(무료 지도, 한국어 지명), GitHub Pages
- 장소 검색: Photon(자동완성) · Nominatim(한국어) — 둘 다 OpenStreetMap 기반 무료 서비스
- 환율: open.er-api.com (무료)

## 데이터는 어디에?

앱 코드는 이 저장소(공개)에 있고, **여행 데이터는 사용자 각자의 비공개 GitHub 저장소**에 JSON으로 저장됩니다.

1. 사용자가 자기 계정에 비공개 저장소 `miniplan-data`를 만듦
2. 그 저장소에만 쓰는 fine-grained 토큰(Contents: Read and write)을 만들어 앱에 붙여 넣음
3. 앱이 저장소를 찾아 연결하고, 여행 설정(날짜·도시·통화·함께 가는 사람 1~6명)을 받음
4. 일행에게는 `#k=<토큰>&r=<저장소>` 초대 링크를 보냄 (토큰·저장소는 기기에만 저장되고 주소창에서 지워짐)

## 개발

```
npm install
npm run dev        # http://localhost:5173/miniplan-beta/?local  (저장소 없이 이 기기에서만)
npm run build
```

`main`에 push하면 GitHub Actions가 Pages로 배포합니다.
