import { useState } from 'react';
import { parseKey, parseRepo, setConn, clearKey, checkAccess, findRepo } from '../lib/github';

const GUIDE = `${import.meta.env.BASE_URL}guide.html`;

// 처음 열 때: 초대 링크로 들어오기 / GitHub 열쇠로 새로 시작하기
export default function Welcome({ onDone }) {
  const [mode, setMode] = useState(null); // null | 'invite' | 'new'
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function submit() {
    setMsg('');
    const k = parseKey(text);
    if (!k) { setMsg(mode === 'invite' ? '링크를 찾지 못했어요. 카톡으로 받은 링크 전체를 붙여 넣어 주세요.' : '열쇠(토큰)를 찾지 못했어요. github_pat_ 으로 시작하는 글자 전체를 붙여 넣어 주세요.'); return; }
    setBusy(true);
    try {
      let repo = parseRepo(text);
      if (!repo) {
        if (mode === 'invite') { setMsg('링크가 잘렸어요. 링크 전체를 다시 복사해 주세요.'); setBusy(false); return; }
        repo = await findRepo(k);
      }
      setConn(k, repo);
      if (!(await checkAccess())) { clearKey(); setMsg('이 열쇠로는 저장소를 열 수 없어요. 가이드의 3단계를 다시 확인해 주세요.'); setBusy(false); return; }
      onDone();
    } catch (e) {
      clearKey();
      setMsg(e.status === 0 ? '인터넷 연결을 확인해 주세요.' : e.message);
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="login-icon" />
      <h1>미니플랜</h1>
      {!mode && (
        <>
          <p>둘이 함께 쓰는 여행 일정 앱이에요.</p>
          <button className="btn p" onClick={() => setMode('invite')}>초대 링크를 받았어요</button>
          <button className="btn s" onClick={() => setMode('new')}>처음 시작해요 (여행 만들기)</button>
          <a className="guide-link" href={GUIDE} target="_blank" rel="noreferrer">처음이라면 쉬운 가이드 보기 ›</a>
        </>
      )}
      {mode === 'invite' && (
        <>
          <p>카톡으로 받은 초대 링크를 <b>길게 눌러 복사</b>한 뒤 아래에 붙여 넣어 주세요.</p>
          <textarea className="keybox" rows={3} placeholder="https://…/miniplan-beta/#k=…" value={text} onChange={e => setText(e.target.value)} />
          <button className="btn p" disabled={busy || !text.trim()} onClick={submit}>{busy ? '확인 중…' : '들어가기'}</button>
        </>
      )}
      {mode === 'new' && (
        <>
          <p>GitHub에서 만든 <b>열쇠(토큰)</b>를 붙여 넣어 주세요. <code>github_pat_</code>으로 시작해요.</p>
          <textarea className="keybox" rows={3} placeholder="github_pat_…" value={text} onChange={e => setText(e.target.value)} />
          <button className="btn p" disabled={busy || !text.trim()} onClick={submit}>{busy ? '저장소 찾는 중…' : '연결하기'}</button>
          <a className="guide-link" href={GUIDE} target="_blank" rel="noreferrer">열쇠 만드는 법 (가이드) ›</a>
        </>
      )}
      {mode && <button className="linkbtn" onClick={() => { setMode(null); setMsg(''); setText(''); }}>‹ 처음으로</button>}
      {msg && <p className="err">{msg}</p>}
    </div>
  );
}
