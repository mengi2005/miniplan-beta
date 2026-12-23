import { useStore } from '../lib/store';
import { Sheet } from '../components/ui';
import { getKey, inviteLink } from '../lib/github';

const BASE = `${location.origin}${import.meta.env.BASE_URL}`;

const STEPS = [
  '📱 아이폰 (2분)',
  '1. 위 링크를 눌러 사파리로 열어 주세요.',
  '2. 화면 아래 공유 버튼(□↑) → "홈 화면에 추가"를 눌러 주세요.',
  '3. 이 메시지의 링크를 길게 눌러 복사해 주세요.',
  '4. 홈 화면의 미니플랜을 열고 "초대 링크를 받았어요" → 붙여 넣기 → 내 이름을 눌러 주세요.',
  '',
  '🤖 안드로이드 (1분)',
  '1. 위 링크를 눌러 크롬으로 열면 바로 연결돼요.',
  '2. 내 이름을 눌러 주세요.',
  '3. 크롬 오른쪽 위 ⋮ → "홈 화면에 추가"(또는 "앱 설치")를 눌러 주세요.',
];

// 일행 초대: 링크 + 폰별 안내 문구를 통째로 보내면 받은 사람이 그대로 따라 하면 됨
export default function Invite({ onClose }) {
  const { trip, people, me, notify } = useStore();
  const others = people.filter(p => p !== me);
  const link = getKey() ? inviteLink() : import.meta.env.DEV ? `${BASE}#k=로컬테스트` : '';

  const message = [
    `✈️ 미니플랜 "${trip?.name || '여행'}"에 초대합니다.`,
    '일정·지도·예약·예산을 함께 보고 고칠 수 있어요. 따로 가입하지 않으셔도 돼요.',
    '',
    '👇 초대 링크 (우리 일행만 쓰는 링크라 다른 곳에는 올리지 말아 주세요)',
    link,
    '',
    ...STEPS,
    '',
    `📖 자세한 방법: ${BASE}guide.html#partner`,
    `📘 앱 사용법: ${BASE}manual.html`,
  ].join('\n');

  async function share() {
    try { await navigator.share({ text: message }); }
    catch (e) { if (e.name !== 'AbortError') copy(message); }
  }
  async function copy(t, done = '복사했어요. 카톡에 붙여 넣어 보내 주세요') {
    try { await navigator.clipboard.writeText(t); notify(done); }
    catch { notify('복사하지 못했어요. 글을 길게 눌러 복사해 주세요'); }
  }

  return (
    <Sheet title="일행 초대하기" onClose={onClose}>
      {!link ? <p className="pad muted">로컬 모드에서는 초대할 수 없어요.</p> : others.length === 0 ? <p className="pad muted">혼자 하는 여행이에요. 사람을 더하려면 여행 설정에서 인원을 바꿔 주세요.</p> : (
        <>
          <p className="pad small muted invlead">아래 안내 문구에 초대 링크와 아이폰·안드로이드별 따라 할 순서가 다 들어 있어요. <b>그대로 복사해서 보내면</b> 받은 사람은 GitHub 가입 없이 바로 같은 여행에 들어와요.</p>
          <div className="box"><pre className="invmsg">{message}</pre></div>
          <div className="btns pad">
            <button className="btn p" onClick={() => copy(message)}>📋 안내 문구 복사</button>
            {navigator.share && <button className="btn s" onClick={share}>카톡 등으로 보내기</button>}
          </div>
          <div className="btns pad" style={{ paddingTop: 0 }}>
            <button className="btn s" onClick={() => copy(link, '링크만 복사했어요')}>링크만 복사</button>
          </div>
          <p className="warn pad small">⚠️ 이 링크는 집 열쇠 같은 거예요. 함께 가는 일행에게만 보내고, 단톡방이나 SNS에는 올리지 마세요.</p>
        </>
      )}
    </Sheet>
  );
}
