import { useEffect, useState } from 'react';
import { parseKey, parseRepo, setConn, clearKey, checkAccess, findRepo } from '../lib/github';
import { standalone, isIOS, isAndroid, canPrompt, onPromptChange, promptInstall } from '../lib/platform';
const GUIDE = `${import.meta.env.BASE_URL}guide.html`;

const LINKS = {
  signup: 'https://github.com/signup',
  repo: 'https://github.com/new?name=miniplan-data&visibility=private&description=%EB%AF%B8%EB%8B%88%ED%94%8C%EB%9E%9C+%EC%97%AC%ED%96%89+%EB%8D%B0%EC%9D%B4%ED%84%B0',
  token: 'https://github.com/settings/personal-access-tokens/new?name=miniplan&description=%EB%AF%B8%EB%8B%88%ED%94%8C%EB%9E%9C+%EC%95%B1+%EC%97%B0%EA%B2%B0%EC%9A%A9&expires_in=366&contents=write',
};
const E = ({ children }) => <b className="en">{children}</b>;

// 여행 만드는 사람: GitHub 준비 3단계 → 열쇠 붙여 넣기
const NEW_STEPS = [
  {
    title: 'GitHub 가입하기',
    body: <>
      <p>여행 내용을 저장할 무료 보관함이 필요해요. 이미 계정이 있으면 "다음"을 누르세요.</p>
      <ol><li>아래 버튼을 눌러 이메일, 비밀번호, 아이디(영어)를 넣어요.</li><li>이메일로 온 숫자 코드를 넣으면 끝!</li><li>다 했으면 이 앱으로 돌아와요.</li></ol>
      <p className="tip">💡 GitHub 화면은 영어예요. 누를 버튼은 <E>이렇게</E> 표시할게요.</p>
    </>,
    link: ['GitHub 가입하러 가기', LINKS.signup],
  },
  {
    title: '여행 보관함 만들기',
    body: <>
      <p>버튼을 누르면 이름과 비공개 설정이 이미 채워져 있어요.</p>
      <ol><li>이름이 <E>miniplan-data</E>, <E>Private</E>인지 확인</li><li>맨 아래 초록색 <E>Create repository</E> 누르기</li><li>이 앱으로 돌아오기</li></ol>
      <p className="warn">⚠️ 꼭 Private(비공개)로 만들어 주세요.</p>
    </>,
    link: ['보관함 만들러 가기', LINKS.repo],
  },
  {
    title: '열쇠(토큰) 만들기',
    body: <>
      <p>앱이 보관함에 저장할 수 있게 해 주는 열쇠예요. 대부분 채워져 있고 <b>한 군데만</b> 고르면 돼요.</p>
      <ol>
        <li><E>Repository access</E>에서 <E>Only select repositories</E></li>
        <li><E>Select repositories</E> → <E>miniplan-data</E> 고르기</li>
        <li>맨 아래 <E>Generate token</E> → 한 번 더 <E>Generate token</E></li>
        <li><b>github_pat_</b>로 시작하는 글자 옆 복사 버튼(📋) 누르기</li>
        <li>이 앱으로 돌아오기</li>
      </ol>
      <p className="warn">⚠️ 열쇠는 그 화면을 벗어나면 다시 볼 수 없어요. 복사하고 바로 돌아오세요.</p>
    </>,
    link: ['열쇠 만들러 가기', LINKS.token],
  },
];

export default function Welcome({ onDone }) {
  const [mode, setModeRaw] = useState(() => sessionStorage.getItem('mpb-wmode') || null); // null | 'invite' | 'new'
  const [step, setStepRaw] = useState(() => Number(sessionStorage.getItem('mpb-wstep') || 0));
  const [skipInstall, setSkipInstall] = useState(() => !(isIOS || isAndroid) || standalone || sessionStorage.getItem('mpb-skipinstall'));
  const [can, setCan] = useState(canPrompt);
  useEffect(() => onPromptChange(setCan), []);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // GitHub에 다녀오는 사이 앱이 새로 열려도 단계를 이어서
  const setMode = m => { setModeRaw(m); m ? sessionStorage.setItem('mpb-wmode', m) : sessionStorage.removeItem('mpb-wmode'); setMsg(''); setText(''); };
  const setStep = n => { setStepRaw(n); sessionStorage.setItem('mpb-wstep', n); window.scrollTo(0, 0); };
  useEffect(() => { if (mode !== 'new') setStep(0); }, [mode]);

  async function paste() {
    try { const t = await navigator.clipboard.readText(); if (t) setText(t); else setMsg('복사한 내용이 없어요.'); }
    catch { setMsg('붙여 넣기가 막혀 있어요. 칸을 길게 눌러 "붙여넣기"를 눌러 주세요.'); }
  }

  async function submit() {
    setMsg('');
    const k = parseKey(text);
    if (!k) { setMsg(mode === 'invite' ? '링크를 찾지 못했어요. 카톡으로 받은 링크 전체를 붙여 넣어 주세요.' : '열쇠를 찾지 못했어요. github_pat_ 으로 시작하는 글자 전체를 붙여 넣어 주세요.'); return; }
    setBusy(true);
    try {
      let repo = parseRepo(text);
      if (!repo) {
        if (mode === 'invite') { setMsg('링크가 잘렸어요. 링크 전체를 다시 복사해 주세요.'); setBusy(false); return; }
        repo = await findRepo(k);
      }
      setConn(k, repo);
      if (!(await checkAccess())) { clearKey(); setMsg('이 열쇠로는 보관함을 열 수 없어요. 3단계에서 miniplan-data를 골랐는지 확인해 주세요.'); setBusy(false); return; }
      sessionStorage.removeItem('mpb-wmode'); sessionStorage.removeItem('mpb-wstep');
      onDone();
    } catch (e) {
      clearKey();
      setMsg(e.status === 0 ? '인터넷 연결을 확인해 주세요.' : e.message);
      setBusy(false);
    }
  }

  const head = <><img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="login-icon" /><h1>미니플랜</h1></>;

  const skip = () => { sessionStorage.setItem('mpb-skipinstall', '1'); setSkipInstall(true); };

  // 0-1) 안드로이드: 크롬에서 앱 설치 (크롬과 설치한 앱은 저장 공간을 같이 써서 언제 설치해도 괜찮음)
  if (!skipInstall && isAndroid) return (
    <div className="login">
      {head}
      <p>함께 쓰는 여행 일정 앱이에요. (1~6명)<br /><b>먼저 홈 화면에 설치</b>해 주세요.</p>
      {can ? (
        <button className="btn p" onClick={async () => { if (await promptInstall()) setMsg('설치했어요! 홈 화면의 미니플랜 아이콘으로 열어 주세요.'); }}>📲 미니플랜 앱 설치하기</button>
      ) : (
        <div className="wsteps">
          <div><span>1</span>크롬 오른쪽 위 <b>⋮</b> 메뉴 누르기</div>
          <div><span>2</span><b>홈 화면에 추가</b> 또는 <b>앱 설치</b> → <b>설치</b></div>
          <div><span>3</span>홈 화면에 생긴 <b>미니플랜</b> 아이콘으로 열기</div>
        </div>
      )}
      {msg && <p className="ok">{msg}</p>}
      <p className="muted small">크롬에서 열어 주세요. 삼성 인터넷이면 아래 메뉴 ≡ → 현재 페이지 추가 → 홈 화면이에요.</p>
      <button className="linkbtn center" onClick={skip}>그냥 브라우저에서 쓸게요 ›</button>
    </div>
  );

  // 0-2) 아이폰 사파리: 먼저 홈 화면에 추가 (홈 화면 앱은 저장 공간이 따로라서)
  if (!skipInstall) return (
    <div className="login">
      {head}
      <p>함께 쓰는 여행 일정 앱이에요. (1~6명)<br /><b>먼저 홈 화면에 추가</b>해 주세요.</p>
      <div className="wsteps">
        <div><span>1</span>화면 아래 공유 버튼 <b>□↑</b> 누르기</div>
        <div><span>2</span><b>홈 화면에 추가</b> → <b>추가</b></div>
        <div><span>3</span>홈 화면에 생긴 <b>미니플랜</b> 아이콘으로 열기</div>
      </div>
      <p className="muted small">공유 버튼이 안 보이면 화면을 살짝 위로 올려 보세요.</p>
      <button className="linkbtn center" onClick={skip}>그냥 사파리에서 쓸게요 ›</button>
    </div>
  );

  if (!mode) return (
    <div className="login">
      {head}
      <p>함께 쓰는 여행 일정 앱이에요. (1~6명)</p>
      <button className="btn p" onClick={() => setMode('invite')}>💌 초대 링크를 받았어요</button>
      <button className="btn s" onClick={() => setMode('new')}>🧳 여행을 새로 만들어요</button>
      <p className="muted small">한 사람만 여행을 만들고, 나머지는 초대 링크로 들어와요.</p>
    </div>
  );

  if (mode === 'invite') return (
    <div className="login">
      {head}
      <p>카톡으로 받은 초대 링크를 <b>길게 눌러 복사</b>한 뒤 붙여 넣어 주세요.</p>
      <textarea className="keybox" rows={3} placeholder="https://…/miniplan-beta/#k=…" value={text} onChange={e => setText(e.target.value)} />
      <button className="btn s" onClick={paste}>📋 복사한 링크 붙여 넣기</button>
      <button className="btn p" disabled={busy || !text.trim()} onClick={submit}>{busy ? '확인 중…' : '들어가기'}</button>
      <button className="linkbtn center" onClick={() => setMode(null)}>‹ 처음으로</button>
      {msg && <p className="err">{msg}</p>}
    </div>
  );

  // 여행 새로 만들기: 1~3 GitHub 준비, 4 열쇠 붙여 넣기
  const total = NEW_STEPS.length + 1;
  const s = NEW_STEPS[step];
  return (
    <div className="login wguide">
      <div className="dots">{Array.from({ length: total }, (_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
      <small className="muted">{step + 1} / {total}</small>
      {s ? (
        <>
          <h2>{s.title}</h2>
          <div className="wbody">{s.body}</div>
          <a className="btn p" href={s.link[1]} target="_blank" rel="noreferrer">{s.link[0]} ↗</a>
          <button className="btn s" onClick={() => setStep(step + 1)}>다 했어요, 다음 ›</button>
        </>
      ) : (
        <>
          <h2>열쇠 붙여 넣기</h2>
          <div className="wbody"><p>3단계에서 복사한 <b>github_pat_…</b> 열쇠를 붙여 넣어 주세요. 연결되면 여행 만들기가 시작돼요.</p></div>
          <textarea className="keybox" rows={3} placeholder="github_pat_…" value={text} onChange={e => setText(e.target.value)} />
          <button className="btn s" onClick={paste}>📋 복사한 열쇠 붙여 넣기</button>
          <button className="btn p" disabled={busy || !text.trim()} onClick={submit}>{busy ? '보관함 찾는 중…' : '연결하기'}</button>
        </>
      )}
      <div className="wnav">
        <button className="linkbtn" onClick={() => (step ? setStep(step - 1) : setMode(null))}>‹ 이전</button>
        <a className="linkbtn" href={GUIDE} target="_blank" rel="noreferrer">전체 가이드 보기</a>
      </div>
      {msg && <p className="err">{msg}</p>}
    </div>
  );
}
