import { DATA_BRANCH, DEFAULT_REPO_NAME } from '../config';

const API = 'https://api.github.com';
const KEY = 'mpb-key';
const REPO = 'mpb-repo';

// 링크 #k=...&r=... 또는 붙여 넣은 링크/열쇠에서 토큰과 저장소를 꺼냄
export function parseKey(text) {
  const m = String(text || '').match(/(github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9]+)/);
  return m ? m[1] : null;
}
export function parseRepo(text) {
  const m = String(text || '').match(/[#&?]r=([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)/);
  return m ? m[1] : null;
}
export function initKeyFromUrl() {
  const h = decodeURIComponent(location.hash);
  const k = parseKey(h), r = parseRepo(h);
  if (k && r) { localStorage.setItem(KEY, k); localStorage.setItem(REPO, r); }
  // 열쇠가 주소창에 남지 않게 지움
  if (k) history.replaceState(null, '', location.pathname + location.search);
}
export const getKey = () => localStorage.getItem(KEY);
export const getRepo = () => localStorage.getItem(REPO);
export const setConn = (k, r) => { localStorage.setItem(KEY, k); localStorage.setItem(REPO, r); };
export const clearKey = () => { localStorage.removeItem(KEY); localStorage.removeItem(REPO); };
export const inviteLink = () => `${location.origin}${import.meta.env.BASE_URL}#k=${getKey()}&r=${getRepo()}`;

export class GhError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function api(url, key, opts = {}) {
  try {
    return await fetch(url, {
      ...opts, cache: 'no-store',
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) },
    });
  } catch { throw new GhError(0, '네트워크 연결 없음'); }
}

// 처음 연결: 토큰으로 쓸 수 있는 저장소를 찾음 (이름이 miniplan-data면 그걸, 아니면 쓰기 가능한 첫 비공개 저장소)
export async function findRepo(key) {
  const me = await api(`${API}/user`, key);
  if (me.status === 401) throw new GhError(401, '열쇠(토큰)가 맞지 않아요. 다시 복사해 주세요.');
  const login = me.ok ? (await me.json()).login : null;
  if (login) {
    const r = await api(`${API}/repos/${login}/${DEFAULT_REPO_NAME}`, key);
    if (r.ok && (await r.json()).permissions?.push !== false) return `${login}/${DEFAULT_REPO_NAME}`;
  }
  const list = await api(`${API}/user/repos?per_page=100&sort=updated`, key);
  if (list.ok) {
    const repo = (await list.json()).find(x => x.permissions?.push);
    if (repo) return repo.full_name;
  }
  throw new GhError(404, `저장소를 찾지 못했어요. 저장소 이름이 ${DEFAULT_REPO_NAME}인지, 토큰을 만들 때 그 저장소를 골랐는지 확인해 주세요.`);
}

async function gh(path, opts = {}) {
  let res;
  try {
    res = await fetch(`${API}/repos/${getRepo()}${path}`, {
      ...opts,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${getKey()}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.headers || {}),
      },
    });
  } catch (e) {
    throw new GhError(0, '네트워크 연결 없음');
  }
  return res;
}

async function ok(res) {
  if (res.ok) return res;
  let msg = res.statusText;
  try { msg = (await res.json()).message || msg; } catch { /* 본문 없음 */ }
  throw new GhError(res.status, msg);
}

export async function checkAccess() {
  const res = await gh('');
  if (res.status === 401 || res.status === 403 || res.status === 404) return false;
  await ok(res);
  return true;
}

export async function headSha() {
  const r = await gh(`/branches/${DATA_BRANCH}`);
  if (r.status === 404) return 'empty'; // 아직 파일이 하나도 없는 새 저장소
  const res = await ok(r);
  return (await res.json()).commit.sha;
}

// ---------- 인코딩 ----------
function bytesToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const textToB64 = s => bytesToB64(new TextEncoder().encode(s));
const b64ToText = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));

// ---------- JSON 파일 ----------
export async function readJson(path) {
  const res = await gh(`/contents/${path}?ref=${DATA_BRANCH}`);
  if (res.status === 404) return { data: null, sha: null };
  const meta = await (await ok(res)).json();
  let text;
  if (meta.encoding === 'base64' && meta.content) text = b64ToText(meta.content);
  else text = await (await ok(await gh(`/contents/${path}?ref=${DATA_BRANCH}`, { headers: { Accept: 'application/vnd.github.raw' } }))).text();
  return { data: JSON.parse(text), sha: meta.sha };
}

export async function writeJson(path, data, sha, message) {
  const body = { message, content: textToB64(JSON.stringify(data, null, 1) + '\n'), branch: DATA_BRANCH };
  if (sha) body.sha = sha;
  const res = await ok(await gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) }));
  return (await res.json()).content.sha;
}

// ---------- 예약 파일 ----------
export async function putBinary(path, blob, message) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const body = { message, content: bytesToB64(bytes), branch: DATA_BRANCH };
  await ok(await gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) }));
}

export async function getBinary(path) {
  const res = await ok(await gh(`/contents/${path}?ref=${DATA_BRANCH}`, { headers: { Accept: 'application/vnd.github.raw' } }));
  return res.blob();
}

export async function deletePath(path, message) {
  const res = await gh(`/contents/${path}?ref=${DATA_BRANCH}`);
  if (res.status === 404) return;
  const { sha } = await (await ok(res)).json();
  await ok(await gh(`/contents/${path}`, { method: 'DELETE', body: JSON.stringify({ message, sha, branch: DATA_BRANCH }) }));
}
