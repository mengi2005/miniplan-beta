import { createContext, useContext, useEffect, useState } from 'react';
import { initKeyFromUrl, getKey, inviteLink } from './lib/github';
import { standalone, isIOS, isAndroid, canPrompt, onPromptChange, promptInstall } from './lib/platform';
import { StoreProvider, useStore, getMe } from './lib/store';
import TripSetup from './screens/TripSetup';
import Invite from './screens/Invite';
import { Icon } from './components/Icons';
import { Toast, Page } from './components/ui';
import Welcome from './screens/Welcome';
import { useLiveRates } from './lib/rates';
import Schedule from './screens/Schedule';
import MapScreen from './screens/MapScreen';
import Places from './screens/Places';
import PlaceDetail from './screens/PlaceDetail';
import Bookings from './screens/Bookings';
import BookingDetail from './screens/BookingDetail';
import Budget from './screens/Budget';

const TABS = [
  ['schedule', '일정', Icon.schedule],
  ['map', '지도', Icon.map],
  ['places', '장소', Icon.place],
  ['bookings', '예약', Icon.ticket],
  ['budget', '예산', Icon.wallet],
];

const NavCtx = createContext(null);
export const useNav = () => useContext(NavCtx);

function Shell() {
  const { days, online, pending, remote } = useStore();
  useLiveRates(); // 앱을 켜 둔 동안 10분마다 최신 환율을 받아 둠
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') || sessionStorage.getItem('tab') || 'schedule');
  const [overlays, setOverlays] = useState([]);
  const [date, setDate] = useState(() => {
    const saved = sessionStorage.getItem('date');
    const today = new Date().toISOString().slice(0, 10);
    return saved || (days.includes(today) ? today : days[0]);
  });
  const [mapFocus, setMapFocus] = useState(null);
  const [panel, setPanel] = useState(null); // 'setup' | 'invite'

  useEffect(() => { sessionStorage.setItem('tab', tab); }, [tab]);
  useEffect(() => { if (date) sessionStorage.setItem('date', date); }, [date]);
  useEffect(() => { if (!days.includes(date) && days.length) setDate(days[0]); }, [days, date]);

  const nav = {
    tab, date, setDate, mapFocus,
    go: (t, opts = {}) => {
      if (opts.date) setDate(opts.date);
      setMapFocus(opts.focus || null);
      setOverlays([]);
      setTab(t);
    },
    openPlace: id => setOverlays(o => [...o, { type: 'place', id }]),
    openBooking: id => setOverlays(o => [...o, { type: 'booking', id }]),
    back: () => setOverlays(o => o.slice(0, -1)),
    openSetup: () => setPanel('setup'),
    openInvite: () => setPanel('invite'),
  };

  const top = overlays.at(-1);
  return (
    <NavCtx.Provider value={nav}>
      <div className="app">
        {!online && <div className="offline">오프라인 · 저장된 내용으로 보는 중{pending ? ` · 보낼 수정 ${pending}건` : ''}</div>}
        {!remote && <div className="offline local">로컬 모드 · 이 기기에만 저장돼요</div>}
        <main className="content">
          {tab === 'schedule' && <Schedule />}
          {tab === 'map' && <MapScreen />}
          {tab === 'places' && <Places />}
          {tab === 'bookings' && <Bookings />}
          {tab === 'budget' && <Budget />}
        </main>
        {top?.type === 'place' && <PlaceDetail id={top.id} />}
        {top?.type === 'booking' && <BookingDetail id={top.id} />}
        {panel === 'setup' && <Page><TripSetup onDone={() => setPanel(null)} onCancel={() => setPanel(null)} /></Page>}
        {panel === 'invite' && <Invite onClose={() => setPanel(null)} />}
        <nav className="tabbar">
          {TABS.map(([k, label, I]) => (
            <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => nav.go(k)}>
              <I />{label}
            </button>
          ))}
        </nav>
        <Toast />
        <InstallTip />
      </div>
    </NavCtx.Provider>
  );
}

// 데이터를 불러온 뒤: 여행이 없으면 만들기 → 누구인지 고르기 → 앱
function Gate() {
  const { loaded, loadError, sync, trip, people, setMe } = useStore();
  const [, force] = useState(0);
  if (!loaded) return (
    <div className="login">
      <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="login-icon" />
      <p>{loadError || '여행을 불러오는 중…'}</p>
      {loadError && <button className="btn p" onClick={sync}>다시 시도</button>}
    </div>
  );
  if (!trip) return <><TripSetup first /><Toast /></>;
  const me = getMe();
  if (!me || !people.includes(me)) return (
    <div className="login">
      <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="login-icon" />
      <h1>{trip.name}</h1>
      <p>누가 쓰는 폰인가요? 수정 기록과 정산에 이름이 남아요.</p>
      <div className="who">{people.map(p => <button key={p} className="btn p" onClick={() => { setMe(p); force(n => n + 1); }}>{p}</button>)}</div>
    </div>
  );
  return <Shell />;
}

// 카톡 안 브라우저로 열면 사파리로 넘김 (홈 화면 추가는 사파리에서만 됨)
const inKakao = /KAKAOTALK/i.test(navigator.userAgent);
if (inKakao) location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`;

// 브라우저에서 쓰는 중이면: 홈 화면에 추가하라는 안내 (한 번 닫으면 안 보임)
function InstallTip() {
  const { notify } = useStore();
  const [show, setShow] = useState(() => (isIOS || isAndroid) && !standalone && !localStorage.getItem('mpb-tip'));
  const [can, setCan] = useState(canPrompt);
  useEffect(() => onPromptChange(setCan), []);
  if (!show) return null;
  const close = () => { localStorage.setItem('mpb-tip', '1'); setShow(false); };
  // 안드로이드: 크롬과 설치한 앱이 저장 공간을 같이 써서 링크를 다시 붙여 넣을 필요 없음
  if (isAndroid) return (
    <div className="installtip">
      <b>홈 화면에 설치하면 앱처럼 써요</b>
      <span>{can ? '아래 "설치하기"를 누르면 홈 화면에 미니플랜 아이콘이 생겨요.' : '크롬 오른쪽 위 ⋮ → "홈 화면에 추가" 또는 "앱 설치". 지금 연결 그대로 이어져요.'}</span>
      <div className="tipbtns">
        {can && <button onClick={async () => { if (await promptInstall()) close(); }}>설치하기</button>}
        <button onClick={close}>닫기</button>
      </div>
    </div>
  );
  return (
    <div className="installtip">
      <b>홈 화면에 추가하면 앱처럼 써요</b>
      <span>① 아래 "연결 링크 복사" ② 공유 버튼(□↑) → "홈 화면에 추가" ③ 홈 화면 앱을 열고 "초대 링크를 받았어요"에 붙여 넣기</span>
      <div className="tipbtns">
        {getKey() && <button onClick={async () => { try { await navigator.clipboard.writeText(inviteLink()); notify('연결 링크를 복사했어요'); } catch { notify('복사하지 못했어요'); } }}>연결 링크 복사</button>}
        <button onClick={() => { localStorage.setItem('mpb-tip', '1'); setShow(false); }}>닫기</button>
      </div>
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(() => {
    initKeyFromUrl();
    // 개발할 때 ?local 을 붙이면 저장소 없이 이 기기에서만 테스트
    return Boolean(getKey()) || (import.meta.env.DEV && new URLSearchParams(location.search).has('local'));
  });
  if (!ready) return <Welcome onDone={() => setReady(true)} />;
  return <StoreProvider><Gate /></StoreProvider>;
}
