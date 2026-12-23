// 기기 구분 · 홈 화면 설치
export const standalone = Boolean(window.navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches);
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isAndroid = /Android/i.test(navigator.userAgent);
// 안드로이드 크롬은 "앱 설치" 창을 바로 띄울 수 있음 (사파리는 안 됨)
let deferred = null;
const subs = new Set();
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; subs.forEach(f => f(true)); });
window.addEventListener('appinstalled', () => { deferred = null; subs.forEach(f => f(false)); });
export const canPrompt = () => Boolean(deferred);
export const onPromptChange = f => { subs.add(f); return () => subs.delete(f); };
export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null; subs.forEach(f => f(false));
  return outcome === 'accepted';
}
