import { useStore } from '../lib/store';
import { Sheet } from '../components/ui';
import { getKey, inviteLink } from '../lib/github';

// 일행 초대: 링크 하나만 보내면 같은 여행을 같이 보고 고칠 수 있음
export default function Invite({ onClose }) {
  const { trip, people, me, notify } = useStore();
  const others = people.filter(p => p !== me);
  const other = others.length === 1 ? others[0] : '일행';
  const link = getKey() ? inviteLink() : '';
  const text = `${others.length > 1 ? '다들' : other}, 미니플랜에서 "${trip?.name || '여행'}" 같이 짜자! 아이폰은 링크를 열어 홈 화면에 추가한 다음 홈 화면 앱에 이 링크를 붙여 넣고, 안드로이드는 링크를 크롬으로 열면 바로 들어가져.`;

  async function share() {
    try { await navigator.share({ title: '미니플랜 초대', text, url: link }); }
    catch (e) { if (e.name !== 'AbortError') copy(); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(`${text}\n${link}`); notify('복사했어요. 카톡에 붙여 넣어 보내 주세요'); }
    catch { notify('복사하지 못했어요. 링크를 길게 눌러 복사해 주세요'); }
  }

  return (
    <Sheet title={others.length > 1 ? '일행 초대 링크 보내기' : `${other}에게 초대 링크 보내기`} onClose={onClose}>
      {!link ? <p className="pad muted">로컬 모드에서는 초대할 수 없어요.</p> : others.length === 0 ? <p className="pad muted">혼자 하는 여행이에요. 사람을 더하려면 여행 설정에서 인원을 바꿔 주세요.</p> : (
        <>
          <div className="box">
            <div className="row">이 링크를 받은 사람은 GitHub 가입 없이 바로 같은 여행을 보고 고칠 수 있어요.</div>
            <div className="row"><div className="linkbox">{link}</div></div>
          </div>
          <div className="btns pad">
            {navigator.share && <button className="btn p" onClick={share}>카톡 등으로 보내기</button>}
            <button className={`btn ${navigator.share ? 's' : 'p'}`} onClick={copy}>링크 복사</button>
          </div>
          <p className="warn pad small">⚠️ 이 링크는 집 열쇠 같은 거예요. {others.length > 1 ? `${others.join(', ')}` : other}에게만 보내고, 단톡방이나 SNS에는 올리지 마세요.</p>
          <div className="box">
            <div className="row"><b>{others.length > 1 ? '받은 사람이 할 일' : `${other}가 할 일`}</b></div>
            <div className="row small"><b>🍎 아이폰</b></div>
            <div className="row small">1. 카톡에서 링크를 눌러 열기 (사파리로 열려요)</div>
            <div className="row small">2. 아래 공유 버튼(□↑) → <b>홈 화면에 추가</b></div>
            <div className="row small">3. 카톡의 링크를 길게 눌러 <b>복사</b></div>
            <div className="row small">4. 홈 화면의 미니플랜 열기 → "초대 링크를 받았어요" → 붙여 넣기 → 자기 이름 누르기</div>
            <div className="row small"><b>🤖 안드로이드</b></div>
            <div className="row small">1. 카톡에서 링크를 눌러 열기 (크롬으로 열려요) → 바로 연결돼요</div>
            <div className="row small">2. 자기 이름 누르기</div>
            <div className="row small">3. 크롬 ⋮ → <b>홈 화면에 추가</b>(또는 앱 설치). 다시 붙여 넣을 필요 없어요</div>
          </div>
        </>
      )}
    </Sheet>
  );
}
